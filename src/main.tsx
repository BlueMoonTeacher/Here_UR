import { createRoot } from 'react-dom/client'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Icon } from './icons'
import InstallButton from './Install'
import {
  login,
  logout,
  watchAccess,
  watchAuth,
  watchDecisions,
  watchMembers,
  watchMeeting,
  watchMeetings,
  watchRequests,
  watchTopics,
  type MeetingTopic,
  type Access,
  type JoinRequest,
  type Member,
  type Meeting,
  type MeetingData,
} from './data'
import { firstMeeting } from './schedule'
import { periodText } from './MeetingHeader'
import { Avatar, errorMessage, Gate, go, GoogleButton, SessionContext, share, useGroup } from './ui'
import Agenda, { AgendaPreview, Dues } from './Agenda'
import Schedule, { Calendar, ConfirmedCalendar, MeetingActions, StayDates } from './CalendarPage'
import Members, { Join } from './Members'
import '@fontsource/pacifico/latin-400.css'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './styles.css'

const Gallery = lazy(() => import('./Gallery'))
const Trip = lazy(() => import('./Trip'))
const sections = [
  { path: 'home', title: '홈' },
  { path: 'schedule', title: '일정 조율' },
  { path: 'rules', title: '계칙과 안건' },
  { path: 'gallery', title: '사진첩' },
  { path: 'members', title: '멤버' },
] as const

function Navigation({ page }: { page: string }) {
  const { me, requests } = useGroup()
  return (
    <header>
      <div className="shell top">
        <a className="wordmark" href="#home" aria-label="Here UR 홈">
          <img src="/gull-leaf-192.png" alt="" width="46" height="46" />
          <span>
            Here UR
            <svg viewBox="0 0 64 14" fill="none" aria-hidden="true">
              <path d="M1 10C23-7 36 14 63 2 40 21 23 1 4 14Z" fill="currentColor" />
            </svg>
          </span>
        </a>
        <nav aria-label="주 메뉴">
          {sections.map(({ path, title }) => (
            <a key={path} href={'#' + path} aria-current={page === path ? 'page' : undefined}>
              <Icon name={path} size={26} active={page === path} />
              {title}
              {path === 'members' && requests.length > 0 && <small>{requests.length}</small>}
            </a>
          ))}
        </nav>
        {me ? (
          <a href="#members" className="user row" aria-label="내 계정">
            <Avatar member={me} />
            <span className="user-name">{me.name}</span>
          </a>
        ) : (
          <GoogleButton />
        )}
      </div>
    </header>
  )
}

function Home() {
  const { me, data, meeting, notify } = useGroup()
  return (
    <div className="columns home">
      <div className="home-left">
        <article className="panel post">
          <div className="between byline">
            <a href="#members">
              <b>부산교대 유아과 13학번</b>
              <span>남자 동기 모임 · 정원 8명</span>
            </a>
            <div className="row byline-actions">
              <InstallButton />
              <button
                className="icon-btn"
                title="모임 링크 공유"
                aria-label="모임 링크 공유"
                onClick={() => share(notify)}
              >
                <Icon name="share" size={23} />
              </button>
            </div>
          </div>
          <img
            className="cover"
            src="/gwangalli-3f61ca42.webp"
            fetchPriority="high"
            width="1670"
            height="941"
            alt="여름 광안리 바닷가에서 광안대교를 배경으로 어깨동무한 유아과 동기 여덟 명의 일러스트"
          />
          <div className="post-body">
            <div className="row wrap">
              <h1>{meeting.title}</h1>
              <span className="tag">
                {data?.confirmed ? '일정 확정' : me && data ? '조율 중' : '일정 조율'}
              </span>
            </div>
            {data?.confirmed ? (
              <StayDates checkIn={data.confirmed} />
            ) : (
              <p>조율 기간 · {periodText(meeting)}</p>
            )}
            <MeetingActions />
          </div>
        </article>
        <AgendaPreview />
      </div>
      <div className="home-right">
        <aside className="panel pad glance">
          {data?.confirmed ? (
            <ConfirmedCalendar mini checkIn={data.confirmed} />
          ) : (
            <Calendar key={meeting.id} mini choose={(date) => go('schedule/' + date + '/' + meeting.id)} />
          )}
          <a
            className="between calendar-link"
            href={data?.confirmed ? '#schedule/view/' + meeting.id : '#schedule'}
          >
            {data?.confirmed ? (
              <StayDates checkIn={data.confirmed} />
            ) : me && data ? (
              data.responses.length + ' / 8명 응답'
            ) : (
              '일정 현황 보기'
            )}
            <Icon name="right" size={18} />
          </a>
        </aside>
        <Dues />
      </div>
    </div>
  )
}

function App() {
  const [hash, setHash] = useState(location.hash)
  const [route, sub, meetingId] = hash.slice(1).split('/')
  const page = sections.find((s) => s.path === route)?.path || 'home'
  const trip = page === 'schedule' && sub === 'trip'
  const [uid, setUid] = useState<string | null>()
  const [access, setAccess] = useState<Access | null>(null)
  const [busy, setBusy] = useState(false)
  const [join, setJoin] = useState(false)
  const [members, setMembers] = useState<Member[]>([])
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [loaded, setLoaded] = useState<{ id: string; data: MeetingData } | null>(null)
  const [decisions, setDecisions] = useState<Record<string, string>>({})
  const [topics, setTopics] = useState<MeetingTopic[]>([])
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState('')
  const me = access?.member ?? null
  const ready = uid !== undefined && (!uid || access !== null)
  const report = useCallback((e: Error) => setFailure(errorMessage(e)), [])
  // Pin explicit links (especially an open editor) to the original meeting.
  // Home and the main schedule tab open the latest registration.
  const requested = page === 'schedule' && meetingId
  const selected = requested ? meetings.find((m) => m.id === requested) : meetings[0]
  const meeting = (me && selected) || firstMeeting
  const data = me && loaded?.id === meeting.id ? loaded.data : null
  useEffect(() => {
    function routeChange(event: HashChangeEvent) {
      const previous = new URL(event.oldURL).hash
      setHash(location.hash)
      if (previous.startsWith('#rules/') && location.hash.startsWith('#rules/')) return
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', routeChange)
    return () => window.removeEventListener('hashchange', routeChange)
  }, [])
  useEffect(() => {
    const title = trip ? '여행 가안' : sections.find((s) => s.path === page)!.title
    document.title = page === 'home' ? 'Here UR · 부산교대 유아과 13학번' : title + ' · Here UR'
  }, [page, trip])
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => setMessage(''), 3200)
    return () => clearTimeout(timer)
  }, [message])
  useEffect(
    () =>
      watchAuth((user) => {
        setAccess(null)
        setFailure('')
        setMembers([])
        setDecisions({})
        setTopics([])
        setRequests([])
        setMeetings([])
        setLoaded(null)
        setUid(user?.uid ?? null)
        setJoin(!!user)
      }),
    [],
  )
  useEffect(() => {
    if (uid) return watchAccess(uid, setAccess, report)
  }, [uid, report])
  const active = me?.uid
  const admin = me?.isOwner
  useEffect(() => {
    if (!active) return
    const stopMembers = watchMembers(setMembers, report)
    const stopMeetings = watchMeetings(setMeetings, report)
    const stopDecisions = watchDecisions(setDecisions, report)
    const stopTopics = watchTopics(setTopics, report)
    const stopRequests = admin ? watchRequests(setRequests, report) : undefined
    return () => {
      stopMembers()
      stopMeetings()
      stopDecisions()
      stopTopics()
      stopRequests?.()
    }
  }, [active, admin, report])
  const { id, start, end, title } = meeting
  const subscribed = !!active && !!selected
  useEffect(() => {
    // Resolve pre-login and old editor links once, before a new registration
    // can change which meeting the submitted answers belong to.
    if (subscribed && page === 'schedule' && sub === 'edit' && !meetingId) {
      location.replace('#schedule/edit/' + id)
    }
  }, [subscribed, page, sub, meetingId, id])
  useEffect(() => {
    if (!subscribed) return
    return watchMeeting({ id, start, end, title }, (data) => setLoaded({ id, data }), report)
  }, [active, subscribed, id, start, end, title, report])

  async function enter() {
    if (uid) {
      setJoin(true)
      return
    }
    setBusy(true)
    try {
      await login()
    } catch (err) {
      setMessage(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <SessionContext.Provider
      value={{
        me,
        members,
        requests,
        data,
        decisions,
        topics,
        meeting,
        meetings,
        notify: setMessage,
        enter,
        pending: !!uid,
        busy,
        ready,
      }}
    >
      <Navigation page={page} />
      <main key={uid || 'guest'} className="shell">
        {failure && (
          <div className="panel pad between wrap section" role="alert">
            <p className="error">{failure}</p>
            <div className="row">
              <button className="link" onClick={() => location.reload()}>
                다시 시도
              </button>
              <button className="link" onClick={() => logout()}>
                로그아웃
              </button>
            </div>
          </div>
        )}
        {me && !meetings.length && (page === 'home' || page === 'schedule') ? (
          <p role="status">모임 불러오는 중</p>
        ) : page === 'home' ? (
          <Home />
        ) : me && requested && !selected ? (
          <div className="panel pad stack">
            <h1>등록되지 않은 모임</h1>
            <a className="link" href="#schedule">
              일정 조율로 이동
            </a>
          </div>
        ) : trip ? (
          me ? (
            <Suspense fallback={<p role="status">여행 가안 불러오는 중</p>}>
              <Trip key={meeting.id} member={me} />
            </Suspense>
          ) : (
            <Gate title="여행 가안" desc="가입 승인을 받은 멤버만 여행 일정과 숙소 정보 열람 가능" />
          )
        ) : page === 'schedule' ? (
          <Schedule action={sub} />
        ) : page === 'rules' ? (
          <Agenda topic={sub} />
        ) : page === 'members' ? (
          <Members />
        ) : me ? (
          <Suspense fallback={<p>사진첩 불러오는 중</p>}>
            <Gallery me={me} members={members} notify={setMessage} />
          </Suspense>
        ) : (
          <Gate title="모임 사진첩" desc="가입 승인을 받은 멤버만 사진 열람 및 업로드 가능" />
        )}
      </main>
      {uid && access && !me && join && <Join request={access.request} close={() => setJoin(false)} />}
      {message && (
        <div role="status" className="toast">
          {message}
          <button aria-label="알림 닫기" onClick={() => setMessage('')}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
    </SessionContext.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch((error) => {
    console.warn('서비스 워커 등록 실패', error)
  })
}

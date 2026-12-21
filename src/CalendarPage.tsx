import { useState } from 'react'
import { confirmDate, saveResponse, type Response } from './data'
import { Icon } from './icons'
import { MeetingHeader } from './MeetingHeader'
import {
  checkoutDate,
  days,
  dayReasons,
  periodDays,
  periodsFor,
  type Period,
  dateText,
  firstMeeting,
  heatStep,
  monthDates,
  monthText,
  rankDates,
  shiftMonth,
  shortDate,
  today,
  weekday,
} from './schedule'
import { Avatar, Gate, go, useAction, useGroup } from './ui'

export function StayDates({ checkIn, choose }: { checkIn: string; choose?: (day: string) => void }) {
  const { meeting } = useGroup()
  const checkOut = checkoutDate(checkIn)
  const crossesYear = checkIn.slice(0, 4) !== checkOut.slice(0, 4)
  function endpoint(date: string, label: string) {
    const content = (
      <>
        <time dateTime={date} title={dateText(date)}>
          {crossesYear && <span>{date.slice(0, 4)}년</span>}
          {shortDate(date)}
        </time>
        <small>{label}</small>
      </>
    )
    return choose && date <= meeting.end ? (
      <button type="button" className="stay-day" onClick={() => choose(date)}>
        {content}
      </button>
    ) : (
      <span className="stay-day">{content}</span>
    )
  }
  return (
    <span className="stay-dates">
      {endpoint(checkIn, '체크인')}
      <span className="stay-length">1박 2일</span>
      {endpoint(checkOut, '체크아웃')}
    </span>
  )
}

function Weekdays() {
  return days.map((d, i) => (
    <div key={d} className={'weekday day' + i}>
      {d}
    </div>
  ))
}

// A confirmed stay is a notice, so ordinary days have no controls or voting data.
export function ConfirmedCalendar({ checkIn, mini = false }: { checkIn: string; mini?: boolean }) {
  const month = checkIn.slice(0, 7)
  const checkOut = checkoutDate(checkIn)
  const dates = monthDates(month)
  if (!checkOut.startsWith(month)) dates.push(checkOut)
  return (
    <>
      <div className="between month-head">
        <h2>{monthText(month)}</h2>
        <span className="tag">일정 확정</span>
      </div>
      <div className={'calendar confirmed-calendar ' + (mini ? 'mini' : 'large')}>
        <Weekdays />
        {dates.map((date, index) => {
          const fixed = date === checkIn
          const leaving = date === checkOut
          const label = fixed ? '체크인' : leaving ? '체크아웃' : ''
          return (
            <span
              key={date}
              className={'day' + (fixed ? ' fixed' : leaving ? ' checkout' : '')}
              style={index === 0 ? { gridColumnStart: weekday(date) + 1 } : undefined}
            >
              <time dateTime={date} aria-label={dateText(date) + (label ? ', ' + label : '')}>
                {date.startsWith(month) ? Number(date.slice(-2)) : Number(date.slice(5, 7)) + '/1'}
              </time>
              {!mini && label && <small>{label}</small>}
            </span>
          )
        })}
      </div>
    </>
  )
}

export function MeetingActions() {
  const { meeting, data, me } = useGroup()
  const trip = me && meeting.id === firstMeeting.id
  return (
    <div className="meeting-actions">
      {trip && (
        <a className={data?.confirmed ? 'primary' : 'secondary'} href={'#schedule/trip/' + meeting.id}>
          여행 가안
        </a>
      )}
      {data?.confirmed ? (
        <a className="secondary response-link" href={'#schedule/responses/' + meeting.id}>
          등록 일정 조회
          {!trip && <Icon name="right" size={17} />}
        </a>
      ) : (
        <EditButton />
      )}
    </div>
  )
}

export function Calendar({
  mini = false,
  choose,
  selected,
  blocked,
}: {
  mini?: boolean
  choose: (day: string) => void
  selected?: string
  blocked?: Response['blocked']
}) {
  const { meeting, data } = useGroup()
  const first = meeting.start.slice(0, 7)
  const last = meeting.end.slice(0, 7)
  const [browsed, setBrowsed] = useState('')
  const from = today()
  const { dates, recommended, best } = rankDates(meeting, data?.responses ?? [], from)
  // The overview follows the selected day. Editing keeps the visible month
  // separate from the start of an unfinished range.
  const month = (!blocked && selected?.slice(0, 7)) || browsed || first
  function pageMonth(by: number) {
    const next = shiftMonth(month, by)
    if (next < first || next > last) return
    if (mini || blocked) setBrowsed(next)
    else
      choose(recommended.find((d) => d.startsWith(next)) ?? dates.find((d) => d.date.startsWith(next))!.date)
  }
  const counts = !blocked && !!data?.responses.length
  const checkOut = data?.confirmed && checkoutDate(data.confirmed)
  return (
    <>
      <div className="between month-head">
        <h2>{monthText(month)}</h2>
        {first !== last && (
          <div className="arrows">
            <button
              className="icon-btn"
              type="button"
              aria-label="이전 달"
              disabled={month <= first}
              onClick={() => pageMonth(-1)}
            >
              <Icon name="left" size={22} />
            </button>
            <button
              className="icon-btn"
              type="button"
              aria-label="다음 달"
              disabled={month >= last}
              onClick={() => pageMonth(1)}
            >
              <Icon name="right" size={22} />
            </button>
          </div>
        )}
      </div>
      <div className={'calendar ' + (mini ? 'mini' : 'large')}>
        <Weekdays />
        {monthDates(month).map((date, i) => {
          const dow = weekday(date)
          const position = i === 0 ? { gridColumnStart: dow + 1 } : undefined
          const entry = dates.find((d) => d.date === date)
          const leaving = date === checkOut
          const fixed = data?.confirmed === date
          const role = fixed ? '체크인' : leaving ? '체크아웃' : ''
          if (!entry)
            return (
              <button
                key={date}
                className={'day outside' + (leaving ? ' checkout' : '')}
                type="button"
                disabled
                style={position}
                aria-label={shortDate(date) + (leaving ? ', 체크아웃' : '') + ', 조율 기간 외'}
              >
                {i + 1}
                {leaving && <small>{role}</small>}
              </button>
            )
          const { count } = entry
          const off = blocked && Object.hasOwn(blocked, date)
          const top = !blocked && recommended.includes(date)
          const heat = counts && !fixed && date >= from ? heatStep(count, best) : undefined
          return (
            <button
              key={date}
              type="button"
              onClick={() => choose(date)}
              className={[
                'day',
                'day' + dow,
                off ? 'off' : '',
                top ? 'best' : '',
                fixed ? 'fixed' : '',
                leaving ? 'checkout' : '',
                date === selected ? 'selected' : '',
              ].join(' ')}
              data-heat={heat}
              aria-pressed={blocked ? !!off || date === selected : date === selected}
              aria-label={
                shortDate(date) +
                (blocked && date === selected ? ', 시작일' : '') +
                (off ? ', 불참' : '') +
                (counts ? ', ' + count + '명 가능' : '') +
                (top ? ', 최다 참석' : '') +
                (role ? ', ' + role + ' 확정' : '')
              }
              style={position}
            >
              <span>{i + 1}</span>
              {blocked && date === selected ? (
                <small>시작</small>
              ) : off ? (
                <small>불참{role && <Icon name="check" size={10} />}</small>
              ) : role ? (
                <small>{role}</small>
              ) : counts && !mini ? (
                <small>{count}명</small>
              ) : null}
            </button>
          )
        })}
      </div>
      {data && !blocked && (counts || data.confirmed) && (
        <div className="legend">
          {best > 0 && (
            <span className="availability-scale">
              참석 가능
              <span>0명</span>
              <span className="heat-steps" aria-hidden="true">
                {Array.from({ length: best + 1 }, (_, count) => (
                  <i key={count} data-heat={heatStep(count, best)} />
                ))}
              </span>
              <span>{best}명</span>
            </span>
          )}
          {data?.confirmed && (
            <span>
              <i className="fixed-dot" />
              확정
            </span>
          )}
          {!mini && <span className="response-total">{data.responses.length} / 8명 응답</span>}
        </div>
      )}
    </>
  )
}

function EditButton() {
  const { me, data, meeting } = useGroup()
  const entered = data?.responses.some((r) => r.uid === me?.uid)
  return (
    <a href={me ? '#schedule/edit/' + meeting.id : '#schedule/edit'} className="primary full">
      {entered ? '내 일정 수정' : '내 일정 입력'}
    </a>
  )
}

function periodLabel({ dates }: Period) {
  return dates.length === 1 ? shortDate(dates[0]) : shortDate(dates[0]) + ' ~ ' + shortDate(dates.at(-1)!)
}

function RegisteredSchedules() {
  const { members, data, me } = useGroup()
  if (!me || !data?.confirmed) return null
  return (
    <details className="registered-schedules">
      <summary>멤버별 등록 일정</summary>
      {members.map((member) => {
        const response = data.responses.find((r) => r.uid === member.uid)
        const periods = response ? periodsFor(response.blocked) : []
        return (
          <div className="listing" key={member.uid}>
            <div className="between wrap">
              <b>
                {member.name}
                {member.uid === me.uid && ' (나)'}
              </b>
              <span className="small muted">
                {!response
                  ? '미응답'
                  : periods.length
                    ? '불참 ' + Object.keys(response.blocked).length + '일'
                    : '전 기간 참석 가능'}
              </span>
            </div>
            {periods.map((period) => (
              <div className="registered-period" key={period.dates[0]}>
                <span>{periodLabel(period)}</span>
                <span className="muted">{period.reason}</span>
              </div>
            ))}
          </div>
        )
      })}
    </details>
  )
}

function Editor({ initial }: { initial?: Response['blocked'] }) {
  const { meeting, data, notify } = useGroup()
  const returnPath = (data?.confirmed ? 'schedule/responses/' : 'schedule/view/') + meeting.id
  const [range, setRange] = useState(true)
  const [anchor, setAnchor] = useState('')
  const [rows, setRows] = useState(() => periodsFor(initial ?? {}, true, meeting))
  const [all, setAll] = useState(() => !!initial && !Object.keys(initial).length)
  const { run, waiting, error } = useAction()
  const blocked = dayReasons(rows, meeting)
  const count = Object.keys(blocked).length
  const canSave = !anchor && (count ? rows.every((r) => r.reason.trim()) : all)
  function changeMode(group: boolean) {
    if (group === range) return
    setAnchor('')
    setRange(group)
    setRows(periodsFor(blocked, group))
  }
  function select(date: string) {
    if (waiting) return
    setAll(false)
    if (!range) {
      if (date in blocked) setRows(rows.filter((r) => r.dates[0] !== date))
      else setRows([...rows, { dates: [date], reason: '' }].sort(byStart))
      return
    }
    if (!anchor) {
      setAnchor(date)
      return
    }
    const dates = periodDays(anchor, date, meeting)
    const additions = Object.fromEntries(dates.filter((d) => !(d in blocked)).map((d) => [d, '']))
    if (Object.keys(additions).length < dates.length) notify('중복 날짜는 기존 사유 유지')
    const added = periodsFor(additions)
    setRows([...rows, ...added].sort(byStart))
    setAnchor('')
    if (added.length && matchMedia('(max-width: 880px)').matches) {
      requestAnimationFrame(() => {
        const input = document.getElementById('reason-' + added[0].dates[0])
        input?.scrollIntoView({ block: 'nearest' })
      })
    }
  }
  function byStart(a: Period, b: Period) {
    return a.dates[0].localeCompare(b.dates[0])
  }
  return (
    <form
      className="columns edit"
      onSubmit={(e) => {
        e.preventDefault()
        if (canSave)
          void run(async () => {
            await saveResponse(meeting, blocked)
            notify('내 일정 저장 완료')
            go(returnPath)
          })
      }}
    >
      <section className="panel pad calendar-pane">
        <div className="edit-switch" role="group" aria-label="입력 방식">
          <button type="button" aria-pressed={range} onClick={() => changeMode(true)}>
            기간 선택
          </button>
          <button type="button" aria-pressed={!range} onClick={() => changeMode(false)}>
            하루씩 선택
          </button>
        </div>
        <div className="between edit-hint" role="status">
          <span>
            {range
              ? anchor
                ? shortDate(anchor) + ' 시작 · 종료일 선택'
                : '달력에서 시작일과 종료일을 차례로 선택'
              : '불참일 선택 · 다시 누르면 해제'}
          </span>
          {anchor && (
            <button type="button" className="link" onClick={() => setAnchor('')}>
              다시 선택
            </button>
          )}
        </div>
        <Calendar blocked={blocked} choose={select} selected={anchor} />
      </section>
      <section className="panel pad stack">
        <h2 aria-live="polite">
          불참 일정 <span className="accent">{count}일</span>
        </h2>
        {!count ? (
          <label className="check">
            <input
              type="checkbox"
              checked={all}
              onChange={(e) => {
                setAll(e.target.checked)
                setAnchor('')
              }}
            />
            조율 기간 내 모든 날짜 참석 가능
          </label>
        ) : (
          rows.map((row, index) => {
            const first = row.dates[0]
            const label = periodLabel(row)
            return (
              <div key={first} className="period">
                <div className="between">
                  <label htmlFor={'reason-' + first}>{label}</label>
                  <button
                    type="button"
                    aria-label={label + ' 제외'}
                    className="icon-btn"
                    onClick={() => {
                      setRows(rows.filter((r) => r !== row))
                      setAnchor('')
                    }}
                  >
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <input
                  type="text"
                  id={'reason-' + first}
                  required
                  maxLength={100}
                  value={row.reason}
                  placeholder={
                    row.dates.length === 1
                      ? '불참 사유 (예시: 가족 여행)'
                      : '기간 공통 사유 (예시: 가족 여행)'
                  }
                  onChange={(e) =>
                    setRows(rows.map((r) => (r === row ? { ...r, reason: e.target.value } : r)))
                  }
                />
                {!index && row.reason.trim() && rows.some((r) => !r.reason.trim()) && (
                  <button
                    className="link small"
                    type="button"
                    onClick={() =>
                      setRows(rows.map((r) => (r.reason.trim() ? r : { ...r, reason: row.reason })))
                    }
                  >
                    빈칸에 같은 사유 적용
                  </button>
                )}
              </div>
            )
          })
        )}
        <p className="muted small">
          조율 기간 중 선택하지 않은 날은 참석 가능으로 집계
          <br />
          불참 사유는 멤버에게만 공개
        </p>
        {error}
        <button disabled={waiting || !canSave} className="primary full">
          {waiting ? '저장 중' : '내 일정 저장'}
        </button>
        <a className="link" href={'#' + returnPath}>
          취소
        </a>
      </section>
    </form>
  )
}

function Attendance({ date }: { date: string }) {
  const { me, data, meeting, members, notify } = useGroup()
  const { run, waiting, error } = useAction()
  if (!data) return null
  const fixed = data.confirmed === date
  const leaving = data.confirmed && checkoutDate(data.confirmed) === date
  const list = members.map((m) => ({ m, reply: data.responses.find((r) => r.uid === m.uid) }))
  const possible = data.responses.filter((r) => !(date in r.blocked)).length
  return (
    <section id="attendance" tabIndex={-1} className="panel pad attendance">
      <div className="between">
        <h2>{shortDate(date)}</h2>
        <span className="tag">{fixed ? '체크인' : leaving ? '체크아웃' : possible + '명 가능'}</span>
      </div>
      {list.map(({ m, reply }) => (
        <div className="listing" key={m.uid}>
          <div className="between">
            <div className="row">
              <Avatar member={m} />
              <b>{m.name}</b>
            </div>
            {!reply ? (
              <span className="muted small">미응답</span>
            ) : reply.blocked[date] ? (
              <span className="error">불참</span>
            ) : (
              <span className="accent small">참석 가능</span>
            )}
          </div>
          {reply?.blocked[date] && <p className="reason">{reply.blocked[date]}</p>}
        </div>
      ))}
      {members.length < 8 && <p className="muted small">미가입 {8 - members.length}명</p>}
      {me?.isOwner && (fixed || date >= today()) && (
        <button
          className="secondary full"
          disabled={waiting}
          onClick={() =>
            run(async () => {
              const action = fixed ? '확정 취소' : data.confirmed ? '날짜 변경' : '확정'
              const dates = '체크인  ' + dateText(date) + '\n체크아웃  ' + dateText(checkoutDate(date))
              if (!confirm('1박 2일 모임 ' + action + '\n\n' + dates)) return
              await confirmDate(meeting, fixed ? null : date)
              if (fixed) go('schedule/view/' + meeting.id)
              notify(fixed ? '확정 취소 완료' : '모임 날짜 확정 완료')
            })
          }
        >
          {fixed ? '확정 취소' : data.confirmed ? '이날로 변경' : '이날로 확정'}
        </button>
      )}
      {error}
    </section>
  )
}

export default function Schedule({ action }: { action?: string }) {
  const { me, meeting, data } = useGroup()
  const editing = action === 'edit'
  if (editing && !me)
    return <Gate title="내 일정 입력" desc="Google 로그인과 실명 등록 후 승인된 멤버만 일정 입력 가능" />
  const reviewing = !!data?.confirmed && action === 'responses'
  if (data?.confirmed && !editing && !reviewing) {
    return (
      <div className="narrow">
        <MeetingHeader editing={false} />
        <section className="panel pad calendar-pane">
          <div className="stay-notice">
            <StayDates checkIn={data.confirmed} />
          </div>
          <ConfirmedCalendar checkIn={data.confirmed} />
          <MeetingActions />
        </section>
      </div>
    )
  }
  const mine = data?.responses.find((r) => r.uid === me?.uid)
  return (
    <>
      <MeetingHeader editing={editing} reviewing={reviewing} />
      {me && !data ? (
        <div className="panel pad">일정 불러오는 중</div>
      ) : editing ? (
        <Editor key={meeting.id} initial={mine?.blocked} />
      ) : (
        <Overview key={meeting.id + action} action={action} />
      )}
    </>
  )
}

function Overview({ action }: { action?: string }) {
  const { me, meeting, data } = useGroup()
  const [picked, setPicked] = useState('')
  const { recommended, best, dates } = rankDates(meeting, data?.responses ?? [])
  const multipleMonths = meeting.start.slice(0, 7) !== meeting.end.slice(0, 7)
  const explicit = [picked, action].find((s) => dates.some((d) => d.date === s))
  const focus =
    explicit ||
    data?.confirmed ||
    recommended[0] ||
    dates.find((d) => d.date >= today())?.date ||
    dates[0].date
  const count = dates.find((d) => d.date === focus)?.count ?? 0
  return (
    <div className="columns">
      <div className="stack">
        <section className="panel pad calendar-pane">
          {data?.confirmed && (
            <div className="stay-notice">
              <StayDates checkIn={data.confirmed} choose={setPicked} />
            </div>
          )}
          <Calendar choose={setPicked} selected={focus} />
          {!me && <p className="small muted">{dateText(focus)} · 가입 승인 후 참석 현황 확인 가능</p>}
          {me && (
            <button
              className="selection between"
              onClick={() => {
                const detail = document.getElementById('attendance')
                detail?.focus({ preventScroll: true })
                detail?.scrollIntoView({ block: 'start' })
              }}
            >
              <b>
                {shortDate(focus)} · {data?.responses.length ? count + '명 가능' : '응답 대기'}
              </b>
              <span className="link">상세 보기</span>
            </button>
          )}
          {me && (data?.confirmed ? <EditButton /> : <MeetingActions />)}
          {data?.confirmed && <RegisteredSchedules />}
        </section>
      </div>
      {me ? (
        <aside className="stack">
          <section className="panel pad recommendation">
            <h2>최다 참석 가능일</h2>
            {recommended.length ? (
              <>
                <p>
                  응답 {data?.responses.length}명 중 최대 <b>{best}명</b> 참석 가능
                </p>
                {dates.length === recommended.length ? (
                  <p className="accent">
                    {dates.length === 1 ? shortDate(dates[0].date) : '조율 기간 내 모든 날짜 동률'}
                  </p>
                ) : (
                  <div className="date-list">
                    {recommended.map((d) => (
                      <button key={d} className={focus === d ? 'active' : ''} onClick={() => setPicked(d)}>
                        {multipleMonths
                          ? Number(d.slice(5, 7)) + '/' + Number(d.slice(-2))
                          : Number(d.slice(-2)) + '일'}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="muted">
                {!data?.responses.length ? '아직 응답 없음' : '남은 날짜 중 참석 가능일 없음'}
              </p>
            )}
            <p className="small muted">미응답자 {8 - (data?.responses.length ?? 0)}명 집계 제외</p>
          </section>
          <Attendance date={focus} />
        </aside>
      ) : (
        <Gate title="멤버 일정 확인" desc="Google 로그인과 실명 등록 후 승인된 멤버만 일정 입력 가능" />
      )}
    </div>
  )
}

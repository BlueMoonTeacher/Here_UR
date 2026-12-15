import { useState } from 'react'
import {
  CalendarCheck,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Pencil,
  X,
} from 'lucide-react'
import { confirmDate, saveResponse, type Response } from './data'
import {
  days,
  dateText,
  firstMonth,
  monthText,
  rankDates,
  shiftMonth,
  shortDate,
  today,
  weekday,
} from './schedule'
import { Avatar, Gate, go, useAction, useGroup } from './ui'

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
  const { month, setMonth, data } = useGroup()
  const { dates, recommended } = rankDates(month, data?.responses ?? [])
  const counts = !blocked && !!data?.responses.length
  const free = recommended.length > 0
  return (
    <>
      <div className="between month-head">
        <h2>{monthText(month)}</h2>
        {!blocked && (
          <div className="arrows">
            <button
              className="icon-btn"
              aria-label="이전 달"
              disabled={month <= firstMonth}
              onClick={() => setMonth(shiftMonth(month, -1))}
            >
              <ChevronLeft />
            </button>
            <button
              className="icon-btn"
              aria-label="다음 달"
              disabled={month >= '2099-12'}
              onClick={() => setMonth(shiftMonth(month, 1))}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <div className={'calendar ' + (mini ? 'mini' : 'large')}>
        {days.map((d, i) => (
          <div key={d} className={'weekday day' + i}>
            {d}
          </div>
        ))}
        {dates.map(({ date, count }, i) => {
          const dow = weekday(date)
          const off = blocked && Object.hasOwn(blocked, date)
          const best = !blocked && recommended.includes(date)
          const fixed = data?.confirmed === date
          return (
            <button
              key={date}
              type="button"
              onClick={() => choose(date)}
              className={[
                'day',
                'day' + dow,
                off ? 'off' : '',
                best ? 'best' : '',
                fixed ? 'fixed' : '',
                date === selected ? 'selected' : '',
              ].join(' ')}
              aria-pressed={blocked ? !!off : date === selected}
              aria-label={
                shortDate(date) +
                (off ? ', 불참' : '') +
                (counts ? ', ' + count + '명 가능' : '') +
                (fixed ? ', 확정' : '')
              }
              style={i === 0 ? { gridColumnStart: dow + 1 } : undefined}
            >
              <span>{i + 1}</span>
              {off ? (
                <small>불참{fixed && <Check aria-label="확정일" size={10} />}</small>
              ) : fixed ? (
                <small>{mini ? <Check size={11} /> : '확정'}</small>
              ) : counts && !mini ? (
                <small>{count}명</small>
              ) : null}
            </button>
          )
        })}
      </div>
      {!blocked && counts && (
        <div className="legend">
          {free && (
            <span>
              <i />
              최다 참석
            </span>
          )}
          {data?.confirmed && (
            <span>
              <i className="fixed-dot" />
              확정
            </span>
          )}
          <span>{data.responses.length} / 8명 응답</span>
        </div>
      )}
    </>
  )
}

export function EditButton() {
  const { me, data } = useGroup()
  const entered = data?.responses.some((r) => r.uid === me?.uid)
  return (
    <a href="#schedule/edit" className="primary full">
      {entered ? <Pencil size={19} /> : <CalendarPlus size={20} />}
      {entered ? '내 일정 수정하기' : '내 일정 입력하기'}
    </a>
  )
}

function Editor({ initial }: { initial: Response['blocked'] }) {
  const { month, notify } = useGroup()
  const [blocked, setBlocked] = useState(initial)
  const [all, setAll] = useState(false)
  const { run, waiting, error } = useAction()
  const dates = Object.keys(blocked).sort()
  const toggle = (d: string) => {
    setAll(false)
    setBlocked((prev) => {
      const next = { ...prev }
      if (d in next) delete next[d]
      else next[d] = ''
      return next
    })
  }
  const empty = !dates.length
  const canSave = empty ? all : dates.every((d) => blocked[d].trim())
  return (
    <form
      className="columns edit"
      onSubmit={(e) => {
        e.preventDefault()
        if (canSave)
          void run(async () => {
            await saveResponse(month, blocked)
            notify('내 일정을 저장했어요.')
            go('schedule')
          })
      }}
    >
      <section className="panel pad calendar-pane">
        <Calendar blocked={blocked} choose={toggle} />
        <p className="muted small">참석하기 어려운 날을 모두 눌러 주세요. 다시 누르면 선택이 풀려요.</p>
      </section>
      <section className="panel pad stack">
        <h2>안 되는 날 {dates.length > 0 && <span className="accent">{dates.length}일</span>}</h2>
        {empty ? (
          <label className="check">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            이번 달은 모든 날이 가능해요
          </label>
        ) : (
          dates.map((d) => (
            <div key={d}>
              <div className="between">
                <label htmlFor={'reason-' + d}>{shortDate(d)}</label>
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={shortDate(d) + ' 제외'}
                  onClick={() => toggle(d)}
                >
                  <X size={18} />
                </button>
              </div>
              <input
                id={'reason-' + d}
                type="text"
                placeholder="사유 입력 (예: 가족 여행)"
                maxLength={100}
                required
                value={blocked[d]}
                onChange={(e) => setBlocked({ ...blocked, [d]: e.target.value })}
              />
              {d === dates[0] && dates.length > 1 && !!blocked[d].trim() && (
                <button
                  className="link small"
                  type="button"
                  onClick={() =>
                    setBlocked(Object.fromEntries(dates.map((k) => [k, blocked[k] || blocked[d]])))
                  }
                >
                  빈칸에 같은 사유 채우기
                </button>
              )}
            </div>
          ))
        )}
        <p className="muted small">
          선택하지 않은 날은 참석 가능으로 집계해요. 날짜와 사유는 우리 멤버만 볼 수 있어요.
        </p>
        {error}
        <button disabled={waiting || !canSave} className="primary full">
          {waiting ? '저장 중' : '내 일정 저장하기'}
        </button>
        <a className="link" href="#schedule">
          취소
        </a>
      </section>
    </form>
  )
}

function Attendance({ date }: { date: string }) {
  const { me, data, month, members, notify } = useGroup()
  const { run, waiting, error } = useAction()
  if (!data) return null
  const fixed = data.confirmed === date
  const list = members.map((m) => ({ m, reply: data.responses.find((r) => r.uid === m.uid) }))
  const possible = data.responses.filter((r) => !(date in r.blocked)).length
  return (
    <section id="attendance" tabIndex={-1} className="panel pad attendance">
      <div className="between">
        <h2>{shortDate(date)}</h2>
        <span className="tag">{fixed ? '모임 확정' : possible + '명 가능'}</span>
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
      {members.length < 8 && <p className="muted small">{8 - members.length}명은 아직 가입하지 않았어요.</p>}
      {me?.isOwner && (fixed || date >= today()) && (
        <button
          className="secondary full"
          disabled={waiting}
          onClick={() =>
            run(async () => {
              const prompt = fixed
                ? '확정한 모임 날짜를 취소할까요?'
                : dateText(date) +
                  (data.confirmed ? '로 모임 날짜를 변경할까요?' : '로 모임 날짜를 확정할까요?')
              if (!confirm(prompt)) return
              await confirmDate(month, fixed ? null : date)
              notify(fixed ? '날짜 확정을 취소했어요.' : '모임 날짜를 확정했어요.')
            })
          }
        >
          <CalendarCheck size={18} />
          {fixed ? '확정 취소' : data.confirmed ? '이날로 변경' : '이날로 확정'}
        </button>
      )}
      {error}
    </section>
  )
}

export default function Schedule({ action }: { action?: string }) {
  const { me, month, data } = useGroup()
  const [picked, setPicked] = useState('')
  const editing = action === 'edit'
  const { recommended, best, dates } = rankDates(month, data?.responses ?? [])
  const explicit = [picked, action].find((s) => dates.some((d) => d.date === s))
  const focus =
    explicit ||
    data?.confirmed ||
    recommended[0] ||
    dates.find((d) => d.date >= today())?.date ||
    dates[0].date
  const mine = data?.responses.find((r) => r.uid === me?.uid)
  const count = dates.find((d) => d.date === focus)?.count ?? 0
  if (editing && !me)
    return (
      <Gate
        title="내 일정 입력하기"
        desc="Google로 로그인하고 실명을 등록해 주세요. 가입 후 안 되는 날과 사유를 남길 수 있어요."
      />
    )
  return (
    <>
      <div className="between page-title">
        <h1>{editing ? '내 일정 입력' : '일정 조율'}</h1>
        {editing && (
          <a className="link" href="#schedule">
            <ChevronLeft size={17} />
            일정 현황
          </a>
        )}
      </div>
      {me && !data ? (
        <div className="panel pad">일정을 불러오는 중이에요.</div>
      ) : editing && me ? (
        <Editor initial={mine?.blocked ?? {}} />
      ) : (
        <div className="columns">
          <div className="stack">
            <section className="panel pad calendar-pane">
              <Calendar choose={setPicked} selected={focus} />
              {!me && <p className="small muted">{dateText(focus)} · 로그인 후 참석 현황을 볼 수 있어요.</p>}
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
                  <span className="link">
                    상세 보기 <ChevronRight size={16} />
                  </span>
                </button>
              )}
              {me && <EditButton />}
            </section>
          </div>
          {me ? (
            <aside className="stack">
              <section className="panel pad recommendation">
                {data?.confirmed && (
                  <button className="link" onClick={() => setPicked(data.confirmed!)}>
                    <CircleCheck size={18} />
                    {shortDate(data.confirmed)} 모임 확정
                  </button>
                )}
                <h2>가장 많이 모이는 날</h2>
                {recommended.length ? (
                  <>
                    <p>
                      응답한 {data?.responses.length}명 중 <b>{best}명</b>이 가능해요.
                    </p>
                    {dates.length === recommended.length ? (
                      <p className="accent">이번 달 모든 날이 같아요.</p>
                    ) : (
                      <div className="date-list">
                        {recommended.map((d) => (
                          <button
                            key={d}
                            className={focus === d ? 'active' : ''}
                            onClick={() => setPicked(d)}
                          >
                            {Number(d.slice(-2))}일
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="muted">
                    {!data?.responses.length
                      ? '아직 응답이 없어요. 내 일정부터 입력해 주세요.'
                      : '남은 날짜 중 참석 가능한 날이 없어요.'}
                  </p>
                )}
                <p className="small muted">
                  미응답자 {8 - (data?.responses.length ?? 0)}명은 집계에서 제외해요.
                </p>
              </section>
              <Attendance date={focus} />
            </aside>
          ) : (
            <Gate
              title="멤버들의 일정 확인하기"
              desc="Google로 로그인하고 실명을 등록해 주세요. 가입 후 안 되는 날과 사유를 남길 수 있어요."
            />
          )}
        </div>
      )}
    </>
  )
}

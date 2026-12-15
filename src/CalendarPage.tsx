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
  dayReasons,
  periodDays,
  periodsFor,
  type Period,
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
              aria-pressed={blocked ? !!off || date === selected : date === selected}
              aria-label={
                shortDate(date) +
                (blocked && date === selected ? ', 시작일' : '') +
                (off ? ', 불참' : '') +
                (counts ? ', ' + count + '명 가능' : '') +
                (fixed ? ', 확정' : '')
              }
              style={i === 0 ? { gridColumnStart: dow + 1 } : undefined}
            >
              <span>{i + 1}</span>
              {blocked && date === selected ? (
                <small>시작</small>
              ) : off ? (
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
      {entered ? '내 일정 수정' : '내 일정 입력'}
    </a>
  )
}

function Editor({ initial }: { initial: Response['blocked'] }) {
  const { month, notify } = useGroup()
  const [range, setRange] = useState(true)
  const [anchor, setAnchor] = useState('')
  const [rows, setRows] = useState(() => periodsFor(initial))
  const [all, setAll] = useState(false)
  const { run, waiting, error } = useAction()
  const blocked = dayReasons(rows)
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
    const dates = periodDays(anchor, date)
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
            await saveResponse(month, blocked)
            notify('내 일정 저장 완료')
            go('schedule')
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
            이번 달 모든 날짜 참석 가능
          </label>
        ) : (
          rows.map((row, index) => {
            const first = row.dates[0]
            const label =
              row.dates.length === 1
                ? shortDate(first)
                : shortDate(first) + ' ~ ' + shortDate(row.dates.at(-1)!)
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
                    <X size={18} />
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
          선택한 날짜 외에는 참석 가능으로 집계
          <br />
          불참 사유는 멤버에게만 공개
        </p>
        {error}
        <button disabled={waiting || !canSave} className="primary full">
          {waiting ? '저장 중' : '내 일정 저장'}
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
      {members.length < 8 && <p className="muted small">미가입 {8 - members.length}명</p>}
      {me?.isOwner && (fixed || date >= today()) && (
        <button
          className="secondary full"
          disabled={waiting}
          onClick={() =>
            run(async () => {
              const prompt = fixed
                ? '모임 날짜 확정 취소'
                : dateText(date) + (data.confirmed ? '로 모임 날짜 변경' : ' 모임 확정')
              if (!confirm(prompt)) return
              await confirmDate(month, fixed ? null : date)
              notify(fixed ? '확정 취소 완료' : '모임 날짜 확정 완료')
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
    return <Gate title="내 일정 입력" desc="Google 로그인과 실명 등록 후 승인된 멤버만 일정 입력 가능" />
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
        <div className="panel pad">일정 불러오는 중</div>
      ) : editing && me ? (
        <Editor initial={mine?.blocked ?? {}} />
      ) : (
        <div className="columns">
          <div className="stack">
            <section className="panel pad calendar-pane">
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
                <h2>최다 참석 가능일</h2>
                {recommended.length ? (
                  <>
                    <p>
                      응답 {data?.responses.length}명 중 최대 <b>{best}명</b> 참석 가능
                    </p>
                    {dates.length === recommended.length ? (
                      <p className="accent">이번 달 모든 날짜 동률</p>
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
      )}
    </>
  )
}

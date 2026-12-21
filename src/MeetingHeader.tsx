import { useState } from 'react'
import { createMeeting, type MeetingDraft } from './data'
import { Icon } from './icons'
import { firstMeeting, monthText } from './schedule'
import { go, Modal, useAction, useGroup } from './ui'

export function periodText({ start, end }: MeetingDraft) {
  const day = (date: string) => Number(date.slice(-2)) + '일'
  const full = (date: string) => monthText(date.slice(0, 7)) + ' ' + day(date)
  if (start === end) return full(start)
  if (start.slice(0, 4) !== end.slice(0, 4)) return full(start) + ' ~ ' + full(end)
  return full(start) + ' ~ ' + Number(end.slice(5, 7)) + '월 ' + day(end)
}

function Registration({ close }: { close: () => void }) {
  const { notify } = useGroup()
  const { run, waiting, error } = useAction()
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const reversed = start && end && end < start
  const valid = title.trim() && start && end && !reversed
  return (
    <Modal title="모임 등록" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!valid) return
          void run(async () => {
            const id = await createMeeting({ title, start, end })
            close()
            go('schedule/view/' + id)
            notify('모임 등록 완료')
          })
        }}
      >
        <label>
          모임 이름
          <input
            type="text"
            required
            maxLength={60}
            placeholder="예시: 여름 모임"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <fieldset className="meeting-period">
          <legend>일정 조율 기간</legend>
          <div>
            <label>
              시작일
              <input
                type="date"
                required
                min={firstMeeting.start}
                max="2099-12-31"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              종료일
              <input
                type="date"
                required
                min={start || firstMeeting.start}
                max="2099-12-31"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
          {reversed && (
            <p className="error" role="alert">
              종료일은 시작일과 같거나 이후 날짜로 선택
            </p>
          )}
        </fieldset>
        <p className="small muted">
          시작일과 종료일을 포함한 기간 내에서만 일정 조율 가능
          <br />
          등록 후 모임 이름과 기간 변경 불가
        </p>
        {error}
        <button className="primary full" disabled={waiting || !valid}>
          {waiting ? '등록 중' : '등록'}
        </button>
      </form>
    </Modal>
  )
}

export function MeetingHeader({ editing, reviewing = false }: { editing: boolean; reviewing?: boolean }) {
  const { me, meeting, meetings, data } = useGroup()
  const [creating, setCreating] = useState(false)
  return (
    <div className="meeting-header page-title">
      <div className="between">
        {editing ? (
          <>
            <h1>내 일정 입력</h1>
            <a
              className="link"
              href={(data?.confirmed ? '#schedule/responses/' : '#schedule/view/') + meeting.id}
            >
              <Icon name="left" size={17} />
              {data?.confirmed ? '등록 일정 조회' : '일정 현황'}
            </a>
          </>
        ) : (
          <>
            <div className="meeting-name">
              <h1>{meeting.title}</h1>
              {me && meetings.length > 1 && (
                <>
                  <Icon name="down" size={22} />
                  <select
                    aria-label="모임 선택"
                    value={meeting.id}
                    onChange={(e) => go('schedule/view/' + e.target.value)}
                  >
                    {meetings.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} · {periodText(m)}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
            {me?.isOwner && (
              <button className="primary compact" onClick={() => setCreating(true)}>
                모임 등록
              </button>
            )}
          </>
        )}
      </div>
      {editing && <b>{meeting.title}</b>}
      {reviewing && (
        <div className="between">
          <b>등록 일정 조회</b>
          <a className="link" href={'#schedule/view/' + meeting.id}>
            <Icon name="left" size={17} />
            확정 일정
          </a>
        </div>
      )}
      {(!data?.confirmed || editing || reviewing) && (
        <p className="muted">조율 기간 · {periodText(meeting)}</p>
      )}
      {me?.isOwner && creating && <Registration close={() => setCreating(false)} />}
    </div>
  )
}

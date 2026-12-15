import { useId, useState } from 'react'
import { Clock3, LogOut, Pencil, UserPlus } from 'lucide-react'
import { approve, deny, logout, rename, submitName, validName, type JoinRequest } from './data'
import { auth } from './firebase'
import { Avatar, Gate, Modal, share, useAction, useGroup } from './ui'

function NameForm({
  initial,
  editing,
  done,
  cancel,
}: {
  initial: string
  editing: boolean
  done: () => void
  cancel?: () => void
}) {
  const [name, setName] = useState(initial)
  const [confirmed, setConfirmed] = useState(false)
  const { waiting, run, error } = useAction()
  const hint = useId()
  const valid = validName(name)
  const ready = valid && confirmed && !waiting && (!editing || name.trim() !== initial)

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault()
        if (ready)
          void run(async () => {
            await (editing ? rename(name) : submitName(name))
            done()
          })
      }}
    >
      <label>
        이름
        <input
          type="text"
          autoComplete="name"
          value={name}
          required
          maxLength={10}
          placeholder="성을 포함한 실명"
          aria-describedby={hint}
          disabled={waiting}
          onChange={(event) => {
            setName(event.target.value)
            setConfirmed(false)
          }}
        />
      </label>
      <p id={hint} className={name && !valid ? 'small error' : 'small muted'}>
        {editing ? '모든 멤버에게 공개 · ' : ''}
        띄어쓰기 없이 한글 2~10자
      </p>
      <label className="check">
        <input
          type="checkbox"
          required
          checked={confirmed}
          disabled={!valid || waiting}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        본인 실명으로 입력했음을 확인
      </label>
      {error}
      <button className="primary full" disabled={!ready}>
        {waiting ? '저장 중…' : editing ? '이름 저장' : initial ? '수정 후 재신청' : '실명 등록하기'}
      </button>
      {cancel && (
        <button type="button" className="link" disabled={waiting} onClick={cancel}>
          취소
        </button>
      )}
    </form>
  )
}

export function Join({ request, close }: { request: JoinRequest | null; close: () => void }) {
  const [correcting, setCorrecting] = useState(false)
  const { waiting, run, error } = useAction()
  const pending = request && !correcting
  const email = request?.email ?? auth.currentUser?.email

  return (
    <Modal title={pending ? '가입 승인 대기 중' : request ? '신청 이름 수정' : '실명 등록'} close={close}>
      <div className="stack">
        {request && pending ? (
          <>
            <div className="row">
              <Clock3 className="accent" size={20} />
              <strong>{request.name}님</strong>
            </div>
            <p>모임장 승인 후 일정과 사진첩 이용 가능</p>
            <button className="secondary full" disabled={waiting} onClick={() => setCorrecting(true)}>
              <Pencil size={16} /> 신청 이름 수정
            </button>
          </>
        ) : (
          <>
            <p>모임장이 이름과 Google 이메일 확인 후 가입 승인. 다른 멤버에게는 이름만 공개</p>
            <NameForm
              initial={request?.name ?? ''}
              editing={false}
              done={() => setCorrecting(false)}
              cancel={request ? () => setCorrecting(false) : undefined}
            />
          </>
        )}
        <div className="between wrap listing">
          <span className="small muted" style={{ overflowWrap: 'anywhere' }}>
            {email}
          </span>
          <button
            className="link"
            disabled={waiting}
            onClick={() =>
              run(async () => {
                await logout()
                close()
              })
            }
          >
            <LogOut size={16} /> 로그아웃
          </button>
        </div>
        {error}
      </div>
    </Modal>
  )
}

function Review({ request, close, full }: { request: JoinRequest; close: () => void; full: boolean }) {
  const { notify } = useGroup()
  const { waiting, run, error } = useAction()
  function decide(accept: boolean) {
    void run(async () => {
      if (accept) await approve(request)
      else await deny(request.uid)
      close()
      notify(accept ? request.name + '님 가입 승인 완료' : '가입 신청 거절 완료')
    })
  }
  return (
    <Modal title="가입 신청 확인" close={close}>
      <div className="stack">
        <div>
          <strong>{request.name}</strong>
          <p className="small muted" style={{ overflowWrap: 'anywhere' }}>
            {request.email}
          </p>
        </div>
        <p>
          {full
            ? '정원 8명 마감'
            : '동기 본인의 계정인지 확인 필요. 승인 후 모임 일정과 불참 사유, 사진 열람 가능'}
        </p>
        {error}
        <button className="primary full" disabled={waiting || full} onClick={() => decide(true)}>
          가입 승인
        </button>
        <button className="secondary full" disabled={waiting} onClick={() => decide(false)}>
          신청 거절
        </button>
      </div>
    </Modal>
  )
}

export default function Members() {
  const { me, members, requests, notify } = useGroup()
  const { waiting, run, error } = useAction()
  const [editing, setEditing] = useState(false)
  const [reviewing, setReviewing] = useState('')
  if (!me) return <Gate title="멤버" desc="Google 로그인과 가입 승인 후 멤버 명단 확인 가능" />

  const selected = requests.find((request) => request.uid === reviewing)
  const full = members.length >= 8
  return (
    <div className="narrow">
      <div className="between page-title">
        <h1>멤버</h1>
        {!full && (
          <button className="primary compact" onClick={() => share(notify)}>
            <UserPlus size={17} /> 친구 초대
          </button>
        )}
      </div>
      {me.isOwner && requests.length > 0 && (
        <section className="panel pad section">
          <h2>
            가입 신청 <span className="accent">{requests.length}</span>
          </h2>
          {requests.map((request) => (
            <div className="listing between wrap" key={request.uid}>
              <div style={{ minWidth: 0 }}>
                <strong>{request.name}</strong>
                <p className="muted small" style={{ overflowWrap: 'anywhere' }}>
                  {request.email}
                </p>
              </div>
              <button
                className="secondary compact"
                aria-label={request.name + ' 가입 신청 확인'}
                onClick={() => setReviewing(request.uid)}
              >
                신청 확인
              </button>
            </div>
          ))}
        </section>
      )}
      <section className="panel pad section">
        <div className="between">
          <h2>유아과 13학번</h2>
          <span className="small muted">
            <strong className="accent">{members.length}</strong> / 8명
          </span>
        </div>
        {members.map((member) => (
          <div className="listing between wrap" key={member.uid}>
            <div className="row wrap">
              <Avatar member={member} />
              <strong>
                {member.name}
                {member.uid === me.uid && ' (나)'}
              </strong>
              {member.isOwner && <span className="tag">모임장</span>}
            </div>
            {member.uid === me.uid && (
              <button className="link" onClick={() => setEditing(true)}>
                <Pencil size={15} /> 이름 수정
              </button>
            )}
          </div>
        ))}
        {!full && <p className="listing muted small">초대 링크로 가입 신청 후 모임장 승인 필요</p>}
      </section>
      <button className="link" disabled={waiting} onClick={() => run(logout)}>
        <LogOut size={17} /> 로그아웃
      </button>
      {error}
      {editing && (
        <Modal title="내 이름 수정" close={() => setEditing(false)}>
          <NameForm
            initial={me.name}
            editing
            done={() => {
              setEditing(false)
              notify('이름 수정 완료')
            }}
          />
        </Modal>
      )}
      {me.isOwner && selected && <Review request={selected} full={full} close={() => setReviewing('')} />}
    </div>
  )
}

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
          placeholder="성까지 입력해 주세요"
          aria-describedby={hint}
          disabled={waiting}
          onChange={(event) => {
            setName(event.target.value)
            setConfirmed(false)
          }}
        />
      </label>
      <p id={hint} className={name && !valid ? 'small error' : 'small muted'}>
        {editing ? '모든 멤버에게 보이는 이름이에요. ' : ''}
        성과 이름을 띄어쓰기 없이 한글 2~10자로 입력해 주세요.
      </p>
      <label className="check">
        <input
          type="checkbox"
          required
          checked={confirmed}
          disabled={!valid || waiting}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        본인의 정확한 실명임을 확인했어요.
      </label>
      {error}
      <button className="primary full" disabled={!ready}>
        {waiting ? '저장 중…' : editing ? '이름 저장' : initial ? '수정해서 다시 신청' : '실명 등록하기'}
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
            <p>모임장이 가입 신청을 확인하고 있어요. 승인되면 바로 일정과 사진첩을 볼 수 있어요.</p>
            <button className="secondary full" disabled={waiting} onClick={() => setCorrecting(true)}>
              <Pencil size={16} /> 신청 이름 수정
            </button>
          </>
        ) : (
          <>
            <p>모임장이 이름과 Google 이메일을 확인한 뒤 가입을 승인해요. 다른 멤버에게는 이름만 보여요.</p>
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
      notify(accept ? request.name + '님이 멤버가 됐어요.' : '가입 신청을 거절했어요.')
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
            ? '정원 8명이 모두 찼어요.'
            : '동기 본인의 계정인지 확인해 주세요. 승인하면 모임 일정과 불참 사유, 사진을 모두 볼 수 있어요.'}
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
  if (!me)
    return (
      <Gate
        title="멤버"
        desc="Google 계정으로 로그인하고 가입 승인을 받으면 함께하는 동기들을 볼 수 있어요."
      />
    )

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
        {!full && (
          <p className="listing muted small">초대 링크로 가입을 신청하면 모임장이 확인 후 승인해요.</p>
        )}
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
              notify('이름을 수정했어요.')
            }}
          />
        </Modal>
      )}
      {me.isOwner && selected && <Review request={selected} full={full} close={() => setReviewing('')} />}
    </div>
  )
}

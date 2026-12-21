import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { JoinRequest, Member, Meeting, MeetingData, MeetingTopic } from './data'
import { Icon } from './icons'

type Session = {
  me: Member | null
  members: Member[]
  requests: JoinRequest[]
  data: MeetingData | null
  meeting: Meeting
  meetings: Meeting[]
  decisions: Record<string, string>
  topics: MeetingTopic[]
  notify: (text: string) => void
  enter: () => void
  pending: boolean
  ready: boolean
  busy: boolean
}
export const SessionContext = createContext<Session | null>(null)
export function useGroup() {
  const group = useContext(SessionContext)
  if (!group) throw new Error('Missing group')
  return group
}
export function go(path: string) {
  window.location.hash = path
}
export function errorMessage(error: unknown) {
  switch ((error as { code?: string })?.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google 로그인 취소'
    case 'auth/popup-blocked':
      return '로그인 팝업 차단 · 기본 브라우저에서 팝업 허용 후 다시 시도'
    case 'permission-denied':
      return '접근 권한 확인을 위해 다시 로그인 필요'
    case 'auth/network-request-failed':
    case 'unavailable':
      return '인터넷 연결 확인 후 다시 시도'
    default:
      return error instanceof Error && /^[가-힣]/.test(error.message)
        ? error.message
        : '처리 실패 · 잠시 후 다시 시도'
  }
}
export function useAction() {
  const [waiting, setWaiting] = useState(false)
  const [failure, setFailure] = useState('')
  async function run(fn: () => Promise<void>) {
    if (waiting) return
    setWaiting(true)
    setFailure('')
    try {
      await fn()
    } catch (e) {
      setFailure(errorMessage(e))
    } finally {
      setWaiting(false)
    }
  }
  return {
    waiting,
    run,
    error: failure && (
      <p className="error" role="alert">
        {failure}
      </p>
    ),
  }
}
export function Modal({ children, title, close }: { children: ReactNode; title: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="modal-inner">
        <div className="between">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="닫기" onClick={close}>
            <Icon name="close" size={22} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function GoogleButton() {
  const { enter, busy, pending, ready } = useGroup()
  return (
    <button className="google" onClick={enter} disabled={busy || !ready}>
      <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.2 3.31v2.77h3.57c2.09-1.92 3.27-4.74 3.27-8.09z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.2-.66-.32-1.36-.32-2.09s.12-1.43.32-2.09V7.07H2.18A10.87 10.87 0 0 0 1 12c0 1.78.43 3.46 1.18 4.93l3.66-2.84z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
        />
      </svg>
      {!ready ? '확인 중' : busy ? '로그인 중' : pending ? '가입 확인' : 'Google 로그인'}
    </button>
  )
}
export function Avatar({ member }: { member: Member }) {
  return (
    <span aria-hidden="true" className="avatar">
      {member.name.slice(-2)}
    </span>
  )
}
export function Gate({ title, desc }: { title: string; desc: string }) {
  return (
    <section className="panel gate">
      <h2>{title}</h2>
      <p className="muted">{desc}</p>
      <GoogleButton />
    </section>
  )
}
export async function share(notify: (s: string) => void, path = '') {
  const url = location.origin + '/' + path
  const label = path ? '여행 가안 링크' : '모임 링크'
  try {
    if (navigator.share && matchMedia('(pointer:coarse)').matches) {
      await navigator.share({ title: path ? 'Here UR · 여행 가안' : 'Here UR · 부산교대 유아과 13학번', url })
    } else {
      await navigator.clipboard.writeText(url)
      notify(label + ' 복사 완료')
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') window.prompt(label + ' 복사', url)
  }
}

import { useState, useSyncExternalStore } from 'react'
import { Modal } from './ui'

type InstallRequest = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Keep the one-shot browser event even when the user is on a different tab of the app.
const standalone = matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)')
const changes = new EventTarget()
let request: InstallRequest | null = null
let installed = false

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  request = event as InstallRequest
  installed = false
  changes.dispatchEvent(new Event('change'))
})
window.addEventListener('appinstalled', () => {
  installed = true
  request = null
  changes.dispatchEvent(new Event('change'))
})

function subscribe(update: () => void) {
  changes.addEventListener('change', update)
  standalone.addEventListener('change', update)
  return () => {
    changes.removeEventListener('change', update)
    standalone.removeEventListener('change', update)
  }
}

function getState() {
  if (installed || standalone.matches || ('standalone' in navigator && navigator.standalone))
    return 'installed'
  return request ? 'ready' : 'manual'
}

function InstallGuide() {
  const agent = navigator.userAgent
  const apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
  const steps = apple
    ? [
        'Safari에서 Here UR 열기',
        '공유 메뉴에서 ‘홈 화면에 추가’ 선택',
        '‘웹 앱으로 열기’가 보이면 켠 뒤 ‘추가’ 선택',
      ]
    : /Android/i.test(agent)
      ? [
          'Chrome에서 Here UR 열기',
          '더보기 메뉴에서 ‘설치 및 바로가기 만들기’ 또는 ‘홈 화면에 추가’ 선택',
          '‘설치’ 선택',
        ]
      : /Macintosh/.test(agent) && /Safari/.test(agent) && !/Chrome/.test(agent)
        ? ['Safari에서 Here UR 열기', '파일 메뉴에서 ‘Dock에 추가’ 선택', '앱 이름 확인 후 ‘추가’ 선택']
        : [
            'Chrome에서 Here UR 열기',
            '더보기 메뉴에서 ‘전송, 저장 및 공유’ 선택',
            '‘페이지를 앱으로 설치’ 선택 후 설치 확인',
          ]

  return (
    <ol className="install-steps">
      {steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  )
}

export default function InstallButton() {
  const state = useSyncExternalStore(subscribe, getState)
  const [guide, setGuide] = useState(false)
  const [busy, setBusy] = useState(false)
  if (state === 'installed') return null

  async function install() {
    if (busy) return
    if (!request) {
      setGuide(true)
      return
    }
    const current = request
    request = null
    changes.dispatchEvent(new Event('change'))
    setBusy(true)
    setGuide(false)
    try {
      await current.prompt()
      const { outcome } = await current.userChoice
      if (outcome === 'accepted') {
        installed = true
        changes.dispatchEvent(new Event('change'))
      }
    } catch {
      setGuide(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button className="link install" disabled={busy} onClick={install}>
        앱 설치
      </button>
      {guide && (
        <Modal title="Here UR 앱 설치" close={() => setGuide(false)}>
          <div className="stack">
            <InstallGuide />
            <p className="small muted">일정 조율과 사진첩 이용 시 인터넷 연결 필요</p>
            {state === 'ready' && (
              <button className="primary" onClick={install}>
                지금 설치
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}

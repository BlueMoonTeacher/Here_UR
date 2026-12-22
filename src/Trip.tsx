import { useEffect, useState, type ReactNode } from 'react'
import { getPrivateBooking, getTripPlan } from './data'
import { Icon } from './icons'
import type { Member, PrivateBooking, StayBooking, Supply, TripPlan } from './model'
import { shortDate } from './schedule'
import SharedSupplies, { shoppingRows, useSupplies, type Supplies } from './SharedSupplies'
import { errorMessage, Modal, share, useAction, useGroup } from './ui'
import './trip.css'

function External({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className="link" target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

function MapLink({ address }: { address: string }) {
  return (
    <External href={'https://map.naver.com/p/search/' + encodeURIComponent(address)}>네이버 지도</External>
  )
}

function Timeline({ plan }: { plan: TripPlan }) {
  return (
    <section className="panel pad trip-timeline" id="trip-days" tabIndex={-1}>
      <div className="between wrap">
        <h2>전체 일정</h2>
        <span className="muted small">{plan.drive?.seating ?? '승용차 이동 기준'}</span>
      </div>
      {plan.drive?.routes && (
        <dl className="trip-routes" aria-label="멤버별 이동과 합류">
          {plan.drive.routes.map(({ name, detail, status }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {status && <strong>{status}</strong>}
                {detail}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {plan.days.map(({ date, events }, index) => (
        <div key={date} className="trip-day">
          <h3>
            <span>{index + 1}일 차</span>
            <time dateTime={date}>{shortDate(date)}</time>
          </h3>
          <ol>
            {events.map(({ time, label, note }) => (
              <li key={time + label}>
                {/^\d{2}:\d{2}$/.test(time) ? (
                  <time dateTime={date + 'T' + time + '+09:00'}>{time}</time>
                ) : (
                  <b className="trip-when">{time}</b>
                )}
                <span>
                  {label}
                  {note && <small>{note}</small>}
                </span>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {!!plan.drive?.notes.length && (
        <div className="trip-drive">
          <h3>출발 전 확인 사항</h3>
          {plan.drive.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      )}
    </section>
  )
}

function OwnerBooking({ stay }: { stay: TripPlan['stay'] }) {
  const { meeting } = useGroup()
  const { run, waiting, error } = useAction()
  const [detail, setDetail] = useState<PrivateBooking | null>(null)
  const [copied, setCopied] = useState(false)
  async function copyNumber(number: string) {
    try {
      await navigator.clipboard.writeText(number)
      setCopied(true)
    } catch {
      window.prompt('예약번호 복사', number)
    }
  }
  return (
    <>
      <button
        type="button"
        className="secondary full booking-open"
        disabled={waiting}
        onClick={() =>
          run(async () => {
            setCopied(false)
            setDetail(await getPrivateBooking(meeting.id))
          })
        }
      >
        {waiting ? '예약 정보 불러오는 중' : '예약 상세 보기'}
        <Icon name="right" size={16} />
      </button>
      {error}
      {detail && (
        <Modal title="숙소 예약 상세" close={() => setDetail(null)}>
          <h3>{stay.name}</h3>
          <p className="muted small">{stay.room} · 모임장 전용</p>
          <dl className="booking-facts">
            <div>
              <dt>예약번호</dt>
              <dd>{detail.number}</dd>
            </div>
            <div>
              <dt>이용자</dt>
              <dd>{detail.guestName}</dd>
            </div>
            <div>
              <dt>휴대폰 번호</dt>
              <dd>{detail.phone}</dd>
            </div>
            <div>
              <dt>안심 번호</dt>
              <dd>{detail.relayPhone}</dd>
            </div>
            <div>
              <dt>결제 수단</dt>
              <dd>{detail.paymentMethod}</dd>
            </div>
          </dl>
          <button className="primary full" onClick={() => copyNumber(detail.number)} aria-live="polite">
            {copied ? '예약번호 복사 완료' : '예약번호 복사'}
          </button>
        </Modal>
      )}
    </>
  )
}

function BookingSummary({ booking, capacity }: { booking: StayBooking; capacity: number }) {
  const { cancelBefore } = booking
  return (
    <dl className="booking-facts">
      <div>
        <dt>객실 인원</dt>
        <dd>
          기준 {booking.baseGuests}명 · 최대 {capacity}명
        </dd>
      </div>
      <div>
        <dt>방문 방식</dt>
        <dd>{booking.visit}</dd>
      </div>
      <div>
        <dt>숙박 결제액</dt>
        <dd>
          <strong>{booking.paid.toLocaleString('ko-KR')}원</strong>
        </dd>
      </div>
      <div>
        <dt>무료 취소 기한</dt>
        <dd>
          <time dateTime={cancelBefore}>
            {shortDate(cancelBefore.slice(0, 10))} {cancelBefore.slice(11, 16)} 전
          </time>
        </dd>
      </div>
    </dl>
  )
}

function Lodging({ stay }: { stay: TripPlan['stay'] }) {
  const { notify, me } = useGroup()
  const { booking } = stay
  const [noPhoto, setNoPhoto] = useState(false)
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(stay.address)
      notify('숙소 주소 복사 완료')
    } catch {
      window.prompt('숙소 주소 복사', stay.address)
    }
  }
  return (
    <section className="panel trip-stay" id="trip-stay" aria-label="숙소 정보" tabIndex={-1}>
      {!noPhoto && (
        <a className="trip-photo" target="_blank" rel="noreferrer" href={stay.photo}>
          <img
            src={stay.photo}
            alt={stay.room + ' 바비큐장 사진 크게 보기'}
            referrerPolicy="no-referrer"
            onError={() => setNoPhoto(true)}
          />
        </a>
      )}
      <div className="pad">
        <div className="between wrap">
          <p className="accent small">{stay.room}</p>
          {booking && <span className="tag">예약 완료</span>}
        </div>
        <h2>{stay.name}</h2>
        <p>{stay.address}</p>
        <div className="trip-links">
          <MapLink address={stay.address} />
          <button className="link" onClick={copyAddress}>
            주소 복사
          </button>
        </div>
        <div className="trip-times">
          <span>
            체크인
            {booking && <time dateTime={booking.arrival}>{shortDate(booking.arrival)}</time>}
            <b>{stay.checkIn}</b>
          </span>
          <span>
            체크아웃
            {booking && <time dateTime={booking.departure}>{shortDate(booking.departure)}</time>}
            <b>{stay.checkOut}</b>
          </span>
        </div>
        {booking ? (
          <>
            <BookingSummary booking={booking} capacity={stay.capacity} />
            {me?.isOwner && <OwnerBooking stay={stay} />}
          </>
        ) : (
          <p className="trip-limit">
            <strong>최대 {stay.capacity}명</strong> · 추가 방문객 입실 불가
          </p>
        )}
        <ul>
          {booking && <li>추가 방문객 입실 불가</li>}
          {stay.features.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
        <details className="trip-more">
          <summary>찾아가는 길과 바비큐 이용 안내</summary>
          <ul>
            {stay.notes.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </details>
        <div className="trip-links">
          <External href={stay.source}>숙소 안내</External>
          <External href={stay.detail}>객실 상세</External>
          <External href={stay.photo}>바비큐장 사진</External>
        </div>
      </div>
    </section>
  )
}

function Store({ store }: { store: TripPlan['stores'][number] }) {
  return (
    <div className="trip-store">
      <h3>{store.name}</h3>
      <p>{store.address}</p>
      <p className="muted">{store.note}</p>
      <div className="trip-links">
        <MapLink address={store.address} />
        {store.phone && (
          <a className="link" href={'tel:' + store.phone}>
            {store.phone}
          </a>
        )}
        {store.source && <External href={store.source}>이용 안내</External>}
      </div>
    </div>
  )
}

function SupplyList({
  title,
  rows,
  ready = true,
}: {
  title: string
  rows: (Supply & { provided?: string[] })[]
  ready?: boolean
}) {
  const { notify } = useGroup()
  async function copy() {
    const lines = [title, ...rows.filter((row) => row.items).map((row) => row.name + ' · ' + row.items)].join(
      '\n',
    )
    try {
      await navigator.clipboard.writeText(lines)
      notify(title + ' 목록 복사 완료')
    } catch {
      window.prompt('목록 복사', lines)
    }
  }
  return (
    <div className="trip-supplies">
      <div className="between">
        <h3>{title}</h3>
        <button className="link" aria-label={title + ' 목록 복사'} onClick={copy} disabled={!ready}>
          목록 복사
        </button>
      </div>
      <dl>
        {rows.map(({ name, items, provided }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              {items}
              {!!provided?.length && (
                <span className="trip-provided">집에서 준비 · {provided.join(', ')}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

function Shopping({ plan, supplies }: { plan: TripPlan; supplies: Supplies }) {
  const [main, ...alternatives] = plan.stores
  const rows = shoppingRows(plan.shopping, supplies)
  const teams = [...new Set(rows.map((item) => item.team))]
  return (
    <section className="panel pad" id="trip-shopping" tabIndex={-1}>
      <h2>장보기 동선</h2>
      <p className="trip-route">{plan.route}</p>
      <p className="accent small">추천 경유지</p>
      <Store store={main} />
      {alternatives.length > 0 && (
        <details className="trip-more">
          <summary>숙소 인근·이동 경로 내 대안 {alternatives.length}곳</summary>
          {alternatives.map((store) => (
            <Store key={store.address} store={store} />
          ))}
        </details>
      )}
      <div className="listing">
        <div className="between wrap">
          <h2>장보기 예비 목록</h2>
          <span className="muted small">{plan.shoppingBasis ?? plan.stay.capacity + '인 기준'}</span>
        </div>
        {supplies ? (
          <p className="muted small">
            {supplies.ready
              ? '집에서 준비하는 품목은 구매 목록에서 자동 제외'
              : '담당자 확인 전 전체 예비 목록'}
          </p>
        ) : (
          plan.fromHome && <p className="muted small">집에서 가져온 품목은 빼고 구매</p>
        )}
        {teams.map((team) => (
          <SupplyList
            key={team ?? 'all'}
            title={team ?? '구매 품목'}
            rows={rows.filter((item) => item.team === team)}
            ready={supplies?.ready}
          />
        ))}
      </div>
    </section>
  )
}

function Packing({ plan, uid }: { plan: TripPlan; uid: string }) {
  // Keep only the positions of checked items, never the itinerary or packing list.
  const { notify, meeting } = useGroup()
  const key = 'here-ur:packing:' + uid + ':' + meeting.id
  const [checked, setChecked] = useState(() => {
    let saved = ''
    try {
      saved = localStorage.getItem(key) || ''
    } catch {
      // Browsers blocking local storage can still use the checklist for this visit.
    }
    return plan.packing.map((_, i) => saved[i] === '1')
  })
  const count = checked.filter(Boolean).length
  function toggle(index: number) {
    const next = checked.map((value, i) => (i === index ? !value : value))
    setChecked(next)
    try {
      localStorage.setItem(key, next.map(Number).join(''))
    } catch {
      notify('기기 저장 불가 · 현재 화면에서만 체크 유지')
    }
  }
  return (
    <section
      className="panel pad trip-packing"
      id={plan.supplyItems ? 'trip-personal' : 'trip-packing'}
      tabIndex={-1}
    >
      {!plan.supplyItems && plan.fromHome && (
        <>
          <h2>집에서 챙길 것</h2>
          <p className="muted small">출발 전 담당자 확인 · {plan.stay.capacity}인분만 소분</p>
          <SupplyList title="조미료와 공용 준비물" rows={plan.fromHome} />
        </>
      )}
      <div className={!plan.supplyItems && plan.fromHome ? 'between listing' : 'between'}>
        <h2>개인 준비물</h2>
        <span className="accent" aria-live="polite">
          {count} / {plan.packing.length}
        </span>
      </div>
      <p className="muted small">체크한 항목은 이 기기에만 저장</p>
      <div className="trip-items">
        {plan.packing.map((item, index) => (
          <label key={item} className="check">
            <input type="checkbox" checked={checked[index]} onChange={() => toggle(index)} />
            <span>{item}</span>
          </label>
        ))}
      </div>
      {!plan.supplyItems && plan.shared && (
        <>
          <h3>함께 챙길 것</h3>
          <p>{plan.shared}</p>
        </>
      )}
      <h3>숙소 제공</h3>
      <p>{plan.supplied}</p>
    </section>
  )
}

const shortcuts = [
  ['days', '전체 일정'],
  ['stay', '숙소'],
  ['shopping', '장보기'],
  ['packing', '준비물'],
]
function jump(id: string) {
  const panel = document.getElementById('trip-' + id)
  panel?.focus({ preventScroll: true })
  panel?.scrollIntoView({ block: 'start' })
}

export default function Trip({ member }: { member: Member }) {
  const { meeting, data, notify } = useGroup()
  const [plan, setPlan] = useState<TripPlan | null>()
  const supplies = useSupplies(meeting.id, plan)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    getTripPlan(meeting.id).then(
      (value) => {
        if (active) setPlan(value)
      },
      (reason) => {
        if (active) setError(errorMessage(reason))
      },
    )
    return () => {
      active = false
    }
  }, [meeting.id, retry])

  return (
    <div className="trip-plan">
      <div className="between trip-top">
        <a className="link" href={'#schedule/view/' + meeting.id}>
          <Icon name="left" size={17} />
          모임 일정
        </a>
        {plan && (
          <button className="link" onClick={() => share(notify, '#schedule/trip/' + meeting.id)}>
            <Icon name="share" size={18} />
            가안 공유
          </button>
        )}
      </div>
      {error ? (
        <div className="panel pad stack">
          <p role="alert">{error}</p>
          <button
            className="secondary"
            onClick={() => {
              setError('')
              setRetry((n) => n + 1)
            }}
          >
            다시 시도
          </button>
        </div>
      ) : !plan ? (
        <p role="status">{plan === null ? '등록된 여행 가안 없음' : '여행 가안 불러오는 중'}</p>
      ) : (
        <>
          <div className="page-title trip-heading">
            <h1>{plan.destination} 여행 가안</h1>
            <p>
              <strong>
                {plan.start.slice(0, 4)}년 {shortDate(plan.start).split(' (')[0]} 일정으로 예정
              </strong>{' '}
              · 1박 2일
            </p>
            {data?.confirmed && data.confirmed !== plan.start && (
              <p className="error">
                모임 확정일은 {shortDate(data.confirmed)}로 변경 · 여행 가안은 변경 전 기준
              </p>
            )}
          </div>
          <div className="trip-shortcuts" role="group" aria-label="가안 바로가기">
            {shortcuts.map(([id, label]) => (
              <button key={id} onClick={() => jump(id)}>
                {label}
              </button>
            ))}
          </div>
          <div className="trip-grid">
            <Timeline plan={plan} />
            <Lodging stay={plan.stay} />
            <Shopping plan={plan} supplies={supplies} />
            {supplies && (
              <SharedSupplies supplies={supplies} member={member} personal={() => jump('personal')} />
            )}
            <Packing plan={plan} uid={member.uid} />
          </div>
        </>
      )}
    </div>
  )
}

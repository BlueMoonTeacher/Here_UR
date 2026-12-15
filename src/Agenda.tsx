import { useState } from 'react'
import {
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Coins,
  HeartHandshake,
  Luggage,
  PencilLine,
  Users,
  Wallet,
  Baby,
  HandCoins,
} from 'lucide-react'
import { saveDecision } from './data'
import { go, useAction, useGroup } from './ui'

const topics = [
  {
    id: 'travel',
    icon: Luggage,
    title: '모임비와 여행비',
    description:
      '식사와 장소 대여, 숙박, 교통, 공동 체험비 중 어디까지 계비로 낼까요? 여행 1회 예산과 1인당 한도, 불참자와 동반 가족의 비용 기준을 정해요.',
  },
  {
    id: 'wedding',
    icon: HeartHandshake,
    title: '결혼 축하금',
    description:
      '본인 결혼 때 계비로 축하금을 줄까요? 지원 금액과 개인 축의금 병행 여부, 모임 시작 전에 결혼한 친구의 소급 지원 여부도 정해요.',
  },
  {
    id: 'baby',
    icon: Baby,
    title: '자녀 출산 축하금',
    description:
      '출산 때 현금과 선물 중 무엇으로 축하할까요? 첫째만 지원할지, 자녀마다 얼마씩 지원할지, 이미 태어난 자녀도 포함할지 정해요.',
  },
  {
    id: 'manager',
    icon: Wallet,
    title: '총무와 계좌 관리',
    description:
      '총무와 임기, 계비를 모을 계좌를 정해요. 이체할 때 쓸 이름, 잔액과 영수증을 공유하는 주기, 총무 교체 때의 인계 방법도 정해요.',
  },
  {
    id: 'votes',
    icon: Users,
    title: '일정 확정과 의결 기준',
    description:
      '다음 방학 모임의 응답 기한, 최소 참석 인원과 동률일 때의 기준을 정해요. 계칙 변경이나 큰 지출은 몇 명의 동의가 필요할까요?',
  },
  {
    id: 'changes',
    icon: HandCoins,
    title: '미납과 탈퇴, 잔액 정산',
    description:
      '납부가 늦어질 때의 유예 기간과 장기 미납 시 처리 방법을 정해요. 탈퇴하거나 계를 마무리할 때 남은 돈을 어떻게 나눌지도 정해요.',
  },
]
export function AgendaPreview() {
  const { decisions } = useGroup()
  return (
    <section className="panel pad preview">
      <div className="between">
        <h2>1월 모임 안건</h2>
        <a href="#rules/agenda" className="link">
          전체 보기 <ChevronRight size={16} />
        </a>
      </div>
      {topics.slice(0, 3).map(({ id, title, icon: Icon }) => (
        <a className="topic-link between" key={id} href={'#rules/' + id}>
          <span className="row">
            <span className={'topic-icon ' + id}>
              <Icon size={20} />
            </span>
            {title}
          </span>
          {decisions[id] ? <Check className="accent" size={20} /> : <ChevronRight size={18} />}
        </a>
      ))}
    </section>
  )
}
export function Dues({ more = false }: { more?: boolean }) {
  return (
    <section className="panel pad dues">
      <div className="between">
        <h2 className="row">
          <Wallet size={21} />
          계비 안내
        </h2>
        {!more && (
          <a className="link" href="#rules">
            계칙 보기 <ChevronRight size={16} />
          </a>
        )}
      </div>
      <div className="dues-count">
        월 <strong>20,000</strong>원 <span> / 1인</span>
      </div>
      <p className="row">
        <CalendarClock size={17} />
        2027년 3월부터 매월 20일 입금
      </p>
      {more && (
        <div className="rule-more">
          <p>
            첫 납부일은 <b>2027년 3월 20일</b>이에요. 여덟 명이 모두 내면 한 달에 16만 원, 2027년 3월부터
            12월까지 총 160만 원이 모여요.
          </p>
          <p>입금 계좌와 총무는 1월 모임에서 정해요.</p>
        </div>
      )}
    </section>
  )
}

function Topic({ topic, open }: { topic: (typeof topics)[number]; open: boolean }) {
  const { me, decisions, notify } = useGroup()
  const { id, title, description, icon: Icon } = topic
  const saved = decisions[id] || ''
  const [draft, setDraft] = useState<string | null>(null)
  const { run, waiting, error } = useAction()
  return (
    <div className="topic">
      <button
        aria-expanded={open}
        aria-controls={'agenda-' + id}
        className="between"
        onClick={() => go(open ? 'rules/agenda' : 'rules/' + id)}
      >
        <span className="row">
          <span className={'topic-icon ' + id}>
            <Icon size={20} />
          </span>
          {title}
        </span>
        <span className="row">
          {saved && <span className="tag">결정</span>}
          <ChevronDown size={18} />
        </span>
      </button>
      {open && (
        <div id={'agenda-' + id} className="topic-content stack">
          <p>{description}</p>
          {saved && (
            <p className="decision">
              <b>결정한 내용</b>
              <br />
              {saved}
            </p>
          )}
          {me?.isOwner &&
            (draft === null ? (
              <button className="link" onClick={() => setDraft(saved)}>
                <PencilLine size={16} />
                {saved ? '기록 수정' : '결정 내용 기록'}
              </button>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  void run(async () => {
                    if (!draft.trim() && !confirm('이 안건의 기록을 삭제할까요?')) return
                    await saveDecision(id, draft)
                    setDraft(null)
                    notify('안건을 업데이트했어요.')
                  })
                }}
              >
                <label>
                  결정한 내용
                  <textarea
                    rows={4}
                    maxLength={500}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                </label>
                {error}
                <div className="row">
                  <button type="button" className="secondary" onClick={() => setDraft(null)}>
                    취소
                  </button>
                  <button className="primary" disabled={waiting || draft.trim() === saved}>
                    {!draft.trim() && saved ? '기록 삭제' : '저장하기'}
                  </button>
                </div>
              </form>
            ))}
        </div>
      )}
    </div>
  )
}

export default function Agenda({ topic }: { topic?: string }) {
  const agenda = !!topic
  return (
    <div className="narrow">
      <h1 className="page-title">계칙과 안건</h1>
      <div className="tabs">
        <a href="#rules" aria-current={!agenda ? 'page' : undefined}>
          <BookOpen size={18} />
          우리 계칙
        </a>
        <a href="#rules/agenda" aria-current={agenda ? 'page' : undefined}>
          <Coins size={18} />
          1월 모임 안건
        </a>
      </div>
      {agenda ? (
        <section className="panel pad">
          <h2>첫 모임에서 정할 것들</h2>
          <p className="muted intro">
            2027년 1월, 여덟 명이 함께 정해요. 모임장이 기록한 결과는 멤버에게만 보여요.
          </p>
          {topics.map((t) => (
            <Topic key={t.id} topic={t} open={topic === t.id} />
          ))}
        </section>
      ) : (
        <div className="stack">
          <Dues more />
          <section className="panel pad">
            <div className="row">
              <h2>모임 운영 원칙</h2>
              <span className="tag">초안</span>
            </div>
            <dl>
              <dt>멤버와 모임</dt>
              <dd>
                부산교대 유아과 13학번 동기 8명이 여름방학과 겨울방학마다 만나요. 일정과 사진은 멤버끼리만
                공유해요.
              </dd>
              <dt>날짜 정하기</dt>
              <dd>
                각자 어려운 날과 간단한 이유를 적어요. 모든 날이 가능해도 꼭 응답해요. 응답한 친구 중 가장
                많이 참석할 수 있는 날을 우선해요.
              </dd>
              <dt>계비 관리</dt>
              <dd>
                모임 참석 여부와 관계없이 매달 계비를 내요. 총무는 모임 계좌를 따로 관리하고, 지출 후 영수증과
                잔액을 모두에게 공유해요.
              </dd>
              <dt>지출 가능 항목 제안</dt>
              <dd>
                함께 먹는 식사, 장소 대여, 단체 여행의 숙박·교통·체험비를 우선해요. 개인 쇼핑, 개인 교통비와
                동반 가족 비용은 각자 부담해요.
              </dd>
              <dt>별도 협의가 필요한 지출</dt>
              <dd>
                결혼과 자녀 출산 축하금은 지원 여부와 한도를 의논한 뒤 집행해요. 정해지지 않은 항목은 먼저
                동의를 구해요.
              </dd>
            </dl>
            <a className="link" href="#rules/agenda">
              1월에 논의할 안건 보기 <ChevronRight size={17} />
            </a>
          </section>
        </div>
      )}
    </div>
  )
}

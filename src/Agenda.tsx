import { useState } from 'react'
import {
  BookOpen,
  Plus,
  MessageSquareText,
  Trash2,
  type LucideIcon,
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
import { saveDecision, addTopic, deleteTopic, updateTopic, type MeetingTopic } from './data'
import { Modal, go, useAction, useGroup } from './ui'

type TopicItem = { id: string; title: string; description: string; icon: LucideIcon; proposal?: MeetingTopic }
const builtIn: TopicItem[] = [
  {
    id: 'travel',
    icon: Luggage,
    title: '모임비와 여행비',
    description:
      '공동 식비·대관료·숙박비·교통비·체험비 중 계비로 낼 항목 선정. 여행 1회 예산과 1인당 한도, 불참자와 동반 가족의 비용 분담 기준 결정.',
  },
  {
    id: 'wedding',
    icon: HeartHandshake,
    title: '결혼 축하금',
    description:
      '본인 결혼 시 축하금 지원 여부와 금액 결정. 개인 축의금과의 중복 여부, 계모임 시작 전 결혼한 멤버에 대한 소급 적용 검토.',
  },
  {
    id: 'baby',
    icon: Baby,
    title: '자녀 출산 축하금',
    description:
      '현금 또는 선물 지원 여부 결정. 첫째만 지원할지, 자녀마다 지원할지 논의. 기존 자녀에 대한 소급 적용과 자녀별 지원 한도 검토.',
  },
  {
    id: 'manager',
    icon: Wallet,
    title: '총무와 계좌 관리',
    description:
      '총무 선출과 임기, 계비 입금 계좌 및 입금자명 결정. 잔액·영수증 공유 주기와 총무 교체 시 인계 방법 합의.',
  },
  {
    id: 'votes',
    icon: Users,
    title: '일정 확정과 의결 기준',
    description:
      '방학별 응답 기한, 최소 참석 인원, 참석 인원 동률 시 날짜 선정 기준 결정. 계칙 변경과 큰 지출에 필요한 동의 인원 합의.',
  },
  {
    id: 'changes',
    icon: HandCoins,
    title: '미납과 탈퇴, 잔액 정산',
    description:
      '납부 유예 기간과 장기 미납 시 조치 결정. 탈퇴 또는 계모임 종료 시 남은 계비의 정산 기준 합의.',
  },
]

function useTopics(): TopicItem[] {
  const { topics, me } = useGroup()
  if (!me) return builtIn
  return [...topics]
    .reverse()
    .map((proposal): TopicItem => ({
      id: proposal.id,
      title: proposal.title,
      description: proposal.description,
      proposal,
      icon: MessageSquareText,
    }))
    .concat(builtIn)
}

function TopicForm({ proposal, close }: { proposal?: MeetingTopic; close: () => void }) {
  const { notify } = useGroup()
  const { run, waiting, error } = useAction()
  const [title, setTitle] = useState(proposal?.title ?? '')
  const [description, setDescription] = useState(proposal?.description ?? '')
  return (
    <Modal title={proposal ? '안건 수정' : '안건 등록'} close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title.trim()) return
          void run(async () => {
            const id = proposal ? proposal.id : await addTopic(title, description)
            if (proposal) await updateTopic(id, title, description)
            close()
            notify(proposal ? '안건 수정 완료' : '안건 등록 완료')
            go('rules/' + id)
          })
        }}
      >
        <label>
          안건 제목
          <input
            type="text"
            required
            maxLength={60}
            placeholder="예시: 여름방학 여행지 선정"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          논의 내용 <span className="muted">(선택)</span>
          <textarea
            rows={4}
            maxLength={300}
            placeholder="함께 정할 내용이나 제안 사항"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <p className="muted small">모임 멤버에게만 공개 · 결정 전까지 작성자 수정 및 삭제 가능</p>
        {error}
        <button className="primary full" disabled={waiting || !title.trim()}>
          {waiting ? '저장 중' : proposal ? '수정 저장' : '등록'}
        </button>
      </form>
    </Modal>
  )
}
function NewTopic() {
  const [show, setShow] = useState(false)
  const { me, enter, ready, busy } = useGroup()
  return (
    <>
      <button
        className="primary compact"
        disabled={!ready || busy}
        onClick={() => (me ? setShow(true) : enter())}
      >
        <Plus size={17} />
        안건 등록
      </button>
      {show && me && <TopicForm close={() => setShow(false)} />}
    </>
  )
}
export function AgendaPreview() {
  const { decisions, me } = useGroup()
  const topics = useTopics()
  return (
    <section className="panel pad preview">
      <div className="between">
        <div className="row">
          <h2>1월 모임 안건</h2>
          {me && <NewTopic />}
        </div>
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
            첫 납부일 <b>2027년 3월 20일</b>
            <br />
            8명 전원 납부 기준 월 16만 원 · 2027년 3~12월 총 160만 원
          </p>
          <p>입금 계좌와 총무는 1월 모임에서 결정 예정</p>
        </div>
      )}
    </section>
  )
}

function Topic({ topic, open }: { topic: TopicItem; open: boolean }) {
  const { me, members, decisions, notify } = useGroup()
  const { id, title, description, icon: Icon, proposal } = topic
  const [editing, setEditing] = useState(false)
  const author = proposal && members.find((m) => m.uid === proposal.uid)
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
          {proposal && <span className="muted small">제안자 · {author?.name ?? '멤버'}</span>}
          {description && <p className="topic-description">{description}</p>}
          {proposal && proposal.uid === me?.uid && !saved && (
            <>
              <div className="row">
                <button className="link" onClick={() => setEditing(true)}>
                  <PencilLine size={16} />
                  안건 수정
                </button>
                <button
                  className="link danger"
                  disabled={waiting}
                  onClick={() => {
                    if (confirm('안건 삭제 확인\n' + title))
                      void run(async () => {
                        await deleteTopic(id)
                        go('rules/agenda')
                        notify('안건 삭제 완료')
                      })
                  }}
                >
                  <Trash2 size={16} />
                  안건 삭제
                </button>
              </div>
              {editing && <TopicForm proposal={proposal} close={() => setEditing(false)} />}
            </>
          )}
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
                    if (!draft.trim() && !confirm('결정 기록 삭제 확인')) return
                    await saveDecision(id, draft)
                    setDraft(null)
                    notify('결정 기록 변경 완료')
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
                <div className="row">
                  <button type="button" className="secondary" onClick={() => setDraft(null)}>
                    취소
                  </button>
                  <button className="primary" disabled={waiting || draft.trim() === saved}>
                    {!draft.trim() && saved ? '기록 삭제' : '저장'}
                  </button>
                </div>
              </form>
            ))}
          {error}
        </div>
      )}
    </div>
  )
}

export default function Agenda({ topic }: { topic?: string }) {
  const agenda = !!topic
  const topics = useTopics()
  const { me } = useGroup()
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
          <div className="between">
            <h2>2027년 1월 안건</h2>
            <NewTopic />
          </div>
          <p className="muted intro">
            {me ? '안건 제안은 누구나 · 결정 기록은 모임장' : '가입 승인 후 안건 등록 및 열람 가능'}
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
                부산교대 유아과 13학번 동기 8명. 여름방학과 겨울방학에 정기 모임 개최. 일정과 사진은
                멤버끼리만 공유.
              </dd>
              <dt>모임일 선정</dt>
              <dd>
                각자 불참 날짜 또는 기간과 사유 등록. 모든 날짜에 참석 가능한 경우에도 응답 필수. 응답자 중
                가장 많은 인원이 참석 가능한 날짜 우선.
              </dd>
              <dt>계비 관리</dt>
              <dd>
                모임 참석 여부와 관계없이 매달 계비 납부. 총무가 전용 계좌를 관리하고 지출 후 영수증과 잔액
                공유.
              </dd>
              <dt>지출 가능 항목 제안</dt>
              <dd>
                공동 식비, 대관료, 단체 여행의 숙박·교통·체험비 우선 지원. 개인 쇼핑, 개별 이동, 동반 가족
                비용은 각자 부담.
              </dd>
              <dt>별도 협의가 필요한 지출</dt>
              <dd>결혼·출산 축하금은 지원 여부와 한도 결정 후 집행. 계칙에 없는 지출은 사전 동의 필요.</dd>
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

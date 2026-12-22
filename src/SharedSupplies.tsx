import { useEffect, useState } from 'react'
import { setSupplyClaim, watchSupplyClaims } from './data'
import { Icon } from './icons'
import type { HomeSupply, Member, TripPlan } from './model'
import { errorMessage, useGroup } from './ui'

type Item = HomeSupply & { id: string; uid?: string; name: string }

export function useSupplies(meetingId: string, plan?: TripPlan | null) {
  const { members } = useGroup()
  const [claims, setClaims] = useState<Map<string, string> | null>(null)
  const [failure, setFailure] = useState('')
  const [retry, setRetry] = useState(0)
  const catalog = plan?.supplyItems
  useEffect(() => {
    if (!catalog) return
    return watchSupplyClaims(meetingId, setClaims, (error) => {
      setClaims(null)
      setFailure(errorMessage(error))
    })
  }, [meetingId, catalog, retry])

  if (!catalog) return null
  const items: Item[] = Object.entries(catalog)
    .map(([id, item]) => {
      const uid = claims?.get(id)
      const name = uid ? (members.find((member) => member.uid === uid)?.name ?? '담당자 확인 중') : '미정'
      return { ...item, id, uid, name }
    })
    .sort((a, b) => a.order - b.order)
  return {
    items,
    ready: !!claims,
    failure,
    reconnect: () => {
      setFailure('')
      setRetry((n) => n + 1)
    },
  }
}

export type Supplies = ReturnType<typeof useSupplies>

// Match complete shopping entries only. Chopped garlic and whole garlic, for example, are distinct.
export function shoppingRows(rows: TripPlan['shopping'], supplies: Supplies) {
  const claimed = new Map(supplies?.items.filter((s) => s.uid && s.replaces).map((s) => [s.replaces, s.name]))
  return rows.map((row) => {
    const parts = row.items.split(', ')
    const buy = parts.filter((p) => !claimed.has(p))
    const provided = parts.filter((p) => claimed.has(p)).map((p) => p + ' (' + claimed.get(p) + ')')
    return { ...row, items: buy.join(', '), provided }
  })
}

const modes = ['품목별', '미정', '담당자별'] as const

export default function SharedSupplies({
  supplies,
  member,
  personal,
}: {
  supplies: NonNullable<Supplies>
  member: Member
  personal: () => void
}) {
  const { notify, meeting, members } = useGroup()
  const [mode, setMode] = useState<(typeof modes)[number]>('품목별')
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const { items, ready, failure, reconnect } = supplies
  const open = items.filter((item) => !item.uid)
  const groups =
    mode === '담당자별'
      ? [member, ...members.filter((m) => m.uid !== member.uid)]
          .map((m) => ({
            heading: m.name + (m.uid === member.uid ? ' (나)' : ''),
            rows: items.filter((i) => i.uid === m.uid),
          }))
          .filter((g) => g.rows.length)
      : [...new Set(items.map((i) => i.group))]
          .map((group) => ({
            heading: group,
            rows: (mode === '미정' ? open : items).filter((i) => i.group === group),
          }))
          .filter((g) => g.rows.length)

  async function toggle(item: Item) {
    if (!ready || busy.has(item.id) || (item.uid && item.uid !== member.uid)) return
    setBusy((prev) => new Set(prev).add(item.id))
    try {
      await setSupplyClaim(meeting.id, item.id, !item.uid)
    } catch (error) {
      notify(errorMessage(error))
    } finally {
      setBusy((prev) => {
        const next = new Set(prev)
        next.delete(item.id)
        return next
      })
    }
  }
  async function copy() {
    const text = ['집에서 챙길 것', ...items.map((i) => i.label + ' · ' + i.name)].join('\n')
    try {
      await navigator.clipboard.writeText(text)
      notify('공용 준비물과 담당자 복사 완료')
    } catch {
      window.prompt('공용 준비물 복사', text)
    }
  }

  return (
    <section className="panel pad trip-shared" id="trip-packing" tabIndex={-1}>
      <div className="between wrap">
        <h2>집에서 챙길 것</h2>
        <button className="link" onClick={personal}>
          개인 준비물 <Icon name="down" size={15} />
        </button>
      </div>
      <p className="muted small">가져올 품목에 체크 · 본인만 해제 가능</p>
      {failure ? (
        <div className="between listing wrap">
          <p role="alert" className="error">
            {failure}
          </p>
          <button className="link" onClick={reconnect}>
            다시 시도
          </button>
        </div>
      ) : !ready ? (
        <p role="status" className="listing muted">
          담당자 확인 중
        </p>
      ) : (
        <>
          <div className="between claim-summary">
            <span aria-live="polite">
              전체 {items.length}개 중 <b>{items.length - open.length}개 담당 지정</b>
            </span>
            <button className="link" aria-label="공용 준비물 목록 복사" onClick={copy}>
              목록 복사
            </button>
          </div>
          <div className="claim-modes" role="group" aria-label="공용 준비물 보기">
            {modes.map((view) => (
              <button key={view} onClick={() => setMode(view)} aria-pressed={mode === view}>
                {view}
                {view === '미정' && ' ' + open.length}
              </button>
            ))}
          </div>
          {!groups.length && (
            <p className="muted claim-empty">
              {mode === '미정' ? '모든 품목의 담당 지정 완료' : '아직 담당자가 지정된 품목 없음'}
            </p>
          )}
          {groups.map(({ heading, rows }) => (
            <div className="claim-group" key={rows[0].uid && mode === '담당자별' ? rows[0].uid : heading}>
              <h3>{heading}</h3>
              {rows.map((item) => {
                const mine = item.uid === member.uid
                const disabled = busy.has(item.id) || (!!item.uid && !mine)
                return (
                  <label className="claim-row" data-supply={item.id} key={item.id}>
                    <input
                      type="checkbox"
                      checked={!!item.uid}
                      disabled={disabled}
                      onChange={() => toggle(item)}
                    />
                    <span>{item.label}</span>
                    <span className={mine ? 'accent' : 'muted'}>
                      {busy.has(item.id)
                        ? '저장 중'
                        : mode === '담당자별'
                          ? item.group
                          : item.name + (mine ? ' (나)' : '')}
                    </span>
                  </label>
                )
              })}
            </div>
          ))}
        </>
      )}
    </section>
  )
}

import type { Response } from './model'

export const days = ['일', '월', '화', '수', '목', '금', '토']
export const firstMonth = '2027-01'
export const two = (n: number) => String(n).padStart(2, '0')
export const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
export const startMonth = () => (today().slice(0, 7) > firstMonth ? today().slice(0, 7) : firstMonth)
export const weekday = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay()
export const monthText = (month: string) => month.slice(0, 4) + '년 ' + Number(month.slice(5)) + '월'
export const shortDate = (date: string) =>
  Number(date.slice(5, 7)) + '월 ' + Number(date.slice(-2)) + '일 (' + days[weekday(date)] + ')'
export const dateText = (date: string) => date.slice(0, 4) + '년 ' + shortDate(date)
export const shiftMonth = (month: string, by: number) => {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}
export function monthDates(month: string) {
  const [y, m] = month.split('-').map(Number)
  return Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => month + '-' + two(i + 1))
}

export type Period = { dates: string[]; reason: string }

export function periodDays(start: string, end: string) {
  const [from, through] = [start, end].sort()
  const dates = monthDates(from.slice(0, 7))
  if (!dates.includes(from) || !dates.includes(through))
    throw new Error('같은 달의 시작일과 종료일 선택 필요')
  return dates.filter((d) => d >= from && d <= through)
}

// Preserve the existing per-day format in Firestore. Group only adjacent
// dates with identical reasons, never separately entered days while typing.
export function periodsFor(blocked: Response['blocked'], group = true) {
  const rows: Period[] = []
  for (const date of Object.keys(blocked).sort()) {
    const last = rows.at(-1)
    const previous = last?.dates.at(-1)
    if (
      group &&
      last &&
      previous &&
      previous.slice(0, 7) === date.slice(0, 7) &&
      Number(previous.slice(-2)) + 1 === Number(date.slice(-2)) &&
      last.reason === blocked[date]
    ) {
      last.dates.push(date)
    } else rows.push({ dates: [date], reason: blocked[date] })
  }
  return rows
}

export function dayReasons(rows: Period[]): Response['blocked'] {
  return Object.fromEntries(rows.flatMap((row) => row.dates.map((d) => [d, row.reason])))
}

// Only submitted responses count. An explicit empty map is a positive response.
export function rankDates(month: string, responses: Response[], from = today()) {
  const dates = monthDates(month).map((date) => ({
    date,
    count: responses.filter((r) => !Object.hasOwn(r.blocked, date)).length,
  }))
  const best = Math.max(0, ...dates.filter((d) => d.date >= from).map((d) => d.count))
  const recommended = dates.filter((d) => best > 0 && d.date >= from && d.count === best).map((d) => d.date)
  return { dates, best, recommended }
}

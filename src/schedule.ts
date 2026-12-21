import type { Meeting, MeetingDraft, Response } from './model'

export const days = ['일', '월', '화', '수', '목', '금', '토']
// Keep the original January document ID so existing replies stay attached.
export const firstMeeting: Meeting = {
  id: '2027-01',
  title: '27년 제 1회 정기 모임',
  start: '2027-01-01',
  end: '2027-01-31',
}
export const two = (n: number) => String(n).padStart(2, '0')
export const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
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

// Dates are Korean calendar days. Use UTC midnight only for day-to-day arithmetic.
const oneDay = 86_400_000

// The stored confirmation is the check-in day. Checkout can fall outside
// the voting period, including on the first day of the next month or year.
export function checkoutDate(checkIn: string) {
  return new Date(Date.parse(checkIn) + oneDay).toISOString().slice(0, 10)
}

function validDay(date: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(date) || date < firstMeeting.start) return false
  const time = Date.parse(date)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date
}

export function validateMeeting({ title, start, end }: MeetingDraft): void {
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 60) {
    throw new Error('모임 이름 1~60자 입력 필요')
  }
  if (!validDay(start) || !validDay(end)) {
    throw new Error('2027년 1월 1일부터 2099년 12월 31일 사이의 날짜 선택 필요')
  }
  if (start > end) throw new Error('종료일은 시작일과 같거나 이후 날짜로 선택')
}

export function inMeeting(meeting: MeetingDraft, date: string): boolean {
  return validDay(date) && meeting.start <= date && date <= meeting.end
}

export function meetingMonths(meeting: MeetingDraft): string[] {
  validateMeeting(meeting)
  const months: string[] = []
  const last = meeting.end.slice(0, 7)
  for (let month = meeting.start.slice(0, 7); month <= last; month = shiftMonth(month, 1)) {
    months.push(month)
  }
  return months
}

export type Period = { dates: string[]; reason: string }

function checkDay(date: string, meeting?: MeetingDraft) {
  if (meeting && !inMeeting(meeting, date)) throw new Error('모임 기간 안에서만 날짜 선택 가능')
  if (!meeting && !validDay(date)) throw new Error('올바른 불참 날짜 선택 필요')
}

export function periodDays(start: string, end: string, meeting?: MeetingDraft) {
  checkDay(start, meeting)
  checkDay(end, meeting)
  // The editor accepts either click order, unlike the meeting creation form.
  const [from, through] = [start, end].sort().map((date) => Date.parse(date))
  return Array.from({ length: (through - from) / oneDay + 1 }, (_, i) =>
    new Date(from + i * oneDay).toISOString().slice(0, 10),
  )
}

// Preserve the existing per-day format in Firestore. Group only adjacent
// dates with identical reasons, never separately entered days while typing.
export function periodsFor(blocked: Response['blocked'], group = true, meeting?: MeetingDraft) {
  const rows: Period[] = []
  for (const date of Object.keys(blocked).sort()) {
    checkDay(date, meeting)
    const last = rows.at(-1)
    const previous = last?.dates.at(-1)
    if (
      group &&
      last &&
      previous &&
      Date.parse(date) - Date.parse(previous) === oneDay &&
      last.reason === blocked[date]
    ) {
      last.dates.push(date)
    } else rows.push({ dates: [date], reason: blocked[date] })
  }
  return rows
}

export function dayReasons(rows: Period[], meeting?: MeetingDraft): Response['blocked'] {
  const blocked: Response['blocked'] = {}
  for (const { dates, reason } of rows) {
    for (const date of dates) {
      checkDay(date, meeting)
      if (Object.hasOwn(blocked, date)) throw new Error('중복된 불참 날짜 확인 필요')
      blocked[date] = reason
    }
  }
  return blocked
}

// Stretch the scale to the best available day, even when no date suits everyone.
export function heatStep(count: number, best: number) {
  return best > 0 ? Math.round((count / best) * 8) : 0
}

// Only submitted responses count. An explicit empty map is a positive response.
export function rankDates(meeting: MeetingDraft, responses: Response[], from = today()) {
  validateMeeting(meeting)
  const dates = periodDays(meeting.start, meeting.end).map((date) => ({
    date,
    count: responses.filter((r) => !Object.hasOwn(r.blocked, date)).length,
  }))
  const best = dates.reduce((max, d) => (d.date >= from ? Math.max(max, d.count) : max), 0)
  const recommended = dates.filter((d) => best > 0 && d.date >= from && d.count === best).map((d) => d.date)
  return { dates, best, recommended }
}

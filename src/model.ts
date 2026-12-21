export interface Member {
  uid: string
  name: string
  slot: number
  isOwner: boolean
}

export interface JoinRequest {
  uid: string
  name: string
  email: string
}

export interface Access {
  member: Member | null
  request: JoinRequest | null
}

export interface Meeting {
  id: string
  title: string
  start: string
  end: string
}

export type MeetingDraft = Omit<Meeting, 'id'>

export interface Response {
  uid: string
  /** Only blocked dates appear. An empty record means the whole meeting period is free. */
  blocked: Record<string, string>
}

export interface MeetingData {
  responses: Response[]
  confirmed: string | null
}

export interface TripPlan {
  destination: string
  start: string
  days: { date: string; events: { time: string; label: string }[] }[]
  stay: {
    name: string
    room: string
    address: string
    capacity: number
    checkIn: string
    checkOut: string
    features: string[]
    notes: string[]
    photo: string
    source: string
    detail: string
  }
  route: string
  stores: { name: string; address: string; note: string; phone?: string; source?: string }[]
  shopping: { name: string; items: string }[]
  packing: string[]
  shared?: string
  supplied: string
}

export interface MeetingTopic {
  id: string
  uid: string
  title: string
  description: string
  createdAt: number
}

export function validName(name: string) {
  return /^[가-힣]{2,10}$/.test(name.trim().normalize('NFC'))
}

export function checkDate(month: string, date: string) {
  const parsed = new Date(date + 'T00:00:00Z')
  if (
    !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ||
    !date.startsWith(month + '-') ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new Error('해당 월의 날짜 선택 필요')
  }
}

/** Store day numbers only. Rules validate all keys and each reason within one write. */
export function packDays(month: string, blocked: Response['blocked']) {
  const days: Record<string, string> = {}
  for (const [date, reason] of Object.entries(blocked)) {
    checkDate(month, date)
    const text = reason.trim()
    if (!text || text.length > 100) {
      throw new Error('날짜별 불참 사유 1~100자 입력 필요')
    }
    days[date.slice(-2)] = text
  }
  return days
}

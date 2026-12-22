import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore'
import { auth, db } from './firebase'
import {
  packDays,
  validName,
  type Access,
  type JoinRequest,
  type Meeting,
  type MeetingDraft,
  type MeetingTopic,
  type Member,
  type MeetingData,
  type Response,
  type PrivateBooking,
  type TripPlan,
} from './model'
import { firstMeeting, inMeeting, meetingMonths, validateMeeting } from './schedule'

export type { Access, JoinRequest, Meeting, MeetingDraft, MeetingTopic, Member, MeetingData, Response }
export { validName }

type OnError = (error: Error) => void

export async function login() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await signInWithPopup(auth, provider)
}

export function logout() {
  return signOut(auth)
}

export function watchAuth(cb: (user: User | null) => void) {
  return onAuthStateChanged(auth, cb)
}

function currentUser() {
  const user = auth.currentUser
  if (!user?.email || !user.emailVerified) {
    throw new Error('인증된 Google 계정으로 재로그인 필요')
  }
  return user
}

function asMember(uid: string, data: DocumentData): Member {
  return { uid, name: data.name, slot: data.slot, isOwner: data.slot === 1 }
}

function asRequest(uid: string, data: DocumentData): JoinRequest {
  return { uid, name: data.name, email: data.email }
}

export function watchAccess(uid: string, cb: (access: Access) => void, error: OnError) {
  let member: Member | null | undefined
  let request: JoinRequest | null | undefined
  const emit = () => {
    if (member !== undefined && request !== undefined) cb({ member, request })
  }
  // Never unlock the app from a local write or a previous session's cache.
  const options = { includeMetadataChanges: true }
  const offMember = onSnapshot(
    doc(db, 'members', uid),
    options,
    (snap) => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return
      member = snap.exists() ? asMember(uid, snap.data()) : null
      emit()
    },
    error,
  )
  const offRequest = onSnapshot(
    doc(db, 'requests', uid),
    options,
    (snap) => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return
      request = snap.exists() ? asRequest(uid, snap.data()) : null
      emit()
    },
    error,
  )
  return () => {
    offMember()
    offRequest()
  }
}

function checkedName(name: string) {
  if (!validName(name)) throw new Error('성을 포함한 한글 실명 2~10자 입력 필요')
  return name.trim().normalize('NFC')
}

export async function submitName(input: string) {
  const { uid, email } = currentUser()
  const name = checkedName(input)
  const firstSlot = doc(db, 'slots', '1')
  // Only the configured Google account may query the reserved slot. The owner
  // email itself is never read by the app and is not included in the bundle.
  let slot
  try {
    slot = await getDocFromServer(firstSlot)
  } catch (err) {
    if ((err as { code?: string }).code !== 'permission-denied') throw err
    return setDoc(doc(db, 'requests', uid), { name, email })
  }
  if (slot.exists()) throw new Error('이미 등록된 모임장 계정')
  const batch = writeBatch(db)
  batch.set(firstSlot, { uid })
  batch.set(doc(db, 'members', uid), { name, slot: 1 })
  await batch.commit()
}

export async function rename(name: string) {
  await updateDoc(doc(db, 'members', currentUser().uid), { name: checkedName(name) })
}

export function watchMembers(cb: (members: Member[]) => void, error: OnError) {
  return onSnapshot(
    collection(db, 'members'),
    (snapshot) => {
      cb(snapshot.docs.map((d) => asMember(d.id, d.data())).sort((a, b) => a.slot - b.slot))
    },
    error,
  )
}

export function watchRequests(cb: (requests: JoinRequest[]) => void, error: OnError) {
  return onSnapshot(
    collection(db, 'requests'),
    (snapshot) => {
      cb(snapshot.docs.map((d) => asRequest(d.id, d.data())))
    },
    error,
  )
}

export async function approve(request: JoinRequest) {
  const pending = doc(db, 'requests', request.uid)
  const slots = Array.from({ length: 7 }, (_, i) => doc(db, 'slots', String(i + 2)))
  await runTransaction(db, async (tx) => {
    const [latest, ...taken] = await Promise.all([pending, ...slots].map((ref) => tx.get(ref)))
    if (latest?.get('name') !== request.name || latest.get('email') !== request.email) {
      throw new Error('가입 신청 내용 변경으로 재확인 필요')
    }
    const free = taken.find((s) => !s.exists())
    if (!free) throw new Error('모임 정원 8명 마감')
    tx.set(free.ref, { uid: request.uid })
    tx.set(doc(db, 'members', request.uid), { name: request.name, slot: Number(free.id) })
    tx.delete(pending)
  })
}

export async function deny(uid: string) {
  await deleteDoc(doc(db, 'requests', uid))
}

export function watchMeetings(cb: (meetings: Meeting[]) => void, error: OnError) {
  return onSnapshot(
    query(collection(db, 'meetings'), orderBy('createdAt', 'desc')),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
      const meetings = snapshot.docs.map((item) => {
        const { title, start, end } = item.data()
        return { id: item.id, title, start, end }
      })
      cb([...meetings, firstMeeting])
    },
    error,
  )
}

export async function createMeeting(draft: MeetingDraft): Promise<string> {
  validateMeeting(draft)
  const ref = await addDoc(collection(db, 'meetings'), {
    title: draft.title.trim(),
    start: draft.start,
    end: draft.end,
    confirmed: null,
    createdAt: serverTimestamp(),
  })
  return ref.id
}

export async function getTripPlan(id: string) {
  if (id !== firstMeeting.id) return null
  const snap = await getDocFromServer(doc(db, 'tripPlans', id))
  return snap.exists() ? (snap.data() as TripPlan) : null
}

export async function getPrivateBooking(id: string) {
  const snap = await getDocFromServer(doc(db, 'tripPlans', id, 'private', 'booking'))
  if (!snap.exists()) throw new Error('등록된 예약 상세 정보 없음')
  return snap.data() as PrivateBooking
}

export function watchSupplyClaims(
  meetingId: string,
  next: (claims: Map<string, string> | null) => void,
  error: OnError,
) {
  return onSnapshot(
    collection(db, 'tripPlans', meetingId, 'claims'),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.hasPendingWrites) return
      // An empty offline cache does not mean every item is unclaimed.
      next(snapshot.metadata.fromCache ? null : new Map(snapshot.docs.map((d) => [d.id, d.get('uid')])))
    },
    error,
  )
}

export async function setSupplyClaim(meetingId: string, itemId: string, take: boolean) {
  const { uid } = currentUser()
  const ref = doc(db, 'tripPlans', meetingId, 'claims', itemId)
  await runTransaction(db, async (tx) => {
    const current = await tx.get(ref)
    if (take) {
      if (current.exists()) {
        if (current.get('uid') === uid) return
        throw new Error('다른 멤버가 먼저 맡은 품목')
      }
      tx.set(ref, { uid })
    } else if (current.exists()) {
      if (current.get('uid') !== uid) throw new Error('본인이 맡은 품목만 해제 가능')
      tx.delete(ref)
    }
  })
}

// Keep the January 2027 responses and confirmation in their original documents.
function meetingRef(meeting: Meeting) {
  if (meeting.id === firstMeeting.id) return doc(db, 'months', firstMeeting.id)
  return doc(db, 'meetings', meeting.id)
}

export function watchMeeting(meeting: Meeting, cb: (data: MeetingData) => void, error: OnError) {
  const ref = meetingRef(meeting)
  const legacy = meeting.id === firstMeeting.id
  const months = new Set(meetingMonths(meeting))
  let responses: Response[] | undefined
  let confirmed: string | null | undefined
  const emit = () => {
    if (responses && confirmed !== undefined) cb({ responses, confirmed })
  }
  const offResponses = onSnapshot(
    collection(ref, 'responses'),
    { includeMetadataChanges: true },
    (snapshot) => {
      // A partial local cache must never initialize an editor as "no reply".
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
      const replies = new Map<string, Map<string, Record<string, string>>>()
      for (const item of snapshot.docs) {
        const uid = legacy ? item.id : item.get('uid')
        const month = legacy ? firstMeeting.id : item.get('month')
        if (!months.has(month) || (!legacy && item.id !== `${uid}_${month}`)) continue
        const byMonth = replies.get(uid) ?? new Map()
        byMonth.set(month, item.get('days'))
        replies.set(uid, byMonth)
      }
      responses = []
      for (const [uid, byMonth] of replies) {
        // An empty map means "available". A missing month is an incomplete reply.
        if (byMonth.size !== months.size) continue
        const blocked: Response['blocked'] = {}
        for (const [month, days] of byMonth) {
          for (const [day, reason] of Object.entries(days)) {
            const date = `${month}-${day}`
            if (inMeeting(meeting, date)) blocked[date] = reason
          }
        }
        responses.push({ uid, blocked })
      }
      emit()
    },
    error,
  )
  const offDate = onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
      const date = snapshot.get('confirmed')
      confirmed = date && inMeeting(meeting, date) ? date : null
      emit()
    },
    error,
  )
  return () => {
    offResponses()
    offDate()
  }
}

export async function saveResponse(meeting: Meeting, blocked: Response['blocked']) {
  const { uid } = currentUser()
  const ref = meetingRef(meeting)
  const legacy = meeting.id === firstMeeting.id
  const byMonth = new Map<string, Response['blocked']>(meetingMonths(meeting).map((month) => [month, {}]))
  for (const [date, reason] of Object.entries(blocked)) {
    const entries = byMonth.get(date.slice(0, 7))
    if (!entries || !inMeeting(meeting, date)) throw new Error('조율 기간 안의 날짜만 선택 가능')
    entries[date] = reason
  }
  const batch = writeBatch(db)
  for (const [month, entries] of byMonth) {
    const days = packDays(month, entries)
    const response = doc(ref, 'responses', legacy ? uid : `${uid}_${month}`)
    batch.set(response, legacy ? { days } : { uid, month, days })
  }
  await batch.commit()
}

export async function confirmDate(meeting: Meeting, date: string | null) {
  if (date !== null && !inMeeting(meeting, date)) throw new Error('조율 기간 안의 날짜만 확정 가능')
  const ref = meetingRef(meeting)
  if (meeting.id === firstMeeting.id) await setDoc(ref, { confirmed: date })
  else await updateDoc(ref, { confirmed: date })
}

export function watchTopics(next: (topics: MeetingTopic[]) => void, error: OnError) {
  return onSnapshot(
    query(collection(db, 'topics'), orderBy('createdAt', 'asc')),
    (snapshot) => {
      next(
        snapshot.docs.map((item) => {
          const { uid, title, description, createdAt } = item.data({ serverTimestamps: 'estimate' })
          return { id: item.id, uid, title, description, createdAt: createdAt.toMillis() }
        }),
      )
    },
    error,
  )
}

function topicFields(title: string, description: string) {
  title = title.trim()
  description = description.trim()
  if (!title || title.length > 60) throw new Error('안건 제목 1~60자 입력 필요')
  if (description.length > 300) throw new Error('안건 설명은 최대 300자')
  return { title, description }
}

export async function addTopic(title: string, description = ''): Promise<string> {
  const ref = await addDoc(collection(db, 'topics'), {
    uid: currentUser().uid,
    ...topicFields(title, description),
    createdAt: serverTimestamp(),
  })
  return ref.id
}

export async function updateTopic(id: string, title: string, description = '') {
  await updateDoc(doc(db, 'topics', id), topicFields(title, description))
}

export async function deleteTopic(id: string) {
  await deleteDoc(doc(db, 'topics', id))
}

export function watchDecisions(cb: (decisions: Record<string, string>) => void, error: OnError) {
  return onSnapshot(
    collection(db, 'decisions'),
    (snapshot) => {
      cb(Object.fromEntries(snapshot.docs.map((d) => [d.id, d.get('text')])))
    },
    error,
  )
}

export async function saveDecision(id: string, text: string) {
  const ref = doc(db, 'decisions', id)
  if (text.trim().length > 500) throw new Error('의결 내용은 최대 500자')
  if (text.trim()) await setDoc(ref, { text: text.trim() })
  else await deleteDoc(ref)
}

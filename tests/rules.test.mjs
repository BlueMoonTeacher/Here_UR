import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { deleteObject, getMetadata, ref, uploadBytes } from 'firebase/storage'

let env, admin, member, guest
const album = 'albums/abcdefghijklmnopqrst'
const photo = album + '/photos/0123456789ABCDEFGHIJ'
const email = (uid) => uid + '@example.com'
const account = (uid, overrides = {}) =>
  env.authenticatedContext(uid, {
    email: email(uid),
    email_verified: true,
    firebase: { sign_in_provider: 'google.com' },
    ...overrides,
  })

// Run under emulators:exec only. Use a demo project and synthetic accounts.
before(async () => {
  setLogLevel('silent')
  env = await initializeTestEnvironment({
    projectId: 'demo-here-ur',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
    storage: { rules: readFileSync('storage.rules', 'utf8') },
  })
  admin = account('leader')
  member = account('friend')
  guest = account('guest')
})

after(async () => {
  await env?.cleanup()
})

function admit(db, uid, slot, name, removeRequest = true) {
  const batch = writeBatch(db)
  batch.set(doc(db, 'members', uid), { name, slot })
  batch.set(doc(db, 'slots', String(slot)), { uid })
  if (removeRequest) batch.delete(doc(db, 'requests', uid))
  return batch.commit()
}

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), 'config/private'), { ownerEmail: email('leader') })
  })
})

async function setUpGroup() {
  await assertSucceeds(admit(admin.firestore(), 'leader', 1, '김모임', false))
  await assertSucceeds(
    setDoc(doc(member.firestore(), 'requests/friend'), {
      name: '박친구',
      email: email('friend'),
    }),
  )
  await assertSucceeds(admit(admin.firestore(), 'friend', 2, '박친구'))
}

test('only the configured Google account can register the owner, and the config stays private', async () => {
  const db = admin.firestore()
  await assertFails(getDoc(doc(db, 'config/private')))
  await assertFails(getDoc(doc(guest.firestore(), 'slots/1')))
  await assertSucceeds(getDoc(doc(db, 'slots/1')))
  await assertFails(setDoc(doc(db, 'members/leader'), { name: '김모임', slot: 1 }))
  await assertFails(setDoc(doc(db, 'slots/1'), { uid: 'leader' }))
  await assertFails(admit(guest.firestore(), 'guest', 1, '김모임', false))
  await assertFails(
    admit(account('leader', { email_verified: false }).firestore(), 'leader', 1, '김모임', false),
  )
  await assertFails(
    admit(
      account('leader', { firebase: { sign_in_provider: 'password' } }).firestore(),
      'leader',
      1,
      '김모임',
      false,
    ),
  )
  await assertSucceeds(admit(db, 'leader', 1, '김모임', false))
})

test('private applications require a real name and verified email, and admission consumes the matching request', async () => {
  await setUpGroup()
  const db = guest.firestore()
  const owner = admin.firestore()
  const pending = doc(db, 'requests/guest')
  const application = { name: '이친구', email: email('guest') }
  await assertSucceeds(getDoc(doc(db, 'members/guest')))
  await assertSucceeds(getDoc(pending))
  for (const invalid of [{ name: '이' }, { name: '이123' }, { email: email('leader') }, { isOwner: true }]) {
    await assertFails(setDoc(pending, { ...application, ...invalid }))
  }
  await assertSucceeds(setDoc(pending, application))
  await assertFails(getDoc(doc(member.firestore(), 'requests/guest')))
  await assertFails(getDocs(collection(db, 'requests')))
  await assertSucceeds(getDocs(collection(owner, 'requests')))
  await assertFails(admit(db, 'guest', 3, application.name))
  await assertFails(admit(owner, 'guest', 3, '다른이름'))
  await assertFails(admit(owner, 'guest', 3, application.name, false))
  await assertFails(admit(owner, 'guest', 2, application.name))
  await assertSucceeds(admit(owner, 'guest', 3, application.name))
  assert.equal((await getDoc(pending)).exists(), false)
  await assertFails(setDoc(pending, application))
  await assertFails(updateDoc(doc(db, 'members/guest'), { slot: 1 }))
  await assertFails(updateDoc(doc(db, 'members/guest'), { name: 'x'.repeat(80000) }))
  await assertFails(updateDoc(doc(db, 'members/friend'), { name: '누군가' }))
  await assertSucceeds(updateDoc(doc(db, 'members/guest'), { name: '이친구님' }))
  const members = await assertSucceeds(getDocs(collection(db, 'members')))
  for (const d of members.docs) assert.deepEqual(Object.keys(d.data()).sort(), ['name', 'slot'])
})

test('only eight slots are available even for the admin', async () => {
  await setUpGroup()
  const owner = admin.firestore()
  for (let n = 3; n <= 9; n++) {
    const uid = 'visitor' + n
    await setDoc(doc(account(uid).firestore(), 'requests', uid), { name: '김방문', email: email(uid) })
    const commit = admit(owner, uid, n, '김방문')
    if (n === 9) await assertFails(commit)
    else await assertSucceeds(commit)
  }
  assert.equal((await getDocs(collection(owner, 'members'))).size, 8)
  await assertSucceeds(deleteDoc(doc(owner, 'requests/visitor9')))
})

test('unauthenticated and pending accounts cannot query shared data', async () => {
  await setUpGroup()
  await setDoc(doc(guest.firestore(), 'requests/guest'), { name: '김대기', email: email('guest') })
  for (const ctx of [env.unauthenticatedContext(), guest]) {
    const db = ctx.firestore()
    await assertFails(getDoc(doc(db, 'members/friend')))
    await assertFails(getDoc(doc(db, 'months/2027-01')))
    for (const path of ['members', 'requests', 'albums', 'months/2027-01/responses', 'decisions', 'topics']) {
      await assertFails(getDocs(collection(db, path)))
    }
    await assertFails(setDoc(doc(db, 'months/2027-01/responses/guest'), { days: {} }))
    await assertFails(
      setDoc(doc(collection(db, 'topics')), {
        uid: 'guest',
        title: '제안',
        description: '',
        createdAt: serverTimestamp(),
      }),
    )
  }
})

test('only approved members can get the January trip plan, with no listing or client writes', async () => {
  await setUpGroup()
  const path = 'tripPlans/2027-01'
  const plan = { events: [{ time: '12:00', title: '집결' }] }
  const readers = [admin.firestore(), member.firestore()]
  for (const db of readers) await assertFails(setDoc(doc(db, path), plan))
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), plan)
  })
  await setDoc(doc(guest.firestore(), 'requests/guest'), { name: '김대기', email: email('guest') })
  for (const context of [
    env.unauthenticatedContext(),
    guest,
    account('friend', { email_verified: false }),
    account('friend', { firebase: { sign_in_provider: 'password' } }),
  ]) {
    const db = context.firestore()
    await assertFails(getDoc(doc(db, path)))
    await assertFails(getDocs(collection(db, 'tripPlans')))
  }
  for (const db of readers) {
    const ref = doc(db, path)
    assert.deepEqual((await assertSucceeds(getDoc(ref))).data(), plan)
    await assertFails(getDocs(collection(db, 'tripPlans')))
    await assertFails(getDoc(doc(db, 'tripPlans/2027-08')))
    await assertFails(getDoc(doc(ref, 'notes/private')))
    await assertFails(updateDoc(ref, { events: [] }))
    await assertFails(deleteDoc(ref))
  }
})

test('only the configured, admitted owner can get the private January booking', async () => {
  await setUpGroup()
  const plan = 'tripPlans/2027-01'
  const path = plan + '/private/booking'
  const booking = {
    number: 'test-only',
    guestName: '테스트',
    phone: 'test-phone',
    relayPhone: 'test-relay',
    paymentMethod: 'test-payment',
  }
  const owner = admin.firestore()
  const friend = member.firestore()
  for (const db of [owner, friend]) await assertFails(setDoc(doc(db, path), booking))
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), booking)
  })
  await assertFails(getDoc(doc(owner, path))) // No orphaned bookings.
  const summary = { stay: { booking: { amount: 12345 } } }
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), plan), summary)
    await setDoc(doc(context.firestore(), 'tripPlans/2027-08'), summary)
  })
  await setDoc(doc(guest.firestore(), 'requests/guest'), { name: '김대기', email: email('guest') })
  assert.deepEqual((await assertSucceeds(getDoc(doc(friend, plan)))).data(), summary)
  assert.deepEqual((await assertSucceeds(getDoc(doc(owner, path)))).data(), booking)
  for (const context of [
    env.unauthenticatedContext(),
    guest,
    member,
    account('leader', { email: email('other') }),
    account('friend', { email: email('leader') }),
    account('leader', { email_verified: false }),
    account('leader', { firebase: { sign_in_provider: 'password' } }),
  ]) {
    await assertFails(getDoc(doc(context.firestore(), path)))
  }
  for (const db of [owner, friend]) {
    await assertFails(getDocs(collection(db, plan + '/private')))
    await assertFails(getDoc(doc(db, plan + '/private/other')))
    await assertFails(getDoc(doc(db, 'tripPlans/2027-08/private/booking')))
    await assertFails(updateDoc(doc(db, path), { number: 'modified' }))
    await assertFails(deleteDoc(doc(db, path)))
  }
})

const trip = 'tripPlans/2027-01'
const claims = trip + '/claims'

async function seedSupplies(ids, path = trip) {
  const supplyItems = Object.fromEntries(
    ids.map((id, order) => [id, { group: 'test', label: '품목 ' + order, order }]),
  )
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), { supplyItems })
  })
}

test('supply claims require membership, the correct trip and a live parent', async () => {
  await setUpGroup()
  const db = member.firestore()
  const salt = doc(db, claims, 'salt')
  await assertFails(getDoc(salt))
  await assertFails(getDocs(collection(db, claims)))
  await assertFails(setDoc(salt, { uid: 'friend' }))
  const otherTrip = 'tripPlans/2027-08'
  await seedSupplies(['salt'], otherTrip)
  await assertFails(getDoc(doc(db, otherTrip, 'claims/salt')))
  await assertFails(getDocs(collection(db, otherTrip, 'claims')))
  await assertFails(setDoc(doc(db, otherTrip, 'claims/salt'), { uid: 'friend' }))
  await seedSupplies(['salt', 'pepper'])
  await assertSucceeds(setDoc(salt, { uid: 'friend' }))
  await setDoc(doc(guest.firestore(), 'requests/guest'), { name: '김대기', email: email('guest') })
  for (const [context, uid] of [
    [env.unauthenticatedContext(), 'guest'],
    [guest, 'guest'],
    [account('friend', { email_verified: false }), 'friend'],
    [account('friend', { firebase: { sign_in_provider: 'password' } }), 'friend'],
  ]) {
    const blocked = context.firestore()
    await assertFails(getDoc(doc(blocked, claims, 'salt')))
    await assertFails(getDocs(collection(blocked, claims)))
    await assertFails(setDoc(doc(blocked, claims, 'pepper'), { uid }))
    await assertFails(deleteDoc(doc(blocked, claims, 'salt')))
  }
  await env.withSecurityRulesDisabled((context) => deleteDoc(doc(context.firestore(), trip)))
  await assertFails(getDoc(salt))
  await assertFails(getDocs(collection(db, claims)))
  await assertFails(deleteDoc(salt))
})

test('members may claim only their own UID for a listed, well-formed supply ID', async () => {
  await setUpGroup()
  const db = member.firestore()
  const badIds = ['Salt', '소금', 'bad_id', '-salt', 'salt-', 'two--words', 'a'.repeat(41)]
  const goodIds = ['salt', 'box-2', 'a'.repeat(40)]
  await seedSupplies([...goodIds, ...badIds])
  for (const id of [...badIds, 'missing']) {
    await assertFails(setDoc(doc(db, claims, id), { uid: 'friend' }))
  }
  for (const data of [{}, { uid: 1 }, { uid: 'leader' }, { uid: 'friend', extra: true }]) {
    await assertFails(setDoc(doc(db, claims, 'salt'), data))
  }
  for (const id of goodIds) await assertSucceeds(setDoc(doc(db, claims, id), { uid: 'friend' }))
  const owner = admin.firestore()
  assert.equal((await assertSucceeds(getDocs(collection(owner, claims)))).size, goodIds.length)
  await assertFails(deleteDoc(doc(owner, claims, 'salt')))
  await assertFails(updateDoc(doc(db, claims, 'salt'), { uid: 'leader' }))
  await assertFails(setDoc(doc(db, claims, 'salt'), { uid: 'friend' }))
  await assertSucceeds(deleteDoc(doc(db, claims, 'salt')))
  await assertSucceeds(setDoc(doc(owner, claims, 'salt'), { uid: 'leader' }))
  await assertFails(deleteDoc(doc(db, claims, 'salt')))
})

test('concurrent claims have one winner and become available again on release', async () => {
  await setUpGroup()
  await seedSupplies(['salt'])
  const entries = [
    { ref: doc(admin.firestore(), claims, 'salt'), uid: 'leader' },
    { ref: doc(member.firestore(), claims, 'salt'), uid: 'friend' },
  ]
  const attempts = await Promise.allSettled(entries.map(({ ref, uid }) => setDoc(ref, { uid })))
  assert.equal(attempts.filter((a) => a.status === 'fulfilled').length, 1)
  const win = attempts.findIndex((a) => a.status === 'fulfilled')
  const winner = entries[win]
  const other = entries[1 - win]
  assert.equal(attempts[1 - win].reason.code, 'permission-denied')
  for (const { ref } of entries) {
    assert.deepEqual((await assertSucceeds(getDoc(ref))).data(), { uid: winner.uid })
  }
  await assertSucceeds(deleteDoc(winner.ref))
  await assertSucceeds(setDoc(other.ref, { uid: other.uid }))
})

test('only January 2027 remains writable through the original month paths', async () => {
  await setUpGroup()
  const db = member.firestore()
  const response = (month) => doc(db, 'months', month, 'responses/friend')
  const january = response('2027-01')
  const days = Object.fromEntries(
    Array.from({ length: 31 }, (_, i) => [String(i + 1).padStart(2, '0'), '가족 여행']),
  )
  await assertSucceeds(setDoc(january, { days }))
  await assertSucceeds(setDoc(january, { days: {} }))
  await assertSucceeds(getDocs(collection(admin.firestore(), 'months/2027-01/responses')))
  await assertFails(setDoc(doc(admin.firestore(), 'months/2027-01/responses/friend'), { days }))
  for (const invalid of [
    { '00': '여행' },
    { 31: 123 },
    { '01': ' ' },
    { 29: 'x'.repeat(101) },
    { 3: '외출' },
  ]) {
    await assertFails(setDoc(january, { days: invalid }))
  }
  await assertFails(setDoc(january, { days, private: true }))
  await assertFails(setDoc(response('2027-02'), { days: {} }))
  await assertFails(setDoc(response('2028-02'), { days: { 29: '여행' } }))
  await assertFails(setDoc(doc(admin.firestore(), 'months/2027-02'), { confirmed: '2027-02-01' }))
})

function meeting(start, end) {
  return { title: '겨울 모임', start, end, confirmed: null, createdAt: serverTimestamp() }
}

test('only the owner can create a meeting and confirm a date in its immutable period', async () => {
  await setUpGroup()
  const owner = admin.firestore()
  const db = member.firestore()
  const ref = doc(collection(owner, 'meetings'))
  const other = doc(db, ref.path)
  const draft = meeting('2027-12-30', '2028-03-02')
  await assertFails(setDoc(other, draft))
  await assertFails(setDoc(doc(owner, 'meetings/short'), draft))
  for (const changes of [
    { title: '' },
    { title: ' 공백 ' },
    { title: '가'.repeat(61) },
    { start: '2026-12-31' },
    { start: '2027-02-29' },
    { start: '2028-03-03' },
    { end: '2028-02-30' },
    { end: '2100-01-01' },
    { confirmed: '2028-01-01' },
    { createdAt: new Date(0) },
    { extra: true },
  ]) {
    await assertFails(setDoc(ref, { ...draft, ...changes }))
  }
  await assertSucceeds(setDoc(ref, draft))
  await assertSucceeds(getDoc(other))
  await assertSucceeds(getDocs(query(collection(db, 'meetings'), orderBy('createdAt', 'desc'))))
  await assertFails(updateDoc(other, { confirmed: draft.start }))
  for (const changes of [
    { title: '임의 변경' },
    { start: '2027-12-29' },
    { end: '2028-03-03' },
    { createdAt: new Date(0) },
    { confirmed: '2027-12-29' },
    { confirmed: '2028-02-30' },
    { confirmed: '2028-03-03' },
  ]) {
    await assertFails(updateDoc(ref, changes))
  }
  for (const confirmed of [draft.start, '2028-02-29', draft.end, null]) {
    await assertSucceeds(updateDoc(ref, { confirmed }))
  }
  await assertFails(deleteDoc(ref))
})

test('meeting responses enforce calendar boundaries, including leap days and year rollover', async () => {
  await setUpGroup()
  const db = member.firestore()
  const ref = doc(collection(admin.firestore(), 'meetings'))
  await setDoc(ref, meeting('2027-12-30', '2028-03-02'))
  const responses = collection(db, ref.path, 'responses')
  const save = (month, days) => setDoc(doc(responses, 'friend_' + month), { uid: 'friend', month, days })
  await assertSucceeds(save('2027-12', { 30: '여행', 31: '행사' }))
  await assertFails(save('2027-12', { 29: '기간 이전' }))
  await assertFails(save('2027-11', {}))
  await assertFails(save('2027-13', {}))
  const days = Object.fromEntries(
    Array.from({ length: 31 }, (_, i) => [String(i + 1).padStart(2, '0'), '일정']),
  )
  await assertSucceeds(save('2028-01', days))
  await assertSucceeds(save('2028-02', { 29: '윤일' }))
  await assertFails(save('2028-02', { 30: '잘못된 날짜' }))
  await assertSucceeds(save('2028-03', { '01': '출근', '02': '개학' }))
  await assertFails(save('2028-03', { '03': '기간 이후' }))
  await assertFails(save('2028-04', {}))
  await assertSucceeds(save('2028-03', {}))
  const list = await assertSucceeds(getDocs(query(responses, where('month', '==', '2028-03'))))
  assert.equal(list.size, 1)
  assert.deepEqual(list.docs[0].data().days, {})
})

test('cross-month responses save atomically and reject the entire batch on a single invalid day', async () => {
  await setUpGroup()
  const ref = doc(collection(admin.firestore(), 'meetings'))
  await setDoc(ref, meeting('2027-07-28', '2027-08-03'))
  const db = member.firestore()
  const responses = collection(db, ref.path, 'responses')
  const save = (day) => {
    const batch = writeBatch(db)
    batch.set(doc(responses, 'friend_2027-07'), { uid: 'friend', month: '2027-07', days: {} })
    batch.set(doc(responses, 'friend_2027-08'), {
      uid: 'friend',
      month: '2027-08',
      days: { [day]: '학교 행사' },
    })
    return batch.commit()
  }
  await assertFails(save('04'))
  assert.equal((await getDocs(responses)).size, 0)
  await assertSucceeds(save('03'))
  assert.equal((await getDocs(responses)).size, 2)
})

test('a one-day meeting accepts only the matching day and the authenticated member’s own identity', async () => {
  await setUpGroup()
  const ref = doc(collection(admin.firestore(), 'meetings'))
  await setDoc(ref, meeting('2027-08-09', '2027-08-09'))
  const path = ref.path + '/responses/friend_2027-08'
  const db = member.firestore()
  const response = doc(db, path)
  const own = { uid: 'friend', month: '2027-08', days: { '09': '여행' } }
  await assertSucceeds(setDoc(response, own))
  await assertSucceeds(getDocs(collection(admin.firestore(), ref.path, 'responses')))
  await assertFails(setDoc(doc(admin.firestore(), path), own))
  await assertFails(setDoc(doc(db, ref.path, 'responses/leader_2027-08'), own))
  for (const patch of [
    { days: { '08': '전날' } },
    { days: { 10: '다음 날' } },
    { days: { '09': ' ' } },
    { days: { '09': '가'.repeat(101) } },
    { days: { '09': 1 } },
    { uid: 'leader' },
    { month: '2027-09' },
    { extra: true },
  ]) {
    await assertFails(updateDoc(response, patch))
  }
  await assertSucceeds(updateDoc(response, { days: {} }))
  await assertFails(deleteDoc(response))
  const missing = doc(collection(db, 'meetings'))
  await assertFails(setDoc(doc(missing, 'responses/friend_2027-08'), own))
  await assertFails(getDocs(collection(missing, 'responses')))
  for (const context of [env.unauthenticatedContext(), guest]) {
    const outsider = context.firestore()
    await assertFails(getDocs(collection(outsider, 'meetings')))
    await assertFails(getDoc(doc(outsider, ref.path)))
    await assertFails(getDoc(doc(outsider, path)))
    await assertFails(getDocs(collection(outsider, ref.path, 'responses')))
    await assertFails(
      setDoc(doc(outsider, ref.path, 'responses/guest_2027-08'), { ...own, uid: 'guest' }),
    )
  }
})

test('only the admin can confirm a date in the same month or record and clear a decision', async () => {
  await setUpGroup()
  const owner = admin.firestore()
  const db = member.firestore()
  const month = doc(owner, 'months/2027-01')
  await assertFails(setDoc(doc(db, 'months/2027-01'), { confirmed: '2027-01-08' }))
  await assertFails(setDoc(month, { confirmed: '2027-02-01' }))
  await assertFails(setDoc(doc(owner, 'months/2027-02'), { confirmed: '2027-02-29' }))
  await assertSucceeds(setDoc(month, { confirmed: '2027-01-08' }))
  await assertSucceeds(setDoc(month, { confirmed: null }))
  const item = doc(owner, 'decisions/travel')
  await assertSucceeds(setDoc(item, { text: '교통비만 지원' }))
  await assertFails(updateDoc(item, { text: 'x'.repeat(501) }))
  await assertFails(updateDoc(doc(db, 'decisions/travel'), { text: '변경' }))
  await assertSucceeds(getDocs(collection(db, 'decisions')))
  await assertSucceeds(deleteDoc(item))
  for (const id of ['travel', 'wedding', 'baby', 'manager', 'votes', 'changes']) {
    await assertSucceeds(setDoc(doc(owner, 'decisions', id), { text: '논의 완료' }))
  }
  await assertFails(setDoc(doc(owner, 'decisions/unknown'), { text: '안건 없음' }))
  await assertFails(setDoc(doc(collection(owner, 'decisions')), { text: '안건 없음' }))
})

test('topics use immutable authors and timestamps, bounded text and auto IDs', async () => {
  await setUpGroup()
  const db = member.firestore()
  const topic = doc(collection(db, 'topics'))
  const proposal = { uid: 'friend', title: '다음 모임 장소', description: '', createdAt: serverTimestamp() }
  await assertFails(setDoc(doc(db, 'topics/travel'), proposal))
  const invalid = [
    { title: '   ' },
    { title: '가'.repeat(61) },
    { description: '가'.repeat(301) },
    { description: 42 },
    { uid: 'leader' },
    { createdAt: new Date(0) },
    { decision: '임의 결정' },
  ]
  for (const patch of invalid) await assertFails(setDoc(topic, { ...proposal, ...patch }))
  await assertSucceeds(setDoc(topic, proposal))
  for (const patch of invalid) await assertFails(updateDoc(topic, patch))
  await assertSucceeds(updateDoc(topic, { title: '여름 모임', description: '부산에서 1박' }))
  const list = await assertSucceeds(getDocs(query(collection(db, 'topics'), orderBy('createdAt', 'asc'))))
  assert.equal(list.docs[0].data().title, '여름 모임')
  await assertSucceeds(deleteDoc(topic))
})

test('a decision locks the proposal until the owner clears it, with no edits by other members', async () => {
  await setUpGroup()
  const db = member.firestore()
  const owner = admin.firestore()
  const topic = doc(collection(db, 'topics'))
  await setDoc(topic, {
    uid: 'friend',
    title: '식사 장소',
    description: '광안리',
    createdAt: serverTimestamp(),
  })
  await assertFails(updateDoc(doc(owner, topic.path), { title: '대신 수정' }))
  await assertFails(deleteDoc(doc(owner, topic.path)))
  const decision = doc(owner, 'decisions', topic.id)
  await assertFails(setDoc(doc(db, decision.path), { text: '임의 결정' }))
  await assertSucceeds(setDoc(decision, { text: '광안리 확정' }))
  await assertFails(updateDoc(topic, { title: '나중에 수정' }))
  await assertFails(deleteDoc(topic))
  await assertFails(deleteDoc(doc(db, decision.path)))
  await assertSucceeds(updateDoc(decision, { text: '부산역으로 변경' }))
  await assertSucceeds(deleteDoc(decision))
  await assertSucceeds(updateDoc(topic, { description: '재논의' }))
  await assertSucceeds(deleteDoc(topic))
  await assertFails(setDoc(decision, { text: '이미 삭제된 안건' }))
})

test('the owner cannot orphan a decision or bypass the topic lock in a batch', async () => {
  await setUpGroup()
  const owner = admin.firestore()
  const topic = doc(collection(owner, 'topics'))
  await setDoc(topic, {
    uid: 'leader',
    title: '모임 시간',
    description: '',
    createdAt: serverTimestamp(),
  })
  const decision = doc(owner, 'decisions', topic.id)
  const orphan = writeBatch(owner)
  orphan.delete(topic)
  orphan.set(decision, { text: '오후 6시' })
  await assertFails(orphan.commit())
  await assertSucceeds(setDoc(decision, { text: '오후 6시' }))
  const bypass = writeBatch(owner)
  bypass.delete(decision)
  bypass.update(topic, { title: '다른 주제' })
  await assertFails(bypass.commit())
})

async function createAlbum() {
  const db = member.firestore()
  const data = { uid: 'friend', title: '첫 모임', date: '2027-01-10', createdAt: serverTimestamp() }
  await assertFails(setDoc(doc(db, album), { ...data, uid: 'leader' }))
  await assertFails(setDoc(doc(db, album), { ...data, createdAt: new Date(0) }))
  await assertSucceeds(setDoc(doc(db, album), data))
  await assertSucceeds(getDocs(query(collection(db, 'albums'), orderBy('date', 'desc'))))
}

test('album photos require a parent, prevent spoofing and allow changing only one’s own likes', async () => {
  await setUpGroup()
  const db = member.firestore()
  const mine = doc(db, photo)
  const theirs = doc(admin.firestore(), photo)
  const data = { uid: 'friend', likes: {}, caption: '', createdAt: serverTimestamp() }
  await assertFails(setDoc(mine, data))
  await createAlbum()
  await assertFails(setDoc(mine, { ...data, likes: { leader: true } }))
  await assertSucceeds(setDoc(mine, data))
  await assertSucceeds(getDocs(query(collection(db, album + '/photos'), orderBy('createdAt', 'desc'))))
  await assertFails(updateDoc(theirs, { uid: 'leader' }))
  await assertFails(updateDoc(theirs, { likes: { friend: true } }))
  await assertFails(updateDoc(theirs, { likes: { leader: 1 } }))
  await assertSucceeds(updateDoc(theirs, { likes: { leader: true } }))
  await assertFails(updateDoc(mine, { likes: {} }))
  await assertSucceeds(updateDoc(theirs, { likes: {} }))
  await assertFails(deleteDoc(theirs))
  await assertSucceeds(deleteDoc(mine))
})

test('storage enforces uploader, parent, metadata, private downloads and deletion', async () => {
  await setUpGroup()
  await env.clearStorage()
  const file = (ctx, name = 'thumb.jpg') => ref(ctx.storage(), album + '/friend/0123456789ABCDEFGHIJ/' + name)
  const upload = (target, type = 'image/jpeg', size = 50) =>
    uploadBytes(target, new Uint8Array(size), { contentType: type })
  const mine = file(member)
  await assertFails(upload(mine))
  await createAlbum()
  await assertFails(upload(file(admin)))
  await assertFails(upload(mine, 'text/html'))
  await assertFails(upload(mine, 'image/jpeg', 512 * 1024 + 1))
  await assertSucceeds(upload(mine))
  await assertFails(upload(mine))
  await assertFails(getMetadata(file(admin)))
  await setDoc(doc(member.firestore(), photo), {
    uid: 'friend',
    likes: {},
    caption: '',
    createdAt: serverTimestamp(),
  })
  await assertFails(getMetadata(file(guest)))
  await assertFails(getMetadata(file(env.unauthenticatedContext())))
  await assertSucceeds(getMetadata(file(admin)))
  await assertFails(deleteObject(file(admin)))
  await assertSucceeds(deleteObject(mine))
})

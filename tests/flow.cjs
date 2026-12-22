const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = 'http://localhost:5179/'
const fs = 'http://127.0.0.1:8188'
const pid = 'demo-here-ur'
const email = 'owner@example.test'
const errors = []
const firstTitle = '27년 제 1회 정기 모임'
const tripPath = '#schedule/trip/2027-01'
const tripPhoto = 'https://yaimg.yanolja.com/trip-test.jpg'
const privateBooking = {
  number: '0012345678901234',
  guestName: '김예시',
  phone: '010-0000-0000',
  relayPhone: '0503-0000-0000',
  paymentMethod: '예시페이',
}
let page
let server
const shot = async (p, name) => {
  await p.evaluate(() => document.fonts.ready)
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    name + ' horizontal overflow',
  )
  await p.screenshot({ path: '.checks/' + name + '.png', fullPage: true })
}
async function logIn(browser, mail, name, mobile = false) {
  const ctx = await browser.newContext({
    locale: 'ko-KR',
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 },
  })
  const p = (page = await ctx.newPage())
  p.setDefaultTimeout(15000)
  await p.clock.setFixedTime(new Date('2026-12-15T03:00:00Z'))
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log('browser error:', m.text().slice(0, 300))
  })
  p.on('dialog', (d) => d.accept())
  await p.goto(url)
  const event = p.waitForEvent('popup')
  await p.locator('header button.google').click()
  const popup = await event
  popup.setDefaultTimeout(12000)
  await popup.waitForLoadState()
  await popup.getByText('Add new account').waitFor()
  await popup.locator('#add-account-button').click()
  await popup.locator('#email-input').fill(mail)
  await popup.getByRole('button', { name: 'Sign in with Google.com' }).click()
  await p.locator('dialog input[type=text]').fill(name)
  await p.locator('dialog input[type=checkbox]').check()
  if (mobile) await shot(p, 'join')
  await p.getByText('실명 등록하기').click()
  return p
}
async function emulatorDoc(path, fields) {
  const resp = await fetch(fs + '/v1/projects/' + pid + '/databases/(default)/documents/' + path, {
    method: fields ? 'PATCH' : 'GET',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: fields ? JSON.stringify({ fields }) : undefined,
  })
  assert(resp.ok)
  return resp.json()
}

async function seedTrip(browser) {
  // Encode the nested fixture for the emulator's Firestore REST API.
  function encode(value) {
    if (typeof value === 'string') return { stringValue: value }
    if (typeof value === 'number') return { integerValue: String(value) }
    if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } }
    const fields = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]))
    return { mapValue: { fields } }
  }
  const fixture = encode({
    destination: '예시',
    start: '2027-01-09',
    days: [
      {
        date: '2027-01-09',
        events: [
          { time: '오전', label: '차량 픽업', note: '합류 시각 미정' },
          { time: '12:00', label: '예시역 집결' },
          { time: '15:00', label: '체크인' },
        ],
      },
      { date: '2027-01-10', events: [{ time: '11:00', label: '퇴실' }] },
    ],
    stay: {
      name: '테스트펜션',
      room: '테스트객실',
      address: '예시로 1',
      capacity: 6,
      checkIn: '15:00',
      checkOut: '11:00',
      booking: {
        arrival: '2027-01-09',
        departure: '2027-01-10',
        baseGuests: 6,
        visit: '차량 방문',
        paid: 123456,
        cancelBefore: '2027-01-04T00:00:00+09:00',
      },
      features: ['예시 시설'],
      notes: ['예시 안내'],
      photo: tripPhoto,
      source: 'https://nol.yanolja.com/test',
      detail: 'https://www.myrealtrip.com/test',
    },
    route: '예시 길',
    drive: {
      seating: '차량 2대',
      routes: [
        { name: '김모임', detail: '동행자 픽업' },
        { name: '이친구', detail: '참석 시 합류', status: '참석 미정' },
      ],
      notes: ['출발 준비', '주차 확인'],
    },
    shoppingBasis: '인원에 따라 수량 조정',
    stores: [{ name: '예시마트', address: '예시로 2', note: '예시 추천' }],
    shopping: [
      { team: '1호차 · 구이', name: '고기', items: '삼겹살, 소금' },
      { team: '2호차 · 야식', name: '간식', items: '과자' },
    ],
    fromHome: [{ name: '양념', items: '소금, 후추' }],
    supplyItems: {
      salt: { group: '양념', label: '소금', order: 1, replaces: '소금' },
      pepper: { group: '양념', label: '후추', order: 2 },
      ball: { group: '운동', label: '족구공 1개', order: 3 },
    },
    packing: ['수건 2장', '칫솔'],
    supplied: '텐트',
  })
  await emulatorDoc('tripPlans/2027-01', fixture.mapValue.fields)
  await emulatorDoc('tripPlans/2027-01/private/booking', encode(privateBooking).mapValue.fields)
  const guest = (page = await browser.newPage({ locale: 'ko-KR' }))
  await guest.goto(url + tripPath)
  await guest.locator('.gate h2').getByText('여행 가안', { exact: true }).waitFor()
  await guest.locator('.gate button.google:enabled').waitFor()
  assert.equal(await guest.locator('.trip-plan').count(), 0)
  assert.doesNotMatch(await guest.locator('main').textContent(), /테스트펜션|예시역 집결|예약 완료|123,456원/)
  await guest.close()
}

async function checkStay(p, section, checkIn, checkOut) {
  const notice = p.locator(section + ' .stay-dates')
  await notice.locator('time[datetime="' + checkIn + '"]').waitFor()
  assert.deepEqual(await notice.locator('time').evaluateAll((nodes) => nodes.map((node) => node.dateTime)), [
    checkIn,
    checkOut,
  ])
  assert.match(await notice.innerText(), /체크인[\s\S]*체크아웃/)
}

async function checkConfirmed(p, checkIn, checkOut, home = false) {
  const section = home ? '.post-body' : '.calendar-pane'
  await checkStay(p, section, checkIn, checkOut)
  if (home) await checkStay(p, '.calendar-link', checkIn, checkOut)
  const calendar = p.locator(home ? '.mini' : '.large')
  assert.equal(await calendar.locator('span.day.fixed time').getAttribute('datetime'), checkIn)
  assert.equal(await calendar.locator('span.day.checkout time').getAttribute('datetime'), checkOut)
  const dayControls = 'button.day, .day[data-heat], .day.best, .day:not(.fixed, .checkout) small'
  const responseControls =
    '.legend, .recommendation, .attendance, .stay-notice button, a[href^="#schedule/edit"]'
  assert.equal(await calendar.locator(dayControls).count(), 0)
  assert.equal(await p.locator(responseControls).count(), 0)
  const link = p.locator(section).getByRole('link', { name: '등록 일정 조회', exact: true })
  assert.match(await link.getAttribute('href'), /^#schedule\/responses\/(?:2027-01|[A-Za-z0-9]{20})$/)
}

async function openResponses(p) {
  const link = p.getByRole('link', { name: '등록 일정 조회', exact: true })
  const href = await link.getAttribute('href')
  await link.click()
  await p.waitForURL(url + href)
  await p.getByRole('link', { name: '확정 일정', exact: true }).waitFor()
  await p.locator('.large button.day[data-heat]').first().waitFor()
  await p.locator('.recommendation').waitFor()
  await p.locator('.attendance').waitFor()
}

async function checkBooking(p, owner) {
  const stay = p.locator('#trip-stay')
  await stay.getByText('예약 완료', { exact: true }).waitFor()
  const summary = await stay.innerText()
  assert.match(summary, /1월 9일[\s\S]*15:00/)
  assert.match(summary, /1월 10일[\s\S]*11:00/)
  assert.match(summary, /차량 방문/)
  assert.match(summary, /123,456원/)
  assert.match(summary, /1월 4일 \(월\)\s*00:00 전/)
  const button = p.getByRole('button', { name: '예약 상세 보기', exact: true })
  assert.equal(await button.count(), owner ? 1 : 0)
  const html = await p.locator('main').innerHTML()
  for (const value of Object.values(privateBooking)) assert(!html.includes(value))
  if (!owner) return
  await button.click()
  const dialog = p.getByRole('dialog')
  await dialog.getByText(privateBooking.number).waitFor()
  const details = await dialog.innerText()
  for (const value of Object.values(privateBooking)) assert(details.includes(value))
  await shot(p, 'trip-booking-owner')
  await dialog.getByRole('button', { name: '닫기', exact: true }).click()
  await dialog.waitFor({ state: 'detached' })
  assert(!(await p.locator('main').innerHTML()).includes(privateBooking.number))
}

async function waitForSupply(p, id, name = '', mine = false) {
  const row = p.locator('#trip-packing label[data-supply="' + id + '"]')
  const who = name ? name + (mine ? ' (나)' : '') : '미정'
  await row.filter({ hasText: who }).waitFor()
  const state = !name ? ':not(:checked):enabled' : mine ? ':checked:enabled' : ':checked:disabled'
  await row.locator('input[type=checkbox]' + state).waitFor({ state: 'attached' })
  return row
}

async function supplyFlow(a, b) {
  const salt = await waitForSupply(b, 'salt')
  assert.match(await salt.innerText(), /소금/)
  const pepper = await waitForSupply(a, 'pepper')
  assert.match(await pepper.innerText(), /후추/)
  const ball = await waitForSupply(b, 'ball')
  assert.match(await ball.innerText(), /족구공 1개/)
  await b.getByLabel('수건 2장').check()
  await salt.click()
  await waitForSupply(a, 'salt', '이친구')
  const path = 'tripPlans/2027-01/claims/salt'
  const friend = (await emulatorDoc('slots/2')).fields.uid.stringValue
  assert.deepEqual((await emulatorDoc(path)).fields, { uid: { stringValue: friend } })
  await pepper.click()
  await waitForSupply(a, 'pepper', '김모임', true)
  await waitForSupply(b, 'pepper', '김모임')
  assert(!(await a.getByLabel('수건 2장').isChecked()))
  const shared = a.locator('#trip-packing')
  await shared.getByRole('button', { name: '미정 1' }).click()
  assert.equal(await shared.locator('label').count(), 1)
  await waitForSupply(a, 'ball')
  await shared.getByRole('button', { name: '담당자별' }).click()
  const friendGroup = shared.locator('.claim-group').filter({ hasText: '이친구' })
  assert.match(await friendGroup.innerText(), /소금/)
  assert.equal(await friendGroup.locator('input:disabled').count(), 1)
  await shared.getByRole('button', { name: '품목별' }).click()
  await a.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const clipboard = () => a.evaluate(() => navigator.clipboard.readText())
  const copyBuy = a.getByRole('button', { name: '1호차 · 구이 목록 복사' })
  await copyBuy.click()
  assert.doesNotMatch(await clipboard(), /소금/)
  await shared.getByRole('button', { name: '공용 준비물 목록 복사' }).click()
  assert.match(await clipboard(), /소금 · 이친구/)

  await b.reload()
  await waitForSupply(b, 'salt', '이친구', true)
  await waitForSupply(b, 'pepper', '김모임')
  assert(await b.getByLabel('수건 2장').isChecked())
  assert(!(await b.getByLabel('칫솔').isChecked()))
  await b.locator('#trip-packing').screenshot({ path: '.checks/trip-supplies.png', animations: 'disabled' })

  // A different member can take over only after the original claimant releases the item.
  await salt.click()
  const free = await waitForSupply(a, 'salt')
  await copyBuy.click()
  assert.match(await clipboard(), /삼겹살, 소금/)
  await free.click()
  await waitForSupply(a, 'salt', '김모임', true)
  await waitForSupply(b, 'salt', '김모임')
  const owner = (await emulatorDoc('slots/1')).fields.uid.stringValue
  assert.equal((await emulatorDoc(path)).fields.uid.stringValue, owner)
  assert(await b.getByLabel('수건 2장').isChecked())
  console.log('Shared supply claims, realtime ownership, reload, release and reassignment: OK')
}

async function tripFlow(a, b) {
  for (const p of [a, b]) {
    page = p
    await p.route(tripPhoto, (route) =>
      route.fulfill({ path: 'public/gwangalli-3f61ca42.webp', contentType: 'image/webp' }),
    )
    if (p === b) {
      await p.locator('nav a[href="#home"]').click()
      await checkConfirmed(p, '2027-01-09', '2027-01-10', true)
    }
    const link = p.getByRole('link', { name: '여행 가안', exact: true })
    assert.equal(await link.getAttribute('href'), tripPath)
    await link.click()
    await p.waitForURL(url + tripPath)
    const plan = p.locator('.trip-plan')
    await p.locator('h1').getByText('예시 여행 가안', { exact: true }).waitFor()
    await plan.getByText('1월 9일 일정으로 예정').first().waitFor()
    await plan.getByText('테스트펜션').first().waitFor()
    const events = await plan.locator('.trip-timeline li').allInnerTexts()
    assert.equal(events.length, 4)
    assert.match(events[0], /오전[\s\S]*차량 픽업[\s\S]*합류 시각 미정/)
    assert.match(events[1], /12:00[\s\S]*예시역 집결/)
    assert.match(events[2], /15:00[\s\S]*체크인/)
    assert.match(events[3], /11:00[\s\S]*퇴실/)
    assert.equal(await plan.locator('.trip-day li time').count(), 3)
    assert.match(await plan.locator('.trip-routes').innerText(), /이친구[\s\S]*참석 미정/)
    assert.match(await plan.locator('#trip-shopping').innerText(), /인원에 따라 수량 조정/)
    // Only the recorded booking charge belongs in the plan, not estimated dues or shopping costs.
    assert.doesNotMatch(
      (await plan.textContent()).replace('123,456원', ''),
      /회비|계비|예산|비용|₩|[\d,]+\s*원/,
    )
    await p.locator('.toast').waitFor({ state: 'hidden' })
    await shot(p, p === a ? 'trip-desktop' : 'trip-mobile')
    await checkBooking(p, p === a)
    if (p === b) {
      await plan.getByRole('button', { name: '숙소', exact: true }).click()
      const map = plan.locator('#trip-stay').getByRole('link', { name: '네이버 지도' })
      assert.equal(
        await map.getAttribute('href'),
        'https://map.naver.com/p/search/' + encodeURIComponent('예시로 1'),
      )
      await plan.getByRole('button', { name: '장보기', exact: true }).click()
      for (const text of ['장보기 예비 목록', '1호차 · 구이', '2호차 · 야식', '삼겹살', '과자']) {
        await plan.getByText(text).first().waitFor()
      }
      await plan.getByRole('button', { name: '준비물', exact: true }).click()
      await plan.getByText('집에서 챙길 것').first().waitFor()
    }
  }
  await supplyFlow(a, b)
  for (const p of [a, b]) {
    page = p
    await p.getByRole('link', { name: '모임 일정', exact: true }).click()
    await checkConfirmed(p, '2027-01-09', '2027-01-10')
    await p.unroute(tripPhoto)
  }
  console.log('Private trip plan, home and schedule links, two-day itinerary and return: OK')
}

async function meetingFlow(a, b) {
  const responses = 'months/2027-01/responses'
  const original = await emulatorDoc(responses)
  assert.equal(original.documents.length, 2)
  assert.equal((await emulatorDoc('months/2027-01')).fields.confirmed.stringValue, '2027-01-09')

  await a.getByRole('button', { name: '모임 등록' }).click()
  await a.getByLabel('모임 이름').fill('여름 모임')
  await a.getByLabel('시작일').fill('2027-08-10')
  await a.getByLabel('종료일').fill('2027-08-09')
  assert(await a.locator('dialog button.primary').isDisabled())
  await a.getByLabel('종료일').fill('2027-08-18')
  await shot(a, 'new-meeting')
  await a.locator('dialog button.primary').click()
  await a.locator('h1').getByText('여름 모임').waitFor()
  await a.getByText('아직 응답 없음').waitFor()
  assert.equal(await a.locator('.large .day:enabled').count(), 9)
  assert.equal(await a.locator('.day:disabled small').count(), 0)
  assert.equal(await a.locator('.arrows').count(), 0)
  page = b
  await b.locator('h1').getByText(firstTitle).waitFor()
  assert.equal(await b.getByRole('button', { name: '모임 등록' }).count(), 0)
  await b.locator('nav a[href="#home"]').click()
  await b.locator('h1').getByText('여름 모임').waitFor()
  assert.equal(await b.locator('a[href^="#schedule/trip/"]').count(), 0)
  await b.getByText('내 일정 입력', { exact: true }).click()
  await b.locator('.edit').waitFor()
  assert.equal(await b.locator('.edit .day:enabled').count(), 9)
  assert(await b.locator('.edit .day').nth(8).isDisabled())
  assert(await b.locator('.edit .day').nth(18).isDisabled())
  await b.locator('.edit .day').nth(10).click()
  await b.locator('.edit .day').nth(12).click()
  await b.locator('.period input').fill('여름 연수')
  await shot(b, 'summer-editor')
  await b.getByRole('button', { name: '내 일정 저장' }).click()
  await a.locator('.legend').getByText('1 / 8명 응답').waitFor()
  assert.deepEqual(await a.locator('.date-list button').allTextContents(), [
    '10일',
    '14일',
    '15일',
    '16일',
    '17일',
    '18일',
  ])
  await a.locator('.large .day').nth(11).click()
  await a.locator('.reason').getByText('여름 연수').waitFor()
  await a.locator('.large .day').nth(17).click()
  await a.getByText('이날로 확정').click()
  await checkConfirmed(b, '2027-08-18', '2027-08-19')
  assert.equal(await b.locator('a[href^="#schedule/trip/"]').count(), 0)
  await openResponses(b)
  // Checkout is visible but never expands the owner's voting window.
  assert.equal(await b.locator('.stay-notice button').count(), 1)
  assert.equal(await b.locator('.large .day.checkout:disabled:not([data-heat])').count(), 1)
  assert.equal(await b.locator('.large .day:enabled').count(), 9)
  await shot(b, 'summer-schedule')
  await b.getByText('멤버별 등록 일정', { exact: true }).click()
  const registered = b.locator('.registered-period')
  assert.equal(await registered.count(), 1)
  assert.match(await registered.innerText(), /8월 11일.*8월 13일[\s\S]*여름 연수/)
  await b.getByText('멤버별 등록 일정', { exact: true }).click()
  await b.getByText('내 일정 수정').click()
  await b.locator('.period input').waitFor()
  page = a
  await a.setViewportSize({ width: 360, height: 800 })
  await a.getByRole('button', { name: '모임 등록' }).click()
  await a.getByLabel('모임 이름').fill('방학 여행')
  await a.getByLabel('시작일').fill('2027-07-30')
  await a.getByLabel('종료일').fill('2027-08-02')
  await shot(a, 'meeting-mobile')
  await a.locator('dialog button.primary').click()
  await a.locator('h1').getByText('방학 여행').waitFor()
  await a.getByText('아직 응답 없음').waitFor()
  assert.equal(await b.locator('.period input').inputValue(), '여름 연수')
  await b.getByText('취소', { exact: true }).click()
  await b.getByLabel('모임 선택').selectOption({ index: 0 })
  await b.locator('h1').getByText('방학 여행').waitFor()
  await b.getByText('내 일정 입력', { exact: true }).click()
  await b.locator('.edit .day').nth(30).click()
  await b.getByRole('button', { name: '다음 달' }).click()
  assert(await b.getByRole('button', { name: '다음 달' }).isDisabled())
  await b.locator('.edit .day').first().click()
  await b.locator('.period input').fill('방학 캠프')
  await b.getByRole('button', { name: '내 일정 저장' }).click()
  await a.locator('.date-list button').last().getByText('8/2').waitFor()
  assert.deepEqual(await a.locator('.date-list button').allTextContents(), ['7/30', '8/2'])
  await a.locator('.date-list button').last().click()
  await a.locator('.month-head').getByText('2027년 8월').waitFor()
  await a.locator('.day').first().click()
  await a.locator('.reason').getByText('방학 캠프').waitFor()
  await a.getByLabel('모임 선택').selectOption('2027-01')
  await checkConfirmed(a, '2027-01-09', '2027-01-10')
  await openResponses(a)
  await a.getByText('응답 2명 중', { exact: false }).waitFor()
  await a.locator('.large .day').nth(4).click()
  await a.locator('.reason').getByText('가족 여행').waitFor()
  await checkStay(a, '.calendar-pane', '2027-01-09', '2027-01-10')
  await shot(a, 'meeting-picker')
  await a.goto(url + '#schedule/2027-08-17/2027-01')
  await checkConfirmed(a, '2027-01-09', '2027-01-10')
  await a.goto(url + '#schedule/edit/2027-08')
  await a.getByText('등록되지 않은 모임').waitFor()
  assert.equal(await a.locator('.edit').count(), 0)
  await a.goto(url + '#schedule/edit')
  await a.waitForURL(/#schedule\/edit\/[A-Za-z0-9]{20}$/)
  await a.locator('.meeting-header b').getByText('방학 여행').waitFor()
  await a.setViewportSize({ width: 1366, height: 900 })
  assert.deepEqual(await emulatorDoc(responses), original)
  assert.equal((await emulatorDoc('months/2027-01')).fields.confirmed.stringValue, '2027-01-09')
  console.log('Owner-only registration, date bounds, multi-month replies, previous meeting preservation: OK')
}

// Run only after the original January documents and the other workflows have been verified.
async function heatFlow(a, b) {
  const january = 'months/2027-01/responses/'
  const ids = (await emulatorDoc('months/2027-01/responses')).documents.map((d) => d.name.split('/').pop())
  assert.equal(ids.length, 2)
  const two = [0, 1, 1, 0, 0, 1, 1, 1, 2, 2, 1, 0, 1, 1, 0, 2, 1, 1, 0, 0, 1, 1, 2, 2, 1, 1, 0, 1, 1, 2, 1]
  const eight = [2, 5, 6, 4, 1, 2, 3, 6, 8, 7, 2, 1, 0, 4, 6, 8, 5, 3, 7, 2, 4, 7, 8, 5, 3, 1, 0, 2, 4, 6, 7]
  function reply(counts, index) {
    const fields = {}
    counts.forEach((count, i) => {
      if ((i + index) % ids.length >= count) {
        fields[String(i + 1).padStart(2, '0')] = { stringValue: index % 2 ? '연수' : '가족 일정' }
      }
    })
    return { days: { mapValue: { fields } } }
  }
  async function check(p, counts, name, mini = false) {
    page = p
    const selector = mini ? '.mini .day' : '.large .day'
    const total = Math.max(...counts)
    await p.mouse.move(1, 1)
    await p.locator('.toast').waitFor({ state: 'hidden' })
    await p.locator('h1').getByText(firstTitle).waitFor()
    if (!mini) await p.locator(selector + '.fixed:not([data-heat])').waitFor()
    const days = p.locator(selector + '[data-heat]')
    await days.first().waitFor()
    // January 9 stays blue in the response view. After cancellation every day has a color.
    const expected = mini ? counts : counts.filter((_, i) => i !== 8)
    assert.deepEqual(
      await days.evaluateAll((nodes) => nodes.map((el) => Number(el.dataset.heat))),
      expected.map((count) => (8 * count) / total),
    )
    const luminance = await days.evaluateAll((nodes) => {
      const light = (rgb) =>
        rgb
          .match(/\d+/g)
          .slice(0, 3)
          .reduce((sum, value, i) => {
            const n = Number(value) / 255
            const linear = n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
            return sum + linear * [0.2126, 0.7152, 0.0722][i]
          }, 0)
      return nodes.map((el) => {
        const style = getComputedStyle(el)
        const bg = light(style.backgroundColor)
        const text = light(style.color)
        if ((Math.max(bg, text) + 0.05) / (Math.min(bg, text) + 0.05) < 4.5)
          throw new Error('Low contrast on heat level ' + el.dataset.heat)
        return bg
      })
    })
    const levels = Array.from({ length: total + 1 }, (_, n) => luminance[expected.indexOf(n)])
    assert.deepEqual(
      levels,
      [...new Set(levels)].sort((a, b) => b - a),
    )
    await shot(p, name)
  }

  for (const p of [a, b]) await p.emulateMedia({ reducedMotion: 'reduce' })
  await Promise.all(ids.map((uid, i) => emulatorDoc(january + uid, reply(two, i))))
  await a.goto(url + '#schedule/responses/2027-01')
  await check(a, two, 'heat-two')
  await a.getByText('내 일정 수정', { exact: true }).click()
  await a.locator('.edit .day').first().waitFor()
  assert.equal(await a.locator('.edit .day[data-heat]').count(), 0)

  for (const name of ['박동기', '최준호', '윤민수', '정현우', '오지훈', '한지호']) {
    const slot = ids.length + 1
    const uid = 'heatMember' + slot
    ids.push(uid)
    await emulatorDoc('slots/' + slot, { uid: { stringValue: uid } })
    await emulatorDoc('members/' + uid, { name: { stringValue: name }, slot: { integerValue: String(slot) } })
  }
  for (const [i, uid] of ids.entries()) await emulatorDoc(january + uid, reply(eight, i))
  await a.goto(url + '#schedule/responses/2027-01')
  await a.locator('.legend').getByText('8 / 8명 응답').waitFor()
  await check(a, eight, 'heat-eight')
  await b.goto(url + '#schedule/responses/2027-01')
  await check(b, eight, 'heat-mobile')

  // Home always follows the latest registration. Give it an isolated emulator-only
  // copy of the January fixture without changing either existing summer meeting.
  const copy = 'meetings/heatJanuaryFixture01'
  for (const [i, uid] of ids.entries()) {
    await emulatorDoc(copy + '/responses/' + uid + '_2027-01', {
      ...reply(eight, i),
      uid: { stringValue: uid },
      month: { stringValue: '2027-01' },
    })
  }
  await emulatorDoc(copy, {
    title: { stringValue: firstTitle },
    start: { stringValue: '2027-01-01' },
    end: { stringValue: '2027-01-31' },
    confirmed: { stringValue: '2027-01-09' },
    createdAt: { timestampValue: new Date().toISOString() },
  })
  await a.locator('nav a[href="#home"]').click()
  await checkConfirmed(a, '2027-01-09', '2027-01-10', true)
  await shot(a, 'stay-home')
  // Eight responses but no full turnout. The best five-person dates still get the deepest shade.
  const partial = eight.map((n) => Math.floor((n * 5) / 8))
  for (const [i, uid] of ids.entries()) await emulatorDoc(january + uid, reply(partial, i))
  await emulatorDoc('months/2027-01', { confirmed: { nullValue: null } })
  await b.goto(url + '#schedule/2027-01-16/2027-01')
  await b.locator('.recommendation').getByText('응답 8명 중 최대 5명 참석 가능').waitFor()
  await b.locator('.large .day.selected[data-heat="8"]').waitFor()
  assert.equal(await b.locator('.large .day[data-heat="8"]').count(), 3)
  await b
    .locator('.calendar-pane')
    .screenshot({ path: '.checks/availability-preview.png', animations: 'disabled' })
  await emulatorDoc('months/2027-01', { confirmed: { stringValue: '2027-01-31' } })
  await checkConfirmed(b, '2027-01-31', '2027-02-01')
  await shot(b, 'stay-rollover')
  await emulatorDoc('months/2027-01', { confirmed: { nullValue: null } })
  await stayFlow(a, b)
  await check(a, eight, 'heat-home', true)
  console.log('Attendance colors: 2 and 8 replies, fixed date, editor, desktop, mobile and home: OK')
}

async function stayFlow(a, b) {
  // Use the latest emulator-only meeting from heatFlow. Keep the original January record untouched.
  page = b
  await b.setViewportSize({ width: 390, height: 960 })
  await b.locator('nav a[href="#home"]').click()
  await checkConfirmed(b, '2027-01-09', '2027-01-10', true)
  await openResponses(a)
  await a.locator('.large .day').nth(20).click()
  const [dialog] = await Promise.all([
    a.waitForEvent('dialog'),
    a.getByText('이날로 변경', { exact: true }).click(),
  ])
  assert.match(dialog.message(), /21일[\s\S]*22일/)
  await checkConfirmed(b, '2027-01-21', '2027-01-22', true)
  for (const width of [320, 360, 390]) {
    await b.setViewportSize({ width, height: 960 })
    assert(
      await b
        .locator('.stay-dates')
        .evaluateAll(
          (notices) =>
            notices.every((el) => el.scrollWidth <= el.clientWidth) &&
            document.documentElement.scrollWidth <= innerWidth,
        ),
    )
  }
  await b.mouse.move(1, 1)
  await b.locator('.glance').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await b.locator('.glance').screenshot({ path: '.checks/stay-preview.png', animations: 'disabled' })
  await b.locator('.calendar-link').click()
  await checkConfirmed(b, '2027-01-21', '2027-01-22')
  await b.mouse.move(1, 1)
  await b.locator('.calendar-pane').evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await b.locator('.calendar-pane').screenshot({ path: '.checks/stay-schedule.png', animations: 'disabled' })
  await openResponses(b)
  await checkStay(b, '.calendar-pane', '2027-01-21', '2027-01-22')
  assert.equal(await b.locator('.large .day.checkout[data-heat]').count(), 1)
  assert.equal(await b.getByText('확정 취소', { exact: true }).count(), 0)
  await shot(b, 'stay-responses')
  await b.locator('.stay-notice button').last().click()
  await b.locator('.large .day.checkout.selected').waitFor()
  await b.locator('.stay-notice button').first().click()
  await b.locator('.large .day.fixed.selected').waitFor()
  await b.getByRole('link', { name: '확정 일정', exact: true }).click()
  await checkConfirmed(b, '2027-01-21', '2027-01-22')
  await a.getByText('확정 취소', { exact: true }).click()
  await b.locator('.calendar-pane .stay-dates').waitFor({ state: 'detached' })
  await b.locator('.attendance').waitFor()
  await a.getByText('이날로 확정', { exact: true }).waitFor()
  assert.equal(await a.getByRole('link', { name: '확정 일정', exact: true }).count(), 0)
  assert.equal(await b.locator('.large .day.fixed, .large .day.checkout').count(), 0)
  assert.equal(await b.locator('.large .day[data-heat]').count(), 31)
  await a.locator('nav a[href="#home"]').click()
  await a.locator('.calendar-link').waitFor()
  assert.equal(await a.locator('.stay-dates').count(), 0)
  console.log('Overnight stay, realtime check-in and checkout change, cancellation: OK')
}

async function main() {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9198')
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8188')
  require('node:fs').mkdirSync('.checks', { recursive: true })
  process.env.VITE_EMULATORS = 'true'
  const { createServer } = await import('vite')
  server = await createServer({ server: { port: 5179, strictPort: true } })
  await server.listen()
  let r = await fetch(fs + '/emulator/v1/projects/' + pid + '/databases/(default)/documents', {
    method: 'DELETE',
  })
  assert(r.ok)
  r = await fetch('http://127.0.0.1:9198/emulator/v1/projects/' + pid + '/accounts', { method: 'DELETE' })
  assert(r.ok)
  r = await fetch(fs + '/v1/projects/' + pid + '/databases/(default)/documents/config/private', {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { ownerEmail: { stringValue: email } } }),
  })
  assert(r.ok)
  const browser = await chromium.launch({ channel: 'chrome' })
  await seedTrip(browser)
  const a = await logIn(browser, email, '김모임')
  await a.locator('a.user').waitFor()
  await a.locator('h1').getByText(firstTitle).waitFor()
  await a.locator('.month-head').getByText('2027년 1월').waitFor()
  assert.equal(await a.locator('.arrows').count(), 0)
  const owner = (await emulatorDoc('slots/1')).fields.uid.stringValue
  await emulatorDoc('months/2027-01/responses/' + owner, {
    days: { mapValue: { fields: { '04': { stringValue: '기존 불참 사유' } } } },
  })
  await a.getByText('내 일정 수정').waitFor()
  const b = await logIn(browser, 'member@example.test', '이친구', true)
  await b.getByText('가입 승인 대기 중').waitFor()
  console.log('Google sign in, registration, pending: OK')
  page = a
  await a.locator('nav a[href="#members"]').click()
  await a.getByText('신청 확인', { exact: true }).click()
  await a.getByText('가입 승인', { exact: true }).click()
  await b.locator('a.user').waitFor()
  await a.getByRole('button', { name: '이친구 가입 신청 확인' }).waitFor({ state: 'detached' })
  await a.locator('.listing').getByText('이친구', { exact: true }).waitFor()
  console.log('Owner acceptance and realtime: OK')
  await a.locator('nav a[href="#schedule"]').click()
  await a.getByText('내 일정 수정', { exact: true }).click()
  assert.equal(await a.locator('input[id^=reason]').first().inputValue(), '기존 불참 사유')
  await a.locator('.period button.icon-btn').click()
  await a.locator('.edit button.day').nth(3).click()
  await a.locator('.edit button.day').nth(7).click()
  assert.equal(await a.locator('.edit button.day.off').count(), 5)
  assert.equal(await a.locator('.period input').count(), 1)
  await a.locator('input[id^=reason]').first().fill('가족 여행')

  await shot(a, 'editor')
  await a.getByRole('button', { name: '내 일정 저장', exact: true }).click()
  await a.getByText('내 일정 수정').waitFor()
  await a.getByText('내 일정 수정').click()
  assert.equal(await a.locator('.period input').first().inputValue(), '가족 여행')
  await a.getByText('하루씩 선택').click()
  assert.equal(await a.locator('.period input').count(), 5)
  await a.locator('.edit button.day').nth(10).click()
  await a.getByText('빈칸에 같은 사유 적용').click()
  await a.getByText('기간 선택').click()
  assert.equal(await a.locator('.period input').count(), 2)
  await a.locator('.period button.icon-btn').last().click()
  await a.getByRole('button', { name: '내 일정 저장', exact: true }).click()
  await a.getByText('내 일정 수정').waitFor()
  page = b
  await b.getByText('내 일정 입력', { exact: true }).click()
  await b.locator('.edit button.day').nth(9).click()
  await b.locator('.edit button.day').nth(3).click()
  await b.locator('.period input').fill('연수')
  await shot(b, 'range-mobile')
  await b.locator('.period .icon-btn').click()
  await b.locator('input[type=checkbox]').check()
  await b.getByRole('button', { name: '내 일정 저장', exact: true }).click()
  await b.getByText('내 일정 수정').waitFor()
  await b.getByText('내 일정 수정').click()
  assert(await b.getByLabel('조율 기간 내 모든 날짜 참석 가능').isChecked())
  await b.getByText('취소', { exact: true }).click()
  await b.locator('.large button.day').nth(5).click()
  await b.locator('.reason').filter({ hasText: '가족 여행' }).waitFor()
  await shot(b, 'mobile-schedule')
  page = a
  await a.getByText('응답 2명 중', { exact: false }).waitFor()
  await a.locator('.large button.day').nth(8).click()
  await a.getByText('이날로 확정').click()
  await checkConfirmed(b, '2027-01-09', '2027-01-10')
  await checkConfirmed(a, '2027-01-09', '2027-01-10')
  await shot(a, 'schedule')
  console.log('Save, rank, confirm and realtime blocked reasons: OK')
  await tripFlow(a, b)
  await meetingFlow(a, b)
  await a.locator('nav a[href="#rules"]').click()
  await a.locator('.tabs a').last().click()
  await a.getByText('결혼 축하금', { exact: true }).click()
  await a.getByText('결정 내용 기록').click()
  await a.locator('textarea').fill('다음 회의에서 재논의')
  await a.getByText('저장', { exact: true }).click()
  await b.locator('nav a[href="#rules"]').click()
  await b.locator('.tabs a').last().click()
  await b.getByText('결혼 축하금', { exact: true }).click()
  await b.getByText('다음 회의에서 재논의', { exact: false }).waitFor()
  await shot(b, 'agenda')
  console.log('Shared decisions: OK')
  page = b
  await b.getByRole('button', { name: '안건 등록' }).click()
  await b.locator('dialog input').fill('여름 모임 장소')
  await b.locator('dialog textarea').fill('부산 또는 경주')
  await shot(b, 'new-topic')
  await b.locator('dialog button.primary').click()
  await b.getByRole('button', { name: '안건 수정', exact: true }).click()
  await b.locator('dialog input').fill('여름 여행지')
  await b.locator('dialog button.primary').click()
  await b.getByText('여름 여행지', { exact: true }).waitFor()
  await shot(b, 'topic-author')
  page = a
  await a.getByText('여름 여행지', { exact: true }).click()
  await a.getByText('부산 또는 경주').waitFor()
  assert.equal(await a.getByText('안건 삭제', { exact: true }).count(), 0)
  await a.getByText('결정 내용 기록').click()
  await a.locator('textarea').fill('경주로 결정')
  await a.getByText('저장', { exact: true }).click()
  await b.getByText('경주로 결정', { exact: false }).waitFor()
  assert.equal(await b.getByRole('button', { name: '안건 수정', exact: true }).count(), 0)
  await shot(a, 'member-proposal')
  await b.locator('nav a[href="#home"]').click()
  await b.getByText('여름 여행지', { exact: true }).waitFor()
  await b.getByRole('button', { name: '안건 등록' }).click()
  await b.locator('dialog input').fill('삭제할 안건')
  await b.locator('dialog button.primary').click()
  await b.getByRole('button', { name: '안건 삭제', exact: true }).click()
  await b.getByText('삭제할 안건', { exact: true }).waitFor({ state: 'detached' })
  console.log('Member create, edit, owner decision, lock, delete before decision: OK')
  await a.locator('nav a[href="#gallery"]').click()
  await a.getByText('사진첩 만들기').click()
  await a.locator('.gallery-new input').first().fill('첫 모임')
  await a.locator('input[type=date]').fill('2027-01-09')
  await a.locator('.gallery-new button.primary').click()
  assert.equal(await a.locator('.gallery-albums time[datetime="2027-01-09"]').innerText(), '01.09')
  await a
    .locator('input[type=file]')
    .setInputFiles(['public/gull-leaf-512.png', 'public/gwangalli-3f61ca42.webp'])
  await a.locator('textarea').fill('광안리')
  await a.getByText('2장 올리기').click()
  await a.locator('.gallery-grid img').nth(1).waitFor({ timeout: 16000 })
  page = b
  await b.locator('nav a[href="#gallery"]').click()
  await b.locator('.gallery-grid img').nth(1).waitFor()
  await shot(b, 'gallery')
  await b.locator('.gallery-grid button').first().click()
  await b.locator('.gallery-stage img').waitFor()
  await b.getByRole('button', { name: '다음 사진' }).click()
  await b.locator('.gallery-author').getByText('2 / 2').waitFor()
  await b.getByRole('button', { name: '이전 사진' }).click()
  await b.locator('.gallery-author').getByText('1 / 2').waitFor()
  await b.getByRole('button', { name: '닫기', exact: true }).click()
  await b.locator('.gallery-grid button').first().click()
  await b.locator('.gallery-stage img').waitFor()
  assert.equal(await b.locator('button[aria-label="사진 삭제"]').count(), 0)
  await b.locator('.gallery-like').click()
  await b.getByText('좋아요 1개').waitFor()
  await shot(b, 'photo')
  page = a
  await a.locator('.gallery-grid button').first().click()
  await a.getByText('좋아요 1개').waitFor()
  await a.locator('button[aria-label="사진 삭제"]').click()
  await a.locator('.gallery-confirm .primary').click()
  await a.getByText('사진 삭제 완료').waitFor()
  await b.locator('.gallery-viewer').waitFor({ state: 'detached' })
  console.log('Album upload, private sharing, likes and deletion: OK')
  await a.getByRole('link', { name: 'Here UR 홈' }).locator('img').click()
  await a.locator('.cover').waitFor()
  assert.equal(await a.locator('.byline img').count(), 0)
  await shot(a, 'member-home')
  await heatFlow(a, b)
  await a.locator('.byline a').click()
  await a.getByText('로그아웃').click()
  await a.locator('header button.google').waitFor()
  assert.equal(await a.getByText('이친구').count(), 0)
  console.log('Logout: OK')
  assert.deepEqual(errors, [])
  await browser.close()
  await server.close()
}
main().catch(async (e) => {
  console.error(e, errors)
  if (page) {
    console.log((await page.locator('body').innerText()).slice(0, 1200))
    await shot(page, 'error')
  }
  process.exit(1)
})

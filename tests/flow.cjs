const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const url = 'http://localhost:5179/'
const fs = 'http://127.0.0.1:8188'
const pid = 'demo-here-ur'
const email = 'owner@example.test'
const errors = []
let page
let server
const shot = async (p, name) => {
  await p.evaluate(() => document.fonts.ready)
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
  const a = await logIn(browser, email, '김모임')
  await a.locator('a.user').waitFor()
  const b = await logIn(browser, 'member@example.test', '이친구', true)
  await b.getByText('가입 승인 대기 중').waitFor()
  console.log('Google sign in, registration, pending: OK')
  page = a
  await a.locator('nav a[href="#members"]').click()
  await a.getByText('신청 확인', { exact: true }).click()
  await a.getByText('가입 승인', { exact: true }).click()
  await b.locator('a.user').waitFor()
  await a.locator('.listing').filter({ hasText: '이친구' }).waitFor()
  console.log('Owner acceptance and realtime: OK')
  await a.locator('nav a[href="#schedule"]').click()
  await a.getByText('내 일정 입력하기', { exact: true }).click()
  await a.locator('.edit button.day').nth(0).click()
  await a.locator('.edit button.day').nth(1).click()
  await a.locator('input[id^=reason]').first().fill('가족 여행')
  await a.getByText('빈칸에 같은 사유 채우기').click()
  await shot(a, 'editor')
  await a.getByText('내 일정 저장하기').click()
  await a.getByText('내 일정 수정하기').waitFor()
  page = b
  await b.getByText('내 일정 입력하기', { exact: true }).click()
  await b.locator('input[type=checkbox]').check()
  await b.getByText('내 일정 저장하기').click()
  await b.getByText('내 일정 수정하기').waitFor()
  await b.locator('.large button.day').first().click()
  await b.locator('.reason').filter({ hasText: '가족 여행' }).waitFor()
  await shot(b, 'mobile-schedule')
  page = a
  await a.getByText('응답한 2명 중', { exact: false }).waitFor()
  await a.locator('.large button.day').nth(8).click()
  await a.getByText('이날로 확정').click()
  await b.locator('.recommendation').getByText('1월 9일 (토) 모임 확정').waitFor()
  await shot(a, 'schedule')
  console.log('Save, rank, confirm and realtime blocked reasons: OK')
  await a.locator('nav a[href="#rules"]').click()
  await a.locator('.tabs a').last().click()
  await a.getByText('결혼 축하금', { exact: true }).click()
  await a.getByText('결정 내용 기록').click()
  await a.locator('textarea').fill('다음 회의에서 재논의')
  await a.getByText('저장하기', { exact: true }).click()
  await b.locator('nav a[href="#rules"]').click()
  await b.locator('.tabs a').last().click()
  await b.getByText('결혼 축하금', { exact: true }).click()
  await b.getByText('다음 회의에서 재논의', { exact: false }).waitFor()
  await shot(b, 'agenda')
  console.log('Shared decisions: OK')
  await a.locator('nav a[href="#gallery"]').click()
  await a.getByText('사진첩 만들기').click()
  await a.locator('.gallery-new input').first().fill('첫 모임')
  await a.locator('input[type=date]').fill('2027-01-09')
  await a.locator('.gallery-new button.primary').click()
  await a.locator('input[type=file]').setInputFiles(['public/gull.png', 'public/busan.webp'])
  await a.locator('textarea').fill('광안리')
  await a.getByText('2장 올리기').click()
  await a.locator('.gallery-grid img').nth(1).waitFor({ timeout: 16000 })
  page = b
  await b.locator('nav a[href="#gallery"]').click()
  await b.locator('.gallery-grid img').nth(1).waitFor()
  await shot(b, 'gallery')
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
  await a.getByText('사진을 삭제했어요.').waitFor()
  await b.locator('.gallery-viewer').waitFor({ state: 'detached' })
  console.log('Album upload, private sharing, likes and deletion: OK')
  await a.locator('nav a[href="#home"]').click()
  await shot(a, 'member-home')
  await a.locator('nav a[href="#members"]').click()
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

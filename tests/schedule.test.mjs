import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkoutDate,
  firstMeeting,
  inMeeting,
  meetingMonths,
  validateMeeting,
  rankDates,
  heatStep,
  weekday,
  shiftMonth,
  monthDates,
  periodDays,
  periodsFor,
  dayReasons,
} from '../src/schedule.ts'
import { packDays, validName } from '../src/model.ts'

test('checkout is the next calendar day, including after month, leap-day and year boundaries', () => {
  assert.equal(checkoutDate('2027-01-21'), '2027-01-22')
  assert.equal(checkoutDate(firstMeeting.end), '2027-02-01')
  assert.equal(checkoutDate('2027-02-28'), '2027-03-01')
  assert.equal(checkoutDate('2028-02-28'), '2028-02-29')
  assert.equal(checkoutDate('2028-02-29'), '2028-03-01')
  assert.equal(checkoutDate('2027-12-31'), '2028-01-01')
})

test('attendance levels stretch to the most popular date even without a full turnout', () => {
  assert.equal(heatStep(0, 0), 0)
  for (let best = 1; best <= 8; best++) {
    assert.equal(heatStep(0, best), 0)
    assert.equal(heatStep(best, best), 8)
    for (let count = 1; count <= best; count++) {
      assert.ok(heatStep(count, best) > heatStep(count - 1, best))
    }
  }
})

test('first meeting preserves January document identity and full-month voting dates', () => {
  assert.deepEqual(firstMeeting, {
    id: '2027-01',
    title: '27년 제 1회 정기 모임',
    start: '2027-01-01',
    end: '2027-01-31',
  })
  assert.deepEqual(meetingMonths(firstMeeting), ['2027-01'])
  assert.deepEqual(
    rankDates(firstMeeting, [], '2026-12-15').dates.map((entry) => entry.date),
    monthDates('2027-01'),
  )
})

test('January starts Friday and month navigation handles leap years', () => {
  assert.equal(weekday('2027-01-01'), 5)
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.equal(monthDates('2028-02').length, 29)
  assert.equal(monthDates('2027-02').length, 28)
})
test('no fake votes, include an explicitly free member and all ties, exclude past dates', () => {
  assert.deepEqual(rankDates(firstMeeting, [], '2026-12-10').recommended, [])
  const replies = [
    { uid: 'a', blocked: {} },
    { uid: 'b', blocked: { '2027-01-29': '여행' } },
  ]
  const result = rankDates(firstMeeting, replies, '2027-01-29')
  assert.deepEqual(result.recommended, ['2027-01-30', '2027-01-31'])
  assert.equal(result.best, 2)
  assert.equal(result.dates[28].count, 1)
  assert.deepEqual(rankDates(firstMeeting, [replies[1]], '2027-02-01').recommended, [])
})
test('dates, names and reasons are validated', () => {
  assert.ok(validName('홍길동'))
  assert.ok(!validName('A12'))
  assert.throws(() => packDays('2027-02', { '2027-02-29': 'x' }))
  assert.throws(() => packDays('2027-01', { '2027-01-10': '  ' }))
  assert.throws(() => packDays('2027-01', { '2027-02-01': 'x' }))
  assert.deepEqual(packDays('2027-01', { '2027-01-03': '  일정  ' }), { '03': '일정' })
})

test('period selection includes both endpoints and preserves per-day replies', () => {
  const dates = periodDays('2027-01-04', '2027-01-08')
  assert.equal(dates.length, 5)
  assert.deepEqual(periodDays('2027-01-08', '2027-01-04'), dates)
  const booked = dayReasons([{ dates, reason: '여행' }])
  assert.deepEqual(periodsFor(booked), [{ dates, reason: '여행' }])
  assert.equal(periodsFor(booked, false).length, 5)
  booked['2027-01-06'] = '연수'
  assert.deepEqual(
    periodsFor(booked).map((r) => r.dates.length),
    [2, 1, 2],
  )
  assert.deepEqual(dayReasons(periodsFor(booked)), booked)
  assert.equal(
    rankDates(firstMeeting, [{ uid: 'friend', blocked: booked }], '2026-12-15').recommended.length,
    26,
  )
})
test('one day, gaps, leap years and invalid periods', () => {
  assert.deepEqual(periodDays('2028-02-29', '2028-02-29'), ['2028-02-29'])
  assert.equal(periodsFor({ '2027-01-03': '연수', '2027-01-06': '연수' }).length, 2)
  assert.throws(() => periodDays('2027-02-01', '2027-02-29'))
  assert.equal(periodDays('2027-02-01', '2027-03-01').length, 29)
  assert.throws(() => periodDays('2027-01-31', '2027-02-01', firstMeeting))
  assert.throws(() => periodsFor({ '2027-02-01': '연수' }, true, firstMeeting))
  assert.throws(() => dayReasons([{ dates: ['2027-02-01'], reason: '연수' }], firstMeeting))
  assert.throws(() => dayReasons([{ dates: ['2027-01-01', '2027-01-01'], reason: '연수' }]))
})

test('meeting validation checks trimmed title, actual calendar dates and ordered bounds', () => {
  const lastDay = { title: '하루', start: '2099-12-31', end: '2099-12-31' }
  assert.deepEqual(meetingMonths(lastDay), ['2099-12'])
  assert.doesNotThrow(() => validateMeeting({ ...firstMeeting, title: '  ' + '가'.repeat(60) + '  ' }))
  for (const fields of [
    { title: '   ' },
    { title: '가'.repeat(61) },
    { start: '2026-12-31' },
    { start: '2027-1-01' },
    { start: '2027-01-01T00:00:00Z' },
    { start: '' },
    { start: '2027-02-01' },
    { end: '2027-02-29' },
    { end: '2027-13-01' },
    { end: '2100-01-01' },
  ]) {
    assert.throws(() => validateMeeting({ ...firstMeeting, ...fields }), /[가-힣]/)
  }
})

test('multi-month ranking counts only dates inside the meeting and keeps all best future days', () => {
  const meeting = { title: '겨울 모임', start: '2027-12-30', end: '2028-01-02' }
  assert.deepEqual(meetingMonths(meeting), ['2027-12', '2028-01'])
  assert.ok(inMeeting(meeting, meeting.start))
  assert.ok(inMeeting(meeting, meeting.end))
  assert.ok(!inMeeting(meeting, '2027-12-29'))
  assert.ok(!inMeeting(meeting, '2028-01-03'))
  assert.ok(!inMeeting(meeting, '2027-12-32'))
  const replies = [
    { uid: 'a', blocked: { '2027-12-31': '여행', '2028-01-01': '여행' } },
    { uid: 'b', blocked: {} },
  ]
  const all = rankDates(meeting, replies, '2027-12-29')
  assert.equal(all.best, 2)
  assert.deepEqual(
    all.dates.map((entry) => entry.count),
    [2, 1, 1, 2],
  )
  assert.deepEqual(all.recommended, ['2027-12-30', '2028-01-02'])
  assert.deepEqual(rankDates(meeting, replies, '2027-12-31').recommended, ['2028-01-02'])
  assert.deepEqual(rankDates(meeting, replies, '2028-01-03').recommended, [])
  const oneDay = { ...meeting, start: '2027-12-31', end: '2027-12-31' }
  assert.deepEqual(rankDates(oneDay, [replies[0]], '2027-12-31').recommended, [])
})

test('adjacent ranges cross month, leap day and year boundaries without changing reasons', () => {
  const meeting = { title: '방학', start: '2027-12-30', end: '2028-03-02' }
  assert.deepEqual(meetingMonths(meeting), ['2027-12', '2028-01', '2028-02', '2028-03'])
  const dates = periodDays('2028-03-01', '2028-02-28', meeting)
  assert.deepEqual(dates, ['2028-02-28', '2028-02-29', '2028-03-01'])
  const rows = [
    { dates: ['2027-12-31', '2028-01-01'], reason: '여행' },
    { dates, reason: '연수' },
    { dates: ['2028-03-02'], reason: '' },
  ]
  const blocked = dayReasons(rows, meeting)
  assert.deepEqual(periodsFor(blocked, true, meeting), rows)
  assert.equal(periodsFor(blocked, false, meeting).length, 6)
})

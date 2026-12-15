import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  rankDates,
  weekday,
  shiftMonth,
  monthDates,
  periodDays,
  periodsFor,
  dayReasons,
} from '../src/schedule.ts'
import { packDays, validName } from '../src/model.ts'

test('January starts Friday and month navigation handles leap years', () => {
  assert.equal(weekday('2027-01-01'), 5)
  assert.equal(shiftMonth('2026-12', 1), '2027-01')
  assert.equal(shiftMonth('2027-01', -1), '2026-12')
  assert.equal(monthDates('2028-02').length, 29)
  assert.equal(monthDates('2027-02').length, 28)
})
test('no fake votes, include an explicitly free member and all ties, exclude past dates', () => {
  assert.deepEqual(rankDates('2027-01', [], '2026-12-10').recommended, [])
  const replies = [
    { uid: 'a', blocked: {} },
    { uid: 'b', blocked: { '2027-01-29': '여행' } },
  ]
  const result = rankDates('2027-01', replies, '2027-01-29')
  assert.deepEqual(result.recommended, ['2027-01-30', '2027-01-31'])
  assert.equal(result.best, 2)
  assert.equal(result.dates[28].count, 1)
  assert.deepEqual(rankDates('2027-01', [replies[1]], '2027-02-01').recommended, [])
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
    rankDates('2027-01', [{ uid: 'friend', blocked: booked }], '2026-12-15').recommended.length,
    26,
  )
})
test('one day, gaps, leap years and invalid periods', () => {
  assert.deepEqual(periodDays('2028-02-29', '2028-02-29'), ['2028-02-29'])
  assert.equal(periodsFor({ '2027-01-03': '연수', '2027-01-06': '연수' }).length, 2)
  assert.throws(() => periodDays('2027-02-01', '2027-02-29'))
  assert.throws(() => periodDays('2027-02-01', '2027-03-01'))
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {
  overview,
  deliveryRange,
  inRange,
  payments,
  ongoing,
  isDue,
  isCollected,
} from '../src/orderStats.js'
import { plus } from '../src/shared.js'

const day = '2028-02-29'
const order = (status, total, { date = day, slot = 0, collected = false } = {}) => ({
  status,
  total,
  date,
  slot,
  collected,
})
const orders = [
  order('New', 7.1),
  order('Confirmed', 8.2, { slot: 1 }),
  order('Preparing', 11.3, { slot: 1 }),
  order('Out for delivery', 25.55, { slot: 2, date: plus(day, 1) }),
  order('Delivered', 12.1, { collected: true, date: plus(day, -1) }),
  order('Delivered', 0.2, { collected: true }),
  order('Cancelled', 200, { collected: true, slot: 2 }),
  order('Cancelled', 300, { collected: false }),
]

test('counts every order and separates new, ongoing and cancelled work from payment state', () => {
  const result = overview(orders, 'all', day)
  assert.equal(result.orders, 8)
  assert.deepEqual(result.pending, [orders[0]])
  assert.equal(result.ongoing, 3)
  assert.deepEqual(orders.filter(ongoing), orders.slice(1, 4))
  assert.equal(result.collected, 12.3)
  assert.equal(result.due, 52.15)
  assert.deepEqual(orders.filter(isDue), orders.slice(0, 4))
  assert.deepEqual(orders.filter(isCollected), orders.slice(4, 6))
  assert.deepEqual(
    result.buckets.map((b) => [b.count, b.cents]),
    [
      [1, 1210],
      [6, 20],
      [1, 0],
    ],
  )
})
test('delivery date periods count the current Beirut day and handle month, leap day and year boundaries', () => {
  assert.deepEqual(deliveryRange('month', day), { from: '2028-02-01', to: '2028-02-29' })
  assert.deepEqual(deliveryRange('month', '2026-12-12'), { from: '2026-12-01', to: '2026-12-31' })
  assert.deepEqual(deliveryRange('upcoming', '2026-12-31'), { from: '2026-12-31', to: '2027-01-06' })
  assert.deepEqual(deliveryRange('past', day), { from: '2028-02-23', to: day })
  assert.equal(overview(orders, 'past', day).orders, 7)
  assert.equal(overview(orders, 'upcoming', day).orders, 7)
  assert.equal(overview(orders, 'today', day).orders, 6)
  assert.equal(overview(orders, 'month', day).orders, 7)
})
test('a single day breaks down by delivery window including empty slots', () => {
  const { buckets } = overview(orders, 'today', day)
  assert.deepEqual(
    buckets.map((b) => [b.label, b.count, b.cents]),
    [
      ['Morning', 3, 20],
      ['Afternoon', 2, 0],
      ['Evening', 1, 0],
    ],
  )
  assert.equal(overview(orders.slice(0, 1), 'all', day).buckets[1].count, 0)
  const empty = overview([], 'all', day)
  assert.equal(empty.orders + empty.collected + empty.due + empty.ongoing + empty.pending.length, 0)
  assert.deepEqual(empty.buckets, [])
})
test('chart drill-downs cover each scheduled order once and agree with order totals across empty dates', () => {
  const rows = [...orders, order('Delivered', 9.99, { date: '2024-03-01', collected: true })]
  for (const period of ['all', 'today', 'past', 'upcoming', 'month']) {
    const { buckets, orders: count, range, collected } = overview(rows, period, day)
    assert.ok(buckets.length <= 7)
    assert.equal(
      buckets.reduce((s, b) => s + b.count, 0),
      count,
    )
    assert.equal(
      buckets.reduce((s, b) => s + b.cents, 0),
      Math.round(collected * 100),
    )
    for (const row of rows)
      assert.equal(buckets.filter((b) => inRange(row, b)).length, Number(inRange(row, range)))
    for (const b of buckets) {
      const subset = rows.filter((row) => inRange(row, b))
      assert.equal(b.count, subset.length)
      assert.equal(b.cents, Math.round(payments(subset).collected * 100))
    }
  }
})

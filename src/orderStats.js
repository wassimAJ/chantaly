import { plus, windows } from './shared.js'

export const periods = {
  all: 'All dates',
  today: 'Today',
  upcoming: 'Next 7 days',
  past: 'Last 7 days',
  month: 'This month',
}

export function deliveryRange(period, day) {
  if (period === 'today') return { from: day, to: day }
  if (period === 'upcoming') return { from: day, to: plus(day, 6) }
  if (period === 'past') return { from: plus(day, -6), to: day }
  if (period === 'month') {
    const from = day.slice(0, 7) + '-01'
    const next = plus(from, 32).slice(0, 7) + '-01'
    return { from, to: plus(next, -1) }
  }
  return {}
}

export const ongoing = (o) =>
  o.status === 'Confirmed' || o.status === 'Preparing' || o.status === 'Out for delivery'

export const isCollected = (o) => o.status !== 'Cancelled' && o.collected
export const isDue = (o) => o.status !== 'Cancelled' && !o.collected

export function inRange(o, { from, to, slot }) {
  return (!from || o.date >= from) && (!to || o.date <= to) && (slot == null || o.slot === slot)
}

// Dollar totals already include quantities and the prices captured on the order.
export function payments(orders) {
  let collected = 0,
    due = 0
  for (const o of orders) {
    const cents = Math.round(o.total * 100)
    if (isCollected(o)) collected += cents
    else if (isDue(o)) due += cents
  }
  return { collected: collected / 100, due: due / 100 }
}

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000)

// Use delivery windows for one day. For longer periods show contiguous groups
// of days. The chart and the corresponding order drill-down share the same bounds.
export function activity(orders, range) {
  if (!orders.length) return []
  let from = range.from || orders[0].date,
    to = range.to || orders[0].date
  if (!range.from)
    for (const o of orders) {
      if (o.date < from) from = o.date
      if (o.date > to) to = o.date
    }
  const days = daysBetween(from, to) + 1
  const width = Math.ceil(days / 7)
  const groups =
    days === 1
      ? windows.map((label, slot) => ({ from, to, slot, label }))
      : Array.from({ length: Math.ceil(days / width) }, (_, i) => ({
          from: plus(from, i * width),
          to: plus(from, Math.min(days - 1, (i + 1) * width - 1)),
        }))
  for (const bucket of groups) {
    bucket.count = 0
    bucket.cents = 0
  }
  for (const o of orders) {
    const bucket = groups[days === 1 ? o.slot : Math.floor(daysBetween(from, o.date) / width)]
    bucket.count++
    if (isCollected(o)) bucket.cents += Math.round(o.total * 100)
  }
  return groups
}

export function overview(orders, period, day) {
  const range = deliveryRange(period, day)
  const rows = orders.filter((o) => inRange(o, range))
  const pending = rows.filter((o) => o.status === 'New')
  const active = rows.filter(ongoing)
  return {
    range,
    pending,
    ongoing: active.length,
    orders: rows.length,
    ...payments(rows),
    buckets: activity(rows, range),
  }
}

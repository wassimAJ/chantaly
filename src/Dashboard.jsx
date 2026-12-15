import { useMemo } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  CookingPot,
  ReceiptText,
  CheckCheck,
  ChartColumn,
} from 'lucide-react'
import { money, pretty, today, windows } from './shared'
import { overview, periods } from './orderStats'
import './dashboard.css'

const metrics = [
  ['orders', 'Total orders', ReceiptText],
  ['pending', 'Pending', Clock3],
  ['ongoing', 'Ongoing', CookingPot],
  ['collected', 'Collected', CircleDollarSign],
]
const compactUsd = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
const date = (day) => new Date(day + 'T12:00:00Z')
const shortDate = (d) =>
  date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const rangeTitle = (a, b) => {
  const sameYear = a.slice(0, 4) === b.slice(0, 4)
  const start = shortDate(a) + (sameYear ? '' : ', ' + a.slice(0, 4))
  if (a === b) return start + ', ' + b.slice(0, 4)
  return (
    start +
    ' – ' +
    (a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(-2)) : shortDate(b)) +
    ', ' +
    b.slice(0, 4)
  )
}
function chartMoney(value) {
  return value < 1000 ? money(value) : '$' + compactUsd.format(value)
}

function OrderChart({ buckets, mode, setMode, view }) {
  const revenue = mode === 'revenue'
  const values = buckets.map((b) => (revenue ? b.cents / 100 : b.count))
  const max = Math.max(0, ...values)
  const grouped = buckets.some((b) => b.from !== b.to)
  const singleDay = buckets[0]?.slot != null
  return (
    <section className="dashboard-chart" aria-label="Orders and collected revenue">
      <div className="chart-heading">
        <h2>{singleDay ? 'Delivery slots' : 'Activity'}</h2>
        <div className="chart-switch" role="group" aria-label="Chart metric">
          {['orders', 'revenue'].map((key) => (
            <button
              key={key}
              aria-label={'Chart ' + key}
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
            >
              {key === 'orders' ? 'Orders' : 'Revenue'}
            </button>
          ))}
        </div>
      </div>
      {!max ? (
        <div className="dash-empty">
          <ChartColumn size={26} />
          {buckets.length ? 'No payments collected for these dates.' : 'No orders for these dates.'}
        </div>
      ) : (
        <>
          <div className="chart-plot" data-count={buckets.length}>
            {buckets.map((b, i) => {
              const v = values[i]
              const label = b.label || shortDate(b.from)
              const title = rangeTitle(b.from, b.to) + (b.label ? ' · ' + b.label : '')
              const value = revenue ? money(v) : v + (v === 1 ? ' order' : ' orders')
              return (
                <button
                  key={b.from + '-' + b.slot}
                  className="chart-bar"
                  disabled={!v}
                  aria-label={title + ', ' + value + (revenue ? ' collected' : '')}
                  title={title + ' · ' + value}
                  onClick={() =>
                    view(
                      revenue ? 'collected' : 'orders',
                      { from: b.from, to: b.to, slot: b.slot },
                      title,
                    )
                  }
                >
                  <span className="chart-height">
                    <b>{revenue ? chartMoney(v) : v}</b>
                    <svg
                      aria-hidden="true"
                      height={(v ? Math.max(1, Math.round((100 * v) / max)) : 0) + '%'}
                      width="100%"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                    >
                      <rect x="0" y="0" width="100" height="100" />
                    </svg>
                  </span>
                  <span className="chart-tick">{label}</span>
                </button>
              )
            })}
          </div>
          <p className="chart-caption">
            {revenue ? 'Collected payments' : 'All orders'} by delivery {singleDay ? 'window' : 'date'}
            {grouped ? ' · Dates mark the start of each interval.' : ''}
          </p>
        </>
      )}
    </section>
  )
}

function PaymentSummary({ collected, due, view }) {
  const total = collected + due
  const share = total ? (collected / total) * 100 : 0
  const percent = !total
    ? '—'
    : due && share > 99
      ? '>99%'
      : collected && share < 1
        ? '<1%'
        : Math.round(share) + '%'
  return (
    <section className="dash-payments">
      <h2>Payments</h2>
      <div className="payment-visual">
        <div className="payment-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle
              cx="60"
              cy="60"
              r="51"
              fill="none"
              stroke={total ? '#e8cea2' : '#eee7dc'}
              strokeWidth="14"
            />
            <circle
              cx="60"
              cy="60"
              r="51"
              fill="none"
              stroke="var(--wine)"
              strokeWidth="14"
              pathLength="100"
              strokeDasharray={share + ' 100'}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div>
            <strong>{percent}</strong>
            <span>collected</span>
          </div>
        </div>
        <div className="payment-lines">
          <button onClick={() => view('collected')}>
            <span>Collected</span>
            <b>{money(collected)}</b>
            <ChevronRight size={16} />
          </button>
          <button onClick={() => view('due')}>
            <span>To collect</span>
            <b>{money(due)}</b>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <p className="chart-caption">Food only · Excludes cancelled orders</p>
    </section>
  )
}

export default function Dashboard({ orders, open, showOrders, period, setPeriod, mode, setMode }) {
  const day = today()
  const stats = useMemo(() => overview(orders, period, day), [orders, period, day])
  const { range, pending, buckets } = stats
  const values = {
    orders: stats.orders,
    pending: pending.length,
    ongoing: stats.ongoing,
    collected: money(stats.collected),
  }
  function view(metric, scope = range, label = periods[period]) {
    showOrders({ metric, ...scope, label })
  }
  const first = buckets[0],
    last = buckets.at(-1)
  return (
    <div className="dashboard-overview">
      <div className="dash-period">
        <label>
          <CalendarDays size={16} />
          <select
            aria-label="Delivery dates"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            {Object.entries(periods).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </label>
        <span>
          {range.from
            ? rangeTitle(range.from, range.to)
            : first
              ? rangeTitle(first.from, last.to)
              : 'By delivery date'}
        </span>
      </div>
      <section className="dash-metrics" aria-label="Order summary">
        {metrics.map(([key, label, Icon]) => (
          <button
            data-metric={key}
            className={String(values[key]).length > 5 ? 'metric-wide' : undefined}
            key={key}
            onClick={() => view(key)}
          >
            <span>
              <Icon size={17} />
              {label}
            </span>
            <strong>{values[key]}</strong>
            <ArrowUpRight size={15} className="metric-open" />
          </button>
        ))}
      </section>
      <div className="dash-analysis">
        <OrderChart buckets={buckets} mode={mode} setMode={setMode} view={view} />
        <PaymentSummary collected={stats.collected} due={stats.due} view={view} />
      </div>
      <section className="dash-pending">
        <div className="chart-heading">
          <h2>Awaiting confirmation</h2>
          {pending.length > 0 && (
            <button className="owner-link" onClick={() => view('pending')}>
              View all <ChevronRight size={15} />
            </button>
          )}
        </div>
        {pending.length === 0 ? (
          <p className="dash-clear">
            <CheckCheck size={19} />
            No orders awaiting confirmation.
          </p>
        ) : (
          pending.slice(0, 4).map((order) => (
            <button key={order.id} className="dash-request" onClick={() => open(order)}>
              <span className="request-name">
                <b dir="auto">{order.name}</b>
                <small>
                  {order.id} · {order.source}
                </small>
              </span>
              <span className="request-date">
                {pretty(order.date)} · {windows[order.slot]}
              </span>
              <b className="request-amount">{money(order.total)}</b>
              <ChevronRight size={16} />
            </button>
          ))
        )}
      </section>
    </div>
  )
}

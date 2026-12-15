import React, { useId } from 'react'
import { CalendarDays, Sunrise, Sun, Sunset, Check } from 'lucide-react'
import { today, plus, pretty, windows, arabicWindows } from './shared'

const icons = [Sunrise, Sun, Sunset]

export function Schedule({ value, onChange, compact, lang = 'en', error }) {
  const ar = lang === 'ar'
  const t = (en, arabic) => (ar ? arabic : en)
  const id = useId()
  const first = today()
  const days = [first, plus(first, 1), plus(first, 2)]
  const validDay = Boolean(value.date && value.date >= first)
  const dateError =
    error?.field === 'date'
      ? error.message
      : value.date && !validDay
        ? t('Choose today or a future date.', 'يُرجى اختيار اليوم أو تاريخ لاحق.')
        : ''
  const slotError = error?.field === 'slot' && error.message

  function changeDate(date) {
    onChange({ date, slot: date >= first ? value.slot : -1, time: '' })
  }

  return (
    <section className="schedule" aria-labelledby={id}>
      <h3 id={id}>
        <CalendarDays size={19} />
        {t('Delivery schedule', 'موعد التوصيل')}
      </h3>
      <div className="sch-days" role="group" aria-label={t('Suggested dates', 'تواريخ مقترحة')}>
        {days.map((day, i) => (
          <button
            type="button"
            key={day}
            aria-pressed={value.date === day}
            onClick={() => changeDate(day)}
          >
            {i === 0 ? t('Today', 'اليوم') : i === 1 ? t('Tomorrow', 'غدًا') : pretty(day, lang)}
          </button>
        ))}
      </div>
      <label className="field">
        {t('Delivery date', 'تاريخ التوصيل')}
        <input
          name="date"
          type="date"
          value={value.date || ''}
          required
          min={first}
          onChange={(event) => changeDate(event.target.value)}
          aria-invalid={dateError ? true : undefined}
          aria-describedby={dateError ? id + '-date' : undefined}
        />
      </label>
      {dateError && (
        <p role="alert" id={id + '-date'} className="sch-error">
          {dateError}
        </p>
      )}
      <div
        className="sch-list"
        role="group"
        aria-label={t('Delivery time', 'فترة التوصيل')}
        aria-describedby={slotError ? id + '-slot' : id + '-zone'}
      >
        {(ar ? arabicWindows : windows).map((window, i) => {
          const Icon = icons[i]
          const active = validDay && value.slot === i
          return (
            <button
              key={i}
              type="button"
              disabled={!validDay}
              aria-pressed={active}
              onClick={() => onChange({ slot: i, time: '' })}
            >
              <Icon size={18} />
              <b>{window}</b>
              <span />
              <i>{active && <Check size={13} strokeWidth={3} />}</i>
            </button>
          )
        })}
      </div>
      {slotError && (
        <p role="alert" id={id + '-slot'} className="sch-error">
          {slotError}
        </p>
      )}
      <p className="helper" id={id + '-zone'}>
        {compact
          ? t('Beirut time', 'بتوقيت بيروت')
          : t(
              'Beirut time. Chantaly will confirm your requested window.',
              'بتوقيت بيروت. ستؤكّد شانتالي الموعد المطلوب معك.',
            )}
      </p>
    </section>
  )
}

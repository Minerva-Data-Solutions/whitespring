// Presentation only: a repeat rule (quick-list-goals 07) in words, e.g. «Cada 2 setmanes: dl., dc.».
export interface RepeatRule { freq: 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'quarterly' | 'yearly', interval: number, weekdays?: number[], monthDay?: number | 'last' }

const weekdayName = (n: number, locale: string) => new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 15 + n)))

export function repeatLabel(r: RepeatRule, t: (key: string, named?: Record<string, unknown>, plural?: number) => string, locale: string) {
  const base = t(`repeat.every.${r.freq}`, { n: r.interval }, r.interval)
  if (r.freq === 'weekly' && r.weekdays?.length) return `${base}: ${[...r.weekdays].sort().map(d => weekdayName(d, locale)).join(', ')}`
  if (r.monthDay !== undefined && r.freq !== 'daily' && r.freq !== 'weekdays' && r.freq !== 'weekly') return `${base}, ${r.monthDay === 'last' ? t('repeat.lastDay') : t('repeat.dayN', { n: r.monthDay })}`
  return base
}

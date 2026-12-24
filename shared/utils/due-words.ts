// How the day something is wanted by reads on the client portal (client-portal B1): «Fins al 8 de gener» while it is
// coming, «Havia de ser dilluns» once it has just gone by. Pure: the caller translates the key.

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const format = (date: string, locale: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(utc(date))

/** «8 de gener», and the suffix of the key to use when the article before it takes an apostrophe (days 1 and 11). */
export const longDay = (date: string, locale: string) => ({
  date: format(date, locale, { day: 'numeric', month: 'long' }),
  elided: [1, 11].includes(utc(date).getUTCDate()) ? 'Elided' as const : '' as const,
})

export function dueWording(due: string, today: string, locale: string) {
  const daysAgo = (utc(today).getTime() - utc(due).getTime()) / 86_400_000
  const { date, elided } = longDay(due, locale)
  if (daysAgo <= 0) return { key: `until${elided}` as const, date, late: false }
  // Within the week the name of the day says it better than its number.
  if (daysAgo < 7) return { key: 'wasDay' as const, date: format(due, locale, { weekday: 'long' }), late: true }
  return { key: `was${elided}` as const, date, late: true }
}

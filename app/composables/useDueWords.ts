// The wanted-by day of something the client owes, in words (utils: shared/utils/due-words).
import { dueWording } from '#shared/utils/due-words'

export function useDueWords() {
  const { t, locale } = useI18n()
  const tz = useTz()
  return (due: string) => {
    const { key, date, late } = dueWording(due, todayInTz(tz.value), locale.value)
    return { text: t(`portal.due.${key}`, { date }), late }
  }
}

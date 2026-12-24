// Dates and amounts in the reader's language and the installation's time zone. Presentation only.
export function useFormat() {
  const { locale } = useI18n()
  const tz = useTz()
  const civil = (v: string | Date) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : toZoned(v, tz.value).date)
  return {
    /** Civil date or instant → "20 nov." (with the year when it is not this one). */
    day: (v: string | Date | null | undefined) => (v ? formatDay(civil(v), locale.value, todayInTz(tz.value), false) : '—'),
    /** Instant → "20 nov., 09:27" (with `seconds`, "20 nov., 09:27:05"). */
    when: (v: string | Date | null | undefined, seconds = false) => (v ? formatInstant(v, locale.value, tz.value, seconds) : '—'),
    /** API amount (decimal string) → "4.800,00 €". Unknown stays "—", never 0. */
    money: (amount: string | null | undefined, currency: string) => formatMoney(amount, currency, locale.value),
  }
}

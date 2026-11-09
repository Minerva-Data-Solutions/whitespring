/** A Monday-based week in the installation time zone, kept per view while navigating. */
export function useWeekRange(key: string) {
  const tz = useTz()
  const weekStart = useState(`${key}.week`, () => mondayOf(todayInTz(tz.value)))
  const days = computed(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart.value, i)))
  const range = computed(() => ({
    from: fromZoned(weekStart.value, 0, tz.value).toISOString(),
    to: fromZoned(addDays(weekStart.value, 7), 0, tz.value).toISOString(),
  }))
  return { weekStart, days, range }
}

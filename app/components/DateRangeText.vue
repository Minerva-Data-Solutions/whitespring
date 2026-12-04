<script setup lang="ts">
// A range of civil days said in words next to native date fields (UI review round 2): «Del 6 de setembre al 4 de
// desembre del 2026». A native `input type=date` draws its value in the browser's language (mm/dd/yyyy in an English
// browser), which in a Catalan page reads as another day; this line is never ambiguous. Either end may be empty
// («Des del…», «Fins al…»); nothing when both are, or when a date is not valid. The year goes once when both ends share it.
const props = defineProps<{ from?: string | null, to?: string | null }>()
const { t, locale } = useI18n()
const valid = (v?: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`))
const fmt = (v: string, year: boolean) => new Intl.DateTimeFormat(locale.value, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${v}T00:00:00Z`))
/** Days 1 and 11 take an apostrophe in Catalan («de l'1», «a l'11»): the key with `Elided` says it. */
const key = (base: string, v: string) => (/^(1|11)$/.test(String(Number(v.slice(8)))) ? `common.dateRange.${base}Elided` : `common.dateRange.${base}`)
const text = computed(() => {
  const from = valid(props.from) ? props.from : null
  const to = valid(props.to) ? props.to : null
  if (from && to) {
    if (from === to) return t(key('one', from), { date: fmt(from, true) })
    const sameYear = from.slice(0, 4) === to.slice(0, 4)
    return `${t(key('start', from), { date: fmt(from, !sameYear) })} ${t(key('end', to), { date: fmt(to, true) })}`
  }
  if (from) return t(key('since', from), { date: fmt(from, true) })
  if (to) return t(key('until', to), { date: fmt(to, true) })
  return ''
})
</script>

<template>
  <p v-if="text" class="text-meta muted">{{ text }}</p>
</template>

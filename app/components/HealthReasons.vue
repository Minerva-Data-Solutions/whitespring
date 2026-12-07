<script setup lang="ts">
// Why a portfolio row has its level: one counting signal per line, short name and value, each a link to where it is
// solved (the long detail stays in the `title` and in the project's «Salut» card). The server sends the signals worst
// first, so the first line is the main reason. A not evaluable row says what is missing, the same on every width (a
// project that is not active, just that).
// `collapse` (phones): the first line and every serious one (off track) stay in sight; «N motius més» unfolds the rest.
import type { HealthLevel, HealthSignalView } from '~/composables/useHealth'
type Signal = Omit<HealthSignalView, 'items'>
const props = defineProps<{ projectId: string, level: HealthLevel | null, signals: Signal[], collapse?: boolean }>()
const { t } = useI18n()
const { signalName, short, detail, solveLink } = useHealth()

type Line = { key: string, signal?: Signal, text: string }
const lines = computed<Line[]>(() => {
  const active: Line[] = props.signals.filter(s => s.state === 'active').map(s => ({ key: s.code, signal: s, text: short(s) }))
  if (props.level !== 'not_evaluable') return active
  // Not evaluable: first what is missing, each reason once in the server's order (the project not being active first);
  // then whatever would count once it can be judged.
  // A project that is not active is not evaluable for that reason alone: it is the only one said.
  const seen = new Set<string>()
  const off = props.signals.filter(s => s.state === 'not_evaluable')
  const missing = (off[0]?.reason === 'not_active' ? off.slice(0, 1) : off).map(s => detail(s)).filter(x => !seen.has(x) && seen.add(x))
  return [...missing.map(x => ({ key: x, text: x })), ...active]
})
const shown = (l: Line, i: number) => !props.collapse || i === 0 || l.signal?.level === 'off_track'
const head = computed(() => lines.value.filter(shown))
const rest = computed(() => lines.value.filter((l, i) => !shown(l, i)))
</script>

<template>
  <div class="text-sm">
    <p v-if="!lines.length" class="muted">{{ t('health.portfolio.noReasons') }}</p>
    <template v-else>
      <ul class="flex flex-col gap-1.5">
        <li v-for="l in head" :key="l.key">
          <NuxtLink v-if="l.signal" :to="solveLink(projectId, l.signal.code)" :title="detail(l.signal)" class="group flex flex-col justify-center max-md:min-h-9 rounded-sm">
            <span class="font-semibold group-hover:underline inline-flex items-center gap-1"><AppIcon v-if="l.signal.level === 'off_track'" name="warn" :size="14" />{{ signalName(l.signal.code) }}<span v-if="l.signal.level === 'off_track'" class="text-meta font-bold">· {{ t('health.portfolio.serious') }}</span></span>
            <span class="text-meta muted">{{ l.text }}</span>
          </NuxtLink>
          <span v-else class="muted">{{ l.text }}</span>
        </li>
      </ul>
      <details v-if="rest.length" class="mt-1">
        <summary class="disclosure text-meta">{{ t('health.portfolio.moreReasons', { n: rest.length }, rest.length) }}</summary>
        <ul class="flex flex-col gap-1.5 mt-1">
          <li v-for="l in rest" :key="l.key">
            <NuxtLink v-if="l.signal" :to="solveLink(projectId, l.signal.code)" :title="detail(l.signal)" class="group flex flex-col justify-center max-md:min-h-9 rounded-sm">
              <span class="font-semibold group-hover:underline inline-flex items-center gap-1"><AppIcon v-if="l.signal.level === 'off_track'" name="warn" :size="14" />{{ signalName(l.signal.code) }}<span v-if="l.signal.level === 'off_track'" class="text-meta font-bold">· {{ t('health.portfolio.serious') }}</span></span>
              <span class="text-meta muted">{{ l.text }}</span>
            </NuxtLink>
            <span v-else class="muted">{{ l.text }}</span>
          </li>
        </ul>
      </details>
    </template>
  </div>
</template>

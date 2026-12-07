<script setup lang="ts">
// A rule in words (automatitzacions OR-6): what an agent's proposal would create or change, readable before approving.
interface RuleLike {
  name?: string
  trigger?: { type: string, params?: Record<string, any> }
  conditions?: { field: string, op: 'in' | 'not_in', values: (string | null)[] }[]
  actions?: (Record<string, any> & { kind: string })[]
}
const props = defineProps<{ rule: RuleLike }>()
const { t, te } = useI18n()
const k = (s: string) => s.replace(/\./g, '_')
function val(v: string | null) {
  if (v == null) return t('automations.unassigned')
  for (const key of [`tasks.status.${v}`, `tasks.priorities.${v}`, `automations.actorKinds.${v}`, `requests.kind.${v}`, `requests.status.${v}`, `proposals.status.${v}`]) if (te(key)) return t(key)
  return v
}
const when = computed(() => {
  const tr = props.rule.trigger
  if (!tr) return '—'
  const p = tr.params ?? {}
  const extra = p.frequency ? ` (${t(`automations.frequencies.${p.frequency}`)}, ${p.time})` : p.days !== undefined ? ` (${p.days})` : p.percent !== undefined ? ` (${p.percent} %)` : p.level ? ` (${t(`automations.healthLevels.${p.level === 'off_track' ? 'off_track' : 'at_risk'}`)})` : ''
  return `${te(`automations.events.${k(tr.type)}`) ? t(`automations.events.${k(tr.type)}`) : tr.type}${extra}`
})
const actionText = (a: Record<string, any>) => a.text ?? a.title ?? [a.status, a.priority].filter(Boolean).map(val).join(', ')
</script>

<template>
  <div class="border border-base-300 rounded-sm p-3 text-sm flex flex-col gap-1">
    <p v-if="rule.name" class="font-medium">{{ rule.name }}</p>
    <p><strong>{{ t('automations.when') }}:</strong> {{ when }}</p>
    <p v-if="rule.conditions?.length"><strong>{{ t('automations.if') }}:</strong>
      <span v-for="(c, i) in rule.conditions" :key="i">{{ i ? '; ' : ' ' }}{{ te(`automations.fields.${k(c.field)}`) ? t(`automations.fields.${k(c.field)}`) : c.field }} {{ t(`automations.ops.${c.op}`) }} {{ c.values.map(val).join(', ') }}</span>
    </p>
    <div v-if="rule.actions?.length">
      <strong>{{ t('automations.then') }}:</strong>
      <ol class="list-decimal ps-5">
        <li v-for="(a, i) in rule.actions" :key="i">{{ t(`automations.actions.${k(a.kind)}`) }}<template v-if="actionText(a)">: «{{ actionText(a) }}»</template></li>
      </ol>
    </div>
  </div>
</template>

<script setup lang="ts">
// «Plantilla» in the new-project form and the win dialog (project-templates 03): pick a template, day 0 and a person
// for each role, and ask the server what would be created (`preview: true`: dates on working days, people, warnings).
// Nothing is worked out here: the preview is the server's answer.
export interface TemplateChoice { templateId: string, startDate: string, roles: Record<string, string> }
interface ListItem { id: string, name: string, roles: string[], shared: boolean, mine: boolean }
interface Warning { code: string, count?: number, reason?: string, role?: string, automation?: string }
interface Preview {
  preview: { milestones: { title: string, dueDate: string | null }[], tasks: { key: string, parentKey: string | null, title: string, dueDate: string | null, assigneeName: string | null, role: string | null }[], automations: { name: string }[] } | null
  warnings: Warning[]
}
const props = defineProps<{ areaId: string, name: string, clientId?: string | null, currency?: string | null, planned?: boolean, idPrefix: string }>()
const model = defineModel<TemplateChoice>({ required: true })
const { t, locale } = useI18n()
const toasts = useToasts()

const { data: templates } = useRead<ListItem[]>('/api/v1/project-templates', { lazy: true, default: () => [] })
const { data: people } = useRead<{ id: string, name: string }[]>('/api/v1/users', { lazy: true, default: () => [] })
const chosen = computed(() => templates.value.find(x => x.id === model.value.templateId) ?? null)
const preview = ref<Preview | null>(null)
const loading = ref(false)
let seq = 0

watch(() => model.value.templateId, () => {
  // Roles belong to the template: a new one starts with nobody chosen.
  model.value = { ...model.value, roles: {} }
  preview.value = null
})
// Any change makes the last preview out of date.
watch(() => [model.value.startDate, JSON.stringify(model.value.roles), props.areaId, props.currency], () => { preview.value = null })

function setRole(role: string, userId: string) {
  const roles = { ...model.value.roles }
  if (userId) roles[role] = userId
  else delete roles[role]
  model.value = { ...model.value, roles }
}

async function load() {
  if (!model.value.templateId || !props.areaId) return
  const mine = ++seq
  loading.value = true
  try {
    const r = await $fetch<Preview>(`/api/v1/project-templates/${model.value.templateId}/instantiate` as string, {
      method: 'POST',
      body: { name: props.name.trim() || chosen.value?.name || '—', areaId: props.areaId, clientId: props.clientId || null, currency: props.currency || null, startDate: model.value.startDate || null, roles: model.value.roles, preview: true },
    })
    if (mine === seq) preview.value = r
  }
  catch (e) { if (mine === seq) toasts.error(e) }
  finally { if (mine === seq) loading.value = false }
}

function warning(w: Warning) {
  if (w.code === 'amounts_not_copied') return t(`projectTemplates.warning.amounts_not_copied_${w.reason}`)
  if (w.code === 'moved_to_workday') return t('projectTemplates.warning.moved_to_workday', { count: w.count ?? 0 }, w.count ?? 0)
  return t(`projectTemplates.warning.${w.code}`, { role: w.role ?? '', automation: w.automation ?? '' })
}
// The planned project's budget wins (OR-4): warnings about the template's amounts do not apply there.
const warnings = computed(() => (preview.value?.warnings ?? []).filter(w => !(props.planned && (w.code === 'amounts_not_copied' || w.code === 'hour_bank_without_fee'))))
</script>

<template>
  <fieldset class="sm:col-span-full flex flex-col gap-3">
    <label class="form-control max-w-md"><span class="label">{{ t('projectTemplates.picker.label') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
      <select v-model="model.templateId" class="select select-sm w-full">
        <option value="">{{ t('projectTemplates.picker.none') }}</option>
        <option v-for="x in templates" :key="x.id" :value="x.id">{{ x.name }}{{ x.shared ? '' : ` (${t('projectTemplates.private').toLowerCase()})` }}</option>
      </select>
    </label>
    <template v-if="chosen">
      <p class="text-sm muted">{{ planned ? t('projectTemplates.picker.fromPlanned') : t('projectTemplates.picker.fromTemplate') }}</p>
      <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <label class="form-control"><span class="label">{{ t('projectTemplates.picker.startDate') }}</span>
          <input v-model="model.startDate" type="date" class="input input-sm w-full" :aria-describedby="`${idPrefix}-start-help`">
          <span :id="`${idPrefix}-start-help`" class="text-meta muted mt-1">{{ t('projectTemplates.picker.startHelp') }}</span>
        </label>
      </div>
      <fieldset v-if="chosen.roles.length" class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <legend class="label font-semibold mb-1">{{ t('projectTemplates.picker.rolesLegend') }}</legend>
        <label v-for="r in chosen.roles" :key="r" class="form-control"><span class="label">{{ r }}</span>
          <select :value="model.roles[r] ?? ''" class="select select-sm w-full" @change="setRole(r, ($event.target as HTMLSelectElement).value)">
            <option value="">{{ t('projectTemplates.picker.nobody') }}</option>
            <option v-for="u in people" :key="u.id" :value="u.id">{{ u.name }}</option>
          </select>
        </label>
      </fieldset>
      <div class="flex flex-wrap items-center gap-3">
        <button type="button" class="btn btn-sm" :disabled="!areaId || loading" @click="load"><AppIcon name="search" :size="16" />{{ t('projectTemplates.picker.preview') }}</button>
        <span v-if="!areaId" class="text-sm muted">{{ t('projectTemplates.picker.needArea') }}</span>
      </div>
      <div aria-live="polite" class="text-sm">
        <p v-if="loading" class="muted">{{ t('projectTemplates.picker.checking') }}</p>
        <section v-else-if="preview?.preview" class="rounded-box border border-(--edge) p-3 flex flex-col gap-3" :aria-labelledby="`${idPrefix}-preview-title`">
          <h3 :id="`${idPrefix}-preview-title`" class="font-semibold">{{ t('projectTemplates.picker.previewTitle') }}</h3>
          <ul v-if="warnings.length" class="list-disc pl-5 flex flex-col gap-1" role="list">
            <li v-for="(w, i) in warnings" :key="i">{{ warning(w) }}</li>
          </ul>
          <div v-if="preview.preview.milestones.length">
            <p class="font-semibold">{{ t('projectTemplates.milestones') }}</p>
            <ul class="list-disc pl-5"><li v-for="(m, i) in preview.preview.milestones" :key="i">{{ m.title }} — <span class="num">{{ m.dueDate ? formatDay(m.dueDate, locale) : t('projectTemplates.picker.noDate') }}</span></li></ul>
          </div>
          <div v-if="preview.preview.tasks.length">
            <p class="font-semibold">{{ t('projectTemplates.tasks') }}</p>
            <ul class="list-disc pl-5">
              <li v-for="x in preview.preview.tasks" :key="x.key" :class="{ 'ml-5': x.parentKey }">
                {{ x.title }} — <span class="num">{{ x.dueDate ? formatDay(x.dueDate, locale) : t('projectTemplates.picker.noDate') }}</span><template v-if="x.role"> · {{ x.assigneeName ?? `${x.role}: ${t('projectTemplates.picker.nobody').toLowerCase()}` }}</template>
              </li>
            </ul>
          </div>
          <div v-if="preview.preview.automations.length">
            <p class="font-semibold">{{ t('projectTemplates.automations') }}</p>
            <ul class="list-disc pl-5"><li v-for="(a, i) in preview.preview.automations" :key="i">{{ a.name }} ({{ t('projectTemplates.picker.paused') }})</li></ul>
          </div>
        </section>
      </div>
    </template>
  </fieldset>
</template>

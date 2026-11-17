<script setup lang="ts">
// Sales follow-up of a client (clients-pipeline 02/03): stage (the record's way to move it; Lost asks for a reason),
// sales owner, source and website. Two API calls, each with the record's `version`.
interface SalesClient { id: string, stage: string, lostReason: string | null, lostNote: string | null, salesOwnerId: string | null, source: string | null, website: string | null, version: number }
const props = defineProps<{ client: SalesClient }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const STAGES = ['prospect', 'talking', 'proposal_sent', 'active', 'on_hold', 'lost'] as const
const REASONS = ['price', 'timing', 'competitor', 'no_response', 'other'] as const
const SOURCES = ['referral', 'website', 'social', 'event', 'other'] as const
const { data: people } = await useFetch<{ id: string, name: string, kind: string }[]>('/api/v1/users', { default: () => [] })
const persons = computed(() => people.value.filter(p => p.kind !== 'agent'))

const form = reactive({ stage: '', lostReason: '', lostNote: '', salesOwnerId: '', source: '', website: '', resumeOn: '' })
watchEffect(() => Object.assign(form, {
  stage: props.client.stage, lostReason: props.client.lostReason ?? '', lostNote: props.client.lostNote ?? '',
  salesOwnerId: props.client.salesOwnerId ?? '', source: props.client.source ?? '', website: props.client.website ?? '', resumeOn: '',
}))
const saving = ref(false)
async function save() {
  saving.value = true
  try {
    let version = props.client.version
    if (form.stage !== props.client.stage || (form.stage === 'lost' && (form.lostReason !== (props.client.lostReason ?? '') || form.lostNote !== (props.client.lostNote ?? '')))) {
      const r = await $fetch<{ version: number }>(`/api/v1/clients/${props.client.id}/stage` as string, { method: 'POST', body: { stage: form.stage, version, ...(form.stage === 'lost' ? { lostReason: form.lostReason, lostNote: form.lostNote || null } : {}), ...(form.stage === 'on_hold' && form.resumeOn ? { nextStep: { title: t('nextStep.resume'), dueDate: form.resumeOn } } : {}) } })
      version = r.version
    }
    await $fetch(`/api/v1/clients/${props.client.id}/sales` as string, { method: 'PATCH', body: { salesOwnerId: form.salesOwnerId || null, source: form.source || null, website: form.website.trim() || null, version } })
    toasts.success(t('common.saved'))
    emit('changed')
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <form class="card bg-base-100" aria-labelledby="h-sales" v-submit="save">
    <fieldset class="card-body grid sm:grid-cols-2 gap-4 min-w-0" :disabled="saving">
      <h2 id="h-sales" class="card-title sm:col-span-2">{{ t('pipeline.sales') }}</h2>
      <label class="form-control">
        <span class="label">{{ t('pipeline.stageLabel') }}</span>
        <select v-model="form.stage" class="select select-sm w-full">
          <option v-for="s in STAGES" :key="s" :value="s">{{ t(`pipeline.stage.${s}`) }}</option>
        </select>
      </label>
      <label class="form-control">
        <span class="label">{{ t('pipeline.owner') }}</span>
        <select v-model="form.salesOwnerId" class="select select-sm w-full">
          <option value="">{{ t('pipeline.noOwner') }}</option>
          <option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
      </label>
      <label v-if="form.stage === 'on_hold' && client.stage !== 'on_hold'" class="form-control">
        <span class="label">{{ t('nextStep.resumeOn') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
        <input v-model="form.resumeOn" type="date" class="input input-sm w-full">
      </label>
      <template v-if="form.stage === 'lost'">
        <label class="form-control">
          <span class="label">{{ t('pipeline.lostReason') }}</span>
          <select v-model="form.lostReason" class="select select-sm w-full" required>
            <option value="" disabled>—</option>
            <option v-for="r in REASONS" :key="r" :value="r">{{ t(`pipeline.reason.${r}`) }}</option>
          </select>
        </label>
        <label class="form-control">
          <span class="label">{{ t('pipeline.lostNote') }}</span>
          <input v-model="form.lostNote" maxlength="2000" class="input input-sm w-full">
        </label>
      </template>
      <label class="form-control">
        <span class="label">{{ t('pipeline.sourceLabel') }}</span>
        <select v-model="form.source" class="select select-sm w-full">
          <option value="">—</option>
          <option v-for="s in SOURCES" :key="s" :value="s">{{ t(`pipeline.source.${s}`) }}</option>
        </select>
      </label>
      <label class="form-control">
        <span class="label">{{ t('pipeline.website') }}</span>
        <input v-model="form.website" type="url" placeholder="https://" maxlength="500" class="input input-sm w-full">
      </label>
      <div class="sm:col-span-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button></div>
    </fieldset>
  </form>
</template>

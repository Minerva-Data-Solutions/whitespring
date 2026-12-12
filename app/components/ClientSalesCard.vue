<script setup lang="ts">
// Sales follow-up of a client (clients-pipeline 02/03): sales owner, source and website, in the record's «Dades».
// v0.38.0 (visual-redesign OR-12): the stage moves from the record's header («Canvia l'etapa»), not from here.
interface SalesClient { id: string, salesOwnerId: string | null, source: string | null, website: string | null, version: number }
const props = defineProps<{ client: SalesClient }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const SOURCES = ['referral', 'website', 'social', 'event', 'other'] as const
const { data: people } = await useFetch<{ id: string, name: string, kind: string }[]>('/api/v1/users', { default: () => [] })
const persons = computed(() => people.value.filter(p => p.kind !== 'agent'))

const form = reactive({ salesOwnerId: '', source: '', website: '' })
watchEffect(() => Object.assign(form, { salesOwnerId: props.client.salesOwnerId ?? '', source: props.client.source ?? '', website: props.client.website ?? '' }))
const saving = ref(false)
async function save() {
  saving.value = true
  try {
    await $fetch(`/api/v1/clients/${props.client.id}/sales` as string, { method: 'PATCH', body: { salesOwnerId: form.salesOwnerId || null, source: form.source || null, website: form.website.trim() || null, version: props.client.version } })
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
        <span class="label">{{ t('pipeline.owner') }}</span>
        <select id="sales-owner" v-model="form.salesOwnerId" class="select select-sm w-full">
          <option value="">{{ t('pipeline.noOwner') }}</option>
          <option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
      </label>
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

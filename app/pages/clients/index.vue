<script setup lang="ts">
const { t } = useI18n()
useHead({ title: t('clients.title') })
const toasts = useToasts()
const me = useMe()
const q = usePersistedRef('clients.q', '')
// Light CRM (v0.10.0): every client by stage, as a board or a list; mine or everyone's; inactive ones on request.
const view = usePersistedRef<'board' | 'list' | 'steps'>('clients.view', 'board')
const askedView = useRoute().query.view
useLinkFilters(() => { if (askedView === 'steps') view.value = 'steps' })
const mine = usePersistedRef('clients.mine', false)
const inactive = usePersistedRef('clients.inactive', false)
const { data, refresh, error } = await useFetch('/api/v1/pipeline', { query: computed(() => ({ ownerId: mine.value ? me.value?.id : undefined, includeInactive: inactive.value ? 'true' : undefined })) })
const showNew = ref(false)
const form = reactive({ name: '', email: '' })

async function create() {
  try {
    const c = await $fetch<{ id: string }>('/api/v1/clients', { method: 'POST', body: { name: form.name, email: form.email || null } })
    await navigateTo(`/clients/${c.id}`)
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="t('clients.title')">
      <template #actions><button class="btn btn-primary btn-sm gap-2" :aria-expanded="showNew" aria-controls="new-client" @click="showNew = !showNew"><AppIcon name="plus" :size="16" />{{ t('clients.new') }}</button></template>
    </PageHeader>
    <form v-if="showNew" id="new-client" class="card raised bg-base-100" v-submit="create">
      <div class="card-body gap-5">
        <h2 class="card-title">{{ t('clients.new') }}</h2>
        <div class="grid sm:grid-cols-2 gap-4 max-w-2xl">
          <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('common.email') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.email" type="email" class="input input-sm w-full"></label>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-primary btn-sm">{{ t('common.create') }}</button>
          <button type="button" class="btn btn-ghost btn-sm" @click="showNew = false">{{ t('common.cancel') }}</button>
        </div>
      </div>
    </form>
    <div class="flex flex-wrap gap-3 items-center">
      <div class="join" role="group" :aria-label="t('pipeline.view')">
        <button type="button" class="btn btn-sm join-item" :class="{ 'btn-active': view === 'board' }" :aria-pressed="view === 'board'" @click="view = 'board'">{{ t('pipeline.viewBoard') }}</button>
        <button type="button" class="btn btn-sm join-item" :class="{ 'btn-active': view === 'list' }" :aria-pressed="view === 'list'" @click="view = 'list'">{{ t('pipeline.viewList') }}</button>
        <button type="button" class="btn btn-sm join-item" :class="{ 'btn-active': view === 'steps' }" :aria-pressed="view === 'steps'" @click="view = 'steps'">{{ t('nextStep.title') }}</button>
      </div>
      <template v-if="view !== 'steps'">
      <label class="input input-sm w-full sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
      <label class="flex items-center gap-2 text-sm"><input v-model="mine" type="checkbox" class="checkbox checkbox-sm"> {{ t('pipeline.mine') }}</label>
      <label class="flex items-center gap-2 text-sm"><input v-model="inactive" type="checkbox" class="checkbox checkbox-sm"> {{ t('pipeline.showInactive') }}</label>
      <a href="/api/v1/exports/pipeline.csv" class="btn btn-ghost btn-sm gap-2" download><AppIcon name="download" :size="16" />CSV</a>
      </template>
    </div>
    <NextStepTeamList v-if="view === 'steps'" />
    <LoadError v-else-if="error" @retry="refresh()" />
    <PipelineBoard v-else-if="data" :board="data" :view="view" :q="q" :reload="refresh" />
  </div>
</template>

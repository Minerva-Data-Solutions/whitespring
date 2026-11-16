<script setup lang="ts">
const { t } = useI18n()
useHead({ title: t('clients.title') })
const toasts = useToasts()
const q = usePersistedRef('clients.q', '')
const status = usePersistedRef<'' | 'active' | 'inactive'>('clients.status', 'active')
const { data, refresh, error } = await useFetch('/api/v1/clients', { query: computed(() => ({ q: q.value || undefined, status: status.value || undefined })) })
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
      <label class="input input-sm w-full sm:w-72"><AppIcon name="search" :size="16" /><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
      <select v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option value="">{{ t('common.all') }}</option>
        <option value="active">{{ t('clients.active') }}</option>
        <option value="inactive">{{ t('clients.inactive') }}</option>
      </select>
    </div>
    <div class="card bg-base-100 overflow-x-auto">
      <LoadError v-if="error" @retry="refresh()" />
      <EmptyState v-else-if="!data?.length" icon="clients" :title="t('clients.emptyTitle')" :text="t('clients.emptyText')" />
      <table v-else class="table">
        <thead><tr><th>{{ t('common.name') }}</th><th>{{ t('common.email') }}</th><th>{{ t('common.status') }}</th></tr></thead>
        <tbody>
          <tr v-for="c in data" :key="c.id">
            <td class="min-w-56"><NuxtLink :to="`/clients/${c.id}`" class="link link-hover font-semibold">{{ c.name }}</NuxtLink></td>
            <td><a v-if="c.email" :href="`mailto:${c.email}`" class="link link-hover">{{ c.email }}</a><span v-else class="muted">—</span></td>
            <td><span class="badge badge-sm status-pill" :class="c.status === 'active' ? 'pstatus-active' : 'pstatus-archived'">{{ t(`clients.${c.status}`) }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

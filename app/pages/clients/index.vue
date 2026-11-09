<script setup lang="ts">
const { t } = useI18n()
useHead({ title: t('clients.title') })
const toasts = useToasts()
const q = usePersistedRef('clients.q', '')
const status = usePersistedRef<'' | 'active' | 'inactive'>('clients.status', 'active')
const { data, refresh } = await useFetch('/api/v1/clients', { query: computed(() => ({ q: q.value || undefined, status: status.value || undefined })) })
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
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2">
      <h1 class="text-2xl font-semibold mr-auto">{{ t('clients.title') }}</h1>
      <button class="btn btn-primary btn-sm" @click="showNew = !showNew">{{ t('clients.new') }}</button>
    </div>
    <form v-if="showNew" class="card bg-base-100 border border-base-300" @submit.prevent="create">
      <div class="card-body p-4 grid sm:grid-cols-3 gap-2 items-end">
        <label class="form-control"><span class="label text-sm">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
        <label class="form-control"><span class="label text-sm">{{ t('common.email') }} ({{ t('common.optional') }})</span><input v-model="form.email" type="email" class="input input-sm w-full"></label>
        <button class="btn btn-primary btn-sm">{{ t('common.create') }}</button>
      </div>
    </form>
    <div class="flex flex-wrap gap-2">
      <label class="input input-sm"><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
      <select v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option value="">{{ t('common.all') }}</option>
        <option value="active">{{ t('clients.active') }}</option>
        <option value="inactive">{{ t('clients.inactive') }}</option>
      </select>
    </div>
    <div class="card bg-base-100 border border-base-300 overflow-x-auto">
      <table class="table table-sm">
        <thead><tr><th>{{ t('common.name') }}</th><th>{{ t('common.email') }}</th><th>{{ t('common.status') }}</th></tr></thead>
        <tbody>
          <tr v-if="!data?.length"><td colspan="3" class="opacity-60">{{ t('common.empty') }}</td></tr>
          <tr v-for="c in data" :key="c.id" class="hover">
            <td><NuxtLink :to="`/clients/${c.id}`" class="link link-hover font-medium">{{ c.name }}</NuxtLink></td>
            <td>{{ c.email }}</td>
            <td>{{ t(`clients.${c.status}`) }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

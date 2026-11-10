<script setup lang="ts">
const { t } = useI18n()
useHead({ title: t('projects.title') })
const toasts = useToasts()
const me = useMe()
const statuses = ['draft', 'active', 'on_hold', 'completed', 'archived'] as const
const status = usePersistedRef<string>('projects.status', 'draft,active,on_hold')
const areaId = usePersistedRef('projects.area', '')
const q = usePersistedRef('projects.q', '')
const { data } = await useFetch('/api/v1/projects', { query: computed(() => ({ status: status.value || undefined, areaId: areaId.value || undefined, q: q.value || undefined })) })
const { data: areas } = await useFetch('/api/v1/areas')
const usableAreas = computed(() => (areas.value ?? []).filter(a => a.isMember && !a.archivedAt))
const { data: clients } = await useFetch('/api/v1/clients', { query: { status: 'active' } })

const showNew = ref(false)
const form = reactive({ name: '', areaId: '', clientId: '', dueDate: '', budgetHours: '', agreedAmount: '', contractType: 'fixed_price' as 'fixed_price' | 'hourly', incrementMinutes: 15 })
async function create() {
  try {
    const p = await $fetch<{ id: string }>('/api/v1/projects', {
      method: 'POST',
      body: {
        name: form.name, areaId: form.areaId, clientId: form.clientId || null, dueDate: form.dueDate || null,
        budgetMinutes: form.budgetHours ? Math.round(Number(form.budgetHours) * 60) : null,
        ...(me.value?.canViewFinance && form.agreedAmount && form.contractType === 'fixed_price' ? { agreedAmount: form.agreedAmount } : {}),
        contractType: form.contractType, ...(form.contractType === 'hourly' ? { billingIncrementMinutes: form.incrementMinutes } : {}),
      },
    })
    await navigateTo(`/projects/${p.id}`)
  }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2">
      <h1 class="text-2xl font-semibold mr-auto">{{ t('projects.title') }}</h1>
      <a href="/api/v1/exports/projects.csv" class="btn btn-ghost btn-sm">{{ t('settings.csv') }}</a>
      <button class="btn btn-primary btn-sm" @click="showNew = !showNew">{{ t('projects.new') }}</button>
    </div>
    <form v-if="showNew" class="card bg-base-100 border border-base-300" @submit.prevent="create">
      <div class="card-body p-4 grid sm:grid-cols-3 gap-2 items-end">
        <label class="form-control"><span class="label text-sm">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
        <label class="form-control"><span class="label text-sm">{{ t('common.area') }}</span>
          <select v-model="form.areaId" required class="select select-sm w-full">
            <option value="" disabled>—</option>
            <option v-for="a in usableAreas" :key="a.id" :value="a.id">{{ a.kind === 'personal' ? t('settings.personal') : a.name }}</option>
          </select>
        </label>
        <label class="form-control"><span class="label text-sm">{{ t('common.client') }}</span>
          <select v-model="form.clientId" class="select select-sm w-full">
            <option value="">{{ t('projects.noClient') }}</option>
            <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
          </select>
        </label>
        <label class="form-control"><span class="label text-sm">{{ t('common.dueDate') }}</span><input v-model="form.dueDate" type="date" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label text-sm">{{ t('projects.budgetHours') }} ({{ t('common.optional') }})</span><input v-model="form.budgetHours" type="number" min="0" step="0.25" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label text-sm">{{ t('hourly.contractType') }}</span>
          <select v-model="form.contractType" class="select select-sm w-full">
            <option value="fixed_price">{{ t('hourly.fixed_price') }}</option>
            <option value="hourly">{{ t('hourly.hourly') }}</option>
          </select>
        </label>
        <label v-if="form.contractType === 'hourly'" class="form-control"><span class="label text-sm">{{ t('hourly.rounding') }}</span>
          <select v-model.number="form.incrementMinutes" class="select select-sm w-full">
            <option v-for="m in [1, 6, 15, 30]" :key="m" :value="m">{{ t('hourly.roundTo', { n: m }, m) }}</option>
          </select>
        </label>
        <label v-if="me?.canViewFinance && form.contractType === 'fixed_price'" class="form-control"><span class="label text-sm">{{ t('projects.agreedAmount') }}</span><input v-model="form.agreedAmount" inputmode="decimal" pattern="\d+(\.\d{1,2})?" class="input input-sm w-full"></label>
        <button class="btn btn-primary btn-sm">{{ t('common.create') }}</button>
      </div>
    </form>
    <div class="flex flex-wrap gap-2">
      <label class="input input-sm"><span class="sr-only">{{ t('common.search') }}</span><input v-model="q" type="search" :placeholder="t('common.search')"></label>
      <select v-model="areaId" class="select select-sm w-auto" :aria-label="t('common.area')">
        <option value="">{{ t('common.area') }}: {{ t('common.all') }}</option>
        <option v-for="a in areas?.filter(x => x.isMember)" :key="a.id" :value="a.id">{{ a.kind === 'personal' ? t('settings.personal') : a.name }}</option>
      </select>
      <select v-model="status" class="select select-sm w-auto" :aria-label="t('common.status')">
        <option value="draft,active,on_hold">{{ t('projects.status.active') }} / {{ t('projects.status.on_hold') }}</option>
        <option value="">{{ t('common.all') }}</option>
        <option v-for="s in statuses" :key="s" :value="s">{{ t(`projects.status.${s}`) }}</option>
      </select>
    </div>
    <div class="card bg-base-100 border border-base-300 overflow-x-auto">
      <table class="table table-sm">
        <thead><tr><th>{{ t('common.name') }}</th><th>{{ t('common.client') }}</th><th>{{ t('common.area') }}</th><th>{{ t('common.status') }}</th><th>{{ t('common.dueDate') }}</th><th>{{ t('projects.budgetHours') }}</th></tr></thead>
        <tbody>
          <tr v-if="!data?.length"><td colspan="6" class="opacity-70">{{ t('common.empty') }}</td></tr>
          <tr v-for="p in data" :key="p.id" class="hover">
            <td><NuxtLink :to="`/projects/${p.id}`" class="link link-hover font-medium">{{ p.name }}</NuxtLink></td>
            <td>{{ p.clientName ?? '—' }}</td>
            <td>{{ p.areaKind === 'personal' ? t('settings.personal') : p.areaName }}</td>
            <td>{{ t(`projects.status.${p.status}`) }}</td>
            <td class="font-mono text-xs">{{ p.dueDate ?? '—' }}</td>
            <td>{{ p.budget?.budgetMinutes != null ? formatDuration(p.budget.budgetMinutes * 60) : t('common.unknown') }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

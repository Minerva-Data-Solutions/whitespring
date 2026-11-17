<script setup lang="ts">
// Turn a quick-list item into a project task (quick-list-goals, map notes): a project I can see, who (default me) and
// when (default the item's day). Mounted on demand, so it fetches without suspending.
const props = defineProps<{ title: string, day: string | null }>()
const emit = defineEmits<{ convert: [{ projectId: string, assigneeId: string | null, dueDate: string | null }], cancel: [] }>()
const { t } = useI18n()
const { data: projects } = useFetch<{ id: string, name: string }[]>('/api/v1/projects', { query: { status: 'draft,active,on_hold' }, default: () => [] })
const { data: people } = useFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
const me = useMe()
const form = reactive({ projectId: '', assigneeId: me.value?.id ?? '', dueDate: props.day ?? '' })
</script>

<template>
  <form class="flex flex-col gap-3 border border-[var(--line)] rounded-box p-3" @submit.prevent="emit('convert', { projectId: form.projectId, assigneeId: form.assigneeId || null, dueDate: form.dueDate || null })">
    <p class="text-sm font-semibold">{{ t('quickList.convertTitle', { title }) }}</p>
    <div class="grid gap-3 sm:grid-cols-3">
      <label class="form-control"><span class="label">{{ t('quickList.project') }}</span>
        <select v-model="form.projectId" required class="select select-sm w-full"><option value="" disabled>—</option><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option></select>
      </label>
      <label class="form-control"><span class="label">{{ t('quickList.convertWho') }}</span>
        <select v-model="form.assigneeId" class="select select-sm w-full"><option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option></select>
      </label>
      <label class="form-control"><span class="label">{{ t('quickList.convertDue') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.dueDate" type="date" class="input input-sm w-full"></label>
    </div>
    <p class="text-meta muted">{{ t('quickList.convertHelp') }}</p>
    <div class="flex gap-2"><button class="btn btn-primary btn-sm">{{ t('quickList.convert') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="emit('cancel')">{{ t('common.cancel') }}</button></div>
  </form>
</template>

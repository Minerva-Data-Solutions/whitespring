<script setup lang="ts">
// Fields of a quick-list item besides its title (quick-list-goals 02): day (empty = no day), note (Markdown) and
// optional links to a client or a project, and how it repeats. Mounted on demand, so it fetches without suspending.
import type { RepeatRule } from '~/utils/repeat'
export interface QuickDraft { title: string, day: string, note: string, clientId: string, projectId: string, repeat: RepeatRule | null }
const model = defineModel<QuickDraft>({ required: true })
defineProps<{ withTitle?: boolean, withRepeat?: boolean }>()
const { t } = useI18n()
const { data: clients } = useFetch<{ id: string, name: string }[]>('/api/v1/clients', { default: () => [] })
const { data: projects } = useFetch<{ id: string, name: string }[]>('/api/v1/projects', { query: { status: 'draft,active,on_hold' }, default: () => [] })
</script>

<template>
  <div class="grid gap-3 sm:grid-cols-2">
    <label v-if="withTitle" class="form-control sm:col-span-2"><span class="label">{{ t('quickList.what') }}</span><input v-model="model.title" required maxlength="300" class="input input-sm w-full"></label>
    <label class="form-control"><span class="label">{{ t('quickList.day') }} <span class="font-normal muted">({{ t('quickList.dayHelp') }})</span></span><input v-model="model.day" type="date" class="input input-sm w-full"></label>
    <label class="form-control sm:col-span-2"><span class="label">{{ t('quickList.note') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="model.note" rows="3" maxlength="20000" class="textarea textarea-sm w-full" /></label>
    <label class="form-control"><span class="label">{{ t('quickList.client') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
      <select v-model="model.clientId" class="select select-sm w-full"><option value="">—</option><option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option></select>
    </label>
    <label class="form-control"><span class="label">{{ t('quickList.project') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
      <select v-model="model.projectId" class="select select-sm w-full"><option value="">—</option><option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option></select>
    </label>
    <div v-if="withRepeat" class="sm:col-span-2"><RepeatFields v-model="model.repeat" /></div>
    <p class="sm:col-span-2 text-meta muted">{{ t('quickList.private') }}</p>
  </div>
</template>

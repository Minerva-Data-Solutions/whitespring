<script setup lang="ts">
const props = defineProps<{ resource: 'clients' | 'projects', resourceId: string, links: { id: string, provider: string, label: string | null, url: string }[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const form = reactive({ provider: 'notion' as 'notion' | 'akaunting' | 'other', label: '', url: '' })
async function add() {
  try {
    await $fetch(`/api/v1/${props.resource}/${props.resourceId}/external-refs`, { method: 'POST', body: { ...form, label: form.label || null } })
    Object.assign(form, { label: '', url: '' })
    emit('changed')
  }
  catch (e) { toasts.error(e) }
}
async function remove(id: string) {
  try { await $fetch(`/api/v1/external-refs/${id}`, { method: 'DELETE' }); emit('changed') }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <section class="card bg-base-100 border border-base-300" aria-labelledby="h-links">
    <div class="card-body p-4">
      <h2 id="h-links" class="card-title text-base">{{ t('projects.links') }}</h2>
      <ul>
        <li v-for="l in links" :key="l.id" class="py-1 flex items-center gap-2">
          <span class="badge badge-sm">{{ l.provider }}</span>
          <a :href="l.url" target="_blank" rel="noopener noreferrer" class="link truncate flex-1">{{ l.label || l.url }}</a>
          <button class="btn btn-ghost btn-xs" @click="remove(l.id)">{{ t('common.remove') }}</button>
        </li>
      </ul>
      <form class="flex flex-wrap gap-2 mt-2" @submit.prevent="add">
        <select v-model="form.provider" class="select select-sm w-auto" :aria-label="t('common.provider')">
          <option value="notion">Notion</option><option value="akaunting">Akaunting</option><option value="other">Altre</option>
        </select>
        <input v-model="form.label" class="input input-sm w-32" :placeholder="t('common.label')" :aria-label="t('common.label')">
        <input v-model="form.url" type="url" required class="input input-sm flex-1 min-w-40" placeholder="https://" :aria-label="t('common.url')">
        <button class="btn btn-sm">{{ t('projects.addLink') }}</button>
      </form>
    </div>
  </section>
</template>

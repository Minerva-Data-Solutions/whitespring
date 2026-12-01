<script setup lang="ts">
// `bare`: a row of a shared surface (project → Configuració) instead of a card of its own.
const props = defineProps<{ resource: 'clients' | 'projects', resourceId: string, links: { id: string, provider: string, label: string | null, url: string }[], bare?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const toasts = useToasts()
const form = reactive({ provider: 'notion' as 'notion' | 'akaunting' | 'other', label: '', url: '' })
// The form opens on demand («Afegeix un enllaç»): an empty form is not shown where there may never be a link.
const adding = ref(false)
const fid = useId()
function openAdd() { adding.value = true; nextTick(() => document.getElementById(`${fid}-provider`)?.focus()) }
function closeAdd() { adding.value = false; nextTick(() => document.getElementById(`${fid}-open`)?.focus()) }
useUnsavedForm(() => adding.value && !!(form.label || form.url))
const discard = useDiscard()
async function escAdd() { if (await discard(!!(form.label || form.url))) closeAdd() }
async function add() {
  try {
    await $fetch(`/api/v1/${props.resource}/${props.resourceId}/external-refs` as string, { method: 'POST', body: { ...form, label: form.label || null } })
    Object.assign(form, { label: '', url: '' })
    emit('changed')
    closeAdd()
  }
  catch (e) { toasts.error(e) }
}
async function remove(id: string) {
  try { await $fetch(`/api/v1/external-refs/${id}`, { method: 'DELETE' }); emit('changed') }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <section :class="bare ? 'py-4 first:pt-0 last:pb-0 border-t border-[var(--line)] first:border-t-0' : 'card bg-base-100'" aria-labelledby="h-links">
    <div class="flex flex-col gap-3" :class="{ 'card-body': !bare }">
      <component :is="bare ? 'h3' : 'h2'" id="h-links" :class="bare ? 'font-semibold' : 'card-title'">{{ t('projects.links') }}</component>
      <ul v-if="links.length" class="rows">
        <li v-for="l in links" :key="l.id" class="flex items-center gap-2">
          <span class="badge badge-sm">{{ l.provider }}</span>
          <a :href="l.url" target="_blank" rel="noopener noreferrer" class="link truncate flex-1 min-w-0">{{ l.label || l.url }}</a>
          <button class="btn btn-ghost btn-sm" :aria-label="`${t('common.remove')}: ${l.label || l.url}`" @click="remove(l.id)">{{ t('common.remove') }}</button>
        </li>
      </ul>
      <p v-if="!links.length && !adding" class="text-sm muted">{{ t('projectView.noLinks') }}</p>
      <button v-if="!adding" :id="`${fid}-open`" type="button" class="btn btn-sm gap-2 self-start" :aria-expanded="false" @click="openAdd"><AppIcon name="plus" :size="16" />{{ t('projects.addLink') }}</button>
      <!-- New link: labelled fields (not only placeholders). -->
      <form v-else class="grid gap-3 sm:grid-cols-[9rem_10rem_minmax(0,1fr)] items-end" :class="{ 'pt-3 border-t border-[var(--line)]': links.length }" v-submit="add" @keydown.esc.prevent="escAdd">
        <label class="form-control"><span class="label">{{ t('common.provider') }}</span>
          <select :id="`${fid}-provider`" v-model="form.provider" class="select select-sm w-full">
            <option value="notion">Notion</option><option value="akaunting">Akaunting</option><option value="other">{{ t('projectView.otherProvider') }}</option>
          </select>
        </label>
        <label class="form-control"><span class="label">{{ t('common.label') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.label" class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('common.url') }}</span><input v-model="form.url" type="url" required class="input input-sm w-full" placeholder="https://"></label>
        <div class="sm:col-span-3 flex gap-2"><button class="btn btn-primary btn-sm">{{ t('projects.addLink') }}</button><button type="button" class="btn btn-ghost btn-sm" @click="closeAdd">{{ t('common.cancel') }}</button></div>
      </form>
    </div>
  </section>
</template>

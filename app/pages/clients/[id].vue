<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const toasts = useToasts()
const me = useMe()
const id = String(route.params.id)
const { data: client, refresh, error } = await useFetch(`/api/v1/clients/${id}`)
useHead({ title: () => client.value?.name ?? t('clients.title') })

const form = reactive({ name: '', legalName: '', taxId: '', email: '', phone: '', status: 'active' as 'active' | 'inactive', notes: '' })
watchEffect(() => {
  if (!client.value) return
  Object.assign(form, { name: client.value.name, legalName: client.value.legalName ?? '', taxId: client.value.taxId ?? '', email: client.value.email ?? '', phone: client.value.phone ?? '', status: client.value.status, notes: client.value.notes ?? '' })
})
const nul = (s: string) => (s.trim() ? s.trim() : null)

async function save() {
  try {
    await $fetch(`/api/v1/clients/${id}`, { method: 'PUT', body: { ...form, legalName: nul(form.legalName), taxId: nul(form.taxId), email: nul(form.email), phone: nul(form.phone), notes: nul(form.notes) } })
    toasts.success(t('common.saved'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
}

const contact = reactive({ name: '', email: '', phone: '', role: '' })
async function addContact() {
  try {
    await $fetch(`/api/v1/clients/${id}/contacts`, { method: 'POST', body: { name: contact.name, email: nul(contact.email), phone: nul(contact.phone), role: nul(contact.role) } })
    Object.assign(contact, { name: '', email: '', phone: '', role: '' })
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
async function removeContact(cid: string) {
  if (!confirm(t('common.confirmDelete'))) return
  try { await $fetch(`/api/v1/clients/${id}/contacts/${cid}`, { method: 'DELETE' }); await refresh() }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <div v-if="error" role="alert" class="alert">{{ t('errors.not_found') }}</div>
  <div v-else-if="client" class="flex flex-col gap-4">
    <NuxtLink to="/clients" class="link text-sm">← {{ t('clients.title') }}</NuxtLink>
    <h1 class="text-2xl font-semibold">{{ client.name }}</h1>
    <div class="grid gap-4 lg:grid-cols-2">
      <form class="card bg-base-100 border border-base-300" @submit.prevent="save">
        <div class="card-body p-4 grid sm:grid-cols-2 gap-2">
          <label class="form-control"><span class="label text-sm">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('clients.legalName') }}</span><input v-model="form.legalName" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('clients.taxId') }}</span><input v-model="form.taxId" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('common.email') }}</span><input v-model="form.email" type="email" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('common.phone') }}</span><input v-model="form.phone" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label text-sm">{{ t('common.status') }}</span>
            <select v-model="form.status" class="select select-sm w-full"><option value="active">{{ t('clients.active') }}</option><option value="inactive">{{ t('clients.inactive') }}</option></select>
          </label>
          <label class="form-control sm:col-span-2"><span class="label text-sm">{{ t('common.notes') }}</span><textarea v-model="form.notes" class="textarea textarea-sm w-full" rows="2" /></label>
          <div class="sm:col-span-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button></div>
        </div>
      </form>
      <section class="card bg-base-100 border border-base-300" aria-labelledby="h-contacts">
        <div class="card-body p-4">
          <h2 id="h-contacts" class="card-title text-base">{{ t('clients.contacts') }}</h2>
          <ul class="divide-y divide-base-200">
            <li v-for="c in client.contacts" :key="c.id" class="py-2 flex items-center gap-2">
              <div class="flex-1 min-w-0"><div class="font-medium">{{ c.name }} <span v-if="c.role" class="opacity-60 text-sm">· {{ c.role }}</span></div><div class="text-xs opacity-70">{{ [c.email, c.phone].filter(Boolean).join(' · ') }}</div></div>
              <button class="btn btn-ghost btn-xs" @click="removeContact(c.id)">{{ t('common.delete') }}</button>
            </li>
          </ul>
          <form class="grid sm:grid-cols-2 gap-2 mt-2" @submit.prevent="addContact">
            <input v-model="contact.name" required class="input input-sm" :placeholder="t('common.name')" :aria-label="t('common.name')">
            <input v-model="contact.role" class="input input-sm" :placeholder="t('common.role')" :aria-label="t('common.role')">
            <input v-model="contact.email" type="email" class="input input-sm" :placeholder="t('common.email')" :aria-label="t('common.email')">
            <input v-model="contact.phone" class="input input-sm" :placeholder="t('common.phone')" :aria-label="t('common.phone')">
            <button class="btn btn-sm sm:col-span-2">{{ t('clients.newContact') }}</button>
          </form>
        </div>
      </section>
      <section class="card bg-base-100 border border-base-300" aria-labelledby="h-cprojects">
        <div class="card-body p-4">
          <h2 id="h-cprojects" class="card-title text-base">{{ t('clients.projects') }}</h2>
          <p v-if="!client.projects.length" class="opacity-60 text-sm">{{ t('clients.noProjects') }}</p>
          <ul><li v-for="p in client.projects" :key="p.id" class="py-1"><NuxtLink :to="`/projects/${p.id}`" class="link link-hover">{{ p.name }}</NuxtLink> <span class="text-xs opacity-60">{{ t(`projects.status.${p.status}`) }}</span></li></ul>
        </div>
      </section>
      <ExternalLinks resource="clients" :resource-id="id" :links="client.externalRefs" @changed="refresh" />
      <ClientAccess v-if="me?.canPublish" :client-id="id" :projects="client.projects" />
    </div>
  </div>
</template>

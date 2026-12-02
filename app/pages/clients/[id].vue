<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const toasts = useToasts()
const timeline = ref<{ refresh: () => Promise<unknown>, refreshStages: () => Promise<unknown> } | null>(null)
const steps = ref<{ refresh: () => Promise<unknown> } | null>(null)
const me = useMe()
const id = String(route.params.id)
const { data: client, refresh, error } = await useFetch(`/api/v1/clients/${id}`)
useHead({ title: () => client.value?.name ?? t('clients.title') })

const form = reactive({
  name: '', legalName: '', taxId: '', email: '', phone: '', status: 'active' as 'active' | 'inactive', notes: '',
  // Fiscal data (accounting-invoicing OR-1): who an invoice is addressed to.
  addressLine1: '', addressLine2: '', postalCode: '', city: '', region: '', country: '', isBusiness: true, billingEmail: '', dueDays: '' as number | '',
})
watchEffect(() => {
  const c = client.value
  if (!c) return
  Object.assign(form, {
    name: c.name, legalName: c.legalName ?? '', taxId: c.taxId ?? '', email: c.email ?? '', phone: c.phone ?? '', status: c.status, notes: c.notes ?? '',
    addressLine1: c.addressLine1 ?? '', addressLine2: c.addressLine2 ?? '', postalCode: c.postalCode ?? '', city: c.city ?? '', region: c.region ?? '',
    country: c.country ?? '', isBusiness: c.isBusiness, billingEmail: c.billingEmail ?? '', dueDays: c.dueDays ?? '',
  })
})
const nul = (s: string) => (s.trim() ? s.trim() : null)

async function save() {
  try {
    await $fetch(`/api/v1/clients/${id}`, { method: 'PUT', body: {
      ...form, legalName: nul(form.legalName), taxId: nul(form.taxId), email: nul(form.email), phone: nul(form.phone), notes: nul(form.notes),
      addressLine1: nul(form.addressLine1), addressLine2: nul(form.addressLine2), postalCode: nul(form.postalCode), city: nul(form.city), region: nul(form.region),
      country: nul(form.country.toUpperCase()), billingEmail: nul(form.billingEmail), dueDays: form.dueDays === '' ? null : Number(form.dueDays),
    } })
    toasts.success(t('common.saved'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
}

const contact = reactive({ name: '', email: '', phone: '', role: '' })
async function addContact() {
  try {
    await $fetch(`/api/v1/clients/${id}/contacts` as string, { method: 'POST', body: { name: contact.name, email: nul(contact.email), phone: nul(contact.phone), role: nul(contact.role) } })
    Object.assign(contact, { name: '', email: '', phone: '', role: '' })
    await refresh()
  }
  catch (e) { toasts.error(e) }
}
const { confirm } = useConfirm()
async function removeContact(cid: string) {
  if (!await confirm({ title: t('clients.deleteContactTitle'), text: client.value?.contacts.find(c => c.id === cid)?.name, confirmLabel: t('common.delete'), danger: true })) return
  try { await $fetch(`/api/v1/clients/${id}/contacts/${cid}` as string, { method: 'DELETE' }); await refresh() }
  catch (e) { toasts.error(e) }
}
</script>

<template>
  <PageError v-if="error" :error="error" :back="{ to: '/clients', label: t('clients.title') }" @retry="refresh()" />
  <div v-else-if="client" class="flex flex-col gap-4 sm:gap-6">
    <PageHeader :title="client.name" :back="{ to: '/clients', label: t('clients.title') }" />
    <div class="grid gap-6 lg:grid-cols-2 items-start">
      <ClientSalesCard :client="client" @changed="refresh(); timeline?.refreshStages(); steps?.refresh()" />
      <ClientNextSteps ref="steps" :client-id="id" :projects="client.projects" @changed="timeline?.refresh()" />
      <PlannedProjects :client="client" @changed="refresh(); timeline?.refreshStages()" />
      <ClientAccounting v-if="me?.canManageAccounting" :client-id="id" />
      <form class="card bg-base-100" v-submit="save">
        <div class="card-body grid sm:grid-cols-2 gap-4">
          <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('clients.legalName') }}</span><input v-model="form.legalName" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('clients.taxId') }}</span><input v-model="form.taxId" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('common.email') }}</span><input v-model="form.email" type="email" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('common.phone') }}</span><input v-model="form.phone" class="input input-sm w-full"></label>
          <label class="form-control"><span class="label">{{ t('common.status') }}</span>
            <select v-model="form.status" class="select select-sm w-full"><option value="active">{{ t('clients.active') }}</option><option value="inactive">{{ t('clients.inactive') }}</option></select>
          </label>
          <label class="form-control sm:col-span-2"><span class="label">{{ t('common.notes') }}</span><textarea v-model="form.notes" class="textarea textarea-sm w-full" rows="2" /></label>
          <fieldset class="sm:col-span-2 grid sm:grid-cols-2 gap-4 pt-4 border-t border-[var(--line)]">
            <legend class="font-semibold float-left w-full mb-1">{{ t('clients.billingTitle') }}</legend>
            <label class="flex items-center gap-2 cursor-pointer text-sm sm:col-span-2"><input v-model="form.isBusiness" type="checkbox" class="checkbox checkbox-sm">{{ t('clients.isBusiness') }}</label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.address1') }}</span><input v-model="form.addressLine1" class="input input-sm w-full"></label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.address2') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.addressLine2" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('accounting.postalCode') }}</span><input v-model="form.postalCode" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('accounting.city') }}</span><input v-model="form.city" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('accounting.region') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.region" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('settings.country') }}</span><input v-model="form.country" pattern="[A-Za-z]{2}" maxlength="2" class="input input-sm w-full uppercase"></label>
            <label class="form-control"><span class="label">{{ t('clients.billingEmail') }}</span><input v-model="form.billingEmail" type="email" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('clients.dueDays') }}</span><input v-model.number="form.dueDays" type="number" min="0" max="365" class="input input-sm w-full" :placeholder="t('clients.dueDaysDefault')"></label>
          </fieldset>
          <div class="sm:col-span-2"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button></div>
        </div>
      </form>
      <section class="card bg-base-100" aria-labelledby="h-contacts">
        <div class="card-body">
          <h2 id="h-contacts" class="card-title">{{ t('clients.contacts') }}</h2>
          <p v-if="!client.contacts.length" class="text-sm muted">{{ t('clients.noContacts') }}</p>
          <ul v-else class="rows">
            <li v-for="c in client.contacts" :key="c.id" class="flex items-center gap-2">
              <div class="flex-1 min-w-0"><div class="font-semibold">{{ c.name }} <span v-if="c.role" class="text-sm muted">· {{ c.role }}</span></div><div class="text-meta muted">{{ [c.email, c.phone].filter(Boolean).join(' · ') }}</div></div>
              <button class="btn btn-ghost btn-sm" @click="removeContact(c.id)">{{ t('common.delete') }}</button>
            </li>
          </ul>
          <form class="grid sm:grid-cols-2 gap-3 mt-3 pt-4 border-t border-[var(--line)]" v-submit="addContact">
            <input v-model="contact.name" required class="input input-sm" :placeholder="t('common.name')" :aria-label="t('common.name')">
            <input v-model="contact.role" class="input input-sm" :placeholder="t('common.role')" :aria-label="t('common.role')">
            <input v-model="contact.email" type="email" class="input input-sm" :placeholder="t('common.email')" :aria-label="t('common.email')">
            <input v-model="contact.phone" class="input input-sm" :placeholder="t('common.phone')" :aria-label="t('common.phone')">
            <button class="btn btn-sm sm:col-span-2">{{ t('clients.newContact') }}</button>
          </form>
        </div>
      </section>
      <section class="card bg-base-100" aria-labelledby="h-cprojects">
        <div class="card-body">
          <h2 id="h-cprojects" class="card-title">{{ t('clients.projects') }}</h2>
          <p v-if="!client.projects.length" class="text-sm muted">{{ t('clients.noProjects') }}</p>
          <ul class="rows"><li v-for="p in client.projects" :key="p.id" class="flex items-center gap-3"><NuxtLink :to="`/projects/${p.id}`" class="link link-hover font-semibold mr-auto">{{ p.name }}</NuxtLink><ProjectStatusBadge :status="p.status" /></li></ul>
        </div>
      </section>
      <ExternalLinks resource="clients" :resource-id="id" :links="client.externalRefs" @changed="refresh" />
      <ClientAccess v-if="me?.canPublish" :client-id="id" :projects="client.projects" />
      <ClientTimeline ref="timeline" :client-id="id" :contacts="client.contacts" :reload-client="refresh" @step-created="steps?.refresh()" />
    </div>
  </div>
</template>

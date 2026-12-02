<script setup lang="ts">
// «Desa com a plantilla» (project-templates OR-2/OR-5): a name, what goes in (descriptions, budget and contract,
// automations) and the role each assignee plays — their name by default. The server takes only what this person
// sees of the project; amounts only with the finance permission. The new template is private and opens next.
// `bare`: a row of a shared surface (project → Configuració) instead of a card of its own.
const props = defineProps<{ projectId: string, projectName: string, assignees: { id: string, name: string }[], bare?: boolean }>()
const { t } = useI18n()
const toasts = useToasts()
const me = useMe()
const dialog = ref<HTMLDialogElement>()
const opener = ref<HTMLButtonElement>()
const isOpen = ref(false)
const busy = ref(false)
const form = reactive({ name: '', descriptions: true, budget: true, automations: true, roles: {} as Record<string, string> })
let key = ''

async function open() {
  Object.assign(form, { name: props.projectName, descriptions: true, budget: true, automations: true, roles: Object.fromEntries(props.assignees.map(u => [u.id, u.name])) })
  key = newKey()
  isOpen.value = true
  await nextTick()
  dialog.value?.showModal()
}

async function save() {
  if (busy.value) return
  busy.value = true
  try {
    const r = await $fetch<{ id: string, omitted: unknown[] }>(`/api/v1/projects/${props.projectId}/save-as-template` as string, {
      method: 'POST', headers: { 'Idempotency-Key': key },
      body: {
        name: form.name, include: { descriptions: form.descriptions, budget: form.budget, automations: form.automations },
        roles: Object.fromEntries(props.assignees.map(u => [u.id, form.roles[u.id]?.trim() || null])),
      },
    })
    toasts.success(t('projectTemplates.save.done'))
    if (r.omitted.length) toasts.warning(t('projectTemplates.save.omitted'))
    isOpen.value = false
    dialog.value?.close()
    await navigateTo(`/projects/templates/${r.id}`)
  }
  catch (e) { toasts.error(e); key = newKey() }
  finally { busy.value = false }
}
</script>

<template>
  <section :class="bare ? 'py-4 first:pt-0 last:pb-0 border-t border-[var(--line)] first:border-t-0' : 'card bg-base-100'" aria-labelledby="save-template-heading">
    <div :class="bare ? 'flex flex-wrap items-start gap-x-4 gap-y-2' : 'card-body'">
      <div class="flex-1 basis-56 min-w-0 flex flex-col gap-1">
        <component :is="bare ? 'h3' : 'h2'" id="save-template-heading" :class="bare ? 'font-semibold' : 'card-title'">{{ t('projectTemplates.save.card') }}</component>
        <p class="text-sm" :class="{ muted: bare }">{{ t('projectTemplates.save.cardHelp') }}</p>
      </div>
      <div><button ref="opener" type="button" class="btn btn-sm" @click="open">{{ t('projectTemplates.save.open') }}</button></div>
    </div>
  </section>
  <Teleport to="body">
    <dialog ref="dialog" class="modal" aria-labelledby="save-template-title" @close="isOpen = false; opener?.focus()">
      <form v-if="isOpen" class="modal-box flex flex-col gap-4 max-w-lg" @submit.prevent="save">
        <div>
          <h2 id="save-template-title" class="section-title">{{ t('projectTemplates.save.title') }}</h2>
          <p class="text-sm muted mt-1">{{ t('projectTemplates.save.help') }}</p>
        </div>
        <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required maxlength="200" class="input input-sm w-full" autofocus></label>
        <fieldset class="flex flex-col gap-1">
          <legend class="label font-semibold mb-1">{{ t('projectTemplates.save.include') }}</legend>
          <label class="label cursor-pointer justify-start gap-2"><input v-model="form.descriptions" type="checkbox" class="checkbox checkbox-sm">{{ t('projectTemplates.save.descriptions') }}</label>
          <label class="label cursor-pointer justify-start gap-2"><input v-model="form.budget" type="checkbox" class="checkbox checkbox-sm">{{ me?.canViewFinance ? t('projectTemplates.save.budget') : t('projectTemplates.save.budgetNoFinance') }}</label>
          <label class="label cursor-pointer justify-start gap-2"><input v-model="form.automations" type="checkbox" class="checkbox checkbox-sm">{{ t('projectTemplates.save.automations') }}</label>
        </fieldset>
        <fieldset class="flex flex-col gap-2">
          <legend class="label font-semibold mb-1">{{ t('projectTemplates.save.roles') }}</legend>
          <p class="text-sm muted">{{ assignees.length ? t('projectTemplates.save.rolesHelp') : t('projectTemplates.save.noPeople') }}</p>
          <label v-for="u in assignees" :key="u.id" class="form-control"><span class="label">{{ u.name }}</span><input v-model="form.roles[u.id]" maxlength="60" class="input input-sm w-full"></label>
        </fieldset>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="dialog?.close()">{{ t('common.cancel') }}</button>
          <button class="btn btn-primary btn-sm" :disabled="busy">{{ t('projectTemplates.save.confirm') }}</button>
        </div>
      </form>
      <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
// Configuració → Integracions → «Assistent» (agent-chat 07, OR-6), for admins: what the environment offers (never the
// key), the switch with the data notice, the monthly limits and retention, and the usage of a month per person — counts
// and cost only, never what was said.
interface Settings {
  enabled: boolean, codexEnabled: boolean, monthlyLimit: string | null, personLimit: string | null, retentionDays: number | null, noticeAcceptedAt: string | null, version: number
  environment: { api: { provider: string, baseUrl: string, model: string, priced: boolean, currency: string } | null, codex: boolean }
}
interface Usage { month: string, currency: string | null, people: { userId: string, name: string, turns: number, tokensIn: number, tokensOut: number, cost: string | null }[] }
const { t } = useI18n()
const toasts = useToasts()
const { day } = useFormat()

const thisMonth = new Date().toISOString().slice(0, 7)
const month = ref(thisMonth)
const [{ data: s, refresh, error }, { data: usage }] = await Promise.all([
  useRead<Settings>('/api/v1/assistant/settings'),
  useRead<Usage>('/api/v1/assistant/usage', { query: computed(() => ({ month: month.value })) }),
])

const form = reactive({ enabled: false, codexEnabled: false, monthlyLimit: '', personLimit: '', retentionDays: '' as string | number, accept: false })
watch(s, (v) => {
  if (!v) return
  Object.assign(form, { enabled: v.enabled, codexEnabled: v.codexEnabled, monthlyLimit: plain(v.monthlyLimit), personLimit: plain(v.personLimit), retentionDays: v.retentionDays ?? '', accept: false })
}, { immediate: true })
/** 50.000000 → 50 (the API keeps six decimals). */
function plain(v: string | null) { return v === null ? '' : v.replace(/\.?0+$/, '') }
const turningOn = computed(() => form.enabled && !s.value?.enabled)
const hasWay = computed(() => !!s.value && (!!s.value.environment.api || s.value.environment.codex))
const unit = computed(() => (s.value?.environment.api?.priced ? s.value.environment.api.currency : t('assistantAdmin.tokens')))
const saving = ref(false)
/** Six decimals from the API, shown with four (a string cut, never a float). */
const money4 = (v: string) => v.slice(0, v.indexOf('.') + 5)

async function save() {
  if (!s.value) return
  if (turningOn.value && !form.accept) { toasts.error(t('errors.assistant_notice_required')); return }
  saving.value = true
  try {
    const n = (v: string | number) => (String(v).trim() === '' ? null : String(v).trim().replace(',', '.'))
    await $fetch('/api/v1/assistant/settings', { method: 'PUT', body: {
      version: s.value.version, enabled: form.enabled, codexEnabled: form.codexEnabled,
      monthlyLimit: n(form.monthlyLimit), personLimit: n(form.personLimit),
      retentionDays: n(form.retentionDays) === null ? null : Number(form.retentionDays), ...(turningOn.value ? { acceptNotice: true } : {}),
    } })
    toasts.success(t('common.saved'))
    await refresh()
  }
  catch (e) { toasts.error(e) }
  finally { saving.value = false }
}
</script>

<template>
  <section class="card bg-base-100" aria-labelledby="assistant-admin-title">
    <LoadError v-if="error" @retry="refresh()" />
    <form v-else-if="s" class="card-body gap-4" v-submit="save">
      <div>
        <h2 id="assistant-admin-title" class="section-title flex items-center gap-2"><AppIcon name="spark" :size="18" />{{ t('assistantAdmin.title') }}</h2>
        <p class="text-sm muted">{{ t('assistantAdmin.help') }}</p>
      </div>
      <dl class="grid sm:grid-cols-[12rem_1fr] gap-x-4 gap-y-1 text-sm">
        <dt class="font-semibold">{{ t('assistantAdmin.api') }}</dt>
        <dd v-if="s.environment.api">{{ t('assistantAdmin.apiOn', { provider: s.environment.api.provider, url: s.environment.api.baseUrl, model: s.environment.api.model }) }}<span v-if="!s.environment.api.priced" class="muted"> · {{ t('assistantAdmin.noPrices') }}</span></dd>
        <dd v-else class="muted">{{ t('assistantAdmin.apiOff') }}</dd>
        <dt class="font-semibold">{{ t('assistantAdmin.codex') }}</dt>
        <dd :class="s.environment.codex ? '' : 'muted'">{{ s.environment.codex ? t('assistantAdmin.codexOn') : t('assistantAdmin.codexOff') }}</dd>
      </dl>
      <p v-if="!hasWay" class="text-sm">{{ t('assistantAdmin.noWay') }}</p>
      <label class="label cursor-pointer justify-start gap-3">
        <input v-model="form.enabled" type="checkbox" class="toggle" :disabled="!hasWay && !s.enabled">
        <span>{{ t('assistantAdmin.enabled') }}</span>
      </label>
      <div v-if="turningOn" class="rounded-box border border-(--edge) p-3 flex flex-col gap-2 text-sm" role="group" :aria-label="t('assistantAdmin.noticeTitle')">
        <p class="font-semibold">{{ t('assistantAdmin.noticeTitle') }}</p>
        <p>{{ t('assistantAdmin.notice', { provider: s.environment.api?.provider ?? 'ChatGPT' }) }}</p>
        <label class="label cursor-pointer justify-start gap-2"><input v-model="form.accept" type="checkbox" class="checkbox checkbox-sm"><span>{{ t('assistantAdmin.accept') }}</span></label>
      </div>
      <p v-else-if="s.noticeAcceptedAt" class="text-xs muted">{{ t('assistantAdmin.accepted', { date: day(s.noticeAcceptedAt) }) }}</p>
      <label v-if="s.environment.codex" class="label cursor-pointer justify-start gap-3">
        <input v-model="form.codexEnabled" type="checkbox" class="toggle toggle-sm">
        <span>{{ t('assistantAdmin.codexEnabled') }}</span>
      </label>
      <p v-if="s.environment.codex && form.codexEnabled" class="text-xs muted">{{ t('assistantAdmin.codexTerms') }}</p>
      <div class="grid gap-3 sm:grid-cols-3">
        <label class="form-control"><span class="label">{{ t('assistantAdmin.monthlyLimit', { unit }) }}</span><input v-model="form.monthlyLimit" inputmode="decimal" class="input input-sm w-full" :placeholder="t('assistantAdmin.none')"></label>
        <label class="form-control"><span class="label">{{ t('assistantAdmin.personLimit', { unit }) }}</span><input v-model="form.personLimit" inputmode="decimal" class="input input-sm w-full" :placeholder="t('assistantAdmin.none')"></label>
        <label class="form-control"><span class="label">{{ t('assistantAdmin.retention') }}</span><input v-model="form.retentionDays" type="number" min="1" max="3650" class="input input-sm w-full" :placeholder="t('assistantAdmin.keep')"></label>
      </div>
      <div><button type="submit" class="btn btn-primary btn-sm" :disabled="saving">{{ t('common.save') }}</button></div>
    </form>
  </section>
  <section v-if="usage" class="card bg-base-100" aria-labelledby="assistant-usage-title">
    <div class="card-body gap-3">
      <div class="flex flex-wrap items-end gap-3">
        <div class="mr-auto">
          <h2 id="assistant-usage-title" class="section-title">{{ t('assistantAdmin.usage') }}</h2>
          <p class="text-sm muted">{{ t('assistantAdmin.usageHelp') }}</p>
        </div>
        <label class="form-control"><span class="label">{{ t('assistantAdmin.month') }}</span><input v-model="month" type="month" class="input input-sm" :max="thisMonth"></label>
        <a :href="`/api/v1/exports/assistant-usage.csv?month=${month}`" class="btn btn-sm"><AppIcon name="download" :size="16" />CSV</a>
      </div>
      <p v-if="!usage.people.length" class="text-sm muted">{{ t('assistantAdmin.noUsage') }}</p>
      <div v-else class="overflow-x-auto">
        <table class="table table-sm">
          <caption class="sr-only">{{ t('assistantAdmin.usage') }} · {{ usage.month }}</caption>
          <thead><tr><th scope="col">{{ t('assistantAdmin.person') }}</th><th scope="col" class="text-right">{{ t('assistantAdmin.turns') }}</th><th scope="col" class="text-right">{{ t('assistantAdmin.tokensIn') }}</th><th scope="col" class="text-right">{{ t('assistantAdmin.tokensOut') }}</th><th scope="col" class="text-right">{{ t('assistantAdmin.cost') }}</th></tr></thead>
          <tbody>
            <tr v-for="p in usage.people" :key="p.userId">
              <th scope="row" class="font-normal">{{ p.name }}</th>
              <td class="text-right num">{{ p.turns }}</td>
              <td class="text-right num">{{ p.tokensIn.toLocaleString('ca') }}</td>
              <td class="text-right num">{{ p.tokensOut.toLocaleString('ca') }}</td>
              <td class="text-right num">{{ p.cost === null ? t('assistantAdmin.unknown') : `${money4(p.cost)} ${usage.currency ?? ''}` }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>
</template>

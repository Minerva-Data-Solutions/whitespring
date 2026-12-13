<script setup lang="ts">
import { recurringPath, recurringStatus, type RecurringInvoice } from '~/utils/recurring-invoices'

const props = defineProps<{ contractId: string, created: boolean }>()
const { t, te, locale } = useI18n()
const { money, day } = useFormat()
const { confirm } = useConfirm()
const feedback = ref(props.created ? t('recurringInvoices.created') : '')
type Panel = 'update' | 'authorize' | 'extra'
type Operation = 'pause' | 'resume' | 'cancel' | 'skip' | 'run' | 'remove'
const id = /^[0-9a-f-]{36}$/i.test(props.contractId) ? props.contractId : 'invalid'
const url = `/api/v1/recurring-invoices/${id}`
const { data: r, error, refresh, status } = useFetch<RecurringInvoice>(url as string)
const heading = ref<HTMLElement>()
const busy = ref(false)
const panel = ref<Panel>()
const launcher = ref<HTMLElement>()
const message = useErrorMessage()
const problem = ref('')
const problemEl = ref<HTMLElement>()
const reloadFailed = ref(false)
const runLabel = computed(() => t(`recurringInvoices.generate.${r.value?.nextMode ?? 'draft'}`))
const errorMessage = (code: string) => t(te(`errors.${code}`) ? `errors.${code}` : 'errors.recurring_invoice_failed')
const available = computed(() => r.value?.status === 'active' || r.value?.status === 'paused')
const next = computed(() => r.value?.upcoming[0])
const taxLabel = computed(() => {
  const c = r.value
  if (!c?.taxName) return t('accounting.document.taxPick')
  return c.taxPercent === null ? t('accounting.document.exemptShort', { name: c.taxName }) : `${c.taxName} · ${formatPercent(c.taxPercent, locale.value)}`
})
watch(heading, h => { h?.focus() }, { flush: 'post' })
function open(k: Panel, event: Event) {
  feedback.value = ''
  launcher.value = event.currentTarget as HTMLElement
  problem.value = ''
  panel.value = k
}
function close() {
  panel.value = undefined
  problem.value = ''
  if (reloadFailed.value) {
    reloadFailed.value = false
    void refresh()
  }
  void nextTick(() => (launcher.value?.isConnected ? launcher.value : heading.value)?.focus())
}
async function recoverEdit() {
  // Keep the form mounted, even if retrieving the conflicting revision fails.
  busy.value = true
  try {
    r.value = await $fetch<RecurringInvoice>(url as string)
    reloadFailed.value = false
    problem.value = ''
  }
  catch (e) {
    console.error('[RecurringInvoiceDetail] conflict', errorCode(e))
    reloadFailed.value = true
    problem.value = message(e)
    void nextTick(() => problemEl.value?.focus())
  }
  finally { busy.value = false }
}
async function submit(payload: Record<string, unknown>) {
  if (!r.value || busy.value) return
  feedback.value = ''
  busy.value = true
  problem.value = ''
  try {
    const saved = await $fetch<RecurringInvoice>(`${url}/action` as string, {
      method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { ...payload, version: r.value.version },
    })
    r.value = saved
    panel.value = undefined
    if (!saved.error) feedback.value = t('common.saved')
    void nextTick(() => heading.value?.focus())
  }
  catch (e) {
    console.error('[RecurringInvoiceDetail] action', errorCode(e))
    if (['stale', 'recipient_changed'].includes(errorCode(e))) {
      if (panel.value) return await recoverEdit()
      await refresh()
      problem.value = t('recurringInvoices.changed')
    }
    else problem.value = errorCode(e) === 'invalid_date_range' ? t('recurringInvoices.invalidTerm') : message(e)
    void nextTick(() => problemEl.value?.focus())
  }
  finally { busy.value = false }
}
async function perform(action: Operation) {
  const current = r.value
  if (!current || busy.value) return
  const label = action === 'run' ? runLabel.value : t(`recurringInvoices.action.${action}`)
  const mode = action === 'run' ? current.nextMode ?? 'draft' : current.mode
  const ok = await confirm({
    title: label,
    text: t(`recurringInvoices.confirm.${action}`, { date: day(current.nextOn), mode: t(`recurringInvoices.mode.${mode}`) }),
    rows: next.value ? [
      { label: t('recurringInvoices.next'), value: day(next.value.issueOn) },
      { label: t('recurringInvoices.amount'), value: money(next.value.amount, current.currency), strong: !current.extra },
      ...(current.extra ? [{ label: t('recurringInvoices.extraAmountLabel'), value: money(current.extra.amount, current.currency) }] : []),
      ...(current.extra && current.nextNetTotal ? [{ label: t('recurringInvoices.nextNetTotal'), value: money(current.nextNetTotal, current.currency), strong: true }] : []),
    ] : [],
    notes: action === 'run' && mode === 'draft' ? [t('recurringInvoices.extraReview')]
      : action === 'run' && mode === 'send' && current.authorizedEmail ? [t('recurringInvoices.sendWarning', { email: current.authorizedEmail })] : [],
    confirmLabel: label,
    danger: action === 'cancel' || action === 'skip' || action === 'remove',
  })
  if (ok && r.value === current) await submit(action === 'remove' ? { action: 'extra', extra: null } : { action })
}
function reload() {
  problem.value = ''
  feedback.value = ''
  void refresh()
}
</script>

<template>
  <section class="card bg-base-100" :aria-labelledby="r ? 'recurring-detail' : undefined">
    <div class="card-body @container gap-5">
      <div class="flex flex-wrap justify-between items-center gap-2">
        <NuxtLink to="/accounting/sales?tab=recurring" class="link link-hover inline-flex items-center gap-1 text-sm"><AppIcon name="back" :size="16" />{{ t('recurringInvoices.all') }}</NuxtLink>
        <span class="text-meta inline-flex gap-1 items-center max-sm:order-last max-sm:basis-full empty:hidden" role="status"><AppIcon v-if="feedback" name="check" :size="15" />{{ feedback }}</span>
        <button v-if="r && !panel" type="button" class="btn btn-sm btn-ghost" :disabled="busy || status === 'pending'" @click="reload"><AppIcon name="refresh" :size="14" />{{ t('common.reload') }}</button>
      </div>
      <LoadError v-if="error" @retry="reload" />
      <p v-else-if="!r" class="muted text-sm" role="status">{{ t('accounting.filters.loading') }}</p>
      <template v-else>
        <div class="flex flex-wrap justify-between gap-3 border-b border-(--line) pb-4">
          <div class="min-w-0 flex-1 basis-60">
            <div class="flex gap-2 items-center flex-wrap">
              <h2 id="recurring-detail" ref="heading" class="scroll-mt-24 section-title [overflow-wrap:anywhere]" tabindex="-1">{{ r.description }}</h2>
              <span class="badge badge-sm status-pill" :class="recurringStatus[r.status]">{{ t(`recurringInvoices.state.${r.status}`) }}</span>
            </div>
            <p class="text-sm mt-1 break-words"><NuxtLink :to="`/clients/${r.clientId}`" class="link link-hover">{{ r.clientName }}</NuxtLink> <span class="muted">· {{ r.entityName }}</span></p>
          </div>
          <div class="@md:text-right">
            <div class="text-lg font-bold num">{{ money(r.amount, r.currency) }}</div>
            <p class="text-meta muted">{{ t('recurringInvoices.amount') }} · {{ t(`recurringInvoices.frequency.${r.unit}`, { n: r.every }, r.every) }}</p>
          </div>
        </div>
        <p v-if="r.error" role="alert" class="flex items-start gap-2 p-3 rounded-field bg-[var(--tone-sand)] text-sm">
          <AppIcon name="warn" :size="16" class="mt-0.5" />{{ errorMessage(r.error) }}
        </p>
        <div class="grid gap-5 items-start @3xl:grid-cols-[minmax(0,1.15fr)_minmax(20rem,1fr)] @3xl:grid-rows-[auto_1fr] text-sm">
          <div class="flex flex-col gap-4 min-w-0">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div>
                <h3 class="font-bold">{{ t('recurringInvoices.contract') }}</h3>
                <p class="mt-1">{{ day(r.startOn) }} · {{ r.count ? t('recurringInvoices.periods', { n: r.count }, r.count) : r.endOn ? t('recurringInvoices.untilDate', { date: day(r.endOn) }) : t('recurringInvoices.until.open') }}</p>
                <p class="text-meta muted">{{ [r.unit === 'month' ? t(`recurringInvoices.align.${r.alignment}`) : '', t(`recurringInvoices.time.${r.timing}`)].filter(Boolean).join(' · ') }}</p>
                <p class="text-meta muted break-words">{{ t('accounting.document.tax') }} · {{ taxLabel }}</p>
              </div>
              <button v-if="(available || r.canExtend) && !panel" type="button" class="btn btn-sm" :disabled="busy" @click="open('update', $event)">{{ t(r.canExtend ? 'recurringInvoices.extend' : 'recurringInvoices.action.update') }}</button>
            </div>
            <div v-if="available && panel !== 'authorize'" class="flex flex-wrap gap-3 justify-between items-center border-t border-(--line) pt-4">
              <div class="min-w-0">
                <h3 class="font-bold">{{ t(`recurringInvoices.mode.${r.mode}`) }}</h3>
                <p v-if="r.authorizedEmail" class="text-sm [overflow-wrap:anywhere]">{{ r.authorizedEmail }}</p>
                <p v-else class="text-meta muted">{{ t(`recurringInvoices.modeHelp.${r.mode}`) }}</p>
              </div>
              <button v-if="!panel" type="button" class="btn btn-sm" :disabled="busy" @click="open('authorize', $event)"><AppIcon name="sliders" :size="15" />{{ t('recurringInvoices.action.authorize') }}</button>
            </div>
            <RecurringInvoiceAction v-if="panel" :key="panel" :contract="r" :tax-label="taxLabel" :panel="panel" :busy="busy" :blocked="reloadFailed" :submit="submit" @close="close" />
            <p v-if="problem" ref="problemEl" tabindex="-1" class="text-sm font-semibold text-error scroll-mt-20" role="alert">{{ problem }}</p>
            <button v-if="reloadFailed" type="button" class="btn btn-sm self-start" :disabled="busy" @click="recoverEdit">{{ t('common.reload') }}</button>
          </div>
          <div v-if="next" class="@3xl:col-start-2 @3xl:row-start-1 @3xl:row-span-2 flex-col gap-4 rounded-box bg-base-200 p-4" :class="panel === 'authorize' ? 'hidden @3xl:flex' : 'flex'">
            <div>
              <h3 class="font-bold flex items-center gap-2"><AppIcon name="week" :size="17" />{{ t('recurringInvoices.upcoming') }}</h3>
              <p class="text-meta muted mt-1">{{ t(r.status === 'paused' ? 'recurringInvoices.paused' : 'recurringInvoices.scheduleHelp') }}</p>
            </div>
            <RecurringInvoiceSchedule :preview="r" />
            <p v-if="!r.extra && r.nextMode === 'draft' && r.mode !== 'draft'" class="font-medium">{{ t('recurringInvoices.extraReview') }}</p>
            <div v-if="r.extra" class="flex flex-col gap-1 rounded-field bg-base-100 p-3">
              <strong>{{ t('recurringInvoices.extra', { date: day(r.nextOn) }) }}</strong>
              <p class="break-words">{{ r.extra.description }} · <span class="num">+{{ money(r.extra.amount, r.currency) }}</span></p>
              <div v-if="r.nextNetTotal" class="flex flex-wrap items-baseline justify-between gap-x-2 border-t border-(--line) mt-1 pt-2 font-bold">
                <span>{{ t('recurringInvoices.nextNetTotal') }}</span>
                <span class="num text-base">{{ money(r.nextNetTotal, r.currency) }}</span>
              </div>
              <p class="text-meta muted">{{ t('recurringInvoices.extraReview') }}</p>
            </div>
            <div v-if="!panel && r.status === 'active'" class="flex flex-wrap gap-2">
              <button v-if="r.canRun" type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="perform('run')">{{ runLabel }}</button>
              <button type="button" class="btn btn-sm" :disabled="busy" @click="open('extra', $event)"><AppIcon :name="r.extra ? 'edit' : 'plus'" :size="15" />{{ t(r.extra ? 'recurringInvoices.editExtra' : 'recurringInvoices.action.extra') }}</button>
              <button v-if="r.extra" type="button" class="btn btn-sm btn-ghost" :disabled="busy" @click="perform('remove')">{{ t('recurringInvoices.action.remove') }}</button>
            </div>
          </div>
          <div class="flex min-w-0 flex-col gap-5 @3xl:col-start-1 @3xl:row-start-2">
            <div v-if="available && !panel" class="flex flex-wrap gap-2 items-center border-t border-(--line) pt-4">
              <button type="button" class="btn btn-sm" :disabled="busy" @click="perform(r.status === 'active' ? 'pause' : 'resume')">
                <AppIcon :name="r.status === 'active' ? 'pause' : 'play'" :size="14" />{{ t(r.status === 'active' ? 'recurringInvoices.action.pause' : 'recurringInvoices.action.resume') }}
              </button>
              <button v-if="r.status === 'active'" type="button" class="btn btn-sm btn-ghost" :disabled="busy" @click="perform('skip')">{{ t('recurringInvoices.action.skip') }}</button>
              <button type="button" class="btn btn-sm btn-ghost @md:ml-auto" :disabled="busy" @click="perform('cancel')">{{ t('recurringInvoices.action.cancel') }}</button>
            </div>
            <div class="border-t border-(--line) pt-4">
              <h3 class="font-bold text-sm">{{ t('recurringInvoices.history') }}</h3>
              <p v-if="!r.history.length" class="text-sm muted mt-1">{{ t('recurringInvoices.noHistory') }}</p>
              <ul v-else class="rows text-sm mt-2">
                <li v-for="p in r.history" :key="p.startOn" class="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <NuxtLink v-if="p.invoiceId" class="link font-semibold" :to="docLink(`/accounting/invoices/${p.invoiceId}`, recurringPath(r.id))">{{ p.number ?? t('recurringInvoices.openDraft', { date: day(p.issueOn) }) }}</NuxtLink>
                    <span v-else>{{ day(p.issueOn) }}</span>
                    <p class="text-meta muted">{{ formatDayRange(p.startOn, p.endOn, locale) }}</p>
                  </div>
                  <span>{{ t(`recurringInvoices.historyStatus.${p.status}`) }} <span v-if="p.sentAt" class="text-meta muted">· {{ t('recurringInvoices.sent', { date: day(p.sentAt) }) }}</span></span>
                </li>
              </ul>
              <p v-if="r.history.length" class="text-meta muted mt-2">{{ t('recurringInvoices.historyHelp') }}</p>
            </div>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

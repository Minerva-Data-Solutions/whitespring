<script setup lang="ts">
// Accounting → Configuració (accounting-invoicing OR-1, OR-2): the issuing company's fiscal data and document template,
// its logo, its treasury accounts (bank, cash, card, with an opening balance: accounting-treasury OR-2), its tax rates and «no tax» reasons and its numbering series. Everyone with the accounting
// flag reads it; only an admin changes it (the API decides). Expense withholdings and categories (accounting-expenses
// OR-1) and the closed period of its expenses (OR-7) follow: categories are shared by every company and anyone with the flag edits them.
// Assets (accounting-assets OR-1) add the company's depreciation settings and the shared asset categories; payrolls (payroll-dividends 6), the CASS percentages new payrolls propose. An index at the top links to each section; the forms that
// add something (an account, a tax, a reason) open on demand.
interface Entity {
  id: string, name: string, taxId: string | null, country: string | null, currency: string, active: boolean,
  legalName: string | null, addressLine1: string | null, addressLine2: string | null, postalCode: string | null, city: string | null,
  region: string | null, registryText: string | null, logoFileId: string | null, accentColor: string | null, footerText: string | null,
  defaultNotes: string | null, defaultDueDays: number,
}
type AccountKind = 'bank' | 'cash' | 'card'
interface BankAccount {
  id: string, name: string, kind: AccountKind, holder: string | null, bankName: string | null, iban: string | null, bic: string | null, currency: string,
  openingBalance: string, openingDate: string, isDefault: boolean, active: boolean, version: number, balance: string,
}

const { t, locale } = useI18n()
const toasts = useToasts()
const me = useMe()
const canEdit = computed(() => me.value?.role === 'admin')

const { data: entities, refresh: refreshEntities, error: entitiesError } = await useFetch<Entity[]>('/api/v1/legal-entities', { default: () => [] })
const picked = ref<string>('')
watchEffect(() => {
  if (!entities.value.some(e => e.id === picked.value)) picked.value = (entities.value.find(e => e.active) ?? entities.value[0])?.id ?? ''
})
const entity = computed(() => entities.value.find(e => e.id === picked.value) ?? null)

// ---- fiscal data and template
const blank = () => ({
  name: '', taxId: '', country: '', currency: 'EUR', legalName: '', addressLine1: '', addressLine2: '', postalCode: '', city: '', region: '',
  registryText: '', accentColor: '', footerText: '', defaultNotes: '', defaultDueDays: 30,
})
const form = reactive(blank())
watch(entity, (e) => {
  if (!e) return
  Object.assign(form, {
    name: e.name, taxId: e.taxId ?? '', country: e.country ?? '', currency: e.currency, legalName: e.legalName ?? '', addressLine1: e.addressLine1 ?? '',
    addressLine2: e.addressLine2 ?? '', postalCode: e.postalCode ?? '', city: e.city ?? '', region: e.region ?? '', registryText: e.registryText ?? '',
    accentColor: e.accentColor ?? '', footerText: e.footerText ?? '', defaultNotes: e.defaultNotes ?? '', defaultDueDays: e.defaultDueDays,
  })
}, { immediate: true })
const nul = (s: string) => (s.trim() ? s.trim() : null)
// 409 currency_in_use: the company already has expenses, invoices, quotes or assets; said next to the field.
const currencyError = ref('')
const currencyInput = ref<HTMLInputElement>()
watch([entity, () => form.currency], () => { currencyError.value = '' })

async function saveFiscal() {
  if (!entity.value) return
  currencyError.value = ''
  try {
    await $fetch<unknown>(`/api/v1/legal-entities/${entity.value.id}` as string, {
      method: 'PUT',
      body: {
        name: form.name, currency: form.currency, active: entity.value.active, taxId: nul(form.taxId), country: nul(form.country.toUpperCase()),
        legalName: nul(form.legalName), addressLine1: nul(form.addressLine1), addressLine2: nul(form.addressLine2), postalCode: nul(form.postalCode),
        city: nul(form.city), region: nul(form.region), registryText: nul(form.registryText), accentColor: nul(form.accentColor),
        footerText: nul(form.footerText), defaultNotes: nul(form.defaultNotes), defaultDueDays: Number(form.defaultDueDays),
      },
    })
    toasts.success(t('common.saved'))
    await refreshEntities()
  }
  catch (e) {
    if (errorCode(e) !== 'currency_in_use') return toasts.error(e)
    currencyError.value = t('errors.currency_in_use')
    currencyInput.value?.focus()
  }
}

// ---- logo
const logoInput = ref<HTMLInputElement | null>(null)
const uploading = ref(false)
async function uploadLogo() {
  const file = logoInput.value?.files?.[0]
  if (!entity.value || !file) return
  const body = new FormData()
  body.append('file', file)
  uploading.value = true
  try {
    await $fetch<unknown>(`/api/v1/legal-entities/${entity.value.id}/logo` as string, { method: 'POST', body })
    toasts.success(t('accounting.logoSaved'))
    if (logoInput.value) logoInput.value.value = ''
    await refreshEntities()
  }
  catch (e) { toasts.error(e) }
  finally { uploading.value = false }
}

// ---- treasury accounts (bank, cash, card): one form to add or edit, opened on demand
const { data: accounts, refresh: refreshAccounts, error: accountsError } = await useFetch<BankAccount[]>(() => `/api/v1/legal-entities/${picked.value}/bank-accounts`, { default: () => [], immediate: !!picked.value, watch: [picked] })
const ACCOUNT_KINDS: AccountKind[] = ['bank', 'cash', 'card']
const emptyAccount = () => ({ name: '', kind: 'bank' as AccountKind, holder: '', bankName: '', iban: '', bic: '', openingBalance: '', openingDate: '', isDefault: false })
const account = reactive(emptyAccount())
/** The account being edited; null while adding a new one. */
const editing = ref<BankAccount | null>(null)
const accountOpen = ref(false)
const accountButton = ref<HTMLButtonElement>()
const accountForm = ref<HTMLFormElement>()
let returnFocus: HTMLElement | null = null
function openAccount(a: BankAccount | null, from?: HTMLElement) {
  editing.value = a
  returnFocus = from ?? null
  Object.assign(account, a
    ? { name: a.name, kind: a.kind, holder: a.holder ?? '', bankName: a.bankName ?? '', iban: a.iban ?? '', bic: a.bic ?? '', openingBalance: plainDecimal(a.openingBalance), openingDate: a.openingDate, isDefault: a.isDefault }
    : emptyAccount())
  accountOpen.value = true
  void nextTick(() => accountForm.value?.querySelector('input')?.focus())
}
function toggleAccount() {
  if (accountOpen.value && !editing.value) return closeAccount()
  openAccount(null, accountButton.value)
}
function closeAccount() {
  Object.assign(account, emptyAccount())
  accountOpen.value = false
  editing.value = null
  const target = returnFocus?.isConnected ? returnFocus : accountButton.value
  void nextTick(() => target?.focus())
}
const SIGNED_AMOUNT_PATTERN = String.raw`-?\d+([.,]\d{1,2})?`
async function saveAccount() {
  if (!entity.value) return
  const bank = account.kind === 'bank'
  const body = {
    name: account.name, kind: account.kind, holder: nul(account.holder), bankName: nul(account.bankName), iban: nul(account.iban), bic: nul(account.bic),
    openingBalance: account.openingBalance.trim() ? toApiAmount(account.openingBalance) : '0',
    ...(account.openingDate ? { openingDate: account.openingDate } : {}),
  }
  try {
    const cur = editing.value
    if (cur) {
      // Only what changed travels (the audit names those fields); a non-bank cannot be the default.
      const before: Record<string, unknown> = { name: cur.name, kind: cur.kind, holder: cur.holder, bankName: cur.bankName, iban: cur.iban, bic: cur.bic, openingBalance: plainDecimal(cur.openingBalance) || '0', openingDate: cur.openingDate }
      const changed: Record<string, unknown> = Object.fromEntries(Object.entries(body).filter(([k, v]) => (k === 'openingBalance' ? plainDecimal(String(v)) || '0' : v) !== before[k]))
      if (bank && account.isDefault && !cur.isDefault) changed.isDefault = true
      if (Object.keys(changed).length) await $fetch<unknown>(`/api/v1/bank-accounts/${cur.id}` as string, { method: 'PATCH', body: { ...changed, version: cur.version } })
    }
    else {
      await $fetch<unknown>(`/api/v1/legal-entities/${entity.value.id}/bank-accounts` as string, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { ...body, isDefault: bank && (account.isDefault || !accounts.value.some(a => a.active && a.kind === 'bank')) },
      })
    }
    toasts.success(t('common.saved'))
    closeAccount()
    await refreshAccounts()
  }
  catch (e) {
    toasts.error(e)
    if (errorCode(e) !== 'stale') return
    // Someone else changed it: show the saved account again rather than overwrite their change.
    await refreshAccounts()
    const fresh = editing.value && accounts.value.find(a => a.id === editing.value!.id)
    if (fresh) openAccount(fresh, returnFocus ?? undefined)
  }
}
async function patchAccount(a: BankAccount, patch: { isDefault?: boolean, active?: boolean }) {
  try {
    await $fetch<unknown>(`/api/v1/bank-accounts/${a.id}` as string, { method: 'PATCH', body: { ...patch, version: a.version } })
    await refreshAccounts()
  }
  catch (e) { toasts.error(e); await refreshAccounts() }
}
watch(picked, () => { accountOpen.value = false; editing.value = null })
const sections = [
  { id: 'cfg-fiscal', label: 'accounting.fiscalTitle' }, { id: 'cfg-logo', label: 'accounting.logoTitle' }, { id: 'cfg-banks', label: 'accounting.banksTitle' },
  { id: 'cfg-taxes', label: 'accounting.taxRatesTitle' }, { id: 'cfg-exemptions', label: 'accounting.exemptionsTitle' }, { id: 'cfg-series', label: 'accounting.seriesTitle' },
  { id: 'cfg-withholdings', label: 'accounting.withholdings.title' }, { id: 'cfg-period', label: 'accounting.period.title' }, { id: 'cfg-depreciation', label: 'accounting.assetSettings.title' },
  { id: 'cfg-payroll', label: 'accounting.payrollSettings.title' },
  { id: 'cfg-categories', label: 'accounting.categories.title' }, { id: 'cfg-asset-categories', label: 'accounting.assetCategories.title' },
] as const
/** IBAN in groups of four, as people read it. */
const ibanGroups = (iban: string) => iban.replace(/(.{4})/g, '$1 ').trim()
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <div v-if="entitiesError" class="card bg-base-100"><div class="card-body"><LoadError compact @retry="refreshEntities()" /></div></div>
    <div v-else-if="!entities.length" class="card bg-base-100">
      <EmptyState icon="building" :title="t('accounting.noEntityTitle')" :text="canEdit ? t('accounting.noEntityAdmin') : t('accounting.noEntity')" />
      <div v-if="canEdit" class="card-body pt-0 items-center"><NuxtLink to="/settings?tab=entities" class="btn btn-sm">{{ t('accounting.goEntities') }}</NuxtLink></div>
    </div>
    <template v-else-if="entity">
      <label v-if="entities.length > 1" class="form-control max-w-sm">
        <span class="label">{{ t('accounting.entity') }}</span>
        <select v-model="picked" class="select select-sm w-full">
          <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}{{ e.active ? '' : ` (${t('accounting.inactive')})` }}</option>
        </select>
      </label>
      <p v-if="!canEdit" class="text-sm muted">{{ t('accounting.readOnly') }}</p>
      <nav :aria-label="t('accounting.sections')" class="card bg-base-100 px-4 py-3 sm:px-6">
        <ul class="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          <li v-for="sct in sections" :key="sct.id"><a :href="`#${sct.id}`" class="link link-hover font-medium inline-flex items-center min-h-8">{{ t(sct.label) }}</a></li>
        </ul>
      </nav>

      <form id="cfg-fiscal" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-fiscal" v-submit="saveFiscal">
        <fieldset class="card-body gap-4" :disabled="!canEdit">
          <div><h2 id="h-fiscal" class="section-title">{{ t('accounting.fiscalTitle') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.fiscalHelp') }}</p></div>
          <div class="grid sm:grid-cols-2 gap-3">
            <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="form.name" required class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('clients.legalName') }}</span><input v-model="form.legalName" class="input input-sm w-full" autocomplete="organization"></label>
            <label class="form-control"><span class="label">{{ t('clients.taxId') }}</span><input v-model="form.taxId" class="input input-sm w-full"></label>
            <div class="grid grid-cols-2 gap-3">
              <label class="form-control"><span class="label">{{ t('settings.country') }}</span><input v-model="form.country" pattern="[A-Za-z]{2}" maxlength="2" class="input input-sm w-full uppercase"></label>
              <label class="form-control"><span class="label">{{ t('settings.currency') }}</span><input ref="currencyInput" v-model="form.currency" required pattern="[A-Z]{3}" maxlength="3" class="input input-sm w-full uppercase" :aria-invalid="currencyError ? 'true' : undefined" :aria-describedby="currencyError ? 'entity-currency-error' : undefined"></label>
              <p v-if="currencyError" id="entity-currency-error" class="col-span-2 text-sm text-error flex items-start gap-1.5" role="alert"><AppIcon name="warn" :size="16" class="shrink-0 mt-0.5" /><span>{{ currencyError }}</span></p>
            </div>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.address1') }}</span><input v-model="form.addressLine1" class="input input-sm w-full" autocomplete="address-line1"></label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.address2') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.addressLine2" class="input input-sm w-full" autocomplete="address-line2"></label>
            <label class="form-control"><span class="label">{{ t('accounting.postalCode') }}</span><input v-model="form.postalCode" class="input input-sm w-full" autocomplete="postal-code"></label>
            <label class="form-control"><span class="label">{{ t('accounting.city') }}</span><input v-model="form.city" class="input input-sm w-full" autocomplete="address-level2"></label>
            <label class="form-control"><span class="label">{{ t('accounting.region') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.region" class="input input-sm w-full" autocomplete="address-level1"></label>
            <label class="form-control"><span class="label">{{ t('accounting.defaultDueDays') }}</span><input v-model.number="form.defaultDueDays" type="number" min="0" max="365" required class="input input-sm w-full"></label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.registryText') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="form.registryText" class="input input-sm w-full"></label>
          </div>
          <h3 class="font-semibold mt-2">{{ t('accounting.templateTitle') }}</h3>
          <div class="grid sm:grid-cols-2 gap-3">
            <label class="form-control"><span class="label">{{ t('accounting.accentColor') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <span class="flex items-center gap-2"><input v-model="form.accentColor" pattern="#[0-9a-fA-F]{6}" placeholder="#4d5575" class="input input-sm w-full font-mono"><span v-if="/^#[0-9a-fA-F]{6}$/.test(form.accentColor)" class="inline-block size-6 rounded-field border border-(--edge) shrink-0" :style="{ background: form.accentColor }" aria-hidden="true" /></span>
            </label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.defaultNotes') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="form.defaultNotes" rows="2" class="textarea textarea-sm w-full" /></label>
            <label class="form-control sm:col-span-2"><span class="label">{{ t('accounting.footerText') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="form.footerText" rows="2" class="textarea textarea-sm w-full" /></label>
          </div>
          <div v-if="canEdit"><button class="btn btn-primary btn-sm">{{ t('common.save') }}</button></div>
        </fieldset>
      </form>

      <section id="cfg-logo" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-logo">
        <div class="card-body gap-3">
          <div><h2 id="h-logo" class="section-title">{{ t('accounting.logoTitle') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.logoHelp') }}</p></div>
          <img v-if="entity.logoFileId" :src="`/api/v1/legal-entities/${entity.id}/logo?v=${entity.logoFileId}`" :alt="t('accounting.logoAlt', { name: entity.name })" class="max-h-20 max-w-60 object-contain self-start rounded-field border border-(--edge) bg-white p-2">
          <p v-else class="text-sm muted">{{ t('accounting.noLogo') }}</p>
          <form v-if="canEdit" class="flex flex-wrap items-end gap-3" v-submit="uploadLogo">
            <label class="form-control"><span class="label">{{ entity.logoFileId ? t('accounting.replaceLogo') : t('accounting.uploadLogo') }}</span>
              <input ref="logoInput" type="file" name="file" accept="image/png,image/jpeg" required class="file-input file-input-sm">
            </label>
            <button class="btn btn-sm" :disabled="uploading" :aria-busy="uploading">{{ t('accounting.upload') }}</button>
          </form>
        </div>
      </section>

      <section id="cfg-banks" class="card bg-base-100 scroll-mt-20" aria-labelledby="h-banks">
        <div class="card-body gap-3">
          <div class="flex flex-wrap items-start gap-x-4 gap-y-2">
            <div class="flex-1 min-w-48"><h2 id="h-banks" class="section-title">{{ t('accounting.banksTitle') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.banksHelp') }}</p></div>
            <button v-if="canEdit" ref="accountButton" type="button" class="btn btn-sm gap-2" :aria-expanded="accountOpen" aria-controls="new-bank" @click="toggleAccount"><AppIcon name="plus" :size="16" />{{ t('accounting.addBank') }}</button>
          </div>
          <LoadError v-if="accountsError" compact @retry="refreshAccounts()" />
          <p v-else-if="!accounts.length" class="text-sm muted">{{ t('accounting.noBanks') }}</p>
          <ul v-else class="rows">
            <li v-for="a in accounts" :key="a.id" class="flex flex-wrap items-center gap-x-4 gap-y-1" :class="{ 'opacity-70': !a.active }">
              <div class="flex-1 min-w-56">
                <div class="font-semibold"><NuxtLink :to="`/accounting/accounts/${a.id}`" class="link link-hover" :aria-label="t('accounting.openAccountPage', { name: a.name })">{{ a.name }}</NuxtLink>
                  <span class="badge badge-sm badge-ghost ml-1 align-middle">{{ t(`accounting.accountKinds.${a.kind}`) }}</span>
                  <span v-if="a.isDefault" class="badge badge-sm ml-1 align-middle">{{ t('accounting.default') }}</span>
                  <span v-if="!a.active" class="badge badge-sm status-pill pstatus-archived ml-1 align-middle">{{ t('accounting.archived') }}</span>
                </div>
                <div class="text-meta muted font-mono break-all"><template v-if="a.iban">{{ ibanGroups(a.iban) }}<template v-if="a.bic"> · {{ a.bic }}</template> · </template>{{ a.currency }}</div>
                <div class="text-meta muted">{{ t('accounting.balanceToday', { amount: formatMoney(a.balance, a.currency, locale) }) }} · {{ t('accounting.openingOf', { amount: formatMoney(a.openingBalance, a.currency, locale), date: formatDay(a.openingDate, locale, undefined, false) }) }}</div>
                <div v-if="a.holder || a.bankName" class="text-meta muted">{{ [a.holder, a.bankName].filter(Boolean).join(' · ') }}</div>
              </div>
              <div v-if="canEdit" class="flex flex-wrap gap-1">
                <button type="button" class="btn btn-ghost btn-sm" :aria-label="t('accounting.editAccount', { name: a.name })" :aria-expanded="accountOpen && editing?.id === a.id" aria-controls="new-bank" @click="openAccount(a, $event.currentTarget as HTMLElement)">{{ t('common.edit') }}</button>
                <button v-if="a.active && !a.isDefault && a.kind === 'bank'" type="button" class="btn btn-ghost btn-sm" :aria-label="`${t('accounting.makeDefault')}: ${a.name}`" @click="patchAccount(a, { isDefault: true })">{{ t('accounting.makeDefault') }}</button>
                <button type="button" class="btn btn-ghost btn-sm" :aria-label="`${a.active ? t('accounting.archive') : t('accounting.unarchive')}: ${a.name}`" @click="patchAccount(a, { active: !a.active })">{{ a.active ? t('accounting.archive') : t('accounting.unarchive') }}</button>
              </div>
            </li>
          </ul>
          <form v-if="canEdit && accountOpen" id="new-bank" ref="accountForm" class="grid sm:grid-cols-2 gap-3 rounded-box border border-[var(--line)] p-3 sm:p-4" aria-labelledby="h-new-bank" v-submit="saveAccount" @keydown.esc="closeAccount">
            <h3 id="h-new-bank" class="font-semibold sm:col-span-2">{{ editing ? t('accounting.editAccount', { name: editing.name }) : t('accounting.newBank') }}</h3>
            <label class="form-control"><span class="label">{{ t('common.name') }}</span><input v-model="account.name" required maxlength="100" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('accounting.accountKind') }}</span>
              <select v-model="account.kind" class="select select-sm w-full">
                <option v-for="k in ACCOUNT_KINDS" :key="k" :value="k">{{ t(`accounting.accountKinds.${k}`) }}</option>
              </select>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.iban') }} <span v-if="account.kind !== 'bank'" class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="account.iban" :required="account.kind === 'bank'" class="input input-sm w-full font-mono uppercase" autocomplete="off"></label>
            <label class="form-control"><span class="label">{{ t('accounting.bic') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="account.bic" class="input input-sm w-full font-mono uppercase" autocomplete="off"></label>
            <label class="form-control"><span class="label">{{ t('accounting.holder') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="account.holder" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('accounting.bankName') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="account.bankName" class="input input-sm w-full"></label>
            <label class="form-control"><span class="label">{{ t('accounting.openingBalance') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span>
              <span class="flex items-center gap-2"><input v-model="account.openingBalance" inputmode="decimal" :pattern="SIGNED_AMOUNT_PATTERN" class="input input-sm w-36 num" aria-describedby="bank-opening-help"><span aria-hidden="true">{{ editing?.currency ?? entity.currency }}</span></span>
            </label>
            <label class="form-control"><span class="label">{{ t('accounting.openingDate') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="account.openingDate" type="date" class="input input-sm w-full" aria-describedby="bank-opening-help"></label>
            <p id="bank-opening-help" class="text-meta muted sm:col-span-2">{{ t('accounting.openingHelp', { currency: editing?.currency ?? entity.currency }) }}</p>
            <label v-if="account.kind === 'bank' && !editing?.isDefault" class="flex items-center gap-2 cursor-pointer text-sm self-end min-h-8"><input v-model="account.isDefault" type="checkbox" class="checkbox checkbox-sm">{{ t('accounting.makeDefault') }}</label>
            <p v-else-if="editing?.isDefault && account.kind !== 'bank'" class="text-meta muted sm:col-span-2" role="status">{{ t('accounting.defaultOnlyBank') }}</p>
            <div class="sm:col-span-2 flex gap-2">
              <button class="btn btn-primary btn-sm">{{ editing ? t('common.save') : t('common.add') }}</button>
              <button type="button" class="btn btn-ghost btn-sm" @click="closeAccount">{{ t('common.cancel') }}</button>
            </div>
          </form>
        </div>
      </section>

      <AccountingTaxes :entity-id="entity.id" :can-edit="canEdit" @changed="refreshEntities()" />
      <AccountingSeries :entity-id="entity.id" :can-edit="canEdit" />
      <AccountingWithholdings :entity-id="entity.id" :can-edit="canEdit" />
      <AccountingExpensesPeriod :entity-id="entity.id" :can-edit="canEdit" />
      <AccountingAssetSettings :entity-id="entity.id" :can-edit="canEdit" />
      <AccountingPayrollSettings :entity-id="entity.id" :can-edit="canEdit" />
    </template>
    <!-- Shared by every company and editable by anyone with the flag (accounting-expenses OR-1, accounting-assets OR-1). -->
    <AccountingExpenseCategories v-if="!entitiesError" />
    <AccountingAssetCategories v-if="!entitiesError" />
  </div>
</template>

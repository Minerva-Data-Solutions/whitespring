<script setup lang="ts">
// Accounting → Pressupostos (OR-8): every quote, newest first, with filters and «Carrega'n més» (the API's cursor).
// «Nou pressupost» creates a draft and opens its editor. The state («Caducat» included) and the totals come from the
// server; an incomplete draft shows «Incomplet», never 0.
import type { QuoteStatus } from '~/utils/documents'

interface Named { id: string, name: string }
interface Item {
  id: string, status: QuoteStatus, expired: boolean, number: string | null, revision: number, legalEntity: Named, client: Named, plannedProject: Named | null,
  currency: string, issueDate: string | null, validUntil: string | null, total: string | null, netTotal: string, complete: boolean, createdAt: string
}
const FILTERS = ['draft', 'sent', 'expired', 'accepted', 'rejected'] as const

const { t } = useI18n()
const { money, day } = useFormat()

const filters = usePersistedRef('accounting.quotes', { clientId: '', legalEntityId: '', status: '', q: '' })
const { clients, entities, activeClients, activeEntities, query, error, status, refresh, items, cursor, loadingMore, loadMore, draft, creating, create } = await useDocumentList<Item>('quotes', filters)
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <form class="card bg-base-100" aria-labelledby="h-new-quote" v-submit="create">
      <div class="card-body gap-3">
        <h2 id="h-new-quote" class="section-title">{{ t('accounting.quotes.new') }}</h2>
        <p class="text-sm muted">{{ t('accounting.quotes.newHelp') }}</p>
        <div class="flex flex-wrap items-end gap-3">
          <label class="form-control"><span class="label">{{ t('common.client') }}</span>
            <select v-model="draft.clientId" required class="select select-sm w-64">
              <option value="" disabled>{{ t('accounting.invoices.pickClient') }}</option>
              <option v-for="c in activeClients" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </label>
          <label v-if="activeEntities.length > 1" class="form-control"><span class="label">{{ t('accounting.entity') }}</span>
            <select v-model="draft.legalEntityId" required class="select select-sm w-56">
              <option value="" disabled>{{ t('accounting.invoices.pickEntity') }}</option>
              <option v-for="e in activeEntities" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
          </label>
          <button class="btn btn-primary btn-sm" :disabled="creating">{{ t('accounting.invoices.createDraft') }}</button>
        </div>
      </div>
    </form>

    <section class="card bg-base-100" aria-labelledby="h-quotes">
      <div class="card-body gap-3">
        <div><h2 id="h-quotes" class="section-title">{{ t('accounting.tabs.quotes') }}</h2><p class="text-sm muted mt-1">{{ t('accounting.quotes.help') }}</p></div>
        <div class="flex flex-wrap items-end gap-3">
          <label class="form-control"><span class="label">{{ t('common.search') }}</span><input v-model="filters.q" type="search" maxlength="100" class="input input-sm w-52"></label>
          <label class="form-control"><span class="label">{{ t('common.client') }}</span>
            <select v-model="filters.clientId" class="select select-sm w-52">
              <option value="">{{ t('accounting.invoices.anyClient') }}</option>
              <option v-for="c in clients" :key="c.id" :value="c.id">{{ c.name }}</option>
            </select>
          </label>
          <label v-if="entities.length > 1" class="form-control"><span class="label">{{ t('accounting.entity') }}</span>
            <select v-model="filters.legalEntityId" class="select select-sm w-48">
              <option value="">{{ t('accounting.invoices.anyEntity') }}</option>
              <option v-for="e in entities" :key="e.id" :value="e.id">{{ e.name }}</option>
            </select>
          </label>
          <label class="form-control"><span class="label">{{ t('common.status') }}</span>
            <select v-model="filters.status" class="select select-sm w-40">
              <option value="">{{ t('accounting.invoices.anyStatus') }}</option>
              <option v-for="s in FILTERS" :key="s" :value="s">{{ t(`accounting.quotes.status.${s}`) }}</option>
            </select>
          </label>
        </div>
        <LoadError v-if="error" compact @retry="refresh()" />
        <p v-else-if="!items.length && status !== 'pending'" class="text-sm muted">{{ Object.keys(query).length ? t('accounting.quotes.noMatch') : t('accounting.quotes.none') }}</p>
        <ul v-else class="rows">
          <li v-for="i in items" :key="i.id" class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div class="flex-1 min-w-56">
              <NuxtLink :to="`/accounting/quotes/${i.id}`" class="link link-hover font-semibold"><span v-if="i.number" class="num">{{ i.number }}<template v-if="i.revision > 1"> · v{{ i.revision }}</template> · </span>{{ i.client.name }}</NuxtLink>
              <QuoteStatusBadge :status="i.status" :expired="i.expired" class="ml-2 align-middle" small />
              <div class="text-meta muted">
                {{ i.issueDate ? day(i.issueDate) : t('accounting.invoices.noDate') }}<template v-if="i.validUntil"> · {{ t('accounting.quotes.validUntilOn', { date: day(i.validUntil) }) }}</template><template v-if="i.plannedProject"> · {{ i.plannedProject.name }}</template><template v-if="entities.length > 1"> · {{ i.legalEntity.name }}</template>
              </div>
            </div>
            <div class="text-right">
              <div class="num font-semibold">{{ i.complete ? money(i.total, i.currency) : t('accounting.quotes.incomplete') }}</div>
              <div class="text-meta muted num">{{ t('accounting.document.net') }}: {{ money(i.netTotal, i.currency) }}</div>
            </div>
          </li>
        </ul>
        <button v-if="cursor" type="button" class="btn btn-ghost btn-sm self-start" :disabled="loadingMore" @click="loadMore">{{ t('accounting.invoices.more') }}</button>
      </div>
    </section>
  </div>
</template>

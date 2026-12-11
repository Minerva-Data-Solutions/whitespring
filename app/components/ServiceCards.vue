<script setup lang="ts">
// Choose the service an offer sells (v0.37.0, offer-to-project 06): one card per template I can see, with its phases and
// payment plan, plus «Sense servei». Native radios: arrows move between cards, the focus ring is the card's.
import type { StripPayment, StripPhase } from '~/components/ServiceStrip.vue'
interface Service { id: string, name: string, description: string | null, archived: boolean, tasks: number, phases: StripPhase[], payments: StripPayment[] }
const model = defineModel<string>({ required: true })
const props = defineProps<{ idPrefix: string }>()
const { t } = useI18n()
const { data, error, refresh } = await useFetch<Service[]>('/api/v1/project-templates', { default: () => [] })
const services = computed(() => data.value.filter(s => !s.archived || s.id === model.value))
const name = computed(() => `${props.idPrefix}-service`)
</script>

<template>
  <fieldset class="sm:col-span-2 flex flex-col gap-2 min-w-0">
    <legend class="label mb-1">{{ t('offer.service') }} <span class="font-normal muted">({{ t('common.optional') }})</span></legend>
    <LoadError v-if="error" @retry="refresh()" />
    <div class="grid sm:grid-cols-2 gap-2">
      <label class="service-card">
        <input v-model="model" type="radio" :name="name" value="">
        <span class="font-semibold">{{ t('offer.noService') }}</span>
        <span class="text-meta muted">{{ t('offer.noServiceHelp') }}</span>
      </label>
      <label v-for="s in services" :key="s.id" class="service-card">
        <input v-model="model" type="radio" :name="name" :value="s.id">
        <span class="font-semibold flex items-center gap-2">{{ s.name }}<span v-if="s.archived" class="badge badge-ghost badge-sm">{{ t('offer.archived') }}</span></span>
        <ServiceStrip :phases="s.phases" :payments="s.payments" small />
      </label>
    </div>
    <p v-if="!error && !services.length" class="text-meta muted">{{ t('offer.noServices') }} <NuxtLink to="/projects?tab=templates" class="link">{{ t('offer.goTemplates') }}</NuxtLink></p>
  </fieldset>
</template>

<style scoped>
.service-card { position: relative; display: flex; flex-direction: column; gap: 0.5rem; padding: 0.75rem 0.875rem; border: 1.5px solid var(--line); border-radius: var(--radius-box); background: var(--color-base-100); cursor: pointer; min-width: 0; }
.service-card:hover { border-color: var(--field-line, currentColor); }
.service-card input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; }
.service-card:has(input:checked) { border-color: var(--edge); box-shadow: 2px 2px 0 var(--shadow-ink, currentColor); }
.service-card:has(input:checked)::after { content: "✓"; position: absolute; top: 0.625rem; right: 0.75rem; font-weight: 800; }
.service-card:has(input:focus-visible) { outline: 3px solid var(--focus, currentColor); outline-offset: 2px; }
</style>

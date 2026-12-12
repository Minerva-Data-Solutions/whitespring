<script setup lang="ts">
// Fields of an offer (a planned project). The amount field is rendered only with the finance permission; the service
// (v0.37.0) is one of the templates I can see, as cards.
const model = defineModel<{ name: string, description: string, hours: string, expectedOn: string, amount: string, templateId: string }>({ required: true })
defineProps<{ finance: boolean, idPrefix: string }>()
const { t } = useI18n()
</script>

<template>
  <label class="form-control sm:col-span-2"><span class="label">{{ t('common.name') }}</span><input v-model="model.name" required maxlength="300" class="input input-sm w-full"></label>
  <label class="form-control sm:col-span-2"><span class="label">{{ t('planned.description') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><textarea v-model="model.description" rows="3" maxlength="20000" class="textarea textarea-sm w-full" /></label>
  <label class="form-control"><span class="label">{{ t('planned.hours') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="model.hours" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" class="input input-sm w-full"></label>
  <label class="form-control"><span class="label">{{ t('planned.expected') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="model.expectedOn" type="date" class="input input-sm w-full"></label>
  <ServiceCards v-model="model.templateId" :id-prefix="idPrefix" />
  <label v-if="finance" class="form-control"><span class="label">{{ t('planned.amount') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="model.amount" inputmode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" class="input input-sm w-full num"></label>
</template>

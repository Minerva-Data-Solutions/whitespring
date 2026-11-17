<script setup lang="ts">
// The fields of a next step (clients-pipeline 04): what, when (date, optional local time) and who (a person of the team;
// empty = the client's sales owner, decided by the server).
export interface StepDraft { title: string, dueDate: string, dueTime: string, assigneeId: string }
const model = defineModel<StepDraft>({ required: true })
defineProps<{ persons: { id: string, name: string }[], required?: boolean }>()
const { t } = useI18n()
</script>

<template>
  <div class="grid sm:grid-cols-2 gap-3">
    <label class="form-control sm:col-span-2"><span class="label">{{ t('nextStep.what') }}</span><input v-model="model.title" :required="required" maxlength="300" class="input input-sm w-full"></label>
    <label class="form-control"><span class="label">{{ t('nextStep.date') }}</span><input v-model="model.dueDate" type="date" :required="required || !!model.title" class="input input-sm w-full"></label>
    <label class="form-control"><span class="label">{{ t('nextStep.time') }} <span class="font-normal muted">({{ t('common.optional') }})</span></span><input v-model="model.dueTime" type="time" class="input input-sm w-full"></label>
    <label class="form-control sm:col-span-2"><span class="label">{{ t('nextStep.who') }}</span>
      <select v-model="model.assigneeId" class="select select-sm w-full">
        <option value="">{{ t('nextStep.defaultWho') }}</option>
        <option v-for="p in persons" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
    </label>
  </div>
</template>

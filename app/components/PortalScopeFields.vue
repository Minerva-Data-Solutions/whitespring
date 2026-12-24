<script setup lang="ts">
// What someone of the client will see: the projects ticked here, or all of them, also the ones opened later. Going from
// «all» to «some» starts from every current one ticked (client-portal B20).
import type { ProjectRef, Scope } from '~/utils/portal-access'

const scope = defineModel<Scope>({ required: true })
const props = defineProps<{ projects: ProjectRef[] }>()
const { t } = useI18n()
const name = useId()

const some = () => { scope.value = { all: false, ids: scope.value.all ? props.projects.map(p => p.id) : scope.value.ids } }
const all = () => { scope.value = { ...scope.value, all: true } }
function toggle(id: string, on: boolean) {
  scope.value = { all: false, ids: on ? [...scope.value.ids, id] : scope.value.ids.filter(x => x !== id) }
}
const option = 'flex items-start gap-3 rounded-field border border-transparent px-2 py-2 min-h-11 cursor-pointer'
</script>

<template>
  <fieldset class="flex flex-col gap-1">
    <legend class="text-sm font-semibold mb-1">{{ t('portalAccess.willSee') }}</legend>
    <label :class="[option, { 'pick-on': scope.all === false }]">
      <input type="radio" :name="name" class="radio radio-sm mt-0.5" :checked="scope.all === false" @change="some">
      <span class="text-sm font-semibold">{{ t('portalAccess.some') }}</span>
    </label>
    <ul v-if="scope.all === false" class="flex flex-col pl-8">
      <li v-for="p in projects" :key="p.id">
        <label class="flex items-center gap-3 min-h-9 pointer-coarse:min-h-11 cursor-pointer text-sm">
          <input type="checkbox" class="checkbox checkbox-sm" :checked="scope.ids.includes(p.id)" @change="toggle(p.id, ($event.target as HTMLInputElement).checked)">
          <span class="min-w-0 [overflow-wrap:anywhere]">{{ p.name }}</span>
        </label>
      </li>
    </ul>
    <label :class="[option, { 'pick-on': scope.all }]">
      <input type="radio" :name="name" class="radio radio-sm mt-0.5" :checked="scope.all === true" @change="all">
      <span class="text-sm"><span class="block font-semibold">{{ t('portalAccess.all') }}</span><span class="block text-meta muted">{{ t('portalAccess.allHint') }}</span></span>
    </label>
  </fieldset>
</template>

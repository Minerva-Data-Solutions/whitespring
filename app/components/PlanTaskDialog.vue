<script setup lang="ts">
// "Plan" from a task row, Today or the palette: a block in two steps (choose, confirm). The block belongs to a person
// (me by default); due dates and time entries never change. The planning calendar's «Més opcions» brings the time too.
const { t, locale } = useI18n()
const tz = useTz()
const me = useMe()
const toasts = useToasts()
const { target } = usePlanTask()
const dialog = ref<HTMLDialogElement>()
const { data: users } = useLazyFetch<{ id: string, name: string }[]>('/api/v1/users', { default: () => [] })
const form = reactive({ taskId: '', title: '', userId: '', date: '', time: '09:00', duration: 60, note: '' })
const busy = ref(false)

/** Today: the next quarter hour from now; another day: 09:00. */
function defaultTime(date: string) {
  const now = toZoned(new Date(), tz.value)
  return date === now.date ? hhmm(Math.min(Math.ceil((now.minutes + 1) / 15) * 15, 23 * 60 + 45)) : '09:00'
}

watch(target, async (v) => {
  if (!v) return dialog.value?.close()
  const date = v.date ?? todayInTz(tz.value)
  Object.assign(form, { taskId: v.taskId ?? '', title: v.title ?? '', userId: v.userId && v.userId !== me.value?.id && users.value.some(u => u.id === v.userId) ? v.userId : '', date, time: v.time ?? defaultTime(date), duration: v.duration ?? 60, note: '' })
  await nextTick()
  dialog.value?.showModal()
})

async function submit() {
  busy.value = true
  try {
    const mine = target.value // the opening this answer belongs to
    const planned = { date: form.date, time: form.time } // …and what it will say it planned
    const start = fromZoned(form.date, parseHhmm(form.time), tz.value)
    const res = await $fetch<{ hasOverlap: boolean, overlapsBusy?: boolean }>('/api/v1/planned-blocks', { method: 'POST', body: {
      taskId: form.taskId, startsAt: start.toISOString(), endsAt: new Date(start.getTime() + form.duration * 60000).toISOString(),
      note: form.note || null, ...(form.userId ? { userId: form.userId } : {}),
    } })
    toasts.success(t('planning.plannedAt', { date: formatDay(planned.date, locale.value, todayInTz(tz.value), false), time: planned.time }))
    if (res.hasOverlap) toasts.warning(t('planning.overlap'))
    if (res.overlapsBusy) toasts.warning(t('planning.busyWarning'))
    if (target.value === mine) target.value = null
    await refreshNuxtData()
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
</script>

<template>
  <dialog ref="dialog" class="modal" :aria-label="t('planning.planTask')" @close="target = null">
    <form v-if="target" class="modal-box flex flex-col gap-4" v-submit="submit">
      <h2 class="section-title">{{ t('planning.planTask') }}<span v-if="form.title" class="font-normal">: {{ form.title }}</span></h2>
      <label v-if="!target.taskId" class="form-control"><span class="label">{{ t('common.task') }}</span><TaskSelect v-model="form.taskId" required /></label>
      <label v-if="users.length > 1" class="form-control">
        <span class="label">{{ t('planning.whose') }}</span>
        <select v-model="form.userId" class="select select-sm w-full">
          <option value="">{{ me?.name }}</option>
          <option v-for="u in users.filter(x => x.id !== me?.id)" :key="u.id" :value="u.id">{{ u.name }}</option>
        </select>
      </label>
      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
        <label class="form-control col-span-2 sm:col-span-1"><span class="label">{{ t('common.date') }}</span><input v-model="form.date" type="date" required class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('planning.start') }}</span><input v-model="form.time" type="time" step="900" required class="input input-sm w-full"></label>
        <label class="form-control"><span class="label">{{ t('planning.duration') }}</span><input v-model.number="form.duration" type="number" min="15" max="1440" step="15" required class="input input-sm w-full"></label>
      </div>
      <label class="form-control"><span class="label">{{ t('planning.note') }}</span><input v-model="form.note" maxlength="1000" class="input input-sm w-full"></label>
      <p class="text-meta muted">{{ t('planning.dueUnchanged') }}</p>
      <div class="modal-action">
        <button type="button" class="btn btn-sm" @click="target = null">{{ t('common.cancel') }}</button>
        <button class="btn btn-primary btn-sm" :disabled="busy">{{ t('planning.planIt') }}</button>
      </div>
    </form>
    <form method="dialog" class="modal-backdrop"><button tabindex="-1">{{ t('common.close') }}</button></form>
  </dialog>
</template>

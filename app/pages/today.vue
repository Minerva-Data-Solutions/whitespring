<script setup lang="ts">
const { t } = useI18n()
useHead({ title: t('today.title') })
const tz = useTz()
const { data, refresh } = await useFetch('/api/v1/today')
const timer = useTimer()
const { plan } = usePlanTask()
watch(() => timer.state.value?.current?.id, () => refresh())
const time = (iso: string | Date) => hhmm(toZoned(iso, tz.value).minutes)
</script>

<template>
  <div class="flex flex-col gap-4">
    <h1 class="text-2xl font-semibold">{{ t('today.title') }} <span class="text-base font-normal opacity-70">{{ data?.today }}</span></h1>
    <div class="grid gap-4 grid-cols-1 lg:grid-cols-2 [&>*]:min-w-0">
      <section class="card bg-base-100 border border-base-300 lg:col-span-2" aria-labelledby="h-blocks">
        <div class="card-body p-4">
          <div class="flex items-center gap-2">
            <h2 id="h-blocks" class="card-title text-base mr-auto">{{ t('today.blocks') }}</h2>
            <button type="button" class="btn btn-sm btn-ghost" @click="plan({ date: data?.today })">{{ t('planning.newBlock') }}</button>
          </div>
          <p v-if="!data?.blocks.length" class="opacity-70 text-sm">{{ t('today.noBlocks') }}</p>
          <ul v-else class="divide-y divide-base-200">
            <li v-for="b in data.blocks" :key="b.id" class="py-2 flex items-center gap-3">
              <span class="font-mono text-sm tabular-nums w-28 shrink-0">{{ time(b.startsAt) }}–{{ time(b.endsAt) }}</span>
              <StartButton v-if="b.projectId && b.taskId" :task-id="b.taskId" :label="b.taskTitle ?? undefined" />
              <div class="min-w-0">
                <div class="truncate font-medium" :class="{ 'italic opacity-70': !b.taskTitle }">{{ b.taskTitle ?? $t('common.hidden') }}</div>
                <NuxtLink v-if="b.projectId" :to="`/projects/${b.projectId}`" class="text-xs opacity-70 link link-hover">{{ b.projectName }}</NuxtLink>
              </div>
            </li>
          </ul>
        </div>
      </section>
      <section class="card bg-base-100 border border-base-300" aria-labelledby="h-due">
        <div class="card-body p-4">
          <h2 id="h-due" class="card-title text-base">{{ t('today.due') }}</h2>
          <p v-if="!data?.due.length" class="opacity-70 text-sm">{{ t('today.noDue') }}</p>
          <ul v-else class="divide-y divide-base-200">
            <li v-for="task in data.due" :key="task.id" class="py-2 flex items-center gap-2">
              <StartButton :task-id="task.id" :label="task.title" />
              <PlanButton :task-id="task.id" :label="task.title" :assignee-id="task.assigneeId" />
              <div class="min-w-0 flex-1">
                <div class="truncate">{{ task.title }}</div>
                <NuxtLink :to="`/projects/${task.projectId}`" class="text-xs opacity-70 link link-hover">{{ task.projectName }}</NuxtLink>
              </div>
              <span class="text-sm font-mono">{{ task.dueDate }}</span>
              <TaskStatusBadge :status="task.status" />
            </li>
          </ul>
        </div>
      </section>
      <section class="card bg-base-100 border border-base-300" aria-labelledby="h-blocked">
        <div class="card-body p-4">
          <h2 id="h-blocked" class="card-title text-base">{{ t('today.blocked') }}</h2>
          <p v-if="!data?.blocked.length" class="opacity-70 text-sm">{{ t('today.noBlocked') }}</p>
          <ul v-else class="divide-y divide-base-200">
            <li v-for="task in data.blocked" :key="task.id" class="py-2">
              <div class="truncate">{{ task.title }}</div>
              <NuxtLink :to="`/projects/${task.projectId}`" class="text-xs opacity-70 link link-hover">{{ task.projectName }}</NuxtLink>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </div>
</template>

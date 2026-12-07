<script setup lang="ts">
// OAuth consent (agents-actius 06): which assistant asks, where the browser goes back, which access. Read by default.
definePageMeta({ layout: 'auth' })
interface Req { clientName: string, clientId: string, clientHost: string, redirectHost: string, loopback: boolean, native?: boolean, official?: boolean, requestedScope: 'read' | 'write' }
const { t } = useI18n()
const me = useMe()
useHead({ title: t('oauth.title') })
const route = useRoute()
const params = Object.fromEntries(Object.entries(route.query).filter(([, v]) => typeof v === 'string')) as Record<string, string>
const { data: req, error } = await useFetch<Req>('/oauth/request', { query: params })
const scope = ref<'read' | 'write'>('read')
const busy = ref(false)
const failure = ref('')
async function decide(approve: boolean) {
  busy.value = true
  failure.value = ''
  try {
    const r = await $fetch<{ redirectTo: string }>('/oauth/approve', { method: 'POST', body: { params, approve, scope: scope.value } })
    window.location.assign(r.redirectTo)
  }
  catch (e) {
    console.error('[oauth] consent failed', errorCode(e))
    failure.value = t('oauth.failed')
    busy.value = false
  }
}
const problem = computed(() => (error.value?.data as { error_description?: string } | undefined)?.error_description)
</script>

<template>
  <div class="flex flex-col gap-4 sm:gap-6">
    <h1 class="text-2xl font-extrabold tracking-tight">{{ t('oauth.title') }}</h1>
    <div v-if="error" role="alert" class="alert alert-error block">
      <p>{{ t('oauth.invalid') }}</p>
      <p v-if="problem" class="text-xs font-mono mt-1">{{ problem }}</p>
    </div>
    <template v-else-if="req">
      <p>{{ t('oauth.asks', { client: req.clientName }) }}</p>
      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt class="muted">{{ t('oauth.client') }}</dt><dd class="break-all">{{ req.clientHost }}</dd>
        <dt class="muted">{{ t('oauth.returnsTo') }}</dt><dd class="break-all font-medium">{{ req.redirectHost }}</dd>
        <dt class="muted">{{ t('oauth.as') }}</dt><dd>{{ me?.name }}</dd>
      </dl>
      <p v-if="req.loopback" class="text-xs opacity-80">{{ t('oauth.loopback') }}</p>
      <p v-else-if="req.native" class="text-xs opacity-80">{{ t(req.official ? 'oauth.native' : 'oauth.nativeOther') }}</p>
      <fieldset class="flex flex-col gap-2">
        <legend class="text-sm font-medium mb-1">{{ t('oauth.access') }}</legend>
        <label class="flex items-start gap-2 text-sm"><input v-model="scope" type="radio" value="read" class="radio radio-sm mt-0.5">{{ t('oauth.read') }}</label>
        <label class="flex items-start gap-2 text-sm" :class="{ 'opacity-50': req.requestedScope !== 'write' }">
          <input v-model="scope" type="radio" value="write" class="radio radio-sm mt-0.5" :disabled="req.requestedScope !== 'write'">{{ t('oauth.write') }}
        </label>
      </fieldset>
      <p class="text-meta muted">{{ t('oauth.outward') }}</p>
      <p v-if="failure" role="alert" class="text-error text-sm">{{ failure }}</p>
      <div class="flex gap-2">
        <button type="button" class="btn btn-primary" :disabled="busy" @click="decide(true)">{{ t('oauth.allow') }}</button>
        <button type="button" class="btn" :disabled="busy" @click="decide(false)">{{ t('oauth.deny') }}</button>
      </div>
    </template>
  </div>
</template>

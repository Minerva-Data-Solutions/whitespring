<script setup lang="ts">
// El meu compte → Assistent (agent-chat 08, OR-5): connect my own ChatGPT so my assistant uses my subscription. A
// device-code login (OpenAI's address and a code), or a Business/Enterprise access token. Only mine, never shared;
// the terms notice says what OpenAI says about it.
interface Codex { available: boolean, connected: boolean, kind: 'device' | 'access_token' | null, connectedAt: string | null, lastError: string | null, pending: { verificationUri: string, userCode: string, expiresAt: string } | null }
const { t, te } = useI18n()
const toasts = useToasts()
const { day } = useFormat()
const { data: c, refresh } = await useFetch<Codex>('/api/v1/me/assistant/codex')
const token = ref('')
const busy = ref(false)
let poll: ReturnType<typeof setInterval> | undefined
const stopPoll = () => { clearInterval(poll); poll = undefined }
watch(() => c.value?.pending, (p) => {
  stopPoll()
  // While a login waits at OpenAI, look every few seconds whether it finished.
  if (p) poll = setInterval(() => { void refresh() }, 3000)
}, { immediate: true })
onBeforeUnmount(stopPoll)

async function connect(withToken: boolean) {
  busy.value = true
  try {
    c.value = await $fetch<Codex>('/api/v1/me/assistant/codex', { method: 'POST', body: withToken ? { accessToken: token.value } : {} })
    token.value = ''
    if (c.value.connected) toasts.success(t('assistantCodex.connected'))
  }
  catch (e) { toasts.error(e) }
  finally { busy.value = false }
}
async function disconnect() {
  try { await $fetch('/api/v1/me/assistant/codex', { method: 'DELETE' }); await refresh(); toasts.success(t('assistantCodex.disconnected')) }
  catch (e) { toasts.error(e) }
}
const errorText = (code: string) => (te(`errors.${code}`) ? t(`errors.${code}`) : t('errors.generic'))
</script>

<template>
  <section v-if="c?.available" class="card bg-base-100" aria-labelledby="assistant-codex-title">
    <div class="card-body gap-3">
      <h2 id="assistant-codex-title" class="section-title">{{ t('assistantCodex.title') }}</h2>
      <p class="text-sm">{{ t('assistantCodex.help') }}</p>
      <p class="text-xs muted">{{ t('assistantCodex.terms') }}</p>
      <p v-if="c.lastError && c.connected" class="text-sm text-error" role="alert">{{ errorText(c.lastError) }}</p>
      <template v-if="c.connected">
        <p class="text-sm" role="status">{{ t('assistantCodex.isConnected', { date: day(c.connectedAt!), kind: t(`assistantCodex.kind.${c.kind}`) }) }}</p>
        <div><button type="button" class="btn btn-sm" @click="disconnect">{{ t('assistantCodex.disconnect') }}</button></div>
      </template>
      <div v-else-if="c.pending" class="rounded-box border border-base-300 p-3 flex flex-col gap-2" role="status">
        <p class="text-sm">{{ t('assistantCodex.step') }}</p>
        <a :href="c.pending.verificationUri" target="_blank" rel="noopener noreferrer" class="link break-all">{{ c.pending.verificationUri }}</a>
        <p class="text-sm">{{ t('assistantCodex.code') }} <kbd class="kbd">{{ c.pending.userCode }}</kbd></p>
        <p class="text-xs muted">{{ t('assistantCodex.waiting') }}</p>
      </div>
      <template v-else>
        <div><button type="button" class="btn btn-primary btn-sm" :disabled="busy" @click="connect(false)">{{ t('assistantCodex.connect') }}</button></div>
        <details class="text-sm">
          <summary class="cursor-pointer">{{ t('assistantCodex.tokenTitle') }}</summary>
          <form class="flex flex-col gap-2 mt-2" v-submit="() => connect(true)">
            <label class="form-control"><span class="label">{{ t('assistantCodex.tokenLabel') }}</span><input v-model="token" type="password" autocomplete="off" minlength="10" class="input input-sm w-full" required></label>
            <div><button type="submit" class="btn btn-sm" :disabled="busy">{{ t('assistantCodex.tokenSave') }}</button></div>
          </form>
        </details>
        <p v-if="c.lastError" class="text-sm text-error" role="alert">{{ errorText(c.lastError) }}</p>
      </template>
    </div>
  </section>
</template>

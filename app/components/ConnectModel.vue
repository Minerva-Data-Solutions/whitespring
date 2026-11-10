<script setup lang="ts">
// How to connect Codex, Claude Code or another MCP client to this installation. Nothing secret is shown: the token
// is read from an environment variable on the person's machine.
const { t } = useI18n()
const toasts = useToasts()
const origin = useRequestURL().origin
const groups = ['Projects', 'Tasks', 'Planning', 'Time', 'Clients', 'Areas', 'Economics', 'Publishing', 'Deliverables', 'Exports'] as const
const chosen = ref<string[]>(['Projects', 'Tasks', 'Planning', 'Time'])
const url = computed(() => {
  const def = ['Projects', 'Tasks', 'Planning', 'Time']
  const same = chosen.value.length === def.length && def.every(g => chosen.value.includes(g))
  return `${origin}/mcp${same || !chosen.value.length ? '' : `?toolsets=${chosen.value.join(',')}`}`
})
const codex = computed(() => `# ~/.codex/config.toml\n[mcp_servers.whitespring]\nurl = "${url.value}"\nbearer_token_env_var = "WHITESPRING_TOKEN"`)
const claude = computed(() => `claude mcp add --transport http whitespring "${url.value}" \\\n  --header "Authorization: Bearer $WHITESPRING_TOKEN"`)
const env = 'export WHITESPRING_TOKEN="ws_…"   # el token que has creat a dalt'
async function copy(text: string) {
  try { await navigator.clipboard.writeText(text); toasts.success(t('common.copied')) }
  catch (e) { console.error('[connect-model] clipboard failed', e) }
}
</script>

<template>
  <div class="card bg-base-100 border border-base-300">
    <div class="card-body p-4 gap-3">
      <h2 class="font-semibold">{{ t('mcp.title') }}</h2>
      <p class="text-sm">{{ t('mcp.help') }}</p>
      <fieldset class="flex flex-wrap gap-3 text-sm">
        <legend class="text-sm font-medium mb-1">{{ t('mcp.groups') }}</legend>
        <label v-for="g in groups" :key="g" class="flex items-center gap-1"><input v-model="chosen" type="checkbox" :value="g" class="checkbox checkbox-sm">{{ t(`mcp.group.${g}`) }}</label>
      </fieldset>
      <ol class="list-decimal ml-5 text-sm flex flex-col gap-3">
        <li>
          {{ t('mcp.step1') }}
          <pre tabindex="0" :aria-label="t('common.codeSnippet')" class="bg-base-200 rounded-box p-3 text-xs mt-1 overflow-x-auto"><code>{{ env }}</code></pre>
        </li>
        <li>
          {{ t('mcp.step2codex') }}
          <div class="flex gap-2 items-start mt-1">
            <pre tabindex="0" :aria-label="t('common.codeSnippet')" class="bg-base-200 rounded-box p-3 text-xs flex-1 overflow-x-auto"><code>{{ codex }}</code></pre>
            <button type="button" class="btn btn-ghost btn-xs" :aria-label="`${t('common.copy')}: Codex`" @click="copy(codex)">{{ t('common.copy') }}</button>
          </div>
          {{ t('mcp.step2claude') }}
          <div class="flex gap-2 items-start mt-1">
            <pre tabindex="0" :aria-label="t('common.codeSnippet')" class="bg-base-200 rounded-box p-3 text-xs flex-1 overflow-x-auto"><code>{{ claude }}</code></pre>
            <button type="button" class="btn btn-ghost btn-xs" :aria-label="`${t('common.copy')}: Claude Code`" @click="copy(claude)">{{ t('common.copy') }}</button>
          </div>
        </li>
        <li>{{ t('mcp.step3') }}</li>
      </ol>
      <p class="text-xs opacity-70">{{ t('mcp.note') }}</p>
    </div>
  </div>
</template>

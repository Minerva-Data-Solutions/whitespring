<script setup lang="ts">
// The status the server derived for an asset (accounting-assets OR-3), as text: «En amortització», «Amortitzat»,
// «Donat de baixa» or «Arxivat», never only a colour.
import type { AssetStatus } from '~/utils/assets'

defineProps<{ status: AssetStatus, small?: boolean }>()
const { t } = useI18n()
const tone = { active: 'pstatus-active', fully_depreciated: 'pstatus-completed', disposed: 'pstatus-on_hold', archived: 'pstatus-archived' } as const
</script>

<template>
  <span class="badge status-pill" :class="[tone[status], small ? 'badge-sm' : '']">{{ t(`accounting.assets.statuses.${status}`) }}</span>
</template>

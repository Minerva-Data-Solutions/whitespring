<script setup lang="ts">
// Whitespring's landing in English (v0.43.0). Only the landing has English messages, loaded here before it renders;
// the app's own locale stays Catalan.
definePageMeta({ layout: false })
await useI18n().loadLocaleMessages('en')
</script>

<template>
  <LandingPage lang="en" />
</template>

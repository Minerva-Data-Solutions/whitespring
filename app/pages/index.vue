<script setup lang="ts">
// Whitespring's landing. On the product's own site (`useSite() === 'product'`) it is the product's page: no sign-in,
// the way in is the code and the install guide. On an installation that keeps it (`LANDING` on) it also offers
// «Entra». The pictures are real captures of the app with fictional data (scripts/demo-seed.ts), as WebP at the widths
// they are shown; «Amplia» opens the largest one.
definePageMeta({ layout: false })
const { t } = useI18n()
useHead({ title: t('landing.title') })
const product = useSite().value === 'product'
// The links come from the configuration, so they are in the first render; only the star count waits for GitHub.
const repo = useRuntimeConfig().public.githubRepo as string
const code = repo ? `https://github.com/${repo}` : null
const guide = code ? `${code}/blob/main/docs/deployment.md` : null
const desktop = useRuntimeConfig().public.desktopAppUrl as string
const { data: gh } = await useFetch('/api/v1/public/github', { server: false, immediate: !!repo, default: () => ({ url: null as string | null, stars: null as number | null }) })
const stars = computed(() => (gh.value?.stars == null ? null : new Intl.NumberFormat('ca').format(gh.value.stars)))
// Signed-in visitors of an installation get a shortcut to the app. Failure just means "not signed in".
const { data: me } = await useFetch('/api/v1/me', { server: false, immediate: !product, default: () => null })

// Each group: its features and, on wide screens, a real capture of one of them (left or right, to break the rhythm).
const groups = [
  { key: 'work', items: ['today', 'timer', 'planning', 'install'], shot: 'planning', side: 'right' },
  { key: 'client', items: ['portal', 'pipeline'], shot: 'portal', side: 'left' },
  { key: 'money', items: ['budget', 'accounting'], shot: 'budget', side: 'right' },
] as const
const facts = ['license', 'oneInstall', 'noTelemetry', 'optional'] as const
const calls = [
  ['GET', '/api/v1/today'],
  ['POST', '/api/v1/timer/start'],
  ['GET', '/api/v1/projects/{id}/summary'],
  ['POST', '/api/v1/proposals'],
] as const
const anchors = [['#funcions', 'features'], ['#agents', 'agents'], ['#instal-lacio', 'install']] as const
</script>

<template>
  <div class="landing min-h-screen bg-base-200 text-base-content">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-field focus:bg-base-100 focus:p-2">{{ t('app.skip') }}</a>

    <header class="border-b-[1.5px] border-base-300 bg-base-100">
      <div class="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <NuxtLink to="/" class="flex items-center gap-2.5 text-lg font-bold">
          <BrandMark class="size-8" />Whitespring
        </NuxtLink>
        <nav class="hidden items-center gap-6 text-sm font-medium md:flex" :aria-label="t('landing.nav.label')">
          <a v-for="[href, key] in anchors" :key="href" :href="href" class="link link-hover">{{ t(`landing.nav.${key}`) }}</a>
        </nav>
        <div class="ml-auto flex items-center gap-2">
          <a v-if="code" :href="code" target="_blank" rel="noopener" class="btn btn-ghost max-sm:btn-square gap-2 max-sm:size-11" :aria-label="stars ? t('landing.nav.githubStars', { n: stars }) : t('landing.nav.github')">
            <svg viewBox="0 0 16 16" class="size-5" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg>
            <span class="max-sm:hidden">GitHub</span><span v-if="stars" class="num max-sm:hidden">{{ stars }}</span>
          </a>
          <NuxtLink v-if="!product" :to="me ? '/today' : '/login'" class="btn btn-primary">{{ me ? t('landing.nav.app') : t('landing.nav.login') }}</NuxtLink>
        </div>
      </div>
      <!-- Phone: the same three sections in a row of their own, no menu to open. -->
      <nav class="flex border-t-[1.5px] border-base-300 md:hidden" :aria-label="t('landing.nav.label')">
        <a v-for="[href, key] in anchors" :key="href" :href="href" class="flex min-h-11 flex-1 items-center justify-center text-sm font-medium">{{ t(`landing.nav.${key}`) }}</a>
      </nav>
    </header>

    <main id="main">
      <section class="mx-auto max-w-6xl px-4 pt-12 sm:px-6 sm:pt-20" aria-labelledby="hero-title">
        <p class="text-sm font-semibold text-primary">{{ t('landing.eyebrow') }}</p>
        <h1 id="hero-title" class="mt-3 max-w-3xl text-[2rem] font-bold leading-[1.12] sm:text-5xl">{{ t('landing.heroTitle') }}</h1>
        <p class="mt-5 max-w-2xl text-base leading-relaxed sm:text-lg">{{ t('landing.heroSub') }}</p>
        <div class="mt-8 flex flex-wrap gap-3">
          <NuxtLink v-if="!product" :to="me ? '/today' : '/login'" class="btn btn-primary">{{ me ? t('landing.nav.app') : t('landing.ctaEnter') }}</NuxtLink>
          <a href="#instal-lacio" class="btn" :class="{ 'btn-primary': product }">{{ t('landing.ctaInstall') }}</a>
          <a v-if="code" :href="code" target="_blank" rel="noopener" class="btn">{{ t('landing.ctaCode') }}</a>
        </div>
      </section>

      <section class="mx-auto mt-10 max-w-6xl px-4 sm:mt-16 sm:px-6" :aria-label="t('landing.shotsLabel')">
        <!-- One picture, chosen by width and theme: the phone capture where it can be read, the desktop one elsewhere.
             The phone beside the desktop capture is decoration on wide screens only, loaded lazily. -->
        <div class="relative">
          <figure class="shot main-shot mx-auto overflow-hidden">
            <picture>
              <source media="(max-width: 639px) and (prefers-color-scheme: dark)" type="image/webp" srcset="/landing/phone-dark-600.webp 600w, /landing/phone-dark-1170.webp 1170w" sizes="300px">
              <source media="(max-width: 639px)" type="image/webp" srcset="/landing/phone-light-600.webp 600w, /landing/phone-light-1170.webp 1170w" sizes="300px">
              <source media="(prefers-color-scheme: dark)" type="image/webp" srcset="/landing/today-dark-1440.webp 1440w, /landing/today-dark-2880.webp 2880w" sizes="(min-width: 1200px) 1104px, 92vw">
              <source type="image/webp" srcset="/landing/today-light-1440.webp 1440w, /landing/today-light-2880.webp 2880w" sizes="(min-width: 1200px) 1104px, 92vw">
              <img src="/landing/today-light-1440.webp" width="2880" height="1800" :alt="t('landing.shotToday')" class="block h-auto w-full" fetchpriority="high">
            </picture>
          </figure>
          <figure class="shot phone absolute -bottom-8 -right-2 hidden w-[19%] overflow-hidden sm:block lg:-right-8" aria-hidden="true">
            <picture>
              <source media="(prefers-color-scheme: dark)" type="image/webp" srcset="/landing/phone-dark-600.webp 600w, /landing/phone-dark-1170.webp 1170w" sizes="20vw">
              <source type="image/webp" srcset="/landing/phone-light-600.webp 600w, /landing/phone-light-1170.webp 1170w" sizes="20vw">
              <img src="/landing/phone-light-600.webp" width="1170" height="2532" alt="" loading="lazy" class="block h-auto w-full">
            </picture>
          </figure>
        </div>
        <p class="muted mt-4 text-sm sm:mt-12">{{ t('landing.shotsNote') }} <!-- One link per picture the browser may be showing; CSS keeps the one that matches, with no script. -->
          <a v-for="v in ['phone-light', 'phone-dark', 'today-light', 'today-dark']" :key="v" :href="`/landing/${v}-${v.startsWith('phone') ? 1170 : 2880}.webp`" target="_blank" class="zoom link" :class="`v-${v}`">{{ t('landing.zoom.today') }}</a></p>
      </section>

      <section class="mx-auto mt-10 max-w-6xl px-4 sm:px-6" :aria-label="t('landing.factsLabel')">
        <ul class="facts grid border-y-[1.5px] border-base-300 lg:grid-cols-4">
          <li v-for="f in facts" :key="f" class="py-4 lg:px-5 lg:first:pl-0">
            <span class="block font-semibold">{{ t(`landing.facts.${f}.title`) }}</span>
            <span class="muted mt-0.5 block text-sm">{{ t(`landing.facts.${f}.text`) }}</span>
          </li>
        </ul>
      </section>

      <section id="funcions" class="section mx-auto max-w-6xl scroll-mt-4 px-4 sm:px-6" aria-labelledby="features-title">
        <h2 id="features-title" class="max-w-2xl text-[1.75rem] font-bold leading-tight sm:text-3xl">{{ t('landing.featuresTitle') }}</h2>
        <p class="mt-3 max-w-2xl">{{ t('landing.featuresSub') }}</p>
        <div v-for="g in groups" :key="g.key" class="mt-12">
          <h3 class="group-title">{{ t(`landing.groups.${g.key}`) }}</h3>
          <div class="mt-4 grid items-start gap-6" :class="{ 'lg:grid-cols-2': g.shot }">
            <ul class="features grid gap-3 sm:grid-cols-2" :class="{ 'lg:order-2': g.side === 'left' }">
              <li v-for="f in g.items" :key="f" class="feature rounded-box border-[1.5px] border-base-300 bg-base-100 p-5">
                <h4 class="font-bold leading-snug">{{ t(`landing.features.${f}.title`) }}</h4>
                <p class="muted mt-2 text-sm leading-relaxed">{{ t(`landing.features.${f}.text`) }}</p>
                <a v-if="f === 'install' && desktop" :href="desktop" class="link mt-2 inline-block text-sm font-medium" rel="noopener">{{ t('landing.features.install.download') }}</a>
              </li>
            </ul>
            <figure v-if="g.shot" class="min-w-0">
              <!-- Light and dark are two links: CSS shows the one that matches, and the hidden one's picture is never
                   loaded (lazy and not displayed). -->
              <a v-for="th in ['light', 'dark']" :key="th" :href="`/landing/${g.shot}-${th}-2880.webp`" target="_blank" class="shot-link" :class="`v-${th}`">
                <span class="shot block overflow-hidden" :class="{ 'portal-shot': g.shot === 'portal' }">
                  <picture>
                    <source v-if="g.shot === 'portal'" media="(max-width: 639px)" type="image/webp" :srcset="`/landing/portal-phone-${th}-540.webp 540w, /landing/portal-phone-${th}-1074.webp 1074w`" sizes="92vw">
                    <source type="image/webp" :srcset="`/landing/${g.shot}-${th}-720.webp 720w, /landing/${g.shot}-${th}-1440.webp 1440w, /landing/${g.shot}-${th}-2880.webp 2880w`" sizes="(min-width: 1200px) 540px, (min-width: 1024px) 45vw, 92vw">
                    <img :src="`/landing/${g.shot}-${th}-1440.webp`" width="2880" height="1800" :alt="t(`landing.shots.${g.shot}`)" loading="lazy" class="block h-auto w-full">
                  </picture>
                </span>
              </a>
              <figcaption class="muted mt-2 text-sm">{{ t(`landing.shots.${g.shot}Caption`) }} <a v-for="th in ['light', 'dark']" :key="th" :href="`/landing/${g.shot}-${th}-2880.webp`" target="_blank" class="zoom link" :class="`v-${th}`">{{ t(`landing.zoom.${g.shot}`) }}</a></figcaption>
            </figure>
          </div>
        </div>
      </section>

      <!-- Agents: the API and MCP are the doors the app itself uses; what is sensitive is proposed and a person approves. -->
      <section id="agents" class="section mx-auto max-w-6xl scroll-mt-4 px-4 sm:px-6" aria-labelledby="agents-title">
        <div class="grid items-start gap-8 rounded-box border-[1.5px] border-base-300 bg-base-100 p-5 sm:p-10 lg:grid-cols-2 lg:gap-10">
          <div class="min-w-0">
            <h2 id="agents-title" class="text-[1.75rem] font-bold leading-tight sm:text-3xl">{{ t('landing.agentsTitle') }}</h2>
            <p class="mt-3">{{ t('landing.agentsSub') }}</p>
            <ul class="mt-6 space-y-3">
              <li v-for="n in [1, 2, 3]" :key="n" class="flex gap-3">
                <span class="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                <span><strong>{{ t(`landing.agents.p${n}t`) }}</strong> {{ t(`landing.agents.p${n}d`) }}</span>
              </li>
            </ul>
          </div>
          <div class="min-w-0 rounded-box border-[1.5px] border-base-300 bg-base-200 p-4 text-sm sm:p-5">
            <p class="font-semibold">{{ t('landing.agents.codeTitle') }}</p>
            <ul class="mt-3 space-y-2">
              <li v-for="[m, p] in calls" :key="p" class="flex min-w-0 flex-col sm:flex-row sm:gap-3">
                <span class="w-12 shrink-0 font-mono text-[0.8125rem] font-semibold">{{ m }}</span>
                <code class="min-w-0 font-mono text-[0.8125rem] [overflow-wrap:anywhere]"><template v-for="(part, i) in p.split('/')" :key="i">{{ i ? '/' : '' }}<wbr v-if="i > 1">{{ part }}</template></code>
              </li>
            </ul>
            <p class="mt-5 font-semibold">{{ t('landing.agents.mcpTitle') }}</p>
            <code class="mt-2 block font-mono text-[0.8125rem] [overflow-wrap:anywhere]">https://<wbr>{{ t('landing.agents.mcpHost') }}<wbr>/mcp</code>
            <p class="muted mt-3">{{ t('landing.agents.mcpNote') }}</p>
          </div>
        </div>
      </section>

      <section id="instal-lacio" class="section mx-auto max-w-6xl scroll-mt-4 px-4 sm:px-6" aria-labelledby="install-title">
        <h2 id="install-title" class="max-w-2xl text-[1.75rem] font-bold leading-tight sm:text-3xl">{{ t('landing.installTitle') }}</h2>
        <p class="mt-3 max-w-2xl">{{ t('landing.installSub') }}</p>
        <ol class="mt-8 grid gap-3 lg:grid-cols-3">
          <li v-for="n in [1, 2, 3]" :key="n" class="flex min-w-0 flex-col rounded-box border-[1.5px] border-base-300 bg-base-100 p-5">
            <span class="grid size-8 place-items-center rounded-full border-[1.5px] border-base-300 text-sm font-bold" aria-hidden="true">{{ n }}</span>
            <h3 class="mt-4 font-bold">{{ t(`landing.install.s${n}t`) }}</h3>
            <p class="muted mt-2 text-sm leading-relaxed">{{ t(`landing.install.s${n}d`) }}</p>
            <code v-if="n < 3" class="mt-4 block overflow-x-auto rounded-field bg-base-200 px-3 py-2 font-mono text-[0.8125rem]">{{ t(`landing.install.s${n}c`) }}</code>
            <p v-else class="mt-4 text-sm font-semibold">{{ t('landing.install.s3c') }}</p>
          </li>
        </ol>
        <p class="mt-6 text-sm">{{ t('landing.installNote') }}</p>
        <div v-if="guide" class="mt-4 flex flex-wrap gap-3">
          <a :href="guide" target="_blank" rel="noopener" class="btn btn-primary">{{ t('landing.ctaGuide') }}</a>
          <a :href="code!" target="_blank" rel="noopener" class="btn">{{ t('landing.ctaCode') }}</a>
        </div>
      </section>
    </main>

    <footer class="section border-t-[1.5px] border-base-300 bg-base-100">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-8 text-sm sm:px-6">
        <span>{{ t('landing.footer') }}</span>
        <span class="flex flex-wrap gap-5">
          <a v-if="code" :href="code" target="_blank" rel="noopener" class="link link-hover">{{ t('landing.nav.github') }}</a>
          <NuxtLink v-if="!product" to="/login" class="link link-hover">{{ t('landing.nav.login') }}</NuxtLink>
        </span>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* The app's look («brutalisme suau»): paper surfaces with an ink outline; the hard shadow only on what stands out. */
.landing h1, .landing h2 { letter-spacing: normal; }
.section { margin-top: 3.5rem; }
@media (min-width: 640px) { .section { margin-top: 6rem; } }
.shot { border: 1.5px solid var(--color-base-300); border-radius: var(--radius-box); background: var(--color-base-100); box-shadow: 6px 6px 0 var(--shadow-ink); }
.shot.phone { border-radius: 1.5rem; border-width: 2px; }
/* The main capture: the phone picture at 300 px on a phone, the full desktop picture from 640 px. */
.main-shot { width: min(300px, 80vw); border-radius: 1.5rem; border-width: 2px; }
.main-shot img { aspect-ratio: 1170 / 2532; }
@media (min-width: 640px) {
  .main-shot { width: 100%; border-radius: var(--radius-box); border-width: 1.5px; }
  .main-shot img { aspect-ratio: 2880 / 1800; }
}
/* Group names sit above the features (16 px / 600) and the feature names stay the strongest (15 px / 700). */
.group-title { font-size: 1rem; font-weight: 600; color: var(--color-primary); }
.zoom { display: inline-flex; align-items: center; min-height: 2.75rem; }
.shot-link { display: block; border-radius: var(--radius-box); }
.shot-link:focus-visible { outline: 3px solid var(--focus); outline-offset: 4px; }
/* Which of the variants is on screen: light or dark, and for the main picture also phone or desktop. */
.v-dark, .v-phone-dark, .v-today-dark, .v-phone-light { display: none; }
@media (prefers-color-scheme: dark) { .v-light, .v-today-light { display: none; } .v-dark, .v-today-dark { display: block; } a.zoom.v-dark, a.zoom.v-today-dark { display: inline-flex; } }
@media (max-width: 639px) {
  .v-today-light, .v-today-dark { display: none !important; }
  .v-phone-light { display: inline-flex; }
}
@media (max-width: 639px) and (prefers-color-scheme: dark) { .v-phone-light { display: none; } .v-phone-dark { display: inline-flex; } }
/* The portal on a phone: the approval card, cropped from the real portal, instead of the whole desktop page. */
@media (max-width: 639px) { .portal-shot img { aspect-ratio: 1074 / 1008; } }
/* On a phone the features read as a list with separators, not a column of boxes. */
@media (max-width: 639px) {
  .features { gap: 0; }
  .feature { border: 0; border-top: 1.5px solid color-mix(in srgb, var(--color-base-300) 25%, transparent); border-radius: 0; background: transparent; padding: 1rem 0; }
}
.facts > li + li { border-top: 1.5px solid color-mix(in srgb, var(--color-base-300) 25%, transparent); }
@media (min-width: 1024px) {
  .facts > li + li { border-top: 0; border-left: 1.5px solid color-mix(in srgb, var(--color-base-300) 25%, transparent); }
}
</style>

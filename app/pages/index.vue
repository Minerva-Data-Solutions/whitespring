<script setup lang="ts">
definePageMeta({ layout: false })
const { t } = useI18n()
useHead({ title: t('landing.title') })
const { data: pub } = await useFetch('/api/v1/settings/public')
const { data: gh } = await useFetch('/api/v1/public/github', { server: false, default: () => ({ url: null as string | null, stars: null as number | null }) })
// Signed-in visitors get a shortcut to the app instead of the login button. Failure just means "not signed in".
const { data: me } = await useFetch('/api/v1/me', { server: false, default: () => null })
const brand = computed(() => pub.value?.brandName ?? 'Whitespring')
const stars = computed(() => (gh.value?.stars == null ? null : new Intl.NumberFormat('ca').format(gh.value.stars)))

const features = [1, 2, 3, 4].map(n => ({ title: `landing.f${n}t`, body: `landing.f${n}d`, n }))
const steps = [1, 2, 3].map(n => ({ title: `landing.s${n}t`, body: `landing.s${n}d`, n }))

</script>

<template>
  <div class="min-h-screen bg-base-200 text-base-content overflow-x-hidden">
    <!-- decorative hairlines, as in the reference layout -->
    <div class="pointer-events-none absolute inset-x-0 top-0 hidden h-[560px] lg:block" aria-hidden="true">
      <div class="absolute left-[6%] top-[170px] h-[70px] w-[300px] rounded-full border border-base-content/10" />
      <div class="absolute right-[3%] top-[100px] h-[80px] w-[340px] rounded-full border border-base-content/10" />
      <div class="absolute left-[23%] top-[90px] h-[210px] w-[7%] rounded-bl-xl border-b border-l border-base-content/10" />
      <div class="absolute right-[27%] top-[90px] h-[240px] w-[6%] rounded-br-xl border-b border-r border-base-content/10" />
    </div>

    <header class="relative z-10 px-4 pt-4">
      <nav class="mx-auto flex max-w-6xl items-center gap-4 rounded-full border border-base-300 bg-base-100 py-2 pl-5 pr-2" :aria-label="t('app.menu')">
        <NuxtLink to="/" class="flex items-center gap-2 font-semibold tracking-tight text-lg">
          <BrandMark class="size-8" />
          {{ brand }}
        </NuxtLink>
        <div class="mx-auto hidden gap-7 text-sm md:flex">
          <a href="#funcions" class="opacity-80 hover:opacity-100">{{ t('landing.nav.features') }}</a>
          <a href="#com-funciona" class="opacity-80 hover:opacity-100">{{ t('landing.nav.how') }}</a>
          <a v-if="gh?.url" :href="gh.url" class="opacity-80 hover:opacity-100" target="_blank" rel="noopener">{{ t('landing.nav.open') }}</a>
        </div>
        <div class="ml-auto flex items-center gap-2 md:ml-0">
          <a v-if="gh?.url" :href="gh.url" target="_blank" rel="noopener" class="btn btn-sm btn-ghost rounded-full border border-base-300 gap-1.5" :aria-label="stars ? `GitHub, ${stars} ${t('landing.stars')}` : 'GitHub'">
            <svg viewBox="0 0 16 16" class="size-4" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg>
            <span class="hidden sm:inline">★</span><span v-if="stars" class="tabular-nums">{{ stars }}</span>
          </a>
          <NuxtLink :to="me ? '/today' : '/login'" class="btn btn-sm btn-neutral rounded-full px-5">{{ me ? t('landing.nav.app') : t('landing.nav.login') }}</NuxtLink>
        </div>
      </nav>
    </header>

    <main class="relative z-10">
      <section class="px-4 pt-20 pb-10 text-center">
        <h1 class="mx-auto max-w-4xl text-3xl font-medium leading-tight tracking-tight sm:text-4xl md:text-5xl">
          {{ t('landing.heroA') }}<br>
          {{ t('landing.heroB') }}
          <span class="relative ml-1 mt-2 inline-block border border-base-content/30 px-1.5 text-base-content/55">
            {{ t('landing.heroC') }}
            <span v-for="c in ['-left-1 -top-1', '-right-1 -top-1', '-left-1 -bottom-1', '-right-1 -bottom-1']" :key="c" class="absolute size-2 border border-base-content/40 bg-base-200" :class="c" aria-hidden="true" />
          </span>
        </h1>
        <p class="mx-auto mt-6 max-w-xl text-sm leading-relaxed opacity-75 sm:text-base">{{ t('landing.sub') }}</p>
        <div class="mt-8 flex flex-wrap justify-center gap-3">
          <NuxtLink :to="me ? '/today' : '/login'" class="btn btn-neutral rounded-full pl-6 pr-1.5 gap-3">
            {{ me ? t('landing.nav.app') : t('landing.ctaPrimary') }}
            <span class="grid size-8 place-items-center rounded-full bg-neutral-content text-neutral" aria-hidden="true">
              <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 17L17 7M9 7h8v8" /></svg>
            </span>
          </NuxtLink>
          <a v-if="gh?.url" :href="gh.url" target="_blank" rel="noopener" class="btn rounded-full border border-base-300 bg-base-100 pl-1.5 pr-6 gap-3">
            <span class="grid size-8 place-items-center rounded-full bg-neutral text-neutral-content" aria-hidden="true">
              <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5" /></svg>
            </span>
            {{ t('landing.ctaCode') }}
          </a>
        </div>
      </section>

      <!-- Product preview: real screenshots of the app (fictional demo data, scripts/demo-seed.ts), light and dark. -->
      <section class="px-4 pb-32">
        <figure class="relative mx-auto max-w-6xl rounded-[1.25rem] border border-base-300 bg-base-300/40 p-2 sm:p-3">
          <figcaption class="sr-only">{{ t('landing.mockAlt') }}</figcaption>
          <picture>
            <source media="(prefers-color-scheme: dark)" srcset="/landing/app-planning-dark.png">
            <img src="/landing/app-planning-light.png" width="2880" height="1640" alt="" class="block h-auto w-full rounded-2xl border border-base-300" fetchpriority="high">
          </picture>
          <!-- second real capture floating over the first: a project's hours against its budget -->
          <picture class="absolute -bottom-14 -right-3 hidden w-[44%] md:block lg:-right-8">
            <source media="(prefers-color-scheme: dark)" srcset="/landing/app-hours-dark.png">
            <img src="/landing/app-hours-light.png" width="1720" height="656" :alt="t('landing.hoursAlt')" loading="lazy" class="block h-auto w-full rounded-xl border border-base-300 shadow-[0_24px_60px_-20px_rgba(52,47,43,0.35)]">
          </picture>
          <span class="absolute -top-4 left-6 hidden items-center gap-2 rounded-full border border-base-300 bg-base-100 px-3 py-1.5 text-xs font-medium shadow-sm md:inline-flex">
            <span class="size-2 rounded-full bg-accent" aria-hidden="true" />{{ t('landing.liveBadge') }}
          </span>
        </figure>
      </section>

      <section id="funcions" class="px-4 pb-24">
        <div class="mx-auto max-w-6xl">
          <span class="inline-flex items-center gap-2 text-sm opacity-80"><span class="size-2.5 rounded-full bg-primary" aria-hidden="true" />{{ t('landing.benefits') }}</span>
          <div class="mt-4 flex flex-wrap items-end justify-between gap-4">
            <h2 class="text-3xl font-medium leading-tight tracking-tight sm:text-4xl">
              {{ t('landing.headA') }}<br><span class="opacity-70">{{ t('landing.headB') }}</span>
            </h2>
            <a v-if="gh?.url" :href="`${gh.url}#readme`" target="_blank" rel="noopener" class="btn btn-sm btn-neutral rounded-full px-5">{{ t('landing.all') }}</a>
          </div>
          <div class="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article v-for="f in features" :key="f.n" class="rounded-2xl border border-base-300 bg-base-100 p-5">
              <span class="grid size-9 place-items-center rounded-full bg-base-200 text-sm font-semibold" aria-hidden="true">0{{ f.n }}</span>
              <h3 class="mt-6 font-semibold">{{ t(f.title) }}</h3>
              <p class="mt-2 text-sm leading-relaxed opacity-70">{{ t(f.body) }}</p>
            </article>
          </div>
        </div>
      </section>

      <section id="com-funciona" class="px-4 pb-24">
        <div class="mx-auto max-w-6xl rounded-2xl border border-base-300 bg-base-100 p-6 sm:p-10">
          <h2 class="text-2xl font-medium tracking-tight">{{ t('landing.how') }}</h2>
          <ol class="mt-6 grid gap-6 sm:grid-cols-3">
            <li v-for="s in steps" :key="s.n" class="border-l-2 border-primary pl-4">
              <div class="font-semibold">{{ s.n }}. {{ t(s.title) }}</div>
              <p class="mt-1 text-sm opacity-70">{{ t(s.body) }}</p>
            </li>
          </ol>
        </div>
      </section>
    </main>

    <footer class="border-t border-base-300 px-4 py-8 text-sm">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 opacity-70">
        <span>© {{ new Date().getFullYear() }} {{ brand }} · {{ t('landing.footer') }}</span>
        <NuxtLink to="/login" class="link link-hover">{{ t('landing.nav.login') }}</NuxtLink>
      </div>
    </footer>
  </div>
</template>

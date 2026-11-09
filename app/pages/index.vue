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

// Static, fictional data for the product preview.
const kpis = [
  { label: 'landing.mock.k1', value: '32,3 h', delta: '+12 %', up: true },
  { label: 'landing.mock.k2', value: '7', delta: '+1', up: true },
  { label: 'landing.mock.k3', value: '64 %', delta: '+6 %', up: true },
  { label: 'landing.mock.k4', value: '2', delta: '−3', up: false },
]
const weeks = [
  { name: 'Setmana 45', on: [0, 2, 3, 8, 9, 10, 12, 16, 17, 22, 23, 24, 29] },
  { name: 'Setmana 46', on: [1, 2, 3, 4, 7, 9, 10, 11, 15, 16, 17, 18, 22, 24, 25, 30] },
  { name: 'Setmana 47', on: [0, 1, 2, 3, 7, 8, 9, 10, 14, 15, 16, 21, 22, 23, 28, 29] },
]
const days = ['Dl', 'Dt', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg']
const status = [
  { key: 'active', n: 7, of: 12, cls: 'bg-primary' },
  { key: 'hold', n: 2, of: 12, cls: 'bg-accent' },
  { key: 'draft', n: 2, of: 12, cls: 'bg-neutral' },
  { key: 'done', n: 1, of: 12, cls: 'bg-secondary' },
]
const ring = computed(() => {
  const C = 2 * Math.PI * 42
  let offset = 0
  return [['var(--color-primary)', 7], ['var(--color-accent)', 2], ['var(--color-neutral)', 2], ['var(--color-secondary)', 1]].map(([color, n]) => {
    const len = (Number(n) / 12) * C
    const seg = { color: String(color), dash: `${len - 3} ${C - len + 3}`, offset: -offset }
    offset += len
    return seg
  })
})
const sideItems = ['nav.today', 'nav.clients', 'nav.projects', 'nav.tasks', 'nav.planning', 'nav.time', 'nav.settings']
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
          <span class="grid size-8 place-items-center rounded-lg bg-neutral text-neutral-content" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="size-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7l3.5 10L12 9l4.5 8L20 7" /></svg>
          </span>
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

      <!-- product preview (static mock, fictional data) -->
      <section class="px-4 pb-24">
        <figure class="mx-auto max-w-6xl rounded-[1.25rem] border border-base-300 bg-base-300/40 p-2 sm:p-3">
          <figcaption class="sr-only">{{ t('landing.mockAlt') }}</figcaption>
          <div class="flex overflow-hidden rounded-2xl border border-base-300 bg-base-100 text-left text-[11px] sm:text-xs" aria-hidden="true">
            <aside class="hidden w-44 shrink-0 border-r border-base-300 p-3 md:block">
              <div class="mb-4 flex items-center gap-2 font-semibold"><span class="grid size-6 place-items-center rounded-md bg-neutral text-neutral-content"><svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M4 7l3.5 10L12 9l4.5 8L20 7" /></svg></span>{{ brand }}</div>
              <ul class="space-y-1">
                <li v-for="(s, i) in sideItems" :key="s" class="rounded-md px-2 py-1.5" :class="i === 0 ? 'bg-base-200 font-medium' : 'opacity-60'">{{ t(s) }}</li>
              </ul>
            </aside>
            <div class="min-w-0 flex-1 bg-base-200/40">
              <div class="flex items-center gap-3 border-b border-base-300 bg-base-100 px-4 py-2.5">
                <span class="font-semibold">{{ t('landing.mock.overview') }}</span>
                <span class="ml-auto hidden rounded-full bg-base-200 px-3 py-1 opacity-60 sm:block">{{ t('common.search') }}…</span>
                <span class="flex items-center gap-1.5 rounded-full bg-accent/90 px-2.5 py-1 font-medium text-accent-content"><span class="size-1.5 rounded-full bg-accent-content" />1:24:07</span>
              </div>
              <div class="space-y-3 p-3 sm:p-4">
                <div class="flex items-end justify-between">
                  <div><div class="text-base font-semibold sm:text-lg">{{ t('landing.mock.hello') }}</div><div class="opacity-60">{{ t('landing.mock.date') }}</div></div>
                  <span class="rounded-lg border border-base-300 bg-base-100 px-2.5 py-1.5">{{ t('landing.mock.export') }}</span>
                </div>
                <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div v-for="k in kpis" :key="k.label" class="rounded-xl border border-base-300 bg-base-100 p-3">
                    <div class="font-medium">{{ t(k.label) }}</div>
                    <div class="mt-3 flex items-baseline gap-2"><span class="text-xl font-semibold tracking-tight sm:text-2xl">{{ k.value }}</span><span class="rounded px-1 text-[10px]" :class="k.up ? 'bg-success/15 text-success' : 'bg-error/15 text-error'">{{ k.delta }}</span></div>
                    <div class="mt-1 opacity-50">{{ t('landing.mock.vs') }}</div>
                  </div>
                </div>
                <div class="grid gap-3 lg:grid-cols-5">
                  <div class="rounded-xl border border-base-300 bg-base-100 p-3 lg:col-span-3">
                    <div class="flex justify-between"><span class="font-medium">{{ t('landing.mock.planning') }}</span><span class="rounded-md border border-base-300 px-2 py-0.5">{{ t('landing.mock.week') }}</span></div>
                    <div class="my-3 text-2xl font-semibold tracking-tight">38 h</div>
                    <div class="grid grid-cols-3 gap-3">
                      <div v-for="w in weeks" :key="w.name">
                        <div class="mb-2 opacity-60">{{ w.name }}</div>
                        <div class="grid grid-cols-7 gap-1">
                          <span v-for="i in 35" :key="i" class="aspect-square rounded-full" :class="w.on.includes(i - 1) ? 'bg-primary' : 'bg-base-200'" />
                        </div>
                        <div class="mt-1 grid grid-cols-7 text-[9px] opacity-50"><span v-for="d in days" :key="d" class="text-center">{{ d }}</span></div>
                      </div>
                    </div>
                  </div>
                  <div class="rounded-xl border border-base-300 bg-base-100 p-3 lg:col-span-2">
                    <div class="font-medium">{{ t('landing.mock.status') }}</div>
                    <div class="mt-3 flex items-center gap-4">
                      <svg viewBox="0 0 100 100" class="size-28 shrink-0 -rotate-90">
                        <circle v-for="(s, i) in ring" :key="i" cx="50" cy="50" r="42" fill="none" :stroke="s.color" stroke-width="10" :stroke-dasharray="s.dash" :stroke-dashoffset="s.offset" stroke-linecap="round" />
                      </svg>
                      <ul class="flex-1 space-y-2.5">
                        <li v-for="s in status" :key="s.key">
                          <div class="flex justify-between"><span>{{ t(`landing.mock.${s.key}`) }}</span><span class="font-semibold">{{ s.n }}</span></div>
                          <div class="mt-1 h-1.5 rounded-full bg-base-200"><div class="h-full rounded-full" :class="s.cls" :style="{ width: `${(s.n / s.of) * 100}%` }" /></div>
                        </li>
                      </ul>
                    </div>
                  </div>
                </div>
                <div class="grid gap-3 md:grid-cols-3">
                  <div class="rounded-xl border border-base-300 bg-base-100 p-3">
                    <div class="font-medium">{{ t('landing.mock.tasks') }}</div>
                    <div class="mt-2 rounded-lg border border-base-300 p-2"><div class="font-medium">Disseny visual</div><div class="flex justify-between opacity-60"><span>Web corporativa</span><span>18/12</span></div></div>
                    <div class="mt-2 rounded-lg border border-base-300 p-2"><div class="font-medium">Revisió amb client</div><div class="flex justify-between opacity-60"><span>Web corporativa</span><span>20/12</span></div></div>
                  </div>
                  <div class="rounded-xl border border-base-300 bg-base-100 p-3">
                    <div class="flex justify-between"><span class="font-medium">{{ t('landing.mock.activity') }}</span><span class="opacity-60">{{ t('landing.mock.viewAll') }}</span></div>
                    <div class="mt-2 rounded-lg bg-base-200 p-2">{{ t('landing.mock.a1') }}<div class="opacity-50">09:42</div></div>
                    <div class="mt-2 rounded-lg bg-base-200 p-2">{{ t('landing.mock.a2') }}<div class="opacity-50">09:15</div></div>
                  </div>
                  <div class="rounded-xl border border-base-300 bg-base-100 p-3">
                    <div class="font-medium">{{ t('landing.mock.due') }}</div>
                    <div class="mt-2 grid grid-cols-7 gap-1 text-center">
                      <span v-for="d in days" :key="d" class="opacity-50">{{ d }}</span>
                      <span v-for="n in [9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]" :key="n" class="rounded-md py-1" :class="n === 18 ? 'bg-neutral text-neutral-content' : n === 9 ? 'border border-base-300' : ''">{{ n }}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </figure>
      </section>

      <section id="funcions" class="px-4 pb-24">
        <div class="mx-auto max-w-6xl">
          <span class="inline-flex items-center gap-2 text-sm opacity-80"><span class="size-2.5 rounded-full bg-primary" aria-hidden="true" />{{ t('landing.benefits') }}</span>
          <div class="mt-4 flex flex-wrap items-end justify-between gap-4">
            <h2 class="text-3xl font-medium leading-tight tracking-tight sm:text-4xl">
              {{ t('landing.headA') }}<br><span class="opacity-55">{{ t('landing.headB') }}</span>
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

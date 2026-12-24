<script setup lang="ts">
// Whitespring's landing (v0.43.0, product/plans/landing-dia): one working day of Laia's studio, from 08:40 to 19:00,
// told with real captures of the app (fictional data), then every feature, the latest releases and the install. In
// Catalan at `/` and in English at `/en` (the English messages hold only the landing; the app stays in Catalan). On the
// product's own site there is no sign-in; an installation that keeps its landing also offers «Entra».
const props = defineProps<{ lang: 'ca' | 'en' }>()
const { t } = useI18n()
const tl = (key: string, named: Record<string, unknown> = {}) => t(`landing.${key}`, named, { locale: props.lang })
const product = useSite().value === 'product'
const other = props.lang === 'ca' ? { code: 'en', href: '/en', label: 'English' } : { code: 'ca', href: '/', label: 'Català' }

useHead({
  title: tl('title'),
  htmlAttrs: { lang: props.lang },
  meta: [{ name: 'description', content: tl('description') }],
  link: [
    { rel: 'alternate', hreflang: 'ca', href: '/' },
    { rel: 'alternate', hreflang: 'en', href: '/en' },
  ],
})

// The links come from the configuration, so they are in the first render; only the star count waits for GitHub.
const config = useRuntimeConfig().public
const repo = config.githubRepo as string
const code = repo ? `https://github.com/${repo}` : null
const guide = code ? `${code}/blob/main/docs/deployment.md` : null
const releases = code ? `${code}/releases` : null
const desktop = config.desktopAppUrl as string
const { data: gh } = await useFetch('/api/v1/public/github', { server: false, immediate: !!repo, default: () => ({ url: null as string | null, stars: null as number | null }) })
const stars = computed(() => (gh.value?.stars == null ? null : new Intl.NumberFormat(props.lang).format(gh.value.stars)))
// Signed-in visitors of an installation get a shortcut to the app. Failure just means "not signed in".
const { data: me } = await useFetch('/api/v1/me', { server: false, immediate: !product, default: () => null })
const enter = computed(() => (me.value ? { href: '/today', label: tl('nav.app') } : { href: '/login', label: tl('nav.login') }))

const sections = [['dia', 'day'], ['funcions', 'features'], ['agents', 'agents'], ['novetats', 'news'], ['installacio', 'install']] as const
const menu = ref<HTMLDetailsElement>()
const closeMenu = () => { if (menu.value) menu.value.open = false }

/** The chapters of the day with a text column and a list of three points; the media are in the template. */
const points = (k: string) => [1, 2, 3].map(n => tl(`${k}.p${n}`))
const tiles = [
  { key: 'today', tone: 'sky', wide: true }, { key: 'timer' }, { key: 'calendar' }, { key: 'budget', tone: 'sand', meter: true },
  { key: 'templates' }, { key: 'clients', tone: 'lilac', wide: true }, { key: 'portal' }, { key: 'goals' },
  { key: 'accounting', tone: 'sage', wide: true }, { key: 'automations' }, { key: 'exports' }, { key: 'agents', tone: 'teal', wide: true },
] as const
const news = ['48', '47', '44', '42', '41'] as const
const keys = [[['⌘', 'K'], 'k1'], [['T'], 'k2'], [['C'], 'k3'], [['?'], 'k4']] as const
</script>

<template>
  <div class="lp" :lang="lang">
    <a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-field focus:bg-base-100 focus:p-2">{{ tl('skip') }}</a>

    <header class="lp-header">
      <div class="wrap bar">
        <a class="brand" :href="lang === 'ca' ? '/' : '/en'"><BrandMark class="size-8" />Whitespring</a>
        <nav class="top" :aria-label="tl('nav.label')">
          <a v-for="[id, key] in sections" :key="id" :href="`#${id}`">{{ tl(`nav.${key}`) }}</a>
        </nav>
        <div class="right">
          <span class="lang" role="group" :aria-label="tl('nav.lang')">
            <a :href="lang === 'ca' ? '/' : '/en'" aria-current="page" :lang="lang" :title="lang === 'ca' ? 'Català' : 'English'">{{ lang.toUpperCase() }}</a>
            <a :href="other.href" :lang="other.code" :hreflang="other.code" :title="other.label">{{ other.code.toUpperCase() }}</a>
          </span>
          <a v-if="code" class="btn gh" :href="code" target="_blank" rel="noopener" :aria-label="stars ? tl('nav.githubStars', { n: stars }) : tl('nav.github')">
            <svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" /></svg>
            <span class="word">GitHub</span><span v-if="stars" class="stars num">★ {{ stars }}</span>
          </a>
          <a v-if="!product" class="btn btn-primary enter" :href="enter.href">{{ enter.label }}</a>
          <details ref="menu" class="menu">
            <summary class="btn" :aria-label="tl('nav.menuLabel')">{{ tl('nav.menu') }}</summary>
            <nav :aria-label="tl('nav.label')">
              <a v-for="[id, key] in sections" :key="id" :href="`#${id}`" @click="closeMenu">{{ tl(`nav.${key}`) }}</a>
              <a v-if="code" :href="code" target="_blank" rel="noopener" @click="closeMenu">GitHub</a>
              <a v-if="!product" class="menu-enter" :href="enter.href">{{ enter.label }}</a>
            </nav>
          </details>
        </div>
      </div>
    </header>

    <main id="main" class="wrap">
      <section class="hero" aria-labelledby="hero-title">
        <div class="hero-text">
          <span class="eyebrow"><span class="dot" aria-hidden="true" />{{ tl('hero.eyebrow') }}</span>
          <h1 id="hero-title">{{ tl('hero.title') }}</h1>
          <p class="lead">{{ tl('hero.lead') }}</p>
          <div class="ctas">
            <a class="btn btn-primary" href="#dia">{{ tl('hero.ctaDay') }}</a>
            <a class="btn" href="#installacio">{{ tl('hero.ctaInstall') }}</a>
          </div>
        </div>
        <LandingTreeCard class="hero-tree" :lang="lang" />
        <ul class="facts" :aria-label="tl('facts.label')">
          <li v-for="n in 4" :key="n"><span class="tick" aria-hidden="true" /><span><b>{{ tl(`facts.f${n}b`) }}</b> · {{ tl(`facts.f${n}`) }}</span></li>
        </ul>
      </section>

      <figure class="hero-shot">
        <div class="shot lift"><LandingShot name="today" :alt="tl('heroShot.alt')" :width="1440" :height="900" eager /></div>
        <figcaption>{{ tl('heroShot.caption') }}</figcaption>
      </figure>

      <section id="dia" class="sec" aria-labelledby="dia-title">
        <div class="sec-head">
          <span class="kicker">{{ tl('day.kicker') }}</span>
          <h2 id="dia-title" class="big">{{ tl('day.title') }}</h2>
          <p>{{ tl('day.lead') }}</p>
        </div>
        <div class="day">
          <article class="chapter">
            <div class="time"><span class="clock num">{{ tl('morning.time') }}</span><span class="part">{{ tl('morning.part') }}</span></div>
            <div class="text">
              <h3>{{ tl('morning.title') }}</h3>
              <p>{{ tl('morning.text') }}</p>
              <ul class="points" style="--tone: var(--tone-sky)"><li v-for="p in points('morning')" :key="p"><span>{{ p }}</span></li></ul>
            </div>
            <figure class="media">
              <div class="shot phone-ok"><LandingShot name="attention" :alt="tl('morning.alt')" :width="1440" :height="1263" phone-name="today" /></div>
              <figcaption>{{ tl('morning.caption') }}</figcaption>
            </figure>
          </article>

          <article class="chapter">
            <div class="time"><span class="clock num">{{ tl('work.time') }}</span><span class="part">{{ tl('work.part') }}</span></div>
            <div class="text">
              <h3>{{ tl('work.title') }}</h3>
              <p>{{ tl('work.text') }}</p>
              <ul class="points" style="--tone: var(--tone-sage)"><li v-for="p in points('work')" :key="p"><span>{{ p }}</span></li></ul>
            </div>
            <figure class="media">
              <div class="shot timer-shot"><LandingShot name="timer" :alt="tl('work.altTimer')" :width="848" :height="140" /></div>
              <div class="shot phone-ok"><LandingShot name="planning" :alt="tl('work.alt')" :width="1440" :height="912" phone /></div>
              <figcaption>{{ tl('work.caption') }}</figcaption>
            </figure>
          </article>

          <article class="chapter">
            <div class="time"><span class="clock num">{{ tl('projects.time') }}</span><span class="part">{{ tl('projects.part') }}</span></div>
            <div class="text">
              <h3>{{ tl('projects.title') }}</h3>
              <p>{{ tl('projects.text') }}</p>
              <ul class="points" style="--tone: var(--tone-sand)"><li v-for="p in points('projects')" :key="p"><span>{{ p }}</span></li></ul>
            </div>
            <figure class="media">
              <div class="shot phone-ok"><LandingShot name="project" :alt="tl('projects.alt')" :width="1440" :height="888" phone /></div>
              <figcaption>{{ tl('projects.caption') }}</figcaption>
            </figure>
          </article>

          <article class="chapter">
            <div class="time"><span class="clock num">{{ tl('client.time') }}</span><span class="part">{{ tl('client.part') }}</span></div>
            <div class="text">
              <h3>{{ tl('client.title') }}</h3>
              <p>{{ tl('client.text') }}</p>
              <ul class="points" style="--tone: var(--tone-lilac)"><li v-for="p in points('client')" :key="p"><span>{{ p }}</span></li></ul>
            </div>
            <div class="media">
              <figure>
                <div class="shot phone-ok"><LandingShot name="portal" :alt="tl('client.altPortal')" :width="1440" :height="825" phone /></div>
                <figcaption>{{ tl('client.captionPortal') }}</figcaption>
              </figure>
              <figure>
                <div class="shot phone-ok"><LandingShot name="clients" :alt="tl('client.altBoard')" :width="1440" :height="809" phone /></div>
                <figcaption>{{ tl('client.captionBoard') }}</figcaption>
              </figure>
            </div>
          </article>

          <article class="chapter">
            <div class="time"><span class="clock num">{{ tl('money.time') }}</span><span class="part">{{ tl('money.part') }}</span></div>
            <div class="text">
              <h3>{{ tl('money.title') }}</h3>
              <p>{{ tl('money.text') }}</p>
            </div>
            <figure class="media">
              <div class="shot phone-ok"><LandingShot name="accounting" :alt="tl('money.alt')" :width="1440" :height="615" phone /></div>
              <figcaption><span class="wide-only">{{ tl('money.caption') }}</span><span class="phone-only">{{ tl('money.captionPhone') }}</span></figcaption>
            </figure>
          </article>

          <article id="agents" class="chapter">
            <div class="time"><span class="clock num">{{ tl('agents.time') }}</span><span class="part">{{ tl('agents.part') }}</span></div>
            <div class="text">
              <h3>{{ tl('agents.title') }}</h3>
              <p>{{ tl('agents.text') }}</p>
              <ul class="points" style="--tone: var(--tone-teal)"><li v-for="p in points('agents')" :key="p"><span>{{ p }}</span></li></ul>
            </div>
            <figure class="media agent-panel">
              <div class="proposal">
                <div class="who">{{ tl('agents.who') }}</div>
                <div class="what">{{ tl('agents.what') }}</div>
                <div class="state"><span class="pill">{{ tl('agents.state') }}</span><span class="muted">{{ tl('agents.stateNote') }}</span></div>
              </div>
              <details class="api">
                <summary>{{ tl('agents.api') }}</summary>
                <ol class="flow">
                  <li><span><code>POST /api/v1/invoices/{id}/send</code><br><span class="res">{{ tl('agents.s1') }}</span></span></li>
                  <li><span><code>POST /api/v1/proposals</code><br><span class="res">{{ tl('agents.s2') }}</span></span></li>
                  <li><span>{{ tl('agents.s3t') }}<br><span class="res">{{ tl('agents.s3') }}</span></span></li>
                </ol>
              </details>
              <figcaption>{{ tl('agents.caption') }}</figcaption>
            </figure>
          </article>

          <article class="chapter">
            <div class="time"><span class="clock num">{{ tl('yourway.time') }}</span><span class="part">{{ tl('yourway.part') }}</span></div>
            <div class="text">
              <h3>{{ tl('yourway.title') }}</h3>
              <p>{{ tl('yourway.text') }}</p>
              <ul class="keys" :aria-label="tl('yourway.keys')">
                <li v-for="[ks, k] in keys" :key="k"><span class="k"><kbd v-for="x in ks" :key="x">{{ x }}</kbd></span>{{ tl(`yourway.${k}`) }}</li>
              </ul>
            </div>
            <div class="media">
              <figure>
                <div class="shot"><LandingVideo name="search" :alt="tl('yourway.alt')" :width="1200" :height="660" :badge="tl('yourway.video')" /></div>
                <figcaption>{{ tl('yourway.caption') }}</figcaption>
              </figure>
              <div class="pair">
                <figure><div class="shot"><img src="/landing/tasks-light.webp" width="1440" height="717" :alt="tl('yourway.altLight')" loading="lazy" decoding="async"></div><figcaption>{{ tl('yourway.light') }}</figcaption></figure>
                <figure><div class="shot"><img src="/landing/tasks-dracula.webp" width="1440" height="717" :alt="tl('yourway.altDracula')" loading="lazy" decoding="async"></div><figcaption>{{ tl('yourway.dracula') }}</figcaption></figure>
              </div>
            </div>
          </article>

          <div class="epilogue"><span class="clock num">{{ tl('epilogue.time') }}</span><p><span class="leaf" aria-hidden="true" /> {{ tl('epilogue.text') }}</p></div>
        </div>
      </section>

      <section id="funcions" class="sec" aria-labelledby="funcions-title">
        <div class="sec-head"><span class="kicker">{{ tl('features.kicker') }}</span><h2 id="funcions-title" class="big">{{ tl('features.title') }}</h2></div>
        <ul class="bento">
          <li v-for="x in tiles" :key="x.key" class="tile" :class="{ tone: 'tone' in x, wide: 'wide' in x }" :style="'tone' in x ? { '--tone': `var(--tone-${x.tone})` } : undefined">
            <span class="k">{{ tl(`features.${x.key}.k`) }}</span>
            <h3>{{ tl(`features.${x.key}.h`) }}</h3>
            <div v-if="'meter' in x" class="meter" aria-hidden="true"><i /></div>
            <p :class="{ num: 'meter' in x }">{{ tl(`features.${x.key}.p`) }}</p>
          </li>
          <li class="tile devices">
            <div>
              <span class="k">{{ tl('features.devices.k') }}</span>
              <h3>{{ tl('features.devices.h') }}</h3>
              <p>{{ tl('features.devices.p') }}</p>
              <a v-if="desktop" :href="desktop" class="link mac" rel="noopener">{{ tl('features.devices.mac') }}</a>
            </div>
            <div class="device-shot" aria-hidden="true"><LandingShot name="today-phone" alt="" :width="1170" :height="1610" /></div>
          </li>
        </ul>
      </section>

      <section id="novetats" class="sec" aria-labelledby="novetats-title">
        <div class="sec-head"><span class="kicker">{{ tl('news.kicker') }}</span><h2 id="novetats-title" class="big">{{ tl('news.title') }}</h2><p>{{ tl('news.lead') }}</p></div>
        <ul class="news">
          <li v-for="(v, i) in news" :key="v">
            <span class="v num">v0.{{ v }}.0</span><span class="d">{{ tl(`news.v${v}d`) }}</span>
            <span class="t">{{ tl(`news.v${v}`) }}<span v-if="i === 0" class="new">{{ tl('news.new') }}</span></span>
          </li>
        </ul>
        <p v-if="releases" class="mt-4"><a :href="releases" class="btn" target="_blank" rel="noopener">{{ tl('news.all') }}</a></p>
      </section>

      <section id="installacio" class="sec" aria-labelledby="installacio-title">
        <div class="sec-head"><span class="kicker">{{ tl('install.kicker') }}</span><h2 id="installacio-title" class="big">{{ tl('install.title') }}</h2><p>{{ tl('install.lead') }}</p></div>
        <div v-if="guide" class="prereq"><a class="btn btn-primary" :href="guide" target="_blank" rel="noopener">{{ tl('install.guide') }}</a><span class="muted">{{ tl('install.guideNote') }}</span></div>
        <ol class="install-steps">
          <li class="install-step"><span class="n" aria-hidden="true">1</span><h3>{{ tl('install.s1t') }}</h3><p>{{ tl('install.s1d') }}</p><pre><code>docker compose up -d --wait</code></pre></li>
          <li class="install-step"><span class="n" aria-hidden="true">2</span><h3>{{ tl('install.s2t') }}</h3><p>{{ tl('install.s2d') }}</p><pre><code>docker compose exec app whitespring-bootstrap</code></pre></li>
          <li class="install-step"><span class="n" aria-hidden="true">3</span><h3>{{ tl('install.s3t') }}</h3><p>{{ tl('install.s3d') }}</p><span class="where">{{ tl('install.s3w') }}</span></li>
        </ol>
      </section>

      <div class="closing">
        <div><h2>{{ tl('closing.title') }}</h2><p>{{ tl('closing.text') }}</p></div>
        <div v-if="code" class="ctas">
          <a v-if="guide" class="btn on-dark primary" :href="guide" target="_blank" rel="noopener">{{ tl('install.guide') }}</a>
          <a class="btn on-dark" :href="code" target="_blank" rel="noopener">{{ tl('closing.code') }}</a>
        </div>
      </div>
    </main>

    <footer class="lp-footer">
      <div class="wrap">
        <span class="signed"><BrandMark class="size-7 shrink-0" />{{ tl('footer') }}</span>
        <span class="links">
          <a v-if="code" :href="code" target="_blank" rel="noopener">GitHub</a>
          <a v-if="guide" :href="guide" target="_blank" rel="noopener">{{ tl('install.guide') }}</a>
          <a :href="other.href" :lang="other.code" :hreflang="other.code">{{ other.label }}</a>
          <a v-if="!product" :href="enter.href">{{ enter.label }}</a>
        </span>
      </div>
    </footer>
  </div>
</template>

<style scoped>
/* The app's look («brutalisme suau»): paper surfaces with an ink outline; the hard shadow only on what stands out. */
/* The logo's lilac leads here: solid with the theme's warm ink on actions (the logo's own dark is bluish and clashes with
   the stone and brown surfaces), mixed with the page's text colour where it is text or a focus ring, so it reads on
   light and dark pages alike. */
.lp {
  --lilac: #bd93f9; --lilac-ink: #2a2521; --color-primary: var(--lilac); --color-primary-content: var(--lilac-ink);
  --focus: color-mix(in oklab, var(--lilac) 52%, var(--color-base-content));
  --soft-edge: color-mix(in srgb, var(--edge-ink) 22%, transparent); min-height: 100vh; background: var(--color-base-200); color: var(--color-base-content); font-size: 16px; line-height: 1.55;
}
.lp :is(h1, h2, h3) { letter-spacing: normal; }
.wrap { max-width: 1180px; margin: 0 auto; padding: 0 20px; }
@media (min-width: 640px) { .wrap { padding: 0 32px; } }
.muted { color: var(--muted); }
code { font: 500 0.92em/1.4 ui-monospace, SFMono-Regular, Menlo, monospace; }

.lp-header { position: sticky; top: 0; z-index: 10; background: var(--color-base-100); border-bottom: 1.5px solid var(--edge-ink); }
.bar { display: flex; align-items: center; gap: 24px; height: 64px; }
.brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 18px; }
nav.top { display: none; gap: 22px; font-size: 15px; font-weight: 500; }
nav.top a:hover { text-decoration: underline; text-underline-offset: 4px; }
@media (min-width: 960px) { nav.top { display: flex; } }
.right { margin-left: auto; display: flex; align-items: center; gap: 8px; }
.lang { display: inline-flex; border: 1.5px solid var(--edge-ink); border-radius: 8px; overflow: hidden; font-size: 13px; font-weight: 600; }
.lang a { display: grid; place-items: center; min-width: 40px; min-height: 36px; }
.lang a[aria-current] { background: var(--color-base-content); color: var(--color-base-100); }
.gh { gap: 8px; }
.gh .stars { color: var(--muted); font-weight: 500; }
.menu { position: relative; }
.menu summary { list-style: none; }
.menu summary::-webkit-details-marker { display: none; }
.menu nav { position: absolute; right: 0; top: calc(100% + 8px); min-width: 220px; display: grid; padding: 6px; background: var(--color-base-100); border: 1.5px solid var(--edge-ink); border-radius: 8px; box-shadow: 4px 4px 0 var(--shadow-ink); }
.menu nav a { padding: 10px 12px; border-radius: 6px; font-weight: 500; }
.menu nav a:hover { background: var(--color-base-200); }
@media (min-width: 960px) { .menu { display: none; } }
@media (min-width: 640px) { .menu-enter { display: none; } }
/* On a phone GitHub lives in the menu, so the bar keeps air at its right edge. */
@media (max-width: 639px) { .gh, .enter { display: none; } .bar { gap: 12px; } }

.hero { padding: 48px 0 24px; display: grid; gap: 28px; grid-template-areas: "text" "tree" "facts"; }
@media (min-width: 980px) { .hero { grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); grid-template-areas: "text tree" "facts tree"; padding: 72px 0 48px; column-gap: 56px; row-gap: 0; align-items: start; } }
.hero-text { grid-area: text; }
.hero-tree { grid-area: tree; }
.eyebrow { display: inline-flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; color: var(--focus); }
.eyebrow .dot { width: 8px; height: 8px; border-radius: 2px; background: var(--color-primary); flex: none; }
h1 { margin: 14px 0 0; font-size: clamp(2.15rem, 5.2vw, 3.6rem); line-height: 1.05; font-weight: 700; text-wrap: balance; }
.lead { margin: 18px 0 0; font-size: 18px; max-width: 34em; }
@media (min-width: 640px) { .lead { font-size: 19px; } }
.ctas { margin-top: 26px; display: flex; flex-wrap: wrap; gap: 12px; }
.facts { grid-area: facts; margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; font-size: 14.5px; }
@media (min-width: 560px) { .facts { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 24px; } }
@media (min-width: 980px) { .facts { margin-top: 34px; } }
.facts li { display: flex; gap: 10px; align-items: baseline; }
.facts b { font-weight: 650; white-space: nowrap; }
.tick { flex: none; width: 10px; height: 10px; border: 1.5px solid var(--edge-ink); border-radius: 3px; background: var(--lilac); transform: translateY(1px); }

.shot { border: 1.5px solid var(--edge-ink); border-radius: 14px; overflow: hidden; background: var(--color-base-100); }
.shot :deep(img), .shot :deep(video), .shot img { display: block; width: 100%; height: auto; }
.shot.lift { box-shadow: 6px 6px 0 var(--shadow-ink); }
@media (max-width: 639px) { .shot.phone-ok { width: min(320px, 86vw); margin-inline: auto; border-radius: 24px; border-width: 2px; } }
figure { margin: 0; }
figcaption { margin-top: 10px; font-size: 14px; color: var(--muted); }
.hero-shot { margin: 0; }
/* On a phone the tree is the hero; Avui comes at 08:40, in its phone capture. */
@media (max-width: 639px) { .hero-shot { display: none; } }
.phone-only { display: none; }
@media (max-width: 639px) { .phone-only { display: inline; } .wide-only { display: none; } }

section[id], article[id] { scroll-margin-top: 80px; }
.sec { padding: 72px 0 0; }
@media (min-width: 640px) { .sec { padding-top: 112px; } }
.sec-head { max-width: 740px; }
.kicker { font-size: 14px; font-weight: 600; color: var(--focus); }
h2.big { margin: 8px 0 0; font-size: clamp(1.75rem, 3.6vw, 2.6rem); line-height: 1.1; font-weight: 700; text-wrap: balance; }
.sec-head p { margin: 14px 0 0; font-size: 18px; }

.day { margin-top: 40px; }
.chapter { display: grid; gap: 20px; padding: 36px 0; border-top: 1.5px solid var(--soft-edge); }
.chapter:first-child { border-top: 0; padding-top: 8px; }
@media (min-width: 980px) { .chapter { grid-template-columns: 132px minmax(0, 0.82fr) minmax(0, 1.18fr); gap: 36px; align-items: start; padding: 56px 0; } }
.time { display: flex; align-items: center; gap: 12px; }
@media (min-width: 980px) { .time { flex-direction: column; align-items: flex-start; gap: 6px; } }
.clock { font-size: 28px; font-weight: 700; }
.part { font-size: 13px; font-weight: 600; padding: 2px 10px; border: 1.5px solid var(--edge-ink); border-radius: 999px; background: var(--color-base-100); white-space: nowrap; }
.chapter h3 { margin: 0; font-size: 26px; line-height: 1.15; font-weight: 700; text-wrap: balance; }
.text p { margin: 12px 0 0; }
.points { margin: 16px 0 0; padding: 0; list-style: none; display: grid; gap: 10px; font-size: 15px; }
.points li { display: grid; grid-template-columns: 14px 1fr; gap: 10px; }
.points li::before { content: ""; width: 10px; height: 10px; margin-top: 7px; border-radius: 3px; border: 1.5px solid var(--edge-ink); background: var(--tone, var(--tone-sky)); }
.media { display: grid; gap: 14px; min-width: 0; }
.timer-shot { max-width: 420px; }
.epilogue { display: grid; gap: 8px 36px; align-items: baseline; padding: 28px 0 0; border-top: 1.5px solid var(--soft-edge); }
@media (min-width: 980px) { .epilogue { grid-template-columns: 132px 1fr; } }
.epilogue p { margin: 0; font-size: 18px; }
.leaf { display: inline-block; width: 11px; height: 11px; border-radius: 3px; background: #c0d684; border: 1.5px solid var(--edge-ink); margin: 0 2px; transform: translateY(1px); }

.agent-panel { border: 1.5px solid var(--edge-ink); border-radius: 14px; background: var(--color-base-100); padding: 18px; gap: 16px; }
.proposal { border: 1.5px solid var(--edge-ink); border-radius: 8px; padding: 14px; background: color-mix(in oklab, var(--tone-lilac) 45%, var(--color-base-100)); }
.who { font-size: 13px; font-weight: 600; color: var(--muted); }
.what { margin-top: 4px; font-weight: 650; }
.state { margin-top: 10px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; font-size: 13px; }
.pill { font-weight: 600; padding: 2px 10px; border-radius: 999px; border: 1.5px solid var(--edge-ink); background: var(--color-base-100); }
.api summary { cursor: pointer; font-weight: 600; font-size: 14.5px; min-height: 32px; }
.flow { margin: 10px 0 0; padding: 0; list-style: none; display: grid; gap: 12px; counter-reset: s; }
.flow li { display: grid; grid-template-columns: 26px 1fr; gap: 10px; font-size: 14.5px; counter-increment: s; }
.flow li::before { content: counter(s); width: 24px; height: 24px; display: grid; place-items: center; border: 1.5px solid var(--edge-ink); border-radius: 999px; font-size: 12px; font-weight: 700; }
.flow code { overflow-wrap: anywhere; }
.res { color: var(--muted); }
.agent-panel figcaption { margin: 0; }

.keys { margin: 16px 0 0; padding: 0; list-style: none; display: grid; gap: 8px; font-size: 15px; }
.keys li { display: flex; gap: 10px; align-items: center; }
.keys .k { display: inline-flex; gap: 4px; min-width: 64px; }
kbd { font-family: inherit; font-size: 13px; font-weight: 600; line-height: 1; padding: 5px 8px; border: 1.5px solid var(--edge-ink); border-bottom-width: 3px; border-radius: 6px; background: var(--color-base-100); }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 639px) { .pair { grid-template-columns: 1fr; } }
.pair figcaption { margin-top: 6px; font-size: 13px; }

.bento { margin: 36px 0 0; padding: 0; list-style: none; display: grid; gap: 12px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
@media (min-width: 980px) { .bento { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; } }
.tile { border: 1.5px solid var(--edge-ink); border-radius: 14px; padding: 16px; background: var(--color-base-100); display: flex; flex-direction: column; gap: 6px; min-width: 0; }
@media (min-width: 640px) { .tile { padding: 18px; } }
.tile.wide { grid-column: span 2; }
.tile h3 { margin: 0; font-size: 16.5px; line-height: 1.25; font-weight: 700; }
.tile p { margin: 0; font-size: 14px; line-height: 1.5; color: var(--muted); }
.tile .k { font-size: 12.5px; font-weight: 700; color: var(--focus); }
.tile.tone { background: color-mix(in oklab, var(--tone) 55%, var(--color-base-100)); }
.tile.tone :is(p, .k) { color: var(--color-base-content); }
.meter { margin-top: auto; height: 10px; border: 1.5px solid var(--edge-ink); border-radius: 999px; overflow: hidden; background: var(--color-base-100); }
.meter i { display: block; height: 100%; width: 83%; background: var(--tone-rose); border-right: 1.5px solid var(--edge-ink); }
.devices { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1fr) 120px; gap: 16px; align-items: center; }
.devices .mac { display: inline-block; margin-top: 8px; font-size: 14px; font-weight: 600; }
.device-shot { border: 2px solid var(--edge-ink); border-radius: 16px; overflow: hidden; max-height: 150px; }
.device-shot :deep(img) { display: block; width: 100%; height: auto; }

.news { margin: 32px 0 0; padding: 0; list-style: none; border-top: 1.5px solid var(--edge-ink); }
.news li { display: grid; grid-template-columns: auto 1fr; gap: 2px 14px; padding: 16px 0; border-bottom: 1.5px solid var(--soft-edge); }
@media (min-width: 760px) { .news li { grid-template-columns: 96px 150px 1fr; align-items: baseline; } }
.news .v { font-weight: 700; }
.news .d { color: var(--muted); font-size: 14px; }
.news .t { font-size: 15.5px; grid-column: 1 / -1; }
@media (min-width: 760px) { .news .t { grid-column: auto; } }
.news .new { display: inline-block; margin-left: 8px; font-size: 12px; font-weight: 700; padding: 1px 8px; border-radius: 999px; background: var(--lilac); color: var(--lilac-ink); border: 1.5px solid var(--lilac-ink); }

.prereq { margin-top: 18px; display: flex; flex-wrap: wrap; gap: 10px 20px; align-items: center; font-size: 14.5px; }
.install-steps { margin: 28px 0 0; padding: 0; list-style: none; display: grid; gap: 12px; }
@media (min-width: 980px) { .install-steps { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; } }
.install-step { border: 1.5px solid var(--edge-ink); border-radius: 14px; background: var(--color-base-100); padding: 20px; display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.install-step .n { width: 30px; height: 30px; display: grid; place-items: center; border: 1.5px solid var(--edge-ink); border-radius: 999px; font-weight: 700; font-size: 14px; }
.install-step h3 { margin: 4px 0 0; font-size: 17px; font-weight: 700; }
.install-step p { margin: 0; font-size: 14.5px; color: var(--muted); }
.install-step pre { margin: auto 0 0; background: var(--color-base-200); border-radius: 8px; padding: 10px 12px; white-space: pre-wrap; overflow-wrap: anywhere; }
.where { margin-top: auto; font-size: 14.5px; font-weight: 600; }

/* The closing band stays graphite in both themes. */
.closing { margin: 96px 0 0; border-radius: 14px; background: var(--lilac-ink); color: #f2ece0; padding: 36px 24px; display: grid; gap: 22px; align-items: center; }
@media (min-width: 900px) { .closing { grid-template-columns: 1fr auto; padding: 44px 48px; } }
.closing h2 { margin: 0; font-size: clamp(1.6rem, 3vw, 2.2rem); line-height: 1.15; font-weight: 700; }
.closing p { margin: 8px 0 0; color: color-mix(in srgb, #f2ece0 82%, transparent); max-width: 36em; }
.closing .ctas { margin: 0; }
.btn.on-dark { background: transparent; color: #f2ece0; border-color: #f2ece0; box-shadow: none; }
.btn.on-dark.primary { background: var(--lilac); color: var(--lilac-ink); border-color: var(--lilac); }
.closing :focus-visible { outline-color: var(--lilac); }
.lp-footer { margin-top: 64px; border-top: 1.5px solid var(--edge-ink); background: var(--color-base-100); }
.lp-footer .wrap { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 12px; padding-top: 26px; padding-bottom: 26px; font-size: 14px; }
.signed { display: flex; align-items: center; gap: 10px; }
.links { display: flex; flex-wrap: wrap; gap: 6px 18px; }
.links a:hover { text-decoration: underline; }
</style>

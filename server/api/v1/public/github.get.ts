import { routes } from '../../../contracts/routes'

// Star count for the landing's GitHub button. Fetched server-side and cached for an hour, so visitors' browsers never
// call GitHub. A private or missing repository simply yields `stars: null`.
const stars = defineCachedFunction(async () => {
  const repo = useRuntimeConfig().public.githubRepo
  if (!repo) return { url: null, stars: null }
  const url = `https://github.com/${repo}`
  try {
    // Untyped on purpose: matching an external URL against Nitro's route types is too deep for TypeScript.
    const get = $fetch as unknown as (url: string, opts: object) => Promise<{ stargazers_count?: number }>
    const res = await get(`https://api.github.com/repos/${repo}`, {
      headers: { 'User-Agent': 'Whitespring', Accept: 'application/vnd.github+json' }, timeout: 5000,
    })
    return { url, stars: typeof res.stargazers_count === 'number' ? res.stargazers_count : null }
  }
  catch (err) {
    console.error('[github] star count unavailable', (err as { statusCode?: number }).statusCode ?? 'network')
    return { url, stars: null }
  }
}, { maxAge: 3600, name: 'github-stars', getKey: () => 'repo' })

export default defineApi(routes.githubStars, () => stars())

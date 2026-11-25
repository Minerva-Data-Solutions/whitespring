// What the operator configured in the environment (agent-chat, spec «Variables d'entorn»). Read on every call so tests
// and restarts see the current values. Never returns the key itself to anyone but the HTTP client.
import { encryptionAvailable } from '../calendar-sync/crypto'

const OPENAI = 'https://api.openai.com/v1'
export const DEFAULT_MODEL = 'gpt-6.2-sol'

export interface ApiVia {
  baseUrl: string
  apiKey: string
  model: string
  /** Human name of the provider, from the host (OpenAI, Azure, OpenRouter, Mistral… or the host itself). */
  provider: string
  isOpenAI: boolean
  allowPrivate: boolean
  /** Price per million tokens (decimal strings); null when not set: cost is then unknown, never 0. */
  priceInput: string | null
  priceOutput: string | null
  currency: string
}

const decimal = (v: string | undefined) => (v && /^\d+(\.\d+)?$/.test(v.trim()) ? v.trim() : null)

function providerName(host: string) {
  if (host === 'api.openai.com') return 'OpenAI'
  if (host.endsWith('.openai.azure.com')) return 'Azure OpenAI'
  if (host === 'openrouter.ai') return 'OpenRouter'
  if (host === 'api.mistral.ai') return 'Mistral'
  return host
}

/** Via 1: an OpenAI-compatible provider. Null without AI_API_KEY, or with a URL that is not http(s). */
export function apiVia(): ApiVia | null {
  const apiKey = process.env.AI_API_KEY?.trim()
  if (!apiKey) return null
  const baseUrl = (process.env.AI_BASE_URL?.trim() || OPENAI).replace(/\/+$/, '')
  let host: string
  try {
    const u = new URL(baseUrl)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    host = u.hostname
  }
  catch { return null }
  const isOpenAI = baseUrl === OPENAI
  // Any other provider must name its model: a default only makes sense for OpenAI.
  const model = process.env.AI_MODEL?.trim() || (isOpenAI ? DEFAULT_MODEL : '')
  if (!model) return null
  return {
    baseUrl, apiKey, model, provider: providerName(host), isOpenAI,
    allowPrivate: process.env.AI_ALLOW_PRIVATE_ADDRESS === 'on',
    priceInput: decimal(process.env.AI_PRICE_INPUT), priceOutput: decimal(process.env.AI_PRICE_OUTPUT),
    currency: /^[A-Z]{3}$/.test(process.env.AI_PRICE_CURRENCY ?? '') ? process.env.AI_PRICE_CURRENCY! : 'USD',
  }
}

/** Via 2: each person's own ChatGPT through the Codex CLI in the image. Needs ENCRYPTION_KEY for the credential. */
export function codexAvailable() {
  return process.env.CODEX_ENABLED === 'on' && encryptionAvailable(undefined, 'assistant')
}

/** Prices known for both directions: cost can be computed. */
export const priced = (v: ApiVia | null) => !!(v?.priceInput && v.priceOutput)

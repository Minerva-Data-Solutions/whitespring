import { z } from 'zod'
import { updateSettings } from '../../../services/settings'

const Body = z.object({
  companyName: text(), brandName: text(), logoUrl: z.url({ protocol: /^https?$/ }).nullable(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/), locale: z.enum(['ca']), currency: z.string().regex(/^[A-Z]{3}$/),
  timezone: z.string().refine(tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return true } catch { return false } }),
  longSessionMinutes: z.number().int().min(30).max(24 * 60),
}).partial()

export default defineActorHandler(async (event, actor) => updateSettings(actor, await readValidatedBody(event, Body.parse)))

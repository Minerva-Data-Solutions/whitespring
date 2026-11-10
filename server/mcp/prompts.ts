// MCP prompts for the curated tools (v0.7.0, agents-actius 04): one per tool, short instructions in Catalan (texts in
// i18n/locales/ca.json → mcpPrompts). They tell the model which tool to call, how to present it and what not to do.
// Pure module: the server registers them when the Assist toolset is on.
import { z } from 'zod'
import ca from '../../i18n/locales/ca.json'

type Texts = Record<string, { title: string, description: string, text: string }> & { common: string }
const T = ca.mcpPrompts as unknown as Texts
const opt = (label: string, v?: string) => (v ? `, ${label} ${v}` : '')

export interface PromptDef { name: string, title: string, description: string, args: z.ZodObject, render: (a: Record<string, string | undefined>) => string }

export const PROMPTS: PromptDef[] = [
  {
    name: 'weekly-summary', ...T['weekly-summary']!,
    args: z.object({ scope: z.enum(['person', 'project', 'team']).describe('person, project o team'), id: z.string().optional().describe('Persona o projecte'), week: z.string().optional().describe('Setmana ISO, p. ex. 2026-W46') }),
    render: a => T['weekly-summary']!.text.replace('{scope}', `scope ${a.scope}`).replace('{id}', opt('id', a.id)).replace('{week}', opt('setmana', a.week)),
  },
  {
    name: 'client-update', ...T['client-update']!,
    args: z.object({ projectId: z.string().describe('Id del projecte') }),
    render: a => T['client-update']!.text.replace('{projectId}', a.projectId ?? ''),
  },
  {
    name: 'next-task', ...T['next-task']!,
    args: z.object({ userId: z.string().optional().describe('Persona (per defecte, tu mateix si ets una persona)') }),
    render: a => T['next-task']!.text.replace('{userId}', a.userId ? ` per a la persona ${a.userId}` : ''),
  },
  {
    name: 'plan-week', ...T['plan-week']!,
    args: z.object({ userId: z.string().optional().describe('Persona'), week: z.string().optional().describe('Setmana ISO') }),
    render: a => T['plan-week']!.text.replace('{userId}', a.userId ? ` de la persona ${a.userId}` : '').replace('{week}', opt('setmana', a.week)),
  },
]

/** The messages of a prompt: the shared rules, then the task. */
export function promptMessages(p: PromptDef, args: Record<string, string | undefined>) {
  return [{ role: 'user' as const, content: { type: 'text' as const, text: `${T.common}\n\n${p.render(args)}` } }]
}

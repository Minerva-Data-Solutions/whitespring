// The example service «Formació» (v0.37.0, offer-to-project 07): the owner's own case, offered as a private template
// that whoever asks for it can create and change. Never seeded, never created on start-up: only on request.
import ca from '../../../i18n/locales/ca.json'
import type { Actor } from '../access/actor'
import { createTemplate, type TemplateInput } from './templates'

/** The template body (texts from i18n): two 50 % payments, five chained tasks with a range, an open lag and a fixed lag. */
export function exampleTemplate(): TemplateInput {
  const t = ca.projectTemplates.example
  return {
    name: t.name, description: t.description, contractType: 'fixed_price', roles: [t.role],
    milestones: [
      { key: 'prep', title: t.phasePrep, tone: 'sky' },
      { key: 'teach', title: t.phaseTeach, tone: 'sage' },
      { key: 'close', title: t.phaseClose, tone: 'sand' },
    ],
    tasks: [
      { key: 'index', title: t.taskIndex, milestoneKey: 'prep', role: t.role, dueOffsetDays: 3, priority: 'high' },
      { key: 'syllabus', title: t.taskSyllabus, milestoneKey: 'prep', role: t.role, afterKey: 'index', lagMinDays: 5, lagMaxDays: 8, paymentKey: 'start' },
      { key: 'teach', title: t.taskTeach, milestoneKey: 'teach', role: t.role, afterKey: 'syllabus', lagMinDays: null },
      { key: 'certificates', title: t.taskCertificates, milestoneKey: 'close', role: t.role, afterKey: 'teach', lagMinDays: 2, lagMaxDays: 2 },
      { key: 'close', title: t.taskClose, milestoneKey: 'close', role: t.role, afterKey: 'certificates', lagMinDays: 1 },
    ],
    payments: [
      { key: 'start', label: t.payStart, percent: '50', moment: 'on_win' },
      { key: 'end', label: t.payEnd, percent: '50', moment: 'phase_end', milestoneKey: 'teach' },
    ],
  }
}

/** POST /project-templates/example: the example as a new private template of the caller. */
export function createExampleTemplate(actor: Actor, key?: string) {
  return createTemplate(actor, exampleTemplate(), key, { auditExtra: { example: 'formacio' } })
}

// Response schemas of /api/v1 (v0.4.0, OR-2): the JSON exactly as it travels — instants as ISO strings, civil dates
// `YYYY-MM-DD`, money as decimal strings. tests/contracts.test.ts checks every service result against these, including
// that nothing undocumented is returned. Fields that depend on permissions are optional (e.g. amounts).
import { z } from 'zod'
import { CLIENT_STATUSES, PROJECT_STATUSES, TASK_PRIORITIES, TASK_STATUSES } from '../database/schema/work'

const dt = z.iso.datetime()
const date = z.iso.date()
const money = z.string().regex(/^-?\d+\.\d{2}$/)
const uid = z.string() // user ids are text (Better Auth); resource ids are UUIDs
const id = z.uuid()
const n = <T extends z.ZodType>(t: T) => t.nullable()
const stamps = { createdAt: dt, updatedAt: dt }

export const ExternalRef = z.object({ id, resourceType: z.enum(['project', 'client']), resourceId: id, provider: z.enum(['notion', 'akaunting', 'other']), label: n(z.string()), url: z.string(), ...stamps }).meta({ id: 'ExternalRef' })
export const Area = z.object({ id, name: z.string(), kind: z.enum(['business', 'personal']), ownerUserId: n(uid), visibility: z.enum(['members', 'all_internal']), archivedAt: n(dt), ...stamps }).meta({ id: 'Area' })
export const AreaListItem = z.object({ id, name: z.string(), kind: z.enum(['business', 'personal']), visibility: z.enum(['members', 'all_internal']), archivedAt: n(dt), isMember: z.boolean(), members: z.array(z.object({ userId: uid, name: z.string() })) }).meta({ id: 'AreaListItem' })

export const Client = z.object({ id, name: z.string(), legalName: n(z.string()), taxId: n(z.string()), email: n(z.string()), phone: n(z.string()), locale: z.string(), status: z.enum(['active', 'inactive']), notes: n(z.string()), fileQuotaBytes: n(z.number().int()).meta({ description: 'Own file quota (bytes); null = installation default' }), ...stamps }).meta({ id: 'Client' })
export const ClientListItem = z.object({ id, name: z.string(), status: z.enum(['active', 'inactive']), email: n(z.string()) }).meta({ id: 'ClientListItem' })
export const Contact = z.object({ id, clientId: id, name: z.string(), email: n(z.string()), phone: n(z.string()), role: n(z.string()), ...stamps }).meta({ id: 'Contact' })
export const ClientDetail = Client.extend({ contacts: z.array(Contact), projects: z.array(z.object({ id, name: z.string(), status: z.enum(PROJECT_STATUSES) })), externalRefs: z.array(ExternalRef) }).meta({ id: 'ClientDetail' })

export const LegalEntity = z.object({ id, name: z.string(), taxId: n(z.string()), country: n(z.string()), currency: z.string(), active: z.boolean(), ...stamps }).meta({ id: 'LegalEntity' })
export const Settings = z.object({ id: z.number().int(), companyName: z.string(), brandName: z.string(), logoUrl: n(z.string()), primaryColor: z.string(), locale: z.string(), currency: z.string(), timezone: z.string(), longSessionMinutes: z.number().int(), legalText: n(z.string()).meta({ description: 'Terms of use and privacy (Markdown)' }), legalUpdatedAt: n(dt), clientFileQuotaBytes: z.number().int(), ...stamps }).meta({ id: 'Settings' })
export const PublicSettings = z.object({ brandName: z.string(), logoUrl: n(z.string()), primaryColor: z.string(), locale: z.string(), emailEnabled: z.boolean(), hasLegal: z.boolean().meta({ description: 'Whether /legal has a text' }) }).meta({ id: 'PublicSettings' })
export const Legal = z.object({ brandName: z.string(), companyName: z.string(), html: n(z.string()).meta({ description: 'Sanitised HTML; null when not configured' }), updatedAt: n(dt) }).meta({ id: 'Legal' })

export const Project = z.object({
  id, areaId: id, clientId: n(id), legalEntityId: n(id), name: z.string(), description: n(z.string()), status: z.enum(PROJECT_STATUSES), ownerId: uid,
  startDate: n(date), dueDate: n(date), currency: z.string(), contractType: z.enum(['fixed_price', 'hourly']), billingIncrementMinutes: z.number().int(), estimatedRemainingMinutes: n(z.number().int()),
  portalEnabled: z.boolean(), clientObjective: n(z.string()), clientStatus: n(z.enum(CLIENT_STATUSES)),
  publishedObjective: n(z.string()), publishedStatus: n(z.enum(CLIENT_STATUSES)), publishedAt: n(dt), publishedBy: n(uid), version: z.number().int(), ...stamps,
}).meta({ id: 'Project' })
/** Budget seen by the actor: `agreedAmount` only with the finance permission. */
const BudgetView = n(z.object({ revision: z.number().int(), budgetMinutes: n(z.number().int()), effectiveDate: date, agreedAmount: n(money).optional() }))
export const Milestone = z.object({ id, projectId: id, title: z.string(), dueDate: n(date), status: z.enum(['open', 'done']), position: z.number().int(), sharedWithClient: z.boolean(), ...stamps }).meta({ id: 'Milestone' })
export const ProjectDetail = Project.extend({
  area: z.object({ id, name: z.string(), kind: z.enum(['business', 'personal']) }),
  client: n(z.object({ id, name: z.string() })), legalEntity: n(z.object({ id, name: z.string() })),
  milestones: z.array(Milestone), members: z.array(z.object({ userId: uid, name: z.string() })), externalRefs: z.array(ExternalRef),
  budget: z.object({ initial: BudgetView, current: BudgetView }),
  portal: z.object({
    enabled: z.boolean(), clientObjective: n(z.string()), clientStatus: n(z.enum(CLIENT_STATUSES)),
    published: n(z.object({ objective: n(z.string()), status: n(z.enum(CLIENT_STATUSES)), at: dt, byName: n(z.string()) })),
  }),
}).meta({ id: 'ProjectDetail' })
export const ProjectListItem = z.object({
  id, name: z.string(), status: z.enum(PROJECT_STATUSES), dueDate: n(date), currency: z.string(), areaId: id, areaName: z.string(), areaKind: z.enum(['business', 'personal']),
  clientId: n(id), clientName: n(z.string()), ownerId: uid, budget: BudgetView,
}).meta({ id: 'ProjectListItem' })
export const BudgetRevision = z.object({ id, revision: z.number().int(), budgetMinutes: n(z.number().int()), effectiveDate: date, createdAt: dt, createdByName: z.string(), agreedAmount: n(money).optional(), reason: n(z.string()).optional() }).meta({ id: 'BudgetRevision' })
export const HoursSummary = z.object({
  closedSeconds: z.number().int(), provisional: z.object({ seconds: z.number().int(), runningSessions: z.number().int() }),
  budgetMinutes: n(z.number().int()), initialBudgetMinutes: n(z.number().int()), consumption: n(z.number()).meta({ description: 'Fraction of the budget consumed (0.5 = 50 %); null without a budget' }),
  deviationSeconds: n(z.number().int()), initialDeviationSeconds: n(z.number().int()), revisions: z.number().int(),
  estimatedRemainingMinutes: n(z.number().int()), forecastSeconds: n(z.number().int()),
}).meta({ id: 'HoursSummary' })

export const Task = z.object({
  id, projectId: id, milestoneId: n(id), parentId: n(id), title: z.string(), description: n(z.string()), status: z.enum(TASK_STATUSES), priority: z.enum(TASK_PRIORITIES),
  assigneeId: n(uid), estimateMinutes: n(z.number().int()), dueDate: n(date), version: z.number().int(), ...stamps,
}).meta({ id: 'Task' })
export const TaskDetail = Task.extend({ projectName: z.string() }).meta({ id: 'TaskDetail' })
export const TaskListItem = z.object({
  id, title: z.string(), status: z.enum(TASK_STATUSES), priority: z.enum(TASK_PRIORITIES), dueDate: n(date), estimateMinutes: n(z.number().int()),
  assigneeId: n(uid), assigneeName: n(z.string()), projectId: id, projectName: z.string(), milestoneId: n(id), parentId: n(id), version: z.number().int(),
}).meta({ id: 'TaskListItem' })
export const CreatedTasks = z.array(z.object({ id, title: z.string() })).meta({ id: 'CreatedTasks' })

/** Task and project labels are null when the actor can no longer see that task (history is kept). */
export const TimeEntry = z.object({
  id, userId: uid, taskId: n(id), taskTitle: n(z.string()), projectId: n(id), projectName: n(z.string()), startedAt: dt, endedAt: n(dt),
  durationSeconds: n(z.number().int()), source: z.enum(['timer', 'manual']), billable: z.boolean(), note: n(z.string()), needsReview: z.boolean(),
}).meta({ id: 'TimeEntry' })
export const Timer = z.object({ current: n(TimeEntry), last: n(TimeEntry), longRunning: z.boolean(), serverNow: dt }).meta({ id: 'Timer' })
export const TimerStopped = z.object({ stopped: n(TimeEntry) }).meta({ id: 'TimerStopped' })
export const DailyTotals = z.object({ timezone: z.string(), days: z.array(z.object({ date, seconds: z.number().int() })), totalSeconds: z.number().int() }).meta({ id: 'DailyTotals' })

export const PlannedBlock = z.object({
  id, userId: uid, userName: z.string(), taskId: n(id), taskTitle: n(z.string()), projectId: n(id), projectName: n(z.string()),
  startsAt: dt, endsAt: dt, displayTz: z.string(), note: n(z.string()), version: z.number().int(),
}).meta({ id: 'PlannedBlock' })
export const PlannedBlockSaved = PlannedBlock.extend({
  overlaps: z.array(id).meta({ description: 'Overlapping blocks the actor can see' }), hasOverlap: z.boolean().meta({ description: 'True also when the overlap is with something the actor cannot see' }),
}).meta({ id: 'PlannedBlockSaved' })
export const PlanningLoad = z.object({
  from: date, to: date, timezone: z.string(),
  people: z.array(z.object({ userId: uid, userName: z.string(), days: z.array(z.object({ date, minutes: z.number().int() })) })),
}).meta({ id: 'PlanningLoad', description: 'Planned minutes per person and local day; only blocks the caller may see count' })
export const Today = z.object({
  today: date, timezone: z.string(), blocks: z.array(PlannedBlock), due: z.array(TaskListItem),
  blocked: z.array(z.object({ id, title: z.string(), projectId: id, projectName: z.string(), assigneeId: n(uid) })), timer: Timer,
}).meta({ id: 'Today' })

export const CostRate = z.object({ id, userId: n(uid), hourlyAmount: money, currency: z.string(), validFrom: date, validTo: n(date), version: z.number().int(), createdBy: uid, ...stamps }).meta({ id: 'CostRate' })
export const CostRateListItem = z.object({ id, userId: n(uid), userName: n(z.string()), hourlyAmount: money, currency: z.string(), validFrom: date, validTo: n(date), version: z.number().int() }).meta({ id: 'CostRateListItem' })
export const HourlyRate = z.object({ id, hourlyAmount: money, validFrom: date, validTo: n(date), version: z.number().int() }).meta({ id: 'HourlyRate', description: 'Hourly price of an hourly project, net, in the project currency' })
export const DirectCost = z.object({ id, description: z.string(), amount: money, currency: z.string(), incurredOn: date, createdAt: dt.optional() }).meta({ id: 'DirectCost' })

const ContentStatus = z.enum(['draft', 'published', 'withdrawn'])
export const ProjectUpdate = z.object({ id, projectId: id, title: n(z.string()), body: z.string(), status: ContentStatus, authorId: uid, publishedAt: n(dt), publishedBy: n(uid), withdrawnAt: n(dt), withdrawnBy: n(uid), version: z.number().int(), ...stamps }).meta({ id: 'ProjectUpdate' })
export const ProjectUpdateListItem = z.object({ id, title: n(z.string()), body: z.string(), status: ContentStatus, version: z.number().int(), authorName: z.string(), createdAt: dt, publishedAt: n(dt), publishedByName: n(z.string()), withdrawnAt: n(dt) }).meta({ id: 'ProjectUpdateListItem' })
export const Deliverable = z.object({ id, projectId: id, title: z.string(), description: n(z.string()), archivedAt: n(dt), createdBy: uid, ...stamps }).meta({ id: 'Deliverable' })
export const DeliverableVersion = z.object({ id, deliverableId: id, number: z.number().int(), note: n(z.string()), status: ContentStatus, authorId: uid, publishedAt: n(dt), publishedBy: n(uid), withdrawnAt: n(dt), withdrawnBy: n(uid), ...stamps }).meta({ id: 'DeliverableVersion' })
export const VersionDecisionState = z.object({ state: z.enum(['pending', 'approved', 'changes_requested']), decidedAt: n(dt), decidedByName: n(z.string()) }).meta({ id: 'VersionDecisionState', description: 'Latest client decision (pending = none yet). Not a legal signature.' })
export const DeliverableListItem = z.object({
  id, title: z.string(), description: n(z.string()), archivedAt: n(dt), createdAt: dt,
  versions: z.array(z.object({ id, number: z.number().int(), note: n(z.string()), status: ContentStatus, authorName: z.string(), createdAt: dt, publishedAt: n(dt), withdrawnAt: n(dt), file: n(z.object({ id, name: z.string(), type: z.string(), size: z.number().int() })), decision: n(VersionDecisionState).meta({ description: 'Client decision on a published or withdrawn version; null for drafts' }) })),
}).meta({ id: 'DeliverableListItem' })
export const VersionDecision = z.object({ id, versionId: id, number: z.number().int(), decision: z.enum(['approved', 'changes_requested']), decidedAt: dt, decidedByName: z.string(), comment: n(z.string()) }).meta({ id: 'VersionDecision' })
export const Comment = z.object({ id, resourceType: z.enum(['deliverable']), resourceId: id, audience: z.enum(['internal', 'client']), authorId: uid, body: z.string(), createdAt: dt }).meta({ id: 'Comment' })

export const InvitationListItem = z.object({ id, email: n(z.string()), role: z.enum(['admin', 'member']), expiresAt: dt, createdAt: dt }).meta({ id: 'InvitationListItem' })
export const NewInvitation = z.object({ id, token: z.string().meta({ description: 'Shown once' }), expiresAt: dt, emailed: z.boolean().meta({ description: 'True when an email was queued (SMTP configured and an address given)' }) }).meta({ id: 'NewInvitation' })
export const ResetLink = z.object({ token: z.string().meta({ description: 'Shown once' }), url: z.string(), expiresAt: dt }).meta({ id: 'ResetLink' })
export const InvitationPeek = z.object({ email: n(z.string()), role: z.enum(['admin', 'member', 'client']), clientName: n(z.string()) }).meta({ id: 'InvitationPeek' })
export const ClientAccess = z.object({
  users: z.array(z.object({ userId: uid, name: z.string(), email: z.string(), allProjects: z.boolean(), grantedAt: dt, revokedAt: n(dt), projects: z.array(z.object({ id, name: z.string() })) })),
  invitations: z.array(z.object({ id, email: n(z.string()), allProjects: z.boolean(), projectCount: n(z.number().int()), expiresAt: dt, createdAt: dt })),
}).meta({ id: 'ClientAccess' })
/** Admins get every field; other people get names for pickers. */
export const UserListItem = z.object({
  id: uid, name: z.string(), kind: z.enum(['person', 'agent']), email: n(z.string()).optional(), role: z.enum(['admin', 'member']).optional(), banned: n(z.boolean()).optional(),
  canViewFinance: n(z.boolean()).optional(), canPublish: n(z.boolean()).optional(), canEditOthersTime: n(z.boolean()).optional(),
}).meta({ id: 'UserListItem' })
const NotificationKind = z.enum(['task_assigned', 'client_comment', 'due_soon', 'long_session', 'version_approved', 'version_changes_requested', 'client_request', 'client_request_reply', 'client_files', 'update_published', 'version_published', 'request_reply'])
export const Notification = z.object({
  id, kind: NotificationKind, title: z.string().meta({ description: 'Name of the resource (task, deliverable), or the count for due_soon' }),
  resourceType: z.string(), resourceId: z.string(), path: z.string().meta({ description: 'App path to open' }), dedupeKey: n(z.string()), readAt: n(dt), createdAt: dt,
}).meta({ id: 'Notification' })
export const NotificationPreferences = z.array(z.object({ kind: NotificationKind, inApp: z.literal(true), email: z.boolean() })).meta({ id: 'NotificationPreferences' })
export const SearchResults = z.object({
  clients: z.array(z.object({ id, name: z.string() })),
  projects: z.array(z.object({ id, name: z.string(), clientName: n(z.string()) })),
  tasks: z.array(z.object({ id, title: z.string(), projectId: id, projectName: z.string(), status: z.enum(TASK_STATUSES) })),
}).meta({ id: 'SearchResults' })
export const FeedStatus = z.object({ active: z.boolean(), createdAt: n(dt) }).meta({ id: 'FeedStatus' })

const ImportCounts = z.object({ clients: z.number().int(), projects: z.number().int(), tasks: z.number().int() })
export const ImportReport = z.object({
  preview: z.boolean(), rows: z.number().int().meta({ description: 'Data rows (without the header)' }),
  created: ImportCounts.meta({ description: 'Created, or that would be created in a preview' }), skipped: ImportCounts.meta({ description: 'Keys already imported: never updated or duplicated' }),
  errors: z.array(z.object({ row: z.number().int().meta({ description: 'Spreadsheet row; the header is row 1' }), column: z.string().nullable(), code: z.string() })),
}).meta({ id: 'ImportReport' })

const RequestKind = z.enum(['question', 'change', 'issue'])
const RequestStatus = z.enum(['new', 'in_progress', 'resolved', 'discarded'])
export const RequestListItem = z.object({
  id, projectId: id, projectName: z.string(), kind: RequestKind, title: z.string(), status: RequestStatus, createdByName: z.string(),
  createdByTeam: z.boolean(), createdAt: dt, updatedAt: dt, version: z.number().int(),
}).meta({ id: 'RequestListItem' })
export const RequestDetail = RequestListItem.extend({
  body: z.string().meta({ description: 'Markdown' }), closedReason: n(z.string()), closedAt: n(dt),
  comments: z.array(z.object({ id, audience: z.enum(['internal', 'client']), body: z.string(), createdAt: dt, authorName: z.string(), fromClient: z.boolean() })),
  tasks: z.array(z.object({ id, title: z.string(), status: z.string() })),
}).meta({ id: 'RequestDetail' })
export const PortalRequestItem = z.object({
  id, kind: RequestKind, title: z.string(), status: RequestStatus, createdByName: z.string(), createdAt: dt, updatedAt: dt,
  closedReason: n(z.string()).meta({ description: 'Why it was discarded (or a note when resolved)' }),
}).meta({ id: 'PortalRequestItem' })
export const PortalRequestDetail = PortalRequestItem.extend({
  projectId: id, bodyHtml: z.string(), canReply: z.boolean().meta({ description: 'Open request (new or in progress) of an open project' }),
  comments: z.array(z.object({ id, authorName: z.string(), fromTeam: z.boolean(), bodyHtml: z.string(), createdAt: dt })),
  attachments: z.array(z.lazy(() => PortalDocument)),
}).meta({ id: 'PortalRequestDetail' })

export const ClientQuota = z.object({ limitBytes: z.number().int(), usedBytes: z.number().int(), overridden: z.boolean().meta({ description: 'True when this client has its own quota' }) }).meta({ id: 'ClientQuota' })

export const PortalDocument = z.object({
  id, name: z.string(), size: z.number().int(), type: z.string(), uploadedByName: z.string(), createdAt: dt,
  reviewStatus: z.enum(['pending', 'reviewed']).meta({ description: 'Pending until the team has looked at it' }), canWithdraw: z.boolean(),
}).meta({ id: 'PortalDocument' })
export const ClientDocument = z.object({
  id, fileId: id.meta({ description: 'Download with GET /files/{fileId}' }), name: z.string(), size: z.number().int(), type: z.string(),
  scanStatus: z.enum(['clean', 'not_scanned']), uploadedByName: z.string(), createdAt: dt, reviewStatus: z.enum(['pending', 'reviewed']),
  reviewedByName: n(z.string()), reviewedAt: n(dt), archivedAt: n(dt), requestId: n(id), requestTitle: n(z.string()),
  tasks: z.array(z.object({ id, title: z.string() })),
}).meta({ id: 'ClientDocument' })

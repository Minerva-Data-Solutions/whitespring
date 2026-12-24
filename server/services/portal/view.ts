// What the portal shows: `live`, what the client sees now, or `draft`, what they would see once every prepared change is
// published. Only the team's preview ever asks for `draft`; it is a reading, nothing is written.
import { eq, sql, type SQL } from 'drizzle-orm'
import { deliverableVersions, milestones } from '../../database/schema'

export type View = 'live' | 'draft'

/** The versions of a file in that view: a draft behind a published one can never go out (J1). */
export const seenVersion = (view: View): SQL => view === 'live'
  ? eq(deliverableVersions.status, 'published')
  : sql`(${deliverableVersions.status} = 'published' or (${deliverableVersions.status} = 'draft' and not exists (
      select 1 from deliverable_versions later where later.deliverable_id = "deliverable_versions"."deliverable_id" and later.status = 'published' and later.number > "deliverable_versions"."number")))`

/** A milestone on the client's path in that view. */
export const onPath = (view: View): SQL => view === 'live'
  ? eq(milestones.sharedWithClient, true)
  : sql`coalesce(${milestones.shareDraft}, ${milestones.sharedWithClient})`

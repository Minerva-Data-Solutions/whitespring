import type { H3Event } from 'h3'
import { requireActor, type Actor } from '../services/access/actor'

/** Thin authenticated handler: resolve the canonical actor, then delegate to a service. */
export function defineActorHandler<T>(fn: (event: H3Event, actor: Actor) => Promise<T> | T) {
  return defineEventHandler(async event => fn(event, await requireActor(event)))
}

export function sendFile(event: H3Event, body: string, type: string, filename: string) {
  setHeader(event, 'Content-Type', type)
  setHeader(event, 'Content-Disposition', `attachment; filename="${filename}"`)
  return body
}

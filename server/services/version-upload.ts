// The body of the two version routes: JSON, or the same fields as multipart together with the `file` part, which is
// streamed to disk (client-portal OR-2). The caller checks permissions first and records or discards the file.
import { getHeader, type H3Event } from 'h3'
import type { z } from 'zod'
import type { Actor } from './access/actor'
import { fail } from './errors'
import { assertDiskSpace, discard, MAX_FILE_BYTES, storeStream } from './files'
import { readFilePart } from './multipart'

/** Form parts are text: give each field the type the JSON body has. */
const typed = ({ approvalRequested, dueDate, revision, ...text }: Record<string, string>) => ({
  ...text,
  ...(approvalRequested ? { approvalRequested: approvalRequested === 'true' ? true : approvalRequested === 'false' ? false : approvalRequested } : {}),
  ...(dueDate === undefined ? {} : { dueDate: dueDate || null }),
  ...(revision === undefined ? {} : { revision: Number(revision) }),
})

/** `json` is the body the handler already parsed, when the request was not multipart. */
export async function readVersionBody<T>(event: H3Event, actor: Actor, schema: z.ZodType<T>, json: T | undefined) {
  if (json !== undefined) return { fields: json, stored: undefined }
  if (Number(getHeader(event, 'content-length') ?? 0) > MAX_FILE_BYTES + 1024 * 1024) fail(413, 'file_too_large')
  await assertDiskSpace()
  const { stored, fields } = await readFilePart(event, (stream, name) => storeStream(stream, name, MAX_FILE_BYTES, { actor, policy: 'team' }), { fields: 6, parts: 7, fieldSize: 20_000 })
  try {
    return { fields: schema.parse(typed(fields)), stored: stored ?? undefined }
  }
  catch (err) {
    if (stored) await discard(stored.storageKey)
    throw err
  }
}

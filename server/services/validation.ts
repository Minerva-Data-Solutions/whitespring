import { createError } from 'h3'

interface Issue { path: PropertyKey[], code: string }
const issuesOf = (e: unknown): Issue[] | undefined => {
  const x = e as { name?: string, issues?: unknown, data?: { issues?: unknown } }
  if (x?.name === 'ZodError' && Array.isArray(x.issues)) return x.issues as Issue[]
  // h3 readValidatedBody / getValidatedQuery wrap the ZodError as `data`.
  if (Array.isArray(x?.data?.issues)) return x.data.issues as Issue[]
}

/**
 * Turn a Zod failure (raw or wrapped by h3) into 400 `validation_error` with field paths and Zod issue codes only:
 * never echoes the submitted values. Any other error is returned unchanged.
 */
export function asValidationError(err: unknown) {
  const issues = issuesOf(err)
  if (!issues) return err
  return createError({
    statusCode: 400, statusMessage: 'validation_error', message: 'validation_error',
    data: { code: 'validation_error', issues: issues.map(i => ({ path: i.path.map(String).join('.'), code: i.code })) },
  })
}

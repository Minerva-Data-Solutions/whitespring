// The suite truncates every table: it must never inherit DATABASE_URL from a shell that loaded .env (dev data) or a
// server. Only TEST_DATABASE_URL, or the throwaway database of compose.test.yaml, and its name must say so.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://whitespring:whitespring@localhost:54329/whitespring'
{
  const u = new URL(process.env.DATABASE_URL)
  const local = ['localhost', '127.0.0.1'].includes(u.hostname)
  if (!local || !/^\/(whitespring|whitespring_test\w*)$/.test(u.pathname)) throw new Error(`[tests] refusing to run against ${u.hostname}${u.pathname}: set TEST_DATABASE_URL to a local test database`)
}
process.env.BETTER_AUTH_SECRET ??= 'test-secret-test-secret-test-secret-0123'
process.env.APP_URL ??= 'http://localhost:3000'
// Uploaded files go to a throwaway directory per test run.
process.env.FILES_DIR ??= `${(await import('node:os')).tmpdir()}/whitespring-test-files-${process.pid}`
// Invoice PDFs (accounting OR-5): a stand-in for the Typst CLI unless a real one is configured.
process.env.TYPST_BIN ??= (await import('node:url')).fileURLToPath(new URL('./fixtures/fake-typst.mjs', import.meta.url))

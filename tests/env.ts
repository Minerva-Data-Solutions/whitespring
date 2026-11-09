process.env.DATABASE_URL ??= 'postgres://whitespring:whitespring@localhost:54329/whitespring'
process.env.BETTER_AUTH_SECRET ??= 'test-secret-test-secret-test-secret-0123'
process.env.APP_URL ??= 'http://localhost:3000'
// Uploaded files go to a throwaway directory per test run.
process.env.FILES_DIR ??= `${(await import('node:os')).tmpdir()}/whitespring-test-files-${process.pid}`

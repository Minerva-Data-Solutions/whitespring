#!/usr/bin/env node
// Stand-in for the Typst CLI in tests (accounting-invoicing OR-5): `--version` answers like Typst, and `compile` writes
// a small PDF whose content depends only on data.json (same data, same bytes). tests/env.ts points TYPST_BIN here
// unless a real binary is configured; tests/invoice-pdf.test.ts wraps it to record calls.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const args = process.argv.slice(2)
if (args[0] === '--version') {
  console.log('typst 0.15.1 (fake)')
  process.exit(0)
}
const root = args[args.indexOf('--root') + 1]
const output = args[args.length - 1]
const data = JSON.parse(readFileSync(join(root, 'data.json'), 'utf8'))
writeFileSync(output, `%PDF-1.7\n% fake typst\n${JSON.stringify(data.documentTitle)}\n%%EOF\n`)

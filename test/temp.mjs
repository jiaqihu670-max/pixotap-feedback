// node:test runs per-test after hooks in registration order. Keep SQLite's files
// until every close hook has finished: Windows will not unlink an open database.
import { after } from 'node:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dirs = []
export function tempDirectory(prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true, maxRetries: 4 })
})

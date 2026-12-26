// Keep local author credentials outside widgets, app bundles, and the agent checkout.
import { randomBytes } from 'node:crypto'
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { check } from './plan.mjs'
import { guardWindowsPath } from './platform.mjs'

export function privateDirectory(dir, parent = false) {
  if (process.platform === 'win32') guardWindowsPath(resolve(dir), 'directory')
  else if (!existsSync(dir)) mkdirSync(dir, { recursive: true, mode: 0o700 })
  const st = lstatSync(dir)
  check(st.isDirectory() && !st.isSymbolicLink(), 'Expected a real directory for local author access')
  if (process.platform !== 'win32')
    check(
      st.uid === process.getuid() && !(st.mode & (parent ? 0o022 : 0o077)),
      'Author directory must be private and owned by this account: ' + dir,
    )
}

export function authorKey(path, create = false) {
  if (process.platform === 'win32') {
    const initialize = create && !existsSync(path)
    guardWindowsPath(
      resolve(path),
      initialize ? 'new-key' : 'file',
      initialize ? randomBytes(32).toString('hex') : '',
    )
  } else if (create) {
    try {
      writeFileSync(path, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' })
    } catch (err) {
      if (err.code !== 'EEXIST') throw err
    }
  }
  // Reject links and permissive files, and check the open descriptor before reading.
  check(lstatSync(path).isFile(), 'Expected a regular author.key file')
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const st = fstatSync(fd)
    check(
      st.isFile() &&
        st.nlink === 1 &&
        st.size === 64 &&
        (process.platform === 'win32' || (st.uid === process.getuid() && (st.mode & 0o777) === 0o600)),
      'Expected a private, owner-only author.key with mode 0600',
    )
    const token = readFileSync(fd, 'utf8')
    check(/^[0-9a-f]{64}$/.test(token), 'Invalid author.key')
    return token
  } finally {
    closeSync(fd)
  }
}

export function localAuthor(dir) {
  const home = resolve(dir)
  privateDirectory(home)
  const authorKeyFile = join(home, 'author.key')
  return { authorKeyFile, adminToken: authorKey(authorKeyFile, true) }
}

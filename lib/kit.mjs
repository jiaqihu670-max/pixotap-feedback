import { execFileSync } from 'node:child_process'
import { lstatSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { commandFor } from './platform.mjs'
import { fileURLToPath } from 'node:url'

// Export only the public distribution. In particular never include project configs, feedback or Git metadata.
export const kitFiles = [
  'LICENSE',
  'BRAND.md',
  'README.md',
  'README.zh-CN.md',
  'package.json',
  '.gitignore',
  'connect.mjs',
  'install-widget.mjs',
  'codex.mjs',
  'runner.mjs',
  'server.mjs',
  'lib/author.mjs',
  'lib/platform.mjs',
  'lib/plan.mjs',
  'lib/store.mjs',
  'lib/kit.mjs',
  'web/app.js',
  'web/author-languages.js',
  'web/proposals.js',
  'web/index.html',
  'web/app.css',
  'web/icons.js',
  'web/player.js',
  'web/pixotap.js',
  'web/pixotap.png',
  'docs/.nojekyll',
  'docs/index.html',
  'docs/install.js',
  'docs/languages.js',
  'docs/setup.css',
  'docs/setup.js',
  'docs/pixotap.png',
  'docs/API.md',
  'docs/CONNECT.md',
  'docs/RUNNER.md',
  'docs/example-brief.md',
  'docs/feedback.png',
  'native/PixoTapFeedback.swift',
  'native/PixoTapFeedback.Wpf.cs',
  'native/PixoTapFeedback.java',
  'examples/runner.json',
  'examples/player/index.html',
  'examples/player/start.js',
  'examples/player/verify.mjs',
  'examples/quickstart.html',
  'examples/serve.mjs',
  'test/author.test.mjs',
  'test/platform.test.mjs',
  'test/temp.mjs',
  'test/feedback.test.mjs',
  'test/runner.test.mjs',
  'test/codex.test.mjs',
  'test/install-widget.test.mjs',
  'test/connect.test.mjs',
  'test/review.browser.mjs',
  'test/guide.browser.mjs',
  'test/widget-locale.test.mjs',
  'test/widget.browser.mjs',
]
let archive
export function integrationKit() {
  if (archive) return archive
  const cwd = realpathSync(fileURLToPath(new URL('../', import.meta.url)))
  for (const name of kitFiles) {
    const file = join(cwd, name)
    if (realpathSync(file) !== file || !lstatSync(file).isFile()) throw new Error('Missing distribution file')
  }
  archive = execFileSync(commandFor(['tar'])[0], ['-czf', '-', ...kitFiles], {
    cwd,
    maxBuffer: 8 * 1024 * 1024,
    env: { PATH: process.env.PATH, COPYFILE_DISABLE: '1', SystemRoot: process.env.SystemRoot },
  })
  return archive
}

// Launch native programs directly. Never send an argument vector, ticket or job to cmd.exe.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { win32 } from 'node:path'
import { check } from './plan.mjs'

const npmBins = new Map([
  ['codex', '@openai/codex/bin/codex.js'],
  ['npm', 'npm/bin/npm-cli.js'],
  ['npx', 'npm/bin/npx-cli.js'],
])

// Prefer absolute PATH entries over the application checkout. npm on Windows ships
// .cmd wrappers which cannot be launched with shell:false. Resolve their JS targets
// by known package layout instead of interpreting any part of the batch file.
export function windowsCommand(argv, path = process.env.PATH, exists = existsSync) {
  const [program, ...args] = argv
  if (/^node(?:\.exe)?$/i.test(program)) return [process.execPath, ...args]
  const name = win32.basename(program)
  const explicit = win32.isAbsolute(program)
  check(explicit || name === program, 'Use an absolute path for Windows executables')
  const paths = explicit
    ? [win32.dirname(program)]
    : (path || '')
        .split(';')
        .map((dir) => dir.replace(/^"(.*)"$/, '$1'))
        .filter((dir) => win32.isAbsolute(dir))
  for (const dir of paths) {
    const file = win32.join(dir, name)
    const native = /\.(?:exe|com)$/i.test(name) ? file : file + '.exe'
    if (!/\.(?:bat|cmd|ps1)$/i.test(name) && exists(native)) return [native, ...args]
    const wrapper = /\.cmd$/i.test(name) ? file : file + '.cmd'
    if (!exists(wrapper)) continue
    const entry = npmBins.get(name.toLowerCase().replace(/\.cmd$/, ''))
    if (entry) {
      const modules = win32.basename(dir) === '.bin' ? win32.dirname(dir) : win32.join(dir, 'node_modules')
      const js = win32.join(modules, entry)
      if (exists(js)) return [process.execPath, js, ...args]
    }
    throw new Error(
      'Cannot run this Windows wrapper directly. Specify a native .exe or ["node", "path/to/cli.js", ...].',
    )
  }
  throw new Error('Windows executable not found. Check the selected program and PATH.')
}

export const commandFor = (argv) => (process.platform === 'win32' ? windowsCommand(argv) : argv)

export function gitPath(file, platform = process.platform) {
  return platform === 'win32' && typeof file === 'string' ? file.replaceAll('\\', '/') : file
}

function powershell() {
  check(process.env.SystemRoot, 'Windows SystemRoot is required')
  return win32.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
}

export function browserCommand(platform = process.platform) {
  const opener = { darwin: '/usr/bin/open', linux: '/usr/bin/xdg-open' }[platform]
  if (platform === 'win32') {
    return [
      powershell(),
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$ErrorActionPreference='Stop'; Start-Process -FilePath ([Console]::In.ReadToEnd())",
    ]
  }
  check(opener && existsSync(opener), 'Open the dashboard manually on this platform')
  return [opener]
}

// Windows ignores POSIX mode bits. Use the built-in Windows PowerShell/.NET Framework
// APIs to create a private directory atomically. Never reset an existing directory's ACL.
const aclScript = `
$ErrorActionPreference = 'Stop'
$path = $env:PIXOTAP_ACL_PATH
$user = [Security.Principal.WindowsIdentity]::GetCurrent().User
if ($env:PIXOTAP_ACL_KIND -eq 'directory' -and ![IO.Directory]::Exists($path)) {
  $acl = [Security.AccessControl.DirectorySecurity]::new()
  $acl.SetOwner($user)
  $acl.SetAccessRuleProtection($true, $false)
  $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new(
    $user, 'FullControl', 'ContainerInherit, ObjectInherit', 'None', 'Allow'))
  [void][IO.Directory]::CreateDirectory($path, $acl)
}
# Elevated users can have Administrators as the default file owner. Establish
# the owner and a protected ACL atomically, without modifying an existing key.
if ($env:PIXOTAP_ACL_KIND -eq 'new-key' -and ![IO.File]::Exists($path)) {
  $token = [Console]::In.ReadToEnd()
  if ($token -cnotmatch '^[a-f0-9]{64}$') { exit 20 }
  $acl = [Security.AccessControl.FileSecurity]::new()
  $acl.SetOwner($user)
  $acl.SetAccessRuleProtection($true, $false)
  $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($user, 'FullControl', 'Allow'))
  $handle = [IO.FileStream]::new($path, [IO.FileMode]::CreateNew,
    [Security.AccessControl.FileSystemRights]::Write, [IO.FileShare]::None, 4096,
    [IO.FileOptions]::None, $acl)
  try {
    $bytes = [Text.Encoding]::ASCII.GetBytes($token)
    $handle.Write($bytes, 0, $bytes.Length)
  } finally { $handle.Dispose() }
}
# Checking permissions should not require loading a PowerShell provider or module.
if ([IO.File]::GetAttributes($path) -band [IO.FileAttributes]::ReparsePoint) { exit 21 }
if ($env:PIXOTAP_ACL_KIND -eq 'directory') {
  $acl = [IO.Directory]::GetAccessControl($path)
} else {
  $acl = [IO.File]::GetAccessControl($path)
}
$sid = [Security.Principal.SecurityIdentifier]
if ($acl.GetOwner($sid).Value -ne $user.Value) { exit 22 }
$allowed = @($user.Value, 'S-1-5-18', 'S-1-5-32-544')
$ownerAccess = $false
foreach ($rule in $acl.GetAccessRules($true, $true, $sid)) {
  if ($rule.AccessControlType -ne 'Allow') { continue }
  if ($allowed -notcontains $rule.IdentityReference.Value) { exit 23 }
  if ($rule.IdentityReference.Value -eq $user.Value) { $ownerAccess = $true }
}
if (!$ownerAccess) { exit 24 }
`

export function guardWindowsPath(path, kind, input = '') {
  try {
    execFileSync(powershell(), ['-NoProfile', '-NonInteractive', '-Command', aclScript], {
      windowsHide: true,
      // A cold Windows PowerShell launch can take over 15 seconds on hosted runners.
      timeout: 30000,
      env: { ...process.env, PIXOTAP_ACL_PATH: path, PIXOTAP_ACL_KIND: kind },
      input,
      stdio: ['pipe', 'ignore', 'ignore'],
    })
  } catch (error) {
    throw new Error(
      'Cannot verify private Windows permissions (' +
        (error.status ?? error.code) +
        '). Use a personal NTFS directory and Windows PowerShell: ' +
        path,
    )
  }
}

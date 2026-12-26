import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { brief, check, clean, digest, plan, summarize, validateReport } from './plan.mjs'

export class Store {
  constructor(dir, { demo = false, runner = false, delay = 60000, clock = Date.now } = {}) {
    this.demo = demo
    this.runner = runner && !demo
    this.delay = delay
    this.clock = clock
    this.files = join(dir, 'briefs')
    mkdirSync(this.files, { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(join(dir, 'feedback.sqlite'))
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS receipts (id TEXT PRIMARY KEY, hash TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS notes (
        id INTEGER PRIMARY KEY, created INTEGER NOT NULL, content TEXT NOT NULL, queue TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS by_queue ON notes(queue, id);
      CREATE TABLE IF NOT EXISTS batches (
        id TEXT PRIMARY KEY, data TEXT NOT NULL, status TEXT NOT NULL, lease TEXT, result TEXT, exported INTEGER DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS by_status ON batches(status);
    `)
    this.transaction(() => {
      // Legacy databases have no record of consent to automatic runner delivery.
      const previous = this.get('runnerEnabled', null)
      if (previous === this.runner) return
      if ((previous ?? false) !== this.runner) this.setAutomatic(false)
      this.set('runnerEnabled', this.runner)
    })
    this.exportFiles()
  }
  close() {
    this.db.close()
  }
  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  get(key, fallback) {
    const row = this.db.prepare('SELECT value FROM settings WHERE key=?').get(key)
    return row ? JSON.parse(row.value) : fallback
  }
  set(key, value) {
    this.db.prepare('INSERT OR REPLACE INTO settings VALUES (?,?)').run(key, JSON.stringify(value))
  }
  get player() {
    return this.demo ? this.get('player', {}) : null
  }
  submit(body) {
    const report = validateReport(body)
    const hash = digest(report)
    return this.transaction(() => {
      const saved = this.db.prepare('SELECT hash FROM receipts WHERE id=?').get(report.id)
      if (saved) {
        check(saved.hash === hash, 'Report ID already used', 409)
        return { id: report.id, duplicate: true }
      }
      this.db.prepare('INSERT INTO receipts VALUES (?,?)').run(report.id, hash)
      const queue = this.get('automatic', false) ? 'auto' : 'pending'
      const now = this.clock()
      const insert = this.db.prepare('INSERT INTO notes(created, content, queue) VALUES (?,?,?)')
      const { id, notes, ...context } = report
      notes.forEach((note, i) =>
        insert.run(
          now,
          JSON.stringify({
            report: id,
            index: i + 1,
            created: new Date(now).toISOString(),
            ...context,
            ...note,
          }),
          queue,
        ),
      )
      return { id }
    })
  }
  groups(queue, pending) {
    const rows = this.db.prepare('SELECT id,content FROM notes WHERE queue=? ORDER BY id').all(queue)
    return plan(
      rows.map((r) => ({ id: r.id, ...JSON.parse(r.content) })),
      this.player,
      pending,
    )
  }
  due() {
    const { first } = this.db.prepare("SELECT min(created) first FROM notes WHERE queue='auto'").get()
    return first == null ? null : first + this.delay
  }
  revision(pending) {
    return digest({ runner: this.runner, pending })
  }
  state() {
    const pending = this.groups('pending')
    return {
      automatic: this.get('automatic', false),
      delay: this.delay,
      due: this.due(),
      revision: this.revision(pending),
      pending,
      summary: summarize(pending),
      upcoming: this.groups('auto', pending),
      history: this.db
        .prepare(
          `SELECT id,status,result,exported,json_extract(data,'$.mode') mode,
        json_extract(data,'$.created') created,json_extract(data,'$.groups[0].summary') summary,
        json_extract(data,'$.groups[0].kind') kind, json_extract(data,'$.groups[0].title') title,
        json_extract(data,'$.groups[0].target') target, json_extract(data,'$.groups[0].conflict') conflict,
        json_array_length(data,'$.groups') count FROM batches
        WHERE rowid IN (SELECT rowid FROM batches ORDER BY rowid DESC LIMIT 100)
           OR status IN ('ready', 'running', 'failed')
        ORDER BY rowid DESC`,
        )
        .all(),
      player: this.player,
    }
  }
  setAutomatic(enabled) {
    this.set('automatic', enabled)
    if (!enabled) this.db.exec("UPDATE notes SET queue='pending' WHERE queue='auto'")
  }
  toggle(enabled, expectedRunner = this.runner) {
    check(typeof enabled === 'boolean')
    check(expectedRunner === this.runner, '运行器配置已变更，请刷新后重新确认', 409)
    this.transaction(() => this.setAutomatic(enabled))
  }
  move(groups, queue) {
    const move = this.db.prepare('UPDATE notes SET queue=? WHERE id=?')
    for (const g of groups) for (const n of g.notes) move.run(queue, n.id)
  }
  create(groups, mode) {
    const batch = { id: randomUUID(), created: new Date(this.clock()).toISOString(), mode, groups }
    // Adding a runner later must not dispatch historical, file-only approvals.
    let status = mode === 'reject' ? 'rejected' : this.runner ? 'ready' : 'file'
    if (this.demo && status === 'file') {
      const player = this.player
      const patches = groups.filter((g) => g.patch && !g.edited)
      for (const g of patches) player[g.patch.key] = g.patch.value
      if (patches.length) {
        this.set('player', player)
        status = patches.length === groups.length ? 'applied' : 'partial'
      }
    }
    this.move(groups, batch.id)
    this.db
      .prepare('INSERT INTO batches(id,data,status) VALUES (?,?,?)')
      .run(batch.id, JSON.stringify(batch), status)
    return batch.id
  }
  decide(input) {
    const id = this.transaction(() => {
      const { action, revision, ids, edits = {} } = input
      check(
        ['approve', 'reject'].includes(action) &&
          Array.isArray(ids) &&
          ids.length &&
          edits &&
          typeof edits === 'object',
      )
      const groups = this.groups('pending')
      check(revision === this.revision(groups), '反馈或运行器配置已更新，请重新核对方案', 409)
      const selected = groups.filter((g) => ids.includes(g.id))
      check(selected.length === ids.length)
      if (action === 'approve')
        for (const g of selected) {
          if (Object.hasOwn(edits, g.id)) {
            const change = clean(edits[g.id], 1600)
            if (change !== g.change) {
              g.change = change
              g.edited = true
              g.conflict = false
              delete g.patch
            }
          }
          check(!g.conflict, '请先编辑方案，明确如何处理相反建议', 409)
        }
      return this.create(selected, action)
    })
    this.exportFiles()
    return id
  }
  tick() {
    const due = this.due()
    if (due !== null && this.clock() >= due)
      this.transaction(() => {
        if (!this.get('automatic', false)) return
        const groups = this.groups('auto', this.groups('pending'))
        this.move(
          groups.filter((g) => g.conflict),
          'pending',
        )
        const selected = groups.filter((g) => !g.conflict)
        if (selected.length) this.create(selected, 'auto')
      })
    this.exportFiles()
  }
  // SQLite is authoritative. Retry an interrupted export without repeating approval.
  exportFiles() {
    const rows = this.db.prepare("SELECT id,data FROM batches WHERE exported=0 AND status!='rejected'").all()
    for (const row of rows) {
      try {
        const path = join(this.files, 'pixotap-' + row.id + '.md')
        writeFileSync(path + '.tmp', brief(JSON.parse(row.data)), { mode: 0o600 })
        renameSync(path + '.tmp', path)
        this.db.prepare('UPDATE batches SET exported=1 WHERE id=?').run(row.id)
      } catch (err) {
        console.error('Brief export failed, will retry:', err.code)
      }
    }
  }
  batch(id) {
    const row = this.db.prepare('SELECT data,status,result FROM batches WHERE id=?').get(id)
    check(row, 'Unknown batch', 404)
    const batch = JSON.parse(row.data)
    return {
      ...batch,
      status: row.status,
      result: row.result,
      markdown: row.status === 'rejected' ? null : brief(batch),
    }
  }
  // A disconnected runner never silently executes the same task twice.
  claim() {
    return this.transaction(() => {
      const row = this.db
        .prepare("SELECT id,data FROM batches WHERE status='ready' ORDER BY rowid LIMIT 1")
        .get()
      if (!row) return null
      const lease = randomUUID()
      this.db.prepare("UPDATE batches SET status='running',lease=? WHERE id=?").run(lease, row.id)
      return { id: row.id, lease, markdown: brief(JSON.parse(row.data)) }
    })
  }
  complete({ id, lease, status, result }) {
    check(
      ['failed', 'applied', 'branch'].includes(status) && typeof id === 'string' && typeof lease === 'string',
    )
    const message = clean(result, 600)
    // Keep only a receipt for an identical retry after the runner lost the response.
    // Requeue clears this value and creates a fresh lease on the next claim.
    const receipt = digest([lease, status, message])
    const update = this.db.prepare(
      "UPDATE batches SET status=?,result=?,lease=? WHERE id=? AND status='running' AND lease=?",
    )
    if (update.run(status, message, receipt, id, lease).changes === 1) return
    const recorded = this.db.prepare('SELECT 1 FROM batches WHERE id=? AND status=? AND lease=?')
    check(recorded.get(id, status, receipt), 'Task is no longer assigned', 409)
  }
  // Only the combined local launcher calls this after obtaining its exclusive listen port.
  markInterrupted() {
    this.db
      .prepare("UPDATE batches SET status='failed',result=?,lease=NULL WHERE status='running'")
      .run('上次运行中断，结果待核对。请先在本地 Git 检查同一批次的分支与提交，确认尚未应用后再重新排队。')
  }
  retry(id, allowRunning = true) {
    check(typeof id === 'string')
    if (!allowRunning) check(this.batch(id).status === 'failed', 'Codex 正在处理，无法重复排队。', 409)
    const update = this.db.prepare(
      "UPDATE batches SET status='ready',result=NULL,lease=NULL WHERE id=? AND status IN ('running','failed')",
    )
    check(update.run(id).changes === 1, 'Cannot requeue this task', 409)
  }
}

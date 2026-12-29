import {loadTool} from './wasm.js'

// One private Blood instance per operation. The caller owns the worker deadline.
const fields = ['id', 'title', 'category', 'kind', 'company', 'period', 'summary',
  'detail', 'url', 'action', 'type', 'art', 'report']
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', {ignoreBOM:true})
const maxDatabase = 16 * 1024 * 1024
const maxSQL = 65536
const cellBytes = 4096
const READONLY = 1, WRITER = 6, OK = 1, ROW = 100, DONE = 101

async function engine() {
  const w = await loadTool('bsqlite')
  if (w.bsqlite_abi_version() !== 1) throw Error('Unsupported bsqlite version.')

  function allocate(size) {
    const ptr = w.blood_alloc(size, 16) >>> 0
    if (!ptr) throw Error('bsqlite ran out of memory.')
    return ptr
  }
  // Calls can grow memory and detach every existing view.
  const out = allocate(16)
  const buffer = allocate(maxSQL)
  const bytes = (ptr, size) => new Uint8Array(w.memory.buffer, ptr, size)
  const number = (offset = 0) => new DataView(w.memory.buffer).getUint32(out + offset, true)
  const handle = () => new DataView(w.memory.buffer).getBigUint64(out, true)
  const message = () => decoder.decode(bytes(buffer, Math.min(cellBytes, number())))

  function check(status, owner) {
    if (status === OK) return
    if (!status) throw Error('bsqlite stopped unexpectedly.')
    if (owner && w.bsqlite_errmsg(owner, buffer, cellBytes, out) === OK) {
      const reason = message()
      if (reason) throw Error(reason)
    }
    if (!owner) throw Error('Cannot open this SQLite snapshot. Check the file format and integrity (' + status + ').')
    throw Error('bsqlite error ' + status)
  }

  function input(text) {
    const {read, written} = encoder.encodeInto(text, bytes(buffer, maxSQL))
    if (read !== text.length) throw Error('SQL or catalog value exceeds 64 KiB.')
    return written
  }

  function projects(catalog) {
    check(w.bsqlite_open_image(0, 0, WRITER, out))
    const db = handle()
    const schema = fields.map(name => name + ' TEXT').join(', ')
    check(w.bsqlite_exec(db, buffer, input('CREATE TABLE projects (' + schema + '); BEGIN;')), db)
    const sql = 'INSERT INTO projects VALUES (' + fields.map(() => '?').join(',') + ')'
    check(w.bsqlite_prepare(db, buffer, input(sql), out), db)
    const insert = handle()
    for (const project of catalog) {
      for (const [i, name] of fields.entries()) {
        const value = project[name] ?? (name === 'kind' ? project.category : null)
        check(value == null ? w.bsqlite_bind_null(insert, i + 1)
          : w.bsqlite_bind_text(insert, i + 1, buffer, input(String(value))), insert)
      }
      const status = w.bsqlite_step(insert)
      if (status !== DONE) check(status, insert)
      check(w.bsqlite_reset(insert), insert)
    }
    check(w.bsqlite_finalize(insert), insert)
    check(w.bsqlite_exec(db, buffer, input('COMMIT')), db)
    check(w.bsqlite_export_image(db, 0, 0, out), db)
    const size = number()
    if (!size || size > maxDatabase) throw Error('Invalid project database size.')
    const ptr = allocate(size)
    check(w.bsqlite_export_image(db, ptr, size, out), db)
    check(w.bsqlite_close(db), db)
    return bytes(ptr, size)
  }

  function queryImage(image, sql) {
    if (!(image instanceof Uint8Array) || !image.length || image.length > maxDatabase)
      throw Error('Choose a nonempty SQLite file up to 16 MiB.')
    let ptr = image.byteOffset
    const size = image.length
    if (image.buffer !== w.memory.buffer) {
      ptr = allocate(size)
      bytes(ptr, size).set(image)
    }
    check(w.bsqlite_open_image(ptr, size, READONLY, out))
    const db = handle()
    check(w.bsqlite_set_clock_ns(db, BigInt(Date.now()) * 1000000n, 0), db)
    const status = w.bsqlite_prepare(db, buffer, input(sql), out)
    if (status === -1002) throw Error('This database is read-only.')
    if (status === -21) throw Error('Enter one SQL statement.')
    check(status, db)
    const stmt = handle()
    check(w.bsqlite_stmt_info(stmt, out, out + 4, out + 8, out + 12), stmt)
    const count = number(8)
    if (!number() || !count || number(12)) throw Error('Enter one read-only query without parameters.')
    if (count > 64) throw Error('Select at most 64 columns.')

    let truncated = false
    function value(index, header) {
      if (header) check(w.bsqlite_column_name(stmt, index, buffer, cellBytes, out), stmt)
      else check(w.bsqlite_column_fetch(stmt, index, 1, out + 8, buffer, cellBytes, out), stmt)
      const kind = header ? 3 : number(8)
      if (kind === 5) return 'NULL'
      const length = number()
      const limit = kind === 4 ? cellBytes / 2 : cellBytes
      const text = kind === 4
        ? "X'" + Array.from(bytes(buffer, Math.min(length, limit)), b => b.toString(16).padStart(2, '0')).join('') + "'"
        : message()
      if (length <= limit) return text
      truncated = true
      return text + '…'
    }
    const cost = row => row.reduce((sum, item) => sum + item.length + 1, 0)
    const columns = Array.from({length:count}, (_, i) => value(i, true))
    const rows = []
    let remaining = 256 * 1024 - cost(columns)
    if (remaining < 0) throw Error('Shorten the column names.')
    for (;;) {
      const status = w.bsqlite_step(stmt)
      if (status === DONE) break
      if (status !== ROW) check(status, stmt)
      if (rows.length === 500) {
        truncated = true
        break
      }
      const row = columns.map((_, i) => value(i, false))
      remaining -= cost(row)
      if (remaining < 0) {
        truncated = true
        break
      }
      rows.push(row)
    }
    check(w.bsqlite_finalize(stmt), stmt)
    check(w.bsqlite_close(db), db)
    return {columns, rows, truncated}
  }
  return {projects, queryImage}
}

export async function run({query, catalog, database}) {
  if (typeof query !== 'string' || !query.trim() || query.includes('\0')) throw Error('Enter a SQL query.')
  const db = await engine()
  return db.queryImage(database ?? db.projects(catalog), query)
}

export async function databaseBytes(catalog) {
  return (await engine()).projects(catalog).slice()
}

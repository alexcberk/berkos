import {toolOwners} from '../system/machine.js'

// A process runs a single packaged program. The supervisor controls its
// lifetime even when synchronous Wasm cannot service a cancellation message.
let program, limit, busy
const encoder = new TextEncoder()
function bound(value) {
  const size = value instanceof Uint8Array ? value.byteLength :
    encoder.encode(typeof value === 'string' ? value : JSON.stringify(value)).byteLength
  if (size > limit) throw Error('The result is too large. Narrow your request.')
  return value
}

async function execute(op, data) {
  if (op === 'start' && !program && Object.hasOwn(toolOwners,data.name)) {
    program = data.name
    limit = data.pages * 65536
    return {pid:data.pid, name:program}
  }
  if (program === 'switchblade' && op === 'list') {
    const {file} = await import('../system/disk.js')
    return bound(await file('list'))
  }
  if (!program || op !== 'invoke') throw Error('Tool unavailable.')
  const tool = await import('./' + program + '.js')
  if (program === 'bsqlite') {
    const {database,query} = data
    if (database) {
      if (!(database instanceof Uint8Array) || database.byteLength > limit - 65536)
        throw Error('Choose a SQLite file up to 8 MiB.')
      return bound(await tool.run({database,query}))
    }
    const {default:catalog} = await import('../content/catalog.js')
    return bound(data.download ? await tool.databaseBytes(catalog) : await tool.run({query,catalog}))
  }
  return bound(await tool.run(data))
}

self.onmessage = async ({data:{id,op,data}}) => {
  if (busy) return self.postMessage({id,error:'Tool already in use.'})
  busy = true
  try {
    const result = await execute(op,data)
    self.postMessage({id,result}, result instanceof Uint8Array ? [result.buffer] : [])
  } catch (error) {
    self.postMessage({id,error:error.message || 'The tool could not finish.'})
  } finally {
    busy = false
  }
}

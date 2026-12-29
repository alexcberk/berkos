import {loadTool,encode} from './wasm.js'
const outputLimit = 512 * 1024

export async function run({query, input}) {
  const filter = encode(query, 'Filter', 16)
  const document = encode(input, 'JSON input', 128)
  if (!query.trim()) throw Error('Enter a bjq filter.')
  // bjq also accepts loose number spellings. Validate one strict document,
  // then pass the original bytes so number spellings and precision survive.
  try { JSON.parse(input) } catch { throw Error('Expected one valid JSON value.') }

  const wasm = await loadTool('bjq')
  const size = filter.length + document.length + outputLimit
  const start = wasm.blood_alloc(size, 16) >>> 0
  if (!start) throw Error('bjq ran out of memory.')
  const data = start + filter.length
  const output = data + document.length
  const memory = new Uint8Array(wasm.memory.buffer)
  memory.set(filter, start)
  memory.set(document, data)
  let length
  try {
    length = wasm.bjq_run(start, filter.length, data, document.length, output, outputLimit)
  } catch (error) {
    if (!(error instanceof WebAssembly.RuntimeError)) throw error
    throw Error('bjq stopped. Try a smaller result or a simpler filter.')
  }
  if (Math.abs(length) > outputLimit) throw Error('bjq output exceeds 512 KiB.')
  const bytes = new Uint8Array(wasm.memory.buffer, output, Math.abs(length))
  const result = new TextDecoder().decode(bytes)
  if (length < 0) throw Error(result || 'bjq filter failed.')
  return result
}

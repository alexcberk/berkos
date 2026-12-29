import {encode,loadTool} from './wasm.js'

async function parse(source,target) {
  const bytes = encode(source,'Blood source',64)
  const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
  const records = []
  function read(ptr,len) {
    return decoder.decode(new Uint8Array(wasm.memory.buffer,ptr >>> 0,len))
  }
  function berkos_record(start,end,kindPtr,kindLen,namePtr,nameLen) {
    records.push({start,end,kind:read(kindPtr,kindLen),name:read(namePtr,nameLen)})
    return 0
  }
  const wasm = await loadTool('blood-front',{berkos_record})
  const ptr = wasm.blood_alloc(bytes.length || 1,16) >>> 0
  if (!ptr) throw Error('Blood ran out of memory.')
  new Uint8Array(wasm.memory.buffer,ptr,bytes.length).set(bytes)
  const status = wasm.blood_front_run(ptr,bytes.length,target)
  if (status > 1 || (status && !records.length)) throw Error('Blood could not analyze this input.')

  // The parser stores namespaces separately and measures spans in UTF-8 bytes.
  const locations = [...records].sort((a,b)=>a.start-b.start)
  let cursor = 0, line = 1, column = 1
  for (const record of locations) {
    while (cursor < record.start && cursor < bytes.length) {
      const b = bytes[cursor++]
      if (b === 10 || (b === 13 && bytes[cursor] !== 10)) {
        line++
        column = 1
      } else if ((b & 0xc0) !== 0x80) column++
    }
    record.line = line
    record.column = column
  }
  if (status) throw Error(records.map(r=>r.line + ':' + r.column + ': ' + r.name).join('\n'))
  return records
}

export async function analyze(source) {
  const symbols = await parse(source,0)
  symbols.sort((a,b)=>a.start-b.start)
  return {
    outline:symbols.map(r=>r.line + '  ' + r.kind + (r.name ? ' ' + r.name : '')).join('\n'),
    symbols
  }
}

export const lower = source=>parse(source,1)

import {encode,loadTool} from './wasm.js'

export async function checkBlood(source) {
  const input = encode(source,'Blood source',64)
  const wasm = await loadTool('blood-semantic')
  const capacity = 16384
  const ptr = wasm.blood_alloc(input.length || 1,16) >>> 0
  const out = wasm.blood_alloc(capacity,16) >>> 0
  if (!ptr || !out) throw Error('Blood ran out of memory.')
  new Uint8Array(wasm.memory.buffer,ptr,input.length).set(input)
  const result = wasm.blood_semantic(ptr,input.length,out,capacity) >>> 0
  if (result > capacity) throw Error('Blood could not fit the diagnostic in the output buffer.')
  if (result < 2) {
    const output = 'Types and ownership checked.' + (result === 0 ? ' BIR verified.' : '')
    return {ok:true, bir:result === 0, output}
  }
  const diagnostic = new Uint8Array(wasm.memory.buffer,out,result)
  return {ok:false, bir:false, output:new TextDecoder().decode(diagnostic)}
}

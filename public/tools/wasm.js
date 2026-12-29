async function instantiate(name,env) {
  const url = new URL('./' + name + '.wasm',import.meta.url)
  if (url.protocol === 'file:') {
    const {readFile} = await import('node:fs/promises')
    return WebAssembly.instantiate(await readFile(url),{env})
  }
  const response = await fetch(url,{
    credentials:'omit', redirect:'error', signal:AbortSignal.timeout(14000)
  })
  if (!response.ok) throw Error('Could not load ' + name + '.')
  return WebAssembly.instantiateStreaming(response,{env})
}

export async function loadTool(name,env = {}) {
  const {instance} = await instantiate(name,env)
  instance.exports.__wasm_call_ctors?.()
  return instance.exports
}

const encoder = new TextEncoder()
export function encode(text, name, kib) {
  if (typeof text !== 'string') throw Error(name + ' must be text.')
  const limit = kib * 1024
  const bytes = text.length <= limit && encoder.encode(text)
  if (!bytes || bytes.length > limit) throw Error(name + ' exceeds ' + kib + ' KiB.')
  return bytes
}

// Text tools accept slice pairs and return one borrowed UTF-8 slice.
export async function runText(name,inputs,maxOutput) {
  let output
  function berkos_output(pointer,length) {
    if (length < 0 || length > maxOutput) throw Error(name + ' produced too much text.')
    const bytes = new Uint8Array(wasm.memory.buffer,pointer >>> 0,length)
    output = new TextDecoder('utf-8',{ignoreBOM:true}).decode(bytes)
    return 0
  }
  const wasm = await loadTool(name,{berkos_output})
  const args = inputs.flatMap(bytes=>{
    const pointer = wasm.blood_alloc(bytes.length || 1,16) >>> 0
    if (!pointer) throw Error(name + ' ran out of memory.')
    new Uint8Array(wasm.memory.buffer,pointer,bytes.length).set(bytes)
    return [pointer,bytes.length]
  })
  const status = wasm[name + '_run'](...args)
  if (status === 2 && name === 'bgrep') throw Error('Invalid or unsupported bgrep regular expression.')
  if (status || output === undefined) throw Error(name + ' could not process this input.')
  return output
}

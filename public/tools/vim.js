import {encode, loadTool} from './wasm.js'

const decoder = new TextDecoder('utf-8', {ignoreBOM:true, fatal:true})
const modes = ['normal', 'insert', 'command']
const actions = {1:'save', 2:'quit', 3:'saveQuit', 4:'forceQuit', 10:'saveIfChangedQuit', 11:'saveCopy'}
const messages = {
  5:'Buffer exceeds 64 KiB.', 6:'Unknown command.', 7:'Command exceeds 256 bytes.',
  8:'Pattern not found.', 9:'Nothing to undo.'
}
let ready

async function load() {
  const wasm = await loadTool('vim')
  const capacity = 65536, commandSize = 256, words = 15
  function allocate(size) {
    const ptr = wasm.blood_alloc(size, 16) >>> 0
    if (!ptr) throw Error('Cannot allocate editor buffer.')
    return ptr
  }
  const state = allocate(words * 4), buffer = allocate(capacity)
  const command = allocate(commandSize), input = allocate(capacity)
  const args = [state, words, buffer, capacity, allocate(capacity), capacity,
    allocate(capacity), capacity, command, commandSize, allocate(commandSize), commandSize]
  const bytes = (ptr, length) => new Uint8Array(wasm.memory.buffer, ptr, length)

  function frame(status) {
    const [size, pos, mode, length, prefix] = new Uint32Array(wasm.memory.buffer, state, words)
    const before = decoder.decode(bytes(buffer, pos))
    return {
      text:before + decoder.decode(bytes(buffer + pos, size - pos)), cursor:before.length,
      mode:modes[mode], command:decoder.decode(bytes(command, length)), prefix:prefix === 47 ? '/' : ':',
      action:actions[status], message:messages[status]
    }
  }

  return ({text, key, paste}) => {
    const op = text !== undefined ? 0 : paste !== undefined ? 2 : 1
    let value
    try {
      value = encode(text ?? paste ?? key, 'Editor input', 64)
    } catch (error) {
      if (op === 2 && typeof paste === 'string') return frame(5)
      throw error
    }
    bytes(input, value.length).set(value)
    return frame(wasm.vim_run(...args, op, input, value.length))
  }
}

export async function run(data) {
  ready ??= load()
  return (await ready)(data)
}

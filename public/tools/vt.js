import {loadTool} from './wasm.js'
// One instance and one input buffer per monitor worker. Blood owns each frame.
const limit = 32, fields = 6, nameSize = 16
const encoder = new TextEncoder(), decoder = new TextDecoder()
let ready

function color(packed) {
  if (packed >>> 24 === 3) return '#' + (packed & 0xffffff).toString(16).padStart(6, '0')
}

async function load() {
  let lines
  function vt_run(row, ptr, length, fg, bg, bold) {
    const text = decoder.decode(new Uint8Array(wasm.memory.buffer, ptr, length))
    lines[row].push({text, fg:color(fg), bg:color(bg), bold:!!bold})
    return 0
  }
  const wasm = await loadTool('vt',{vt_run})
  const ptr = wasm.blood_alloc(limit * (fields * 4 + nameSize), 16) >>> 0
  if (!ptr) throw Error('Cannot allocate VT input')
  const names = ptr + limit * fields * 4

  return ({processes, columns, rows, selected = 0}) => {
    const count = processes.length
    if (count > limit || !Number.isInteger(columns) || columns < 30 || columns > 120 ||
        !Number.isInteger(rows) || rows < 8 || rows > 48) throw Error('Invalid VT frame')
    const info = new Uint32Array(wasm.memory.buffer, ptr, count * fields)
    processes.forEach(({pid, name, mask, turns, paused, pages}, index) => {
      const bytes = new Uint8Array(wasm.memory.buffer, names + index * nameSize, nameSize)
      const {written} = encoder.encodeInto(name, bytes)
      info.set([pid, mask, turns, Number(paused), pages, written], index * fields)
    })
    lines = Array.from({length:rows}, () => [])
    const index = Math.max(0, Math.min(selected, count - 1))
    const first = wasm.vt_render(ptr, info.length, names, count * nameSize, columns, rows, index)
    if (first < 0) throw Error('VT rejected the process list')
    return {lines, first}
  }
}

export async function run(frame) {
  ready ??= load()
  return (await ready)(frame)
}

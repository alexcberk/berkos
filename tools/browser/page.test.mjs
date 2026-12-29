import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {setImmediate} from 'node:timers/promises'
import {createPage} from '../../public/guest/engine.js'

const asset = name => readFileSync(new URL('../../public/guest/' + name,import.meta.url))
const module = await WebAssembly.compile(asset('browser.wasm'))
const font = asset('web.ttf')
const decoder = new TextDecoder()

function reading(frame) {
  return [frame.status,frame.title,decoder.decode(frame.content)]
}

async function load(body) {
  const bytes = Buffer.from('HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: ' +
    Buffer.byteLength(body) + '\r\n\r\n' + body)
  const page = createPage(module,'https://example.test/',font,{width:361,height:587},
    25*65536,async()=>({status:200,bytes}))
  const frames = []
  let frame = page.first
  for (let i=0;i<16;i++) {
    if (frame.pixels) {
      frames.push(reading(frame))
      if (frame.content.length) return {page,frames}
    }
    await setImmediate()
    frame = page.input({type:'tick'})
  }
  assert.fail('The body did not appear within 16 turns.')
}

test('a frame before the first element yields to the page body', async t => {
  // Advance the clock so the first turn with headers ends before parsing.
  let time = 1000
  t.mock.method(performance,'now',()=>++time)
  const {frames} = await load('<!doctype html><title>Ready</title><p>Page content</p>')
  assert.deepEqual([frames[0],frames.at(-1)],[[200,'',''],[200,'Ready','Page content']])
})

test('reading text clears and recovers when a page removes and restores its root', async () => {
  const {page,frames} = await load(`<!doctype html><title>Ready</title><script>
    const root = document.documentElement
    document.onpointerdown = () => root.remove()
    window.onresize = () => { if (!document.documentElement) document.appendChild(root) }
  </script><button>Click me</button>`)
  const empty = page.input({type:'click',x:20,y:18})
  const restored = page.input({type:'resize',width:360,height:466})
  assert.deepEqual([frames.at(-1),reading(empty),reading(restored)],
    [[200,'Ready','Click me'],[200,'',''],[200,'Ready','Click me']])
})

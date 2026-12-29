import {createPage} from './engine.js'
import {spawnHost} from './live/hosts.js'

let frameLimit, page, busy

async function asset(name) {
  const response = await fetch(new URL(name,import.meta.url), {
    signal:AbortSignal.timeout(45000), redirect:'error', credentials:'omit'
  })
  if (!response.ok) throw Error('Could not load ' + name + '.')
  return response
}

async function frame(result) {
  const end = performance.now() + 44000
  while (result.waiting) {
    if (performance.now() > end) throw Error('The page took too long to respond.')
    await new Promise(resolve=>setTimeout(resolve,15))
    result = page.input({type:'tick'})
  }
  return result
}

async function execute(op, data) {
  if (op === 'start' && !frameLimit && data.name === 'renderer') {
    frameLimit = data.pages * 65536
    return {pid:data.pid,name:data.name}
  }
  if (op === 'document' && frameLimit && !page) {
    const address = new URL(data.url)
    if (address.protocol === 'https:' && !address.port && spawnHost(address.hostname)) {
      const {spawnPage} = await import('./live/session.mjs')
      page = await spawnPage(address.href,data.viewport,frameLimit,asset)
      return page.first
    }
    const [module, font] = await Promise.all([
      WebAssembly.compileStreaming(asset('browser.wasm')),
      asset('web.ttf').then(file=>file.arrayBuffer())
    ])
    page = createPage(module,data.url,new Uint8Array(font),data.viewport,frameLimit)
    return frame(page.first)
  }
  if (op === 'input' && page) return frame(page.input(data))
  throw Error('Page session unavailable.')
}

self.onmessage = async ({data:{id,op,data}}) => {
  if (busy) return self.postMessage({id,error:'A frame is already pending.'})
  busy = true
  try {
    const result = await execute(op,data)
    self.postMessage({id,result}, result.pixels ? [result.pixels,result.content.buffer] : [])
  } catch (error) {
    self.postMessage({id,error:error.message})
  } finally {
    busy = false
  }
}

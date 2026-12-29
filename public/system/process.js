// A dedicated worker owns each app's working memory, program state and input port.
// Only the packaged programs are loaded. The terminal never evals visitor text.
import catalog, {searchText} from '../content/catalog.js'
import {file} from './disk.js'
import {loadProgram, programSpec, toolOwners} from './machine.js'
let id, name, arena, parse, index, handoff
const plain = value => String(value || '').normalize('NFKC').toLocaleLowerCase('en')

function launch({app,payload={}}) {
  if (app === 'renderer' || Object.hasOwn(toolOwners,app) || !Object.hasOwn(programSpec,app))
    throw Error('Program not installed.')
  if (payload.id && !catalog.some(p=>p.id === payload.id)) throw Error('Project not found.')
  return {app,payload}
}
async function execute(op,data) {
  if (op === 'start' && !id) {
    id=data.pid
    name=data.name
    if (!Object.hasOwn(programSpec,name)) throw Error('Unknown program.')
    arena=new WebAssembly.Memory({initial:data.pages,maximum:data.pages})
    const bytes = new Uint8Array(arena.buffer)
    // Keep the private, packed catalog index inside this process's grant.
    const encoder=new TextEncoder()
    let at=0
    index=catalog.map(item=>{
      const title=plain(item.title)
      const info=encoder.encode(searchText(item))
      const start=at
      bytes.set(info,at)
      at+=info.length
      return {id:item.id,title,start,end:at}
    })
    if (name==='terminal') parse=await (await import('./shell.js')).createShell()
    return {pid:id,name}
  }
  if (!id) throw Error('Process has not started.')
  if (op==='launch') return launch(data)
  if (op==='search') {
    const decoder=new TextDecoder()
    const words=plain(data).trim().split(/\s+/)
    const found=[]
    for (const row of index) {
      const s=decoder.decode(new Uint8Array(arena.buffer,row.start,row.end-row.start))
      if (words.every(w=>s.includes(w))) found.push(row)
    }
    found.sort((a,b)=>Number(b.title.startsWith(words[0]))-Number(a.title.startsWith(words[0])))
    return found.map(row=>row.id)
  }
  if (op==='terminal' && name==='terminal') return parse(String(data).slice(0,2048))
  if (op==='install' && name==='terminal') return file(op,data)
  if (op==='handoff' && name==='collection') {
    handoff ??= await loadProgram('handoff','handoff_step',3)
    const samples = new Uint8Array(101)
    samples[0] = handoff(0,Number(data.delayed))
    for (let i=1; i<samples.length; i++) samples[i] = handoff(1,0)
    return samples
  }
  if ((programSpec[name][1] & 4) && ['save','read','remove','list'].includes(op)) return file(op,data)
  throw Error('Operation unavailable for this program.')
}
// Preserve message order across asynchronous disk activity.
let last=Promise.resolve()
self.onmessage=({data:{id,op,data}})=>{
  last=last.then(async()=>{
    try { self.postMessage({id,result:await execute(op,data)}) }
    catch (e) { self.postMessage({id,error:e.message}) }
  })
}

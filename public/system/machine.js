// Browser device adapter. No process has a reference to the supervisor arena.
export const programSpec = Object.freeze({
  welcome:   [1,83,1], collection:[2,83,3], browser:[3,115,4], player:[4,51,2],
  terminal:  [5,95,2], files:     [6,95,3], notes:  [7,31,2], monitor:[8,19,1],
  // Grants cover the message buffers. Each engine has a separate private heap.
  renderer:  [9,51,25], bsqlite:[10,19,129], vt:[11,19,4], bjq:[12,19,8],
  bgrep:    [13,19,4], bmd:[14,19,16], blood:[15,19,8], vim:[16,19,8],
  switchblade:[17,23,4]
})
export const toolOwners = Object.freeze({
  bsqlite:['terminal','files'], vt:['terminal'], bjq:['terminal'],
  bgrep:['terminal'], bmd:['notes'], blood:['terminal'], vim:['terminal'],
  switchblade:[] // The desktop owns the launcher, including when no app is open.
})
const SUPERVISOR = 1
const labels = Object.fromEntries(Object.entries(programSpec).map(([name,[kind]])=>[kind,name]))
const publicRead = 2, homeRead = 4, homeWrite = 8, windowPort = 16, network = 32, launch = 64

export async function loadProgram(name, entry, words) {
  const url = new URL('./' + name + '.wasm', import.meta.url)
  const request = await fetch(url,{signal:AbortSignal.timeout(15000)})
  if (!request.ok) throw Error('Cannot load ' + name)
  const {instance} = await WebAssembly.instantiate(await request.arrayBuffer(), {})
  const exports = instance.exports
  exports.__wasm_call_ctors?.()
  const ptr = exports.blood_alloc(words * 4, 16)
  if (!ptr) throw Error('No memory available for ' + name)
  new Uint32Array(exports.memory.buffer, ptr, words).fill(0)
  return (...args) => exports[entry](ptr, words, ...args) >>> 0
}

export async function boot() {
  const call = await loadProgram('berkos', 'berk_call', 784)
  const version = call(0,0,0,0,0)
  if (version !== 0x424b0001) throw Error('Incompatible supervisor image')
  const epoch = performance.now()
  const clients = new Map()
  const mail = new Map()
  const pending = new Map()
  const proc = (pid,field) => call(9,SUPERVISOR,pid,field,0)
  const can = (pid,bits) => call(4,pid,bits,0,0) === 1
  const value = index => call(11,SUPERVISOR,index,0,0)
  let next = 1
  let scheduled = false
  // The kernel determines which mailbox gets delivered at each step. The host
  // only owns structured payloads and the mapping from live PID to Worker.
  function dispatch() {
    scheduled = false
    for (let count = 0; count < 64; count++) {
      const target = call(6,1,0,0,0)
      if (!target) return
      const key = call(7,target,0,0,0)
      const msg = mail.get(key)
      mail.delete(key)
      if (!msg || msg.target !== target) continue
      if (target === SUPERVISOR) {
        const promise = pending.get(msg.data.id)
        if (!promise || promise.owner !== msg.source) continue
        pending.delete(msg.data.id)
        if (msg.data.error) promise.reject(Error(msg.data.error))
        else promise.resolve(msg.data.result)
      } else {
        const process = clients.get(target)
        try { process?.worker.postMessage(msg.data) }
        catch (error) { process.fail(error) }
      }
    }
    schedule()
  }
  function schedule() {
    if (!scheduled) { scheduled = true; queueMicrotask(dispatch) }
  }
  function send(source,target,data) {
    if (next >= 0xffffffff) throw Error('Restart to reset the message counter.')
    const handle = next++
    if (!call(5,source,target,handle,0)) throw Error('Mailbox unavailable')
    mail.set(handle,{source,target,data})
    schedule()
  }
  function close(pid) {
    const record = clients.get(pid)
    if (!record || !call(2,1,pid,0,0)) return false
    clients.delete(pid)
    record.worker.terminate()
    for (const [id, p] of pending) {
      if (p.owner === pid) {
        pending.delete(id)
        p.reject(new DOMException('Process ended', 'AbortError'))
      }
    }
    for (const [id, m] of mail) if (m.source === pid || m.target === pid) mail.delete(id)
    return true
  }
  function list() {
    const rows = []
    for (let i = 0; i < 32; ++i) {
      const pid = call(10,1,i,0,0)
      if (!pid) continue
      rows.push({pid, name:pid === 1 ? 'Supervisor' : labels[proc(pid,1)], mask:proc(pid,2),
        paused:proc(pid,3) === 2, queue:proc(pid,5), pages:proc(pid,6), turns:proc(pid,7)})
    }
    return rows.sort((a,b)=>a.pid-b.pid)
  }
  function spawn(name, onFault, requested) {
    if (!Object.hasOwn(programSpec,name)) throw Error('Unknown program')
    const [kind,grants,pages] = programSpec[name]
    const pid = call(1,1,kind,requested ?? grants,pages)
    if (!pid) throw Error('Close a window to free a process slot.')
    let worker
    try {
      const entry = name === 'renderer' ? '../guest/runtime.js' :
        Object.hasOwn(toolOwners,name) ? '../tools/worker.js' : './process.js'
      worker = new Worker(new URL(entry, import.meta.url), {type:'module',name:'BerkOS '+name+' #'+pid})
    } catch(e) {
      call(2,1,pid,0,0)
      throw e
    }
    const fail = error => {
      if (close(pid)) onFault(error.message || 'Worker stopped')
    }
    worker.onerror = fail
    worker.onmessageerror = fail
    worker.onmessage = ({data}) => {
      if (!clients.has(pid)) return
      // Identity is bound to this Worker, never taken from the message.
      try { send(pid,1,data) } catch (error) { fail(error) }
    }
    clients.set(pid,{worker,fail})
    const request = (op,data) => new Promise((resolve,reject)=>{
      const required = {
        start:windowPort, search:publicRead, handoff:publicRead, list:homeRead, terminal:windowPort,
        launch, save:homeWrite, read:homeRead, remove:homeWrite, install:name === 'terminal' && homeWrite,
        document:name === 'renderer' && (publicRead | windowPort | network),
        input:name === 'renderer' && (windowPort | network),
        invoke:Object.hasOwn(toolOwners,name) && (publicRead | windowPort)
      }[op]
      if (!required || !can(pid,required)) throw Error('Permission denied')
      const id = next
      send(1,pid,{id,op,data})
      const timeout = setTimeout(()=>{
        pending.delete(id)
        reject(Error(name === 'renderer' ? 'The page stopped responding.' :
          'Request timed out. Check any saved file before retrying.'))
      },op === 'document' ? 60000 : op === 'input' ? 46000 : 15000)
      pending.set(id,{owner:pid,
        resolve(value) { clearTimeout(timeout); resolve(value) },
        reject(error) { clearTimeout(timeout); reject(error) }
      })
    })
    const ready = request('start',{name,pages:proc(pid,6),pid})
    return Object.freeze({pid,ready,request, can:bits=>can(pid,bits), close:()=>close(pid),
      pause(yes) {
        const result = call(3,1,pid,yes ? 2 : 1,0)
        if (!yes) schedule()
        return result
      }})
  }
  return Object.freeze({version,spawn,list,
    stats:()=>({uptime:(performance.now()-epoch)/1000, count:value(2),pages:value(4),turns:value(5)})})
}

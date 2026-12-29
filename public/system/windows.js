import {loadProgram, toolOwners} from './machine.js'
import {apps, element, button, notify, readSetting, saveSetting} from './ui.js'
import {destination,route} from './routes.js'

function controls(win, compact, events) {
  const header = element('div','window-bar')
  const group = element('div','buttons')
  const title = element('h2','',apps[win.app].title)
  title.id = 'title-' + win.pid
  function control(text, action, kind) {
    const el = button('',action,kind)
    el.setAttribute('aria-label',text)
    el.title = text
    el.innerHTML = '<span aria-hidden="true"></span>'
    return el
  }
  group.append(
    control('Close',()=>events.close(win.pid),'close'),
    control('Minimize',()=>events.minimize(win.pid),'minimize'),
    control('Zoom',()=>events.zoom(win.pid),'zoom')
  )
  const actions = control('Window actions',e=>events.menu(e.currentTarget,win),'more')
  actions.setAttribute('aria-haspopup','menu')
  header.append(group,title,actions)
  header.addEventListener('dblclick',e=>{
    if (!compact() && !e.target.closest('button')) events.zoom(win.pid)
  })
  return {header,title}
}

export async function windowServer(machine, events) {
  const call = await loadProgram('desktop','window_call',264)
  const stage = document.getElementById('workspace')
  const snap = document.getElementById('snap')
  const windows = new Map()
  const children = new Map()
  let renderer
  const read = (pid,field) => call(8,pid,field,0,0)
  const active = () => call(9,0,0,0,0)
  const stack = () => Array.from(windows.values()).sort((a,b)=>read(b.pid,7)-read(a.pid,7))
  const current = () => windows.get(active())
  let compact = false
  let lastActive = 0
  let resizing
  let persistTimer
  let viewChanged

  function persist() {
    clearTimeout(persistTimer)
    if (!viewChanged) return
    // Never store worker identity, terminal text, note names, drafts or arbitrary URLs.
    const state = stack().reverse().map(win=>({
      route:win.route, rect:win.manual ? win.rect : null, hidden:read(win.pid,5), zoom:read(win.pid,6)
    }))
    saveSetting('sessionStorage','layout',state)
  }
  function changed() {
    viewChanged?.(current())
    clearTimeout(persistTimer)
    persistTimer = setTimeout(persist,250)
  }
  function paint(win, front) {
    const {pid, frame} = win
    const hidden = read(pid,5) || compact && pid !== front
    const zoomed = read(pid,6)
    if (win.pendingRect && !compact && !zoomed) {
      const [x,y,w,h] = win.rect
      call(3,pid,0,0,0)
      call(4,pid,w,h,0)
      call(3,pid,x,y,0)
      win.pendingRect = false
    }
    const rect = [1,2,3,4].map(field=>read(pid,field))
    if (!compact && !zoomed) win.rect = rect
    frame.hidden = !!hidden
    frame.classList.toggle('front',pid === front)
    frame.classList.toggle('zoomed',!!zoomed)
    frame.style.zIndex = read(pid,7)
    frame.style.transform = 'translate(' + rect[0] + 'px,' + rect[1] + 'px)'
    frame.style.width = rect[2] + 'px'
    frame.style.height = rect[3] + 'px'
    const zoom = frame.querySelector('.zoom')
    zoom.title = zoomed ? 'Restore size' : 'Zoom'
    zoom.setAttribute('aria-label',zoom.title)
  }
  function render(redirect = true) {
    const front = active()
    for (const win of windows.values()) paint(win,front)
    const win = windows.get(front)
    const switchTo = lastActive !== front
    lastActive = front
    events.changed(win,stack())
    if (win && switchTo) {
      win.activate?.()
      if (redirect && !win.frame.contains(document.activeElement)) {
        const focus = win.lastFocus
        if (focus?.isConnected && focus.getClientRects().length) focus.focus({preventScroll:true})
        else win.frame.focus({preventScroll:true})
      }
    }
    changed()
  }
  function display() {
    const width = stage.clientWidth, height = stage.clientHeight
    if (!width || !height) return
    compact = width < 740 || height < 420
    document.body.classList.toggle('compact',compact)
    call(0,0,width,height,Number(compact))
    if (!compact) {
      for (const win of windows.values()) {
        if (!win.manual) call(12,win.pid,...apps[win.app].size,win.index)
      }
    }
    render(false)
  }
  function focus(pid, redirect = true) {
    pid = children.get(pid)?.owner ?? pid
    if (!windows.has(pid) || !call(2,pid,0,0,0)) return false
    render(redirect)
    return true
  }
  function close(pid, discard = false) {
    if (children.has(pid)) {
      children.get(pid).stop('The process was ended from BerkOS.')
      return true
    }
    const win = windows.get(pid)
    if (!win) return false
    if (win.draft && !discard) {
      focus(pid)
      events.discard(win.title.textContent,()=>close(pid,true),win.activate)
      return false
    }
    if (resizing?.pid === pid) resizing.finish()
    win.controller.abort()
    call(7,pid,0,0,0)
    windows.delete(pid)
    win.process.close()
    win.frame.remove()
    render()
    if (!active()) events.returnFocus(win.app)
    return true
  }
  function minimize(pid) {
    if (!call(5,pid,0,0,0)) return
    render()
    if (!active()) events.returnFocus(windows.get(pid).app)
  }
  function hide() {
    call(10,0,0,0,0)
    render()
    document.querySelector('#shortcuts button')?.focus({preventScroll:true})
  }
  function zoom(pid) {
    if (!compact && call(6,pid,0,0,0)) render()
  }
  function tile(pid, right) {
    if (!compact && call(11,pid,Number(right),0,0)) {
      Object.assign(windows.get(pid),{manual:true,pendingRect:false})
      render()
    }
  }
  function arrange(pid, op, x, y) {
    const word = value=>Math.round(Math.max(0,Math.min(32768,value)))
    if (!call(op,pid,word(x),word(y),0)) return
    windows.get(pid).manual = true
    paint(windows.get(pid),active())
    changed()
  }
  function gesture(win, target, resizingWindow) {
    const {pid} = win
    target.addEventListener('pointerdown', e=>{
      if (compact || e.button !== 0 || !e.isPrimary || e.target.closest('button') || resizing || read(pid,6)) return
      e.preventDefault()
      const start = win.rect
      const origin = stage.getBoundingClientRect()
      target.setPointerCapture(e.pointerId)
      document.body.classList.add('dragging')
      let edge
      function move(event) {
        if (event.pointerId !== e.pointerId) return
        const dx = event.clientX - e.clientX, dy = event.clientY - e.clientY
        if (resizingWindow) return arrange(pid,4,start[2]+dx,start[3]+dy)
        arrange(pid,3,start[0]+dx,start[1]+dy)
        edge = event.clientX <= origin.left+10 ? 'left' : event.clientX >= origin.right-10 ? 'right' :
          event.clientY <= origin.top+5 ? 'top' : undefined
        snap.hidden = !edge
        snap.className = edge || ''
      }
      function finish(event) {
        if (event && event.pointerId !== e.pointerId) return
        target.removeEventListener('pointermove',move)
        target.removeEventListener('pointerup',finish)
        target.removeEventListener('lostpointercapture',finish)
        document.body.classList.remove('dragging')
        snap.hidden = true
        resizing = null
        if (event?.type !== 'pointerup' || !edge) return
        if (edge === 'top') zoom(pid)
        else tile(pid,edge === 'right')
      }
      resizing = {pid,finish}
      target.addEventListener('pointermove',move)
      target.addEventListener('pointerup',finish)
      target.addEventListener('lostpointercapture',finish)
    })
  }
  // Background processes share the owning window for focus and termination.
  function startChild(win, name, signal, onStop, grants) {
    win.controller.signal.throwIfAborted()
    signal.throwIfAborted()
    const child = machine.spawn(name,stop,grants)
    const lifetime = AbortSignal.any([win.controller.signal,signal])
    function release() {
      if (renderer?.pid === child.pid) renderer = undefined
      children.delete(child.pid)
      child.close()
    }
    function stop(message) {
      if (!children.has(child.pid)) return
      release()
      onStop?.(message)
    }
    lifetime.addEventListener('abort',release,{once:true})
    children.set(child.pid,{owner:win.pid,stop})
    return child
  }
  function startPage(win, address, signal, stop) {
    const url = new URL(address)
    if (!['http:','https:'].includes(url.protocol) || url.username || url.password || url.href.length > 8192)
      throw Error('Enter a web address without a username or password.')
    if (!win.process.can(64 | 16 | 32)) throw Error('Permission denied.')
    renderer?.stop('Another window started Blood Browser. You can launch it again here.')
    const child = startChild(win,'renderer',signal,stop,51)
    renderer = {pid:child.pid,stop}
    return Object.freeze({
      pid:child.pid,
      async load(viewport) {
        await child.ready
        signal.throwIfAborted()
        return child.request('document',{url:url.href,viewport})
      },
      input:event=>child.request('input',event)
    })
  }
  async function startTool(win, name, signal, stop) {
    if (!Object.hasOwn(toolOwners,name) || !toolOwners[name].includes(win.app) || !win.process.can(2 | 16))
      throw Error('This program cannot use that tool.')
    const child = startChild(win,name,signal,stop)
    await child.ready
    signal.throwIfAborted()
    return data=>child.request('invoke',data)
  }
  function context(win) {
    const {pid, process, controller, app} = win
    const signal = controller.signal
    const ctx = {
      pid, signal, request:process.request,
      close:()=>close(pid),
      setTitle(text) {
        if (signal.aborted) return
        win.title.textContent = text
        win.title.title = text
      },
      onActivate(handler) { win.activate = handler },
      async open(app,payload = {}) {
        try {
          const launch = await process.request('launch',{app,payload})
          if (!signal.aborted) return await open(launch.app,launch.payload)
        } catch (error) {
          if (!signal.aborted) notify(error.message)
        }
      }
    }
    if (app === 'browser') ctx.startPage = (...args)=>startPage(win,...args)
    if (Object.values(toolOwners).some(owners=>owners.includes(app))) {
      ctx.tool = async (name,data,cancel) => {
        const task = new AbortController()
        const life = cancel ? AbortSignal.any([task.signal,cancel]) : task.signal
        try {
          const run = await startTool(win,name,life)
          return await run(data)
        } finally { task.abort() }
      }
    }
    if (app === 'terminal') {
      ctx.switchblade = events.switchblade
      ctx.startVT = (life,stop)=>startTool(win,'vt',life,stop)
      ctx.startVim = (life,stop)=>startTool(win,'vim',life,stop)
      ctx.recover = ()=>{ if (win.draft) events.recover(win.draft) }
    }
    if (app === 'welcome') ctx.contact = events.contact
    if (app === 'notes' || app === 'terminal') ctx.setDraft = draft => win.draft = draft
    if (app === 'monitor' || app === 'terminal') Object.assign(ctx,{
      list:machine.list,stats:machine.stats,focus,kill:pid=>close(pid)
    })
    if (['collection','browser','player'].includes(app)) {
      ctx.setRoute = (payload,entry)=>{
        if (signal.aborted) return
        const name = route(app,payload)
        if (win.route === name && win.entry === entry) return
        win.route = name
        win.entry = entry
        if (win.mounted) changed()
      }
      ctx.onNavigate = handler=>win.navigate = handler
    }
    return Object.freeze(ctx)
  }
  async function open(app, payload = {}, saved) {
    if (!Object.hasOwn(apps,app)) return
    const spec = apps[app]
    const name = route(app,payload)
    const match = !saved && !payload.query && !['terminal','files','notes','browser'].includes(app) &&
      stack().find(w=>w.route === name)
    if (match) return focus(match.pid)
    let win
    function failed(message) {
      if (win?.draft) events.recover(win.draft)
      if (win) close(win.pid,true)
      notify(spec.title + ' couldn’t start or stopped responding. ' + message)
    }
    try {
      const process = machine.spawn(app,e=>failed(e))
      const {pid} = process
      const frame = element('section','window')
      const controller = new AbortController()
      win = {pid,app,process,frame,controller,route:name,index:windows.size}
      const bounds = saved?.rect
      const rect = Array.isArray(bounds) && bounds.length === 4 && bounds.every(n=>Number.isInteger(n) && n>=0 && n<=32768) ? bounds : null
      if (!call(1,pid,rect?.[2] || spec.size[0],rect?.[3] || spec.size[1],0)) {
        process.ready.catch(()=>{})
        process.close()
        throw Error('This process has no available window.')
      }
      windows.set(pid,win)
      if (rect) {
        win.pendingRect = true
        win.manual = true
        win.rect = rect
      }
      if (saved?.zoom) call(6,pid,0,0,0)
      if (saved?.hidden) call(5,pid,0,0,0)
      const {title,header} = controls(win,()=>compact,{close,minimize,zoom,menu:events.menu})
      win.title = title
      frame.tabIndex = -1
      frame.setAttribute('aria-labelledby',title.id)
      frame.dataset.app = app
      const grip = element('div','grip')
      const root = element('div','surface')
      frame.append(header,root,grip)
      frame.addEventListener('pointerdown',()=>{ if (active() !== pid) focus(pid,false) },true)
      frame.addEventListener('focusin',e=>{
        if (root.contains(e.target)) win.lastFocus = e.target
        if (active() !== pid) focus(pid,false)
      })
      gesture(win,header,false)
      gesture(win,grip,true)
      stage.append(frame)
      render()
      const deadline = AbortSignal.timeout(15000)
      const [module] = await Promise.race([
        Promise.all([import('../apps/' + app + '.js'),process.ready]),
        new Promise((_,reject)=>deadline.addEventListener('abort',()=>reject(Error('Launch timed out.')),{once:true,signal:controller.signal}))
      ])
      if (controller.signal.aborted) return
      if ((app === 'browser' || app === 'player') && !process.can(32)) throw Error('Network permission denied.')
      module.mount(root,context(win),payload)
      win.mounted = true
      changed()
      return pid
    } catch (error) {
      if (!win?.controller.signal.aborted) failed(error.message)
    }
  }
  function launch(app) {
    const win = stack().find(w=>w.app === app)
    if (win) return focus(win.pid)
    return open(app)
  }
  function step(delta = 1) {
    const order = Array.from(windows.keys())
    if (!order.length) return
    const index = order.indexOf(active())
    focus(order[(index+delta+order.length) % order.length])
  }
  function navigate(target,state = {}) {
    const [app,payload] = target
    if (app === 'desktop') return hide()
    const name = route(app,payload)
    const previous = windows.get(state.pid)
    if (previous?.app === app && (previous.route === name || previous.navigate)) {
      focus(previous.pid)
      if (previous.route !== name || app === 'browser') previous.navigate?.(payload,state.entry)
      return
    }
    const win = stack().find(w=>w.route === name)
    if (win) return focus(win.pid)
    return open(app,payload)
  }
  async function restore(remember,target,onView) {
    const saved = remember && readSetting('sessionStorage','layout')
    // An explicit link wins over a remembered layout. Only its selected
    // browser view may start a network request on reload.
    if (Array.isArray(saved) && saved.length && saved.length <= 31) {
      for (const state of saved) {
        if (typeof state?.route !== 'string') continue
        const view = destination(state.route)
        if (!view || !Object.hasOwn(apps,view[0])) continue
        if (view[0] === 'browser') {
          if (target?.[0] === 'browser' && state === saved.at(-1)) view[1] = target[1]
          else view[1] = {}
        }
        await open(...view,state)
      }
    }
    if (target) await navigate(target)
    else if (!windows.size) await open('terminal')
    viewChanged = onView
    changed()
  }
  display()
  new ResizeObserver(display).observe(stage)
  window.addEventListener('beforeunload',event=>{
    if (events.hasRecovery() || stack().some(win=>win.draft)) {
      event.preventDefault()
      event.returnValue = true
    }
  })
  window.addEventListener('pagehide',persist)
  window.addEventListener('blur',()=>setTimeout(()=>{
    const frame = document.activeElement
    if (frame?.tagName !== 'IFRAME') return
    const owner = stack().find(win=>win.frame.contains(frame))
    if (owner && owner.pid !== active()) focus(owner.pid,false)
  },0))
  return {current,stack,open,launch,close,minimize,hide,focus,zoom,tile,step,restore,navigate,
    compact:()=>compact, zoomed:pid=>!!read(pid,6),
    adjust(pid,dx,dy,resize) {
      const [x,y,w,h] = windows.get(pid).rect
      if (resize) arrange(pid,4,w+dx,h+dy)
      else arrange(pid,3,x+dx,y+dy)
    }}
}

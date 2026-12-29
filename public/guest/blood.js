function viewport(canvas) {
  const width = Math.max(300,canvas.clientWidth)
  const height = Math.max(180,canvas.clientHeight)
  const ratio = Math.min(1,1152/width,960/height,Math.sqrt(403200/(width*height)))
  return {
    width: Math.max(300, Math.floor(width*ratio)),
    height: Math.max(180, Math.floor(height*ratio)),
  }
}

export async function mount(root, { signal, url, onDocument, onNewTab, startPage, onControls, onStatus, onError }) {
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label','Blood Browser page. Click to interact, type or scroll.')
  canvas.setAttribute('aria-busy','true')
  const context = canvas.getContext('2d', {alpha:false})
  if (!context) throw Error('No display context available.')
  const page = startPage(url,signal,onError)
  const reading = document.createElement('div')
  reading.className = 'bkweb-reading'
  reading.id = 'reading-' + page.pid
  reading.setAttribute('aria-live','polite')
  canvas.setAttribute('aria-describedby',reading.id)
  root.append(canvas,reading)
  const decode = new TextDecoder()
  let status = 'Blood Browser', clock, interval = 60, lastCode
  const queue = []
  const contacts = new Map(), keys = new Map()
  let direct = false, hover = false
  let busy = true, drawn, desired, resizeTimer, overloaded = false

  function display({width,height,pixels,content,title,url,status:code,loading,idle,newTab,direct:raw,hover:tracks}, target) {
    if (newTab) return onNewTab(newTab)
    if (code) lastCode = code
    const label = 'Blood Browser · ' + (loading || !lastCode ? 'Loading' : 'HTTP ' + lastCode)
    if (!overloaded && status !== label) onStatus(label)
    status = label
    if (!idle) {
      if (direct && !raw) releaseAll()
      direct = raw
      hover = tracks
    }
    interval = direct ? 12 : loading ? 60 : idle ? 220 : 85
    if (idle) return
    if (width !== target.width || height !== target.height || pixels.byteLength !== width * height * 4)
      throw Error('Unexpected page dimensions.')
    if (width !== canvas.width || height !== canvas.height) {
      canvas.width = width
      canvas.height = height
    }
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0)
    const text = decode.decode(content)
    if (text !== reading.textContent) reading.textContent = text
    onDocument(url,title)
    drawn = target
    if (!resizing()) canvas.removeAttribute('aria-busy')
  }
  function resizing() {
    // Each observation has its own identity, even when A → B → A ends at
    // the old dimensions. Wait for the frame belonging to the last resize.
    return !drawn || drawn !== desired
  }
  // Keep one kernel message in flight. Merge consecutive viewport changes or
  // wheel ticks without ever reordering a keystroke or click.
  function schedule() {
    clearTimeout(clock)
    if (signal.aborted) return
    clock = setTimeout(()=>{
      if (!canvas.getClientRects().length || document.hidden) { interval = 650; return schedule() }
      submit({type:'tick'})
    }, interval)
  }
  async function pump() {
    if (busy || signal.aborted) return
    busy = true
    clearTimeout(clock)
    try {
      while (queue.length && !signal.aborted) {
        const event = queue.shift()
        const frame = await page.input(event)
        if (!signal.aborted) display(frame,event.type === 'resize' ? event : drawn)
      }
      if (overloaded && !signal.aborted) {
        overloaded = false
        onStatus(status)
      }
    } catch (error) {
      if (!signal.aborted) onError(error.message)
    } finally {
      busy = false
      schedule()
    }
  }
  function submit(event) {
    if (signal.aborted) return
    const last = queue.at(-1)
    if (event.type === 'wheel' && last?.type === 'wheel') {
      last.dy = Math.max(-4000,Math.min(4000,last.dy + event.dy))
    } else if ((event.type === 'pointermove' || event.type === 'move') && last?.type === event.type && last.id === event.id) {
      queue[queue.length-1] = event
    } else if (event.type === 'resize' && last?.type === 'resize') {
      queue[queue.length-1] = event
    } else {
      // Reserve one release for every held input, plus a final resize.
      if (queue.length + keys.size + contacts.size >= 63 && event.type !== 'resize') {
        if (!overloaded) onStatus('Input full · last action skipped')
        overloaded = true
        return false
      }
      queue.push(event)
    }
    pump()
    return true
  }
  const observer = new ResizeObserver(()=>{
    if (!canvas.clientWidth || !canvas.clientHeight) return
    const next = viewport(canvas)
    if (next.width === desired.width && next.height === desired.height) return
    releaseAll()
    desired = {type:'resize',...next}
    canvas.setAttribute('aria-busy','true')
    clearTimeout(resizeTimer)
    resizeTimer = setTimeout(()=>submit(desired),85)
  })
  signal.addEventListener('abort',()=>{
    clearTimeout(resizeTimer)
    clearTimeout(clock)
    queue.length = 0
    observer.disconnect()
    canvas.remove()
    reading.remove()
  }, {once:true})

  function position(event) {
    if (resizing()) return
    const rect = canvas.getBoundingClientRect()
    const scale = Math.min(rect.width / drawn.width,rect.height / drawn.height)
    if (scale <= 0) return
    const x = Math.floor((event.clientX-rect.left-rect.width/2)/scale+drawn.width/2)
    const y = Math.floor((event.clientY-rect.top-rect.height/2)/scale+drawn.height/2)
    if (x >= 0 && y >= 0 && x < drawn.width && y < drawn.height) return {x,y}
  }
  // A page that disables touch panning on its root owns the gesture. Keep
  // the usual tap and scroll behavior on documents that leave panning on.
  canvas.onpointerdown = event=>{
    if (!direct || event.button !== 0 || contacts.has(event.pointerId) || contacts.size >= 10) return
    const at = position(event)
    if (!at) return
    event.preventDefault()
    canvas.focus({preventScroll:true})
    const id = event.pointerType === 'mouse' ? 1 : event.pointerId + 2
    const point = {...at,id,primary:event.isPrimary}
    contacts.set(event.pointerId,point)
    if (!submit({type:'pointerdown',...point})) return contacts.delete(event.pointerId)
    // A short touch may already have ended before capture is requested.
    try { canvas.setPointerCapture(event.pointerId) } catch {}
  }
  canvas.onpointermove = event=>{
    const point = contacts.get(event.pointerId)
    if (!point && hover && event.pointerType === 'mouse' && !event.buttons) {
      const at = position(event)
      if (at) submit({type:'move',...at})
      return
    }
    const at = point && position(event)
    if (!at || point.x === at.x && point.y === at.y) return
    Object.assign(point,at)
    submit({type:'pointermove',...point})
  }
  function releasePointer(id,type,at) {
    const point = contacts.get(id)
    if (!point) return
    contacts.delete(id)
    submit({type,...point,...at})
  }
  canvas.onpointerup = event=>releasePointer(event.pointerId,'pointerup',position(event))
  canvas.onpointercancel = canvas.onlostpointercapture = event=>releasePointer(event.pointerId,'pointercancel')
  function releaseKey(code) {
    const key = keys.get(code)
    if (!key) return
    keys.delete(code)
    submit({type:'keyup',key,code})
  }
  function releaseAll() {
    for (const id of contacts.keys()) releasePointer(id,'pointercancel')
    for (const code of keys.keys()) releaseKey(code)
  }
  canvas.onblur = releaseAll
  window.addEventListener('blur',releaseAll,{signal})
  canvas.onclick = event=>{
    if (direct && event.detail) return
    canvas.focus({preventScroll:true})
    const at = position(event)
    if (at) submit({type:'click',...at})
  }
  function scroll(dy, at) {
    if (resizing()) return
    const center = {x:Math.floor(drawn.width/2),y:Math.floor(drawn.height/2)}
    submit({type:'wheel',...at || center,dy:Math.round(dy)})
  }
  canvas.addEventListener('wheel',event=>{
    event.preventDefault()
    const unit = [1,16,canvas.height][event.deltaMode] ?? 1
    scroll(event.deltaY * unit,position(event))
  }, {passive:false})
  let touch
  canvas.ontouchstart = event=>{
    touch = !direct && event.touches.length === 1 ? event.touches[0].clientY : undefined
  }
  canvas.addEventListener('touchend',event=>{
    if (touch === undefined) return
    const dy = touch - event.changedTouches[0].clientY
    touch = undefined
    if (Math.abs(dy) < 12) return
    event.preventDefault()
    scroll(Math.sign(dy) * Math.min(canvas.height-40,Math.abs(dy)))
  }, {passive:false})
  function press(key) { submit({type:'key',key}) }
  canvas.onkeyup = event=>releaseKey(event.code)
  canvas.onkeydown = event=>{
    const key = event.key
    if (event.metaKey || event.ctrlKey || event.altKey || key === 'Tab') return
    event.preventDefault()
    event.stopPropagation()
    if (direct && event.code && !resizing()) {
      if (event.repeat || keys.has(event.code) || keys.size >= 12 ||
          new TextEncoder().encode(key + event.code).length > 32) return
      keys.set(event.code,key)
      if (!submit({type:'keydown',key,code:event.code})) keys.delete(event.code)
      return
    }
    if (key === 'PageDown') return scroll(canvas.height * .8)
    if (key === 'PageUp') return scroll(-canvas.height * .8)
    if (event.repeat && (busy && !drawn || queue.length >= 4)) return
    if ([...key].length === 1 || ['Enter','Backspace','Delete','ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End','Escape','F2'].includes(key))
      press(key)
  }
  onControls(press)
  const initial = viewport(canvas)
  desired = initial
  observer.observe(canvas)
  onStatus('Blood Browser · Connecting…')
  const first = await page.load(initial)
  signal.throwIfAborted()
  display(first,initial)
  busy = false
  pump()
  if (!overloaded) onStatus(status)
}

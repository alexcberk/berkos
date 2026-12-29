import {button,element} from '../system/ui.js'

export function processView(root,ctx,done) {
  const life = new AbortController()
  const {signal} = life
  const screen = element('section','bk-vt')
  const display = element('div','bk-vt-display','Starting Blood VT…')
  display.tabIndex = 0
  display.setAttribute('role','listbox')
  display.setAttribute('aria-label','Running processes. Arrow keys to select, Enter to focus, Q to quit.')
  const gauge = element('span','bk-vt-cell','0')
  gauge.setAttribute('aria-hidden','true')
  const actions = element('div','bk-vt-actions')
  const focus = button('Focus',activate)
  const up = button('↑',()=>move(-1))
  const down = button('↓',()=>move(1))
  up.setAttribute('aria-label','Previous process')
  down.setAttribute('aria-label','Next process')
  actions.append(up,down,focus,button('Quit',()=>close()))
  screen.append(display,gauge,actions)
  root.append(screen)
  display.focus({preventScroll:true})

  let run, timer, rendering = false, refresh = false
  let selected = ctx.pid
  const observer = new ResizeObserver(redraw)
  observer.observe(display)
  ctx.signal.addEventListener('abort',()=>close(),{signal,once:true})
  document.addEventListener('visibilitychange',redraw,{signal})
  function close(error) {
    if (signal.aborted) return
    life.abort()
    clearTimeout(timer)
    observer.disconnect()
    screen.remove()
    if (!ctx.signal.aborted) done(error)
  }
  function move(by) {
    const rows = ctx.list()
    const at = rows.findIndex(row=>row.pid === selected)
    selected = rows[Math.max(0,Math.min(rows.length-1,at+by))].pid
    redraw()
  }
  function activate() {
    if (selected !== 1) ctx.focus(selected)
  }
  screen.onkeydown = event=>{
    if (event.metaKey || event.altKey) return
    const key = event.key
    if (key === 'ArrowUp' || key === 'k') move(-1)
    else if (key === 'ArrowDown' || key === 'j') move(1)
    else if (key === 'Home') move(-32)
    else if (key === 'End') move(32)
    else if (key === 'Enter' && event.target === display) activate()
    else if (key.toLowerCase() === 'q' || key === 'Escape' || event.ctrlKey && key === 'c') close()
    else return
    event.preventDefault()
    event.stopPropagation()
  }
  function paint({lines,first},processes,at) {
    const fragment = document.createDocumentFragment()
    for (const [y,runs] of lines.entries()) {
      const row = element('div')
      const item = y >= 2 && y < lines.length-2 && processes[first+y-2]
      if (item) {
        row.id = 'vt-' + ctx.pid + '-' + item.pid
        row.setAttribute('role','option')
        row.setAttribute('aria-selected',String(item.pid === at))
        row.setAttribute('aria-label',item.name + ' PID ' + item.pid + ', mask ' + item.mask + ', ' + item.pages + ' pages')
        if (item.pid === at) display.setAttribute('aria-activedescendant',row.id)
        row.onclick = () => {
          selected = item.pid
          display.focus({preventScroll:true})
          redraw()
        }
      } else row.setAttribute('aria-hidden','true')
      for (const {text,fg,bg,bold} of runs) {
        const span = element('span','',text)
        if (fg) span.style.color = fg
        if (bg) span.style.background = bg
        if (bold) span.style.fontWeight = 'bold'
        row.append(span)
      }
      fragment.append(row)
    }
    display.replaceChildren(fragment)
    focus.disabled = at === 1
  }
  async function redraw() {
    if (!run || signal.aborted) return
    clearTimeout(timer)
    if (rendering) { refresh = true; return }
    if (!display.clientWidth || document.hidden) return
    const cell = gauge.getBoundingClientRect()
    const columns = Math.min(120,Math.max(30,Math.floor(display.clientWidth/cell.width)))
    const rows = Math.min(48,Math.max(8,Math.floor(display.clientHeight/cell.height)))
    const processes = ctx.list()
    if (!processes.some(row=>row.pid === selected)) selected = ctx.pid
    const index = processes.findIndex(row=>row.pid === selected)
    rendering = true
    try {
      const frame = await run({processes,columns,rows,selected:index})
      if (!signal.aborted) paint(frame,processes,processes[index].pid)
    } catch (error) { close(error.message) }
    finally {
      rendering = false
      if (!signal.aborted) timer = setTimeout(redraw,refresh ? 0 : 1200)
      refresh = false
    }
  }
  ctx.startVT(signal,close).then(invoke=>{ run = invoke; redraw() },error=>close(error.message))
  return display
}

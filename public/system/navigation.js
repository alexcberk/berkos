import {destination,panels,route,viewTitle} from './routes.js'
import {notify} from './ui.js'

function readAddress() {
  const legacy = location.hash && destination(location.hash.slice(1))
  return legacy || destination(location.pathname.slice(1))
}

export async function connectHistory(desktop,remember,dialogs) {
  const sheet = document.getElementById('sheet')
  const session = crypto.randomUUID()
  const canonical = document.querySelector('link[rel="canonical"]')
  const website = new URL(canonical.href).origin
  const shareUrl = document.querySelector('meta[property="og:url"]')
  const shareTitle = document.querySelector('meta[property="og:title"]')
  let following = true
  let underlay
  function activePanel() {
    if (sheet.open && sheet.classList.contains('launcher')) return 'switchblade'
    if (sheet.open && sheet.classList.contains('credits')) return 'credits'
  }
  function write(win,replace = false) {
    if (following) return
    const panel = activePanel()
    const name = panel || win?.route || 'desktop'
    let previous = history.state
    if (panel && previous?.session === session && !Object.hasOwn(panels,previous.route))
      underlay = {state:previous,path:location.pathname}
    // Restore the window's entry before a launcher selection opens another app.
    if (!panel && underlay) {
      previous = underlay.state
      history.replaceState(previous,'',underlay.path)
      underlay = undefined
      replace = previous.route === name
    }
    const pid = win?.pid, entry = win?.entry
    const same = previous?.session === session && previous.route === name
    if (!replace && same && previous.pid === pid && previous.entry === entry) return
    const path = name === 'terminal' && location.pathname === '/' && !location.hash ? '/' : '/'+name
    const state = {session,route:name,pid,entry}
    // The launcher and credits are temporary overlays. Dismissing them
    // should not add another step to the host browser's Back button.
    if (replace || same || panel || Object.hasOwn(panels,previous?.route))
      history.replaceState(state,'',path)
    else history.pushState(state,'',path)
    shareTitle.content = document.title = viewTitle(path === '/' ? '' : name)
    shareUrl.content = canonical.href = website+path
  }
  function follow() {
    const target = readAddress()
    const state = history.state
    underlay = undefined
    following = true
    try {
      if (activePanel()) sheet.close()
      if (target && Object.hasOwn(panels,target[0])) dialogs[target[0]]()
      else if (target || !location.hash) desktop.navigate(target || ['terminal',{}],
        state?.session === session ? state : undefined)
      else notify('Unknown desktop link.')
    } finally {
      following = false
      write(desktop.current(),true)
    }
  }
  const target = readAddress()
  const panel = target && Object.hasOwn(panels,target[0])
  const reload = target && history.state?.route === route(...target)
  await desktop.restore(remember && (!target || reload),panel ? null : target,write)
  if (panel) dialogs[target[0]]()
  following = false
  write(desktop.current(),true)
  new MutationObserver(()=>write(desktop.current())).observe(sheet,{attributes:true,attributeFilter:['open']})
  window.addEventListener('popstate',follow)
  window.addEventListener('hashchange',()=>{ if (location.hash) follow() })
}

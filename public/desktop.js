import {showSwitchblade} from './system/switchblade.js'
import {boot} from './system/machine.js'
import {windowServer} from './system/windows.js'
import {connectHistory} from './system/navigation.js'
import {linkTo} from './system/routes.js'
import {apps,sections,icon,button,element,notify} from './system/ui.js'
import {about,clockMenu,contact as contactPanel,copyLink,credits,discard,guide,hasRecovery,menu,recover,recoverDrafts,reopen,settings} from './system/panels.js'

const byId = id=>document.getElementById(id)
const appButtons = new Map()
const menuIsOpen = ()=>byId('sheet').open || byId('popup').matches(':popover-open')
let desktop, machine
const switchblade = (query='')=>showSwitchblade(desktop,machine,query)
const contact = ()=>contactPanel(desktop)

function changed(front, stack) {
  for (const [app,node] of appButtons) {
    const count = stack.filter(win=>win.app === app).length
    node.classList.toggle('running',count > 0)
    node.classList.toggle('active',front?.app === app)
    node.setAttribute('aria-description',count ? (count === 1 ? 'Running' : count+' windows') : 'Launch app')
    if (front?.app === app) node.setAttribute('aria-current','true')
    else node.removeAttribute('aria-current')
  }
}
function windowRows(stack) {
  return stack.map(win=>[win.title.textContent,()=>desktop.focus(win.pid),
    win === desktop.current() ? '✓' : win.frame.hidden ? '–' : '',win.app])
}
function windowMenu(owner, win = desktop.current()) {
  const items = []
  if (win) {
    const {pid,app} = win
    items.push(['Copy link to this view',()=>copyLink(linkTo(win.route))])
    if (['browser','files','terminal','notes'].includes(app)) items.push(['New ' + (app === 'notes' ? 'note' : 'window'),()=>desktop.open(app)])
    items.push(['Minimize',()=>desktop.minimize(pid),'Alt ↓'])
    if (!desktop.compact()) items.push(
      [desktop.zoomed(pid) ? 'Restore size' : 'Zoom',()=>desktop.zoom(pid),'Alt ↑'],
      ['Tile left',()=>desktop.tile(pid,false),'Alt ←'],
      ['Tile right',()=>desktop.tile(pid,true),'Alt →'])
    items.push(['Close',()=>desktop.close(pid)],null)
  }
  items.push(['Show desktop',()=>desktop.hide(),'Alt D'])
  const stack = desktop.stack()
  if (stack.length) items.push(null,'Open windows',...windowRows(stack))
  else items.push(['Open Welcome',()=>desktop.open('welcome')])
  menu(owner,items)
}
function exploreRows() {
  return Object.entries(sections).map(([key,title])=>[title,()=>desktop.open('collection',{section:key}),null,key])
}
function applications() {
  return Object.entries(apps).map(([key,info])=>[info.title,()=>desktop.launch(key),null,key])
}
function systemMenu() {
  menu(byId('system'),[
    ...(hasRecovery() ? [['Recover unsaved changes',recoverDrafts],null] : []),
    ['About BerkOS',about],['Open Source Credits',credits],['About Alex',()=>desktop.launch('welcome')],['Get in touch',contact],null,
    ['Switchblade',switchblade,'/'],['Desktop settings',settings],['Using the desktop',guide],null,
    ['Open windows',()=>windowMenu(byId('system'))],['Show desktop',()=>desktop.hide(),'Alt D'],null,
    ...applications()
  ])
}
function dock() {
  for (const [app,{title}] of Object.entries(apps)) {
    const node = button('',()=>desktop.launch(app))
    node.setAttribute('aria-label',title)
    node.append(icon(app))
    node.addEventListener('contextmenu',e=>{
      e.preventDefault()
      const windows = desktop.stack().filter(win=>win.app === app)
      menu(node,[
        [windows.length ? 'Open '+title : 'Launch '+title,()=>desktop.launch(app)],
        ...(['browser','notes','terminal','files'].includes(app) ? [['New window',()=>desktop.open(app)]] : []),
        ...windowRows(windows)
      ])
    })
    appButtons.set(app,node)
    if (app === 'files') byId('dock').append(element('hr'))
    byId('dock').append(node)
  }
  for (const [key,title] of Object.entries(sections)) {
    const node = button('',()=>desktop.open('collection',{section:key}))
    node.append(icon(key),element('span','',title))
    byId('shortcuts').append(node)
  }
}
function keyboard(event) {
  if (event.defaultPrevented || event.isComposing || menuIsOpen()) return
  const key = event.key.toLowerCase()
  const text = event.target.closest('textarea,input,select,[contenteditable]')
  const win = desktop.current()
  const alt = event.altKey && !event.metaKey
  if (((event.metaKey || event.ctrlKey) && key === 'k') || !text && key === '/') switchblade()
  else if (!text && key === '?') guide()
  else if (event.ctrlKey && event.code === 'Backquote') desktop.step(event.shiftKey?-1:1)
  else if (alt && event.code === 'KeyD' && !text) desktop.hide()
  else if (win && alt && key.startsWith('arrow') && !text) {
    const right = key === 'arrowright', down = key === 'arrowdown'
    if (event.shiftKey || event.ctrlKey) {
      if (desktop.compact() || desktop.zoomed(win.pid)) return
      desktop.adjust(win.pid,right ? 20 : key === 'arrowleft' ? -20 : 0,down ? 20 : key === 'arrowup' ? -20 : 0,event.ctrlKey)
    } else if (down) desktop.minimize(win.pid)
    else if (desktop.compact()) return
    else if (key === 'arrowup') desktop.zoom(win.pid)
    else desktop.tile(win.pid,right)
  } else return
  event.preventDefault()
}

async function start() {
  machine = await boot()
  dock()
  byId('desktop').hidden = false
  desktop = await windowServer(machine,{
    changed, menu:windowMenu, discard, recover, hasRecovery, contact, switchblade,
    returnFocus:app=>appButtons.get(app)?.focus({preventScroll:true})
  })
  byId('boot').remove()
  const bindings = {
    system:systemMenu,
    explore:()=>menu(byId('explore'),[...exploreRows(),null,
      ['SkyLine',()=>desktop.open('collection',{id:'skyline'})],
      ['Projects',()=>desktop.open('collection')],['Get in touch',contact]]),
    'window-menu':()=>windowMenu(byId('window-menu')),
    help:()=>menu(byId('help'),[['Using the desktop',guide,'?'],['Switchblade',switchblade,'/'],['About BerkOS',about],['Open Source Credits',credits],['Get in touch',contact]]),
    search:()=>switchblade(), preferences:settings, clock:clockMenu
  }
  for (const [id,action] of Object.entries(bindings)) {
    byId(id).onclick = action
    byId(id).setAttribute('aria-haspopup',['search','preferences','clock'].includes(id)?'dialog':'menu')
  }
  byId('workspace').addEventListener('contextmenu',event=>{
    if (event.target.closest('.window,button')) return
    event.preventDefault()
    menu(null,[
      ['New note',()=>desktop.open('notes')],['Switchblade',switchblade,'/'],
      ['Desktop settings',settings],['Show desktop',()=>desktop.hide()],null,...exploreRows()
    ],{left:event.clientX,top:event.clientY,bottom:event.clientY})
  })
  window.addEventListener('keydown',keyboard)
  await connectHistory(desktop,reopen(),{switchblade,credits})
}
start().catch(error=>{
  const card = byId('boot')
  if (!card) return notify(error.message)
  byId('desktop').hidden = true
  card.querySelector('[role=status]').textContent = 'Couldn’t start BerkOS. ' + error.message
  card.append(button('Try again',()=>location.reload(),'primary'))
})

import {contacts,contactLink,email} from './contact.js'
import {button, element, exportFile, exportText, icon, notify, readSetting, saveSetting} from './ui.js'

const byId = id=>document.getElementById(id)
const popup = byId('popup')
const sheet = byId('sheet')
const clock = byId('clock')
const preferences = {...readSetting('localStorage','preferences')}
const scenes = {coast:'Lowcountry',island:'Harbor',ink:'Deep teal'}
const timeZone = 'America/New_York'
const shortDate = new Intl.DateTimeFormat('en-US',{weekday:'short',month:'short',day:'numeric',timeZone})
const time = new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit',timeZone})
export const useKeys = navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'
let owner
const drafts = new Set()

function updateClock() {
  const now = new Date()
  clock.replaceChildren(element('span','',shortDate.format(now)),document.createTextNode(time.format(now)))
}
function applySettings() {
  document.body.dataset.scene = Object.hasOwn(scenes,preferences.scene) ? preferences.scene : 'coast'
  document.body.classList.toggle('still',!!preferences.still)
}
applySettings()
updateClock()
setInterval(updateClock,15000)
export const reopen = () => preferences.reopen === true

export function menu(anchor, items, point) {
  if (popup.matches(':popover-open')) {
    const same = owner === anchor
    popup.hidePopover()
    if (same && !point) return
  }
  owner = anchor
  owner?.setAttribute('aria-expanded','true')
  popup.replaceChildren()
  popup.setAttribute('role','menu')
  for (const item of items) {
    if (!item) { popup.append(element('hr')); continue }
    if (typeof item === 'string') { popup.append(element('small','',item)); continue }
    const [label,action,key,art] = item
    const row = button('',()=>{
      popup.hidePopover()
      action()
    })
    row.setAttribute('role','menuitem')
    if (art) row.append(icon(art))
    row.append(element('span','',label))
    if (key) row.append(element('kbd','',key))
    popup.append(row)
  }
  const rect = point || anchor.getBoundingClientRect()
  popup.showPopover()
  const left = Math.min(rect.left,innerWidth-popup.offsetWidth-8)
  const below = rect.bottom + 4
  const top = below+popup.offsetHeight+8 <= innerHeight ? below :
    Math.max(8,Math.min(rect.top-popup.offsetHeight-4, innerHeight-popup.offsetHeight-8))
  popup.style.left = Math.max(left,8) + 'px'
  popup.style.top = top + 'px'
  popup.querySelector('button')?.focus({preventScroll:true})
}
popup.addEventListener('beforetoggle',event=>{
  if (event.newState === 'closed') {
    owner?.setAttribute('aria-expanded','false')
    owner = null
  }
})
window.addEventListener('resize',()=>popup.hidePopover())
const menuTriggers = () => Array.from(document.querySelectorAll('#menubar [aria-haspopup="menu"]'))
  .filter(button=>button.offsetWidth)
byId('menubar').addEventListener('pointerover',event=>{
  const button = event.target.closest('[aria-haspopup="menu"]')
  if (event.pointerType === 'mouse' && button && owner && button !== owner && menuTriggers().includes(owner)) button.click()
})
popup.addEventListener('keydown',e=>{
  const buttons = Array.from(popup.querySelectorAll('button'))
  const i = buttons.indexOf(document.activeElement)
  if (e.key === 'Escape' || e.key === 'Tab') {
    const target = owner
    popup.hidePopover()
    target?.focus({preventScroll:true})
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const list = menuTriggers()
    if (!list.includes(owner)) return
    const step = e.key === 'ArrowLeft' ? -1 : 1
    list[(list.indexOf(owner)+list.length+step)%list.length].click()
  } else if (e.key === 'ArrowDown') buttons[(i+1)%buttons.length].focus()
  else if (e.key === 'ArrowUp') buttons[(i+buttons.length-1)%buttons.length].focus()
  else if (e.key === 'Home') buttons[0].focus()
  else if (e.key === 'End') buttons.at(-1).focus()
  else return
  e.preventDefault()
})

export function panel(title,content = '',kind = '') {
  popup.hidePopover()
  if (sheet.open) sheet.close()
  sheet.className = kind
  const header = element('header')
  const heading = element('h2','',title)
  heading.id = 'sheet-title'
  const close = button('×',()=>sheet.close())
  close.setAttribute('aria-label','Close panel')
  header.append(heading,close)
  sheet.replaceChildren(header)
  if (content) sheet.insertAdjacentHTML('beforeend',content)
  sheet.showModal()
  sheet.scrollTop = 0
  return sheet
}
sheet.addEventListener('click',event=>{
  if (event.target !== sheet) return
  const {left,top,right,bottom} = sheet.getBoundingClientRect()
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) sheet.close()
})
export function discard(title,action,resume) {
  panel('Discard unsaved changes?')
  const actions = element('div','dialog-actions')
  const keep = button('Keep editing',()=>{ sheet.close(); resume?.() })
  actions.append(keep,button('Discard changes',()=>{ sheet.close(); action() },'primary danger'))
  sheet.append(element('p','',title + ' has unsaved text. Close it without saving?'),actions)
  keep.focus()
}
export function recover(draft) {
  drafts.add(draft)
  recoverDrafts()
}
export const hasRecovery = ()=>drafts.size > 0
export function recoverDrafts() {
  const draft = drafts.values().next().value
  if (!draft) return
  const name = draft.name || 'Untitled'
  const source = name.endsWith('.blood')
  panel('Recover unsaved changes','<p>The editor stopped. Download this copy before you leave. You can find it in the BerkOS menu while this tab stays open.</p>')
  const box = element('textarea','recovered')
  box.setAttribute('aria-label','Unsaved changes to ' + name)
  box.readOnly = true
  box.rows = 10
  box.value = draft.text
  const actions = element('div','dialog-actions')
  actions.append(button('Discard recovery copy',()=>{
    drafts.delete(draft)
    if (hasRecovery()) recoverDrafts()
    else sheet.close()
  }),button(source ? 'Export .blood' : 'Export .txt',()=>{
    if (source) exportFile('Recovered ' + name,draft.text,'text/plain;charset=utf-8')
    else exportText('Recovered ' + name,draft.text)
  },'primary'))
  sheet.append(element('bdi','',name),box,actions)
  box.select()
}
export async function copyLink(url,label='link') {
  try {
    await navigator.clipboard.writeText(url)
    notify(label[0].toUpperCase()+label.slice(1)+' copied')
    return true
  } catch {
    panel('Copy '+label)
    const field = element('input')
    field.value = url
    field.readOnly = true
    field.style.width = '100%'
    sheet.append(field)
    field.select()
  }
}
export function contact({open}) {
  panel('Get in touch','<p>Alex C. Berk<br>Software engineer</p>')
  const address = element('div','row')
  const mail = contactLink('Email')
  mail.textContent = email
  const copy = button('Copy email',async()=>{
    if (await copyLink(email,'email') && copy.isConnected) copy.textContent = 'Copied'
  })
  address.append(mail,copy)
  sheet.append(address)
  for (const label of Object.keys(contacts)) {
    if (label === 'Email') continue
    const link = contactLink(label,open)
    link.className = 'row'
    link.append(element('span','',label),'↗')
    sheet.append(link)
  }
}

export async function credits() {
  panel('Open Source Credits',`
    <p>Thanks to the people who built the tools, libraries and typefaces that make BerkOS possible.</p>
    <div class="licenses" aria-busy="true"></div>
    <a class="source-link" target="_blank" rel="noopener noreferrer">All sources and license notices ↗</a>`,'credits')
  const url = new URL('../guest/sources.html',import.meta.url)
  sheet.querySelector('.source-link').href = url
  const list = sheet.querySelector('.licenses')
  try {
    const source = await fetch(url,{signal:AbortSignal.timeout(7000),redirect:'error'})
    if (!source.ok) throw Error()
    const page = new DOMParser().parseFromString(await source.text(),'text/html')
    if (!list.isConnected) return
    for (const link of page.querySelectorAll('main a[href]')) {
      link.href = new URL(link.getAttribute('href'),url)
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
    }
    let group
    for (const node of Array.from(page.querySelector('main').children)) {
      if (node.tagName === 'H2') {
        group = element('details')
        group.append(element('summary','',node.textContent))
        list.append(group)
      } else group?.append(node)
    }
  } catch {
    list.textContent = 'Couldn’t load credits. Open the full list below.'
  } finally {
    list.removeAttribute('aria-busy')
  }
}
export function about() {
  panel('About BerkOS',`
    <p>Alex C. Berk’s desktop runs on your device. Its kernel, window manager and terminal parser are written in Blood and compiled to WebAssembly.</p>
    <p>The kernel assigns process IDs, grants memory and permissions, and dispatches messages. Your browser supplies workers, graphics, storage and CPU scheduling.</p>
    <p>Start a Blood Browser page, then type <code>ps</code> in Terminal to find its renderer. BerkOS runs the page in a separate WebAssembly process.</p>
    <div class="row"></div>
    <small>Local notes stay in this browser. Clearing site data removes them. Blood Browser uses the BerkOS server to request public pages. Avoid private links and passwords. The media player connects directly to YouTube.</small>`)
  sheet.querySelector('.row').append(button('Open Source Credits',credits))
}
export function settings() {
  panel('Desktop settings')
  const tiles = element('div','scenes')
  function update() {
    applySettings()
    for (const tile of tiles.children) tile.setAttribute('aria-pressed',tile.value === document.body.dataset.scene)
    if (!saveSetting('localStorage','preferences',preferences)) notify('Preferences will last until you leave.')
  }
  for (const [key,label] of Object.entries(scenes)) {
    const tile = button(label,()=>{ preferences.scene=key; update() })
    tile.setAttribute('aria-pressed',key === document.body.dataset.scene)
    tile.value = key
    tiles.append(tile)
  }
  sheet.append(tiles)
  for (const [key,label,checked] of [['still','Reduce motion',!!preferences.still],['reopen','Reopen windows on reload',reopen()]]) {
    const row = element('label','row')
    const checkbox = element('input')
    checkbox.type = 'checkbox'
    checkbox.checked = checked
    checkbox.onchange = ()=>{ preferences[key]=checkbox.checked; update() }
    row.append(element('span','',label),checkbox)
    sheet.append(row)
  }
  sheet.append(element('small','','Window positions stay in this tab. Save notes before reloading. Game links start a new session. Playback and terminal history don’t resume.'))
}
export function guide() {
  panel('Using the desktop',`
    <p>Click an object to open it. Drag a title bar to move a window, or pull its lower-right corner to resize. Drop a window at a side to tile it.</p>
    <p>In Switchblade, try <code>72 F to C</code>, <code>3pm PST in EST</code> or <code>#e34f45</code>. Enter opens the selected item or copies an answer. Choose Actions to pin a favorite.</p>
    <p>On small screens, open the ••• menu for other windows. Select a dock icon to bring its app back.</p>`)
  for (const [label,key] of [
    ['Switchblade',useKeys+' K or /'], ['Cycle windows','Ctrl `'], ['Show desktop','Alt D'],
    ['Minimize','Alt ↓'], ['Zoom or restore','Alt ↑'], ['Tile left or right','Alt ←  →'],
    ['Move','Alt Shift arrows'], ['Resize','Alt Ctrl arrows'], ['Dismiss menu','Esc']
  ]) {
    const row = element('div','row')
    row.append(element('span','',label),element('kbd','',key))
    sheet.append(row)
  }
}
export function clockMenu() {
  const now = new Date()
  const day = new Intl.DateTimeFormat('en-US',{dateStyle:'full',timeZone}).format(now)
  panel('Charleston, SC')
  sheet.append(element('p','',day),element('p','',time.format(now) + ' Eastern time'),
    element('small','','Your local time is ' + now.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})))
}

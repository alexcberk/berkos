import {button,element,icon,readSetting,saveSetting} from './ui.js'
import {panel,copyLink,useKeys} from './panels.js'
import {linkTo} from './routes.js'
import {launcherItems} from './launcher-items.js'
import {webAddress} from './address.js'

const bytes = new TextEncoder()
const pinsKey = 'switchbladePins'
const usageKey = 'switchbladeUsage'
const clean = text=>(text || '').replace(/[\x00-\x1f]/g,' ')

// Switchblade's highlight mask addresses UTF-8 bytes in the first 64 positions.
function highlight(title,bits) {
  const label = element('span','sb-title')
  if (!bits || bits === '0') {
    label.textContent = title
    return label
  }
  const mask = BigInt(bits)
  let index = 0, run
  for (const ch of title) {
    const tag = index < 64 && mask & (1n << BigInt(index)) ? 'mark' : 'span'
    if (run?.localName !== tag) {
      run = element(tag)
      label.append(run)
    }
    run.textContent += ch
    index += bytes.encode(ch).length
  }
  return label
}

function answerItem({title,kind,hex,copy,detail}) {
  return {title,detail:kind,subtitle:detail,verb:'Copy',open:()=>copyLink(copy,'answer'),art:()=>{
    const glyph = element('span','sb-answer','=')
    if (/^#[0-9a-f]{6,8}$/i.test(hex)) {
      glyph.style.backgroundColor = hex
      glyph.textContent = ''
    }
    return glyph
  }}
}

export function showSwitchblade(desktop,machine,initial) {
  const sheet = panel('Switchblade','','launcher')
  const header = sheet.querySelector('header')
  const field = element('input')
  field.placeholder = 'Search apps, files, and commands…'
  field.autocomplete = 'off'
  field.autocapitalize = 'off'
  field.spellcheck = false
  field.maxLength = 256
  field.enterKeyHint = 'go'
  field.value = initial.slice(0,field.maxLength)
  field.setAttribute('aria-label','Search apps, files, and commands')
  field.setAttribute('role','combobox')
  field.setAttribute('aria-autocomplete','list')
  field.setAttribute('aria-expanded','true')
  field.setAttribute('aria-controls','sb-list')
  header.insertBefore(field,header.lastElementChild)
  const list = element('div','sb-results')
  list.id = 'sb-list'
  list.setAttribute('role','listbox')
  list.setAttribute('aria-label','Switchblade results')
  const footer = element('footer')
  const brand = element('div','sb-brand','Switchblade')
  const logo = document.getElementById('search').querySelector('img').cloneNode()
  brand.prepend(logo)
  const action = button('',()=>choose(selected),'sb-primary')
  const actions = button('Actions',toggleActions,'sb-actions')
  actions.append(element('kbd','',useKeys+' K'))
  footer.append(brand,element('span','spacer'),action,actions)
  sheet.append(list,footer)
  field.focus()

  const stored = readSetting('localStorage',pinsKey)
  const pins = new Set(Array.isArray(stored)?stored:['welcome','work','personal'])
  const recent = readSetting('localStorage',usageKey)
  let history = [], items, records, worker, busy = false, pendingEnter = false
  let rows = [], selected = 0, submenu, warning = ''
  const life = new AbortController()
  const {signal} = life
  const active = ()=>!signal.aborted && sheet.open && field.isConnected
  function dispose() {
    life.abort()
    worker?.close()
  }
  const resize = ()=>sheet.style.setProperty('--visible-height',window.visualViewport.height+'px')
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize',resize,{signal})
    resize()
  }
  sheet.addEventListener('close',()=>{ if (!sheet.open || !field.isConnected) dispose() },{signal})
  function finish(run) {
    dispose()
    sheet.close()
    run()
  }
  function message(text) {
    pendingEnter = false
    rows = []
    action.hidden = actions.hidden = true
    field.removeAttribute('aria-activedescendant')
    const textNode = element('p','sb-message',text)
    textNode.setAttribute('role','status')
    list.replaceChildren(textNode)
  }
  function select(index,scroll=true) {
    if (!rows.length) return
    const children = list.querySelectorAll('[role=option]')
    children[selected]?.setAttribute('aria-selected','false')
    selected = (index + rows.length) % rows.length
    const option = children[selected]
    option.setAttribute('aria-selected','true')
    field.setAttribute('aria-activedescendant',option.id)
    if (scroll) option.scrollIntoView({block:'nearest'})
    const item = rows[selected]
    action.replaceChildren(item.verb || 'Open',element('kbd','','↵'))
    action.hidden = false
    actions.hidden = !submenu && !item.key && !item.route && !item.url
  }
  function choose(index) {
    const item = rows[index]
    if (!item || !active() || busy) return
    if (submenu) return item.open()
    launch(item)
  }
  function launch(item) {
    if (item.key) {
      history.push([item.key,Math.floor(Date.now()/1000)])
      saveSetting('localStorage',usageKey,history.slice(-64))
    }
    finish(item.open)
  }
  function toggleActions() {
    if (busy) return
    const item = rows[selected]
    if (submenu) {
      field.value = submenu.query
      submenu = null
      actions.firstChild.textContent = 'Actions'
      field.readOnly = false
      field.focus()
      refresh()
      return
    }
    if (!item || actions.hidden) return
    submenu = {query:field.value}
    actions.firstChild.textContent = 'Back'
    field.readOnly = true
    field.value = item.title
    field.focus()
    const options = [{title:item.verb || 'Open',art:item.art,open:()=>launch(item)}]
    if (item.key) {
      const pinned = pins.has(item.key)
      options.push({title:pinned?'Unpin':'Pin to Switchblade',art:()=>icon('notes'),open:()=>{
        if (pinned) pins.delete(item.key)
        else pins.add(item.key)
        if (!saveSetting('localStorage',pinsKey,[...pins])) warning = 'Pins couldn’t be saved.'
        toggleActions()
      }})
    }
    if (item.url) options.push({title:'Open in Blood Browser',art:()=>icon('browser'),
      open:()=>finish(()=>desktop.open('browser',{url:item.url}))})
    if (item.route) options.push({title:'Copy BerkOS link',art:()=>icon('files'),
      open:()=>finish(()=>copyLink(linkTo(item.route)))})
    show(options)
  }
  function show(results) {
    rows = results
    selected = 0
    list.replaceChildren()
    let group
    rows.forEach((item,i)=>{
      if (item.group && item.group !== group) {
        group = item.group
        list.append(element('div','sb-group',group))
      }
      const row = element('div','sb-option')
      row.id = 'sb-option-'+i
      row.setAttribute('role','option')
      row.setAttribute('aria-selected','false')
      const label = element('div','sb-label')
      label.append(highlight(item.title,item.mask))
      if (item.subtitle) label.append(element('span','sb-subtitle',item.subtitle))
      row.append(item.art(),label)
      if (item.detail) row.append(element('small','',item.detail))
      row.onpointermove = e=>{
        if (e.pointerType==='mouse' && i!==selected && (e.movementX || e.movementY)) select(i,false)
      }
      row.onmousedown = e=>e.preventDefault()
      row.onclick = ()=>choose(i)
      list.append(row)
    })
    if (!rows.length) message('No matches. Try a project, a web address, or “72 F to C”.')
    if (warning) list.append(element('p','sb-message',warning))
    list.scrollTop = 0
    select(0,false)
    if (pendingEnter) choose(0)
  }
  function render(query,{matches,answer}) {
    const results = matches.map(([i,mask])=>({...items[i],mask}))
    if (!query) {
      for (const item of results) item.group = pins.has(item.key) ? 'Pinned' : 'Suggestions'
      results.sort((a,b)=>Number(pins.has(b.key))-Number(pins.has(a.key)))
    } else {
      const url = webAddress(query)
      if (url && !results.some(item=>item.title.toLowerCase() === query.toLowerCase())) {
        const address = {title:url.href,detail:'Blood Browser',art:()=>icon('browser'),
          open:()=>desktop.open('browser',{url:url.href})}
        // A partial filename like hello.b also parses as a web address.
        if (results.some(item=>item.title.toLowerCase().startsWith(query.toLowerCase()))) results.push(address)
        else results.unshift(address)
      }
      if (answer) results.unshift(answerItem(answer))
    }
    show(results)
  }
  async function refresh() {
    if (!records || busy || !active()) return
    busy = true
    list.setAttribute('aria-busy','true')
    try {
      // A worker receives one query at a time. Skip all superseded keystrokes.
      while (active()) {
        const input = field.value
        const query = clean(input.trim())
        const reply = await worker.request('invoke',{
          query,records,history:history.map(pair=>pair.join('\t')).join('\n'),
          offset:-new Date().getTimezoneOffset()*60
        })
        if (!active()) return
        if (input !== field.value) continue
        busy = false
        render(query,reply)
        return
      }
    } catch (error) {
      if (active()) message('Search failed. '+error.message)
    } finally {
      list.removeAttribute('aria-busy')
      busy = false
    }
  }
  field.oninput = ()=>{
    pendingEnter = false
    refresh()
  }
  sheet.addEventListener('keydown',event=>{
    if (event.isComposing) return
    const key = event.key
    if ((event.metaKey || event.ctrlKey) && key.toLowerCase()==='k') {
      toggleActions()
    } else if (key === 'Escape' && submenu) toggleActions()
    else if (event.target !== field) return
    else if (key === 'ArrowDown') select(selected+1)
    else if (key === 'ArrowUp') select(selected-1)
    else if (key === 'Enter') {
      if (busy || !items) pendingEnter = true
      else choose(selected)
    } else return
    event.preventDefault()
  },{signal})

  async function start() {
    message('Starting Switchblade…')
    try {
      worker = machine.spawn('switchblade',reason=>{ if (active()) message(reason) })
      await worker.ready
      let files = []
      try { files = await worker.request('list') }
      catch { warning = 'Home files are unavailable.' }
      if (!active()) return
      // Reserve space for the catalog and commands within the 192 KiB index.
      if (files.length > 512) {
        files = files.sort((a,b)=>b.modified-a.modified).slice(0,512)
        warning = 'Showing the 512 most recent files. Open Files for the full list.'
      }
      items = launcherItems(desktop,files)
      const keys = new Set(items.map(item=>item.key).filter(Boolean))
      if (Array.isArray(recent)) history = recent.slice(-64).filter(pair=>Array.isArray(pair) &&
        pair.length === 2 && keys.has(pair[0]) && Number.isSafeInteger(pair[1]))
      records = items.map(({key,title,keywords})=>[key,title,keywords].map(clean).join('\t')).join('\n')
      await refresh()
    } catch (error) {
      if (active()) message(error.message)
    }
  }
  start()
}

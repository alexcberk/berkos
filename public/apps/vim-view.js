import {button,element} from '../system/ui.js'
import {fileName} from '../system/disk.js'

const keys = [
  ['i  a  Esc','Insert, append, return to normal'],
  ['I  A  o  O','Insert at indent or end, open below or above'],
  ['h j k l','Move left, down, up, right (or use arrows)'],
  ['w b e','Next word, previous word, word end'],
  ['0 ^ $','Line start, first nonblank, line end'],
  ['gg  G','First or last line'],
  ['r  s','Replace one character, substitute in insert mode'],
  ['x dw D dd','Delete character, word, to end or whole line'],
  ['cw C cc','Change word, to end or whole line'],
  ['yw yy','Copy word or line'],
  ['p P u','Put after, put before, undo last change'],
  ['/text  n','Find literal text with Enter, repeat search'],
  [':w  :wq','Save, save and quit'],
  [':w name','Write a new copy in /home'],
  [':x  ZZ','Save if changed and quit'],
  [':q','Quit without unsaved changes'],
  [':q!  ZQ','Discard changes and quit']
]

export const vimHelp = ['vim file  ·  Try vim hello.blood',
  ...keys.map(([key,description])=>key.padEnd(15) + description)].join('\n')

export function vimView(root,ctx,file,done) {
  const life = new AbortController()
  const {signal} = life
  const screen = element('section','bk-vim')
  const display = element('div','bk-vim-display')
  const before = document.createTextNode('')
  const cursor = element('span','bk-vim-cursor')
  const glyph = document.createTextNode('')
  const after = document.createTextNode('')
  const input = element('input')
  input.setAttribute('aria-label','Vim editor, ' + file.name)
  input.setAttribute('autocorrect','off')
  input.autocapitalize = 'off'
  input.autocomplete = 'off'
  input.spellcheck = false
  // Keep a character behind the caret so mobile keyboards send Backspace.
  input.value = ' '
  cursor.append(glyph,input)
  display.append(before,cursor,after)

  const bar = element('div','bk-vim-bar')
  const mode = element('strong','','VIM')
  const name = element('span','bk-vim-name',file.name)
  name.title = file.name
  const dirty = element('span','','[+]')
  dirty.hidden = true
  const position = element('span')
  bar.append(mode,name,dirty,position)
  const status = element('div','bk-vim-status','Starting Vim…')
  status.setAttribute('role','status')
  const actions = element('div','bk-vim-actions')
  const help = element('section','bk-vim-help')
  help.hidden = true
  help.tabIndex = 0
  help.setAttribute('aria-label','Vim keys')
  const list = element('dl')
  for (const [key,description] of keys) list.append(element('dt','',key),element('dd','',description))
  help.append(element('strong','','Vim keys'),list)
  const toggle = button('Keys',()=>showHelp(help.hidden))
  toggle.setAttribute('aria-expanded','false')
  for (const [label,key,title] of [
    ['Esc','Escape','Normal mode'],['Insert','i','Insert mode'],
    ['←','ArrowLeft','Left'],['↓','ArrowDown','Down'],['↑','ArrowUp','Up'],['→','ArrowRight','Right'],
    [':w','save','Save'],[':q','quit','Quit']
  ]) {
    const control = button(label,()=>{
      showHelp(false)
      if (key === 'save' || key === 'quit') command(label)
      else enqueue(async()=>{
        if (key === 'i' && frame.mode === 'insert') return
        if (key === 'i') await send({key:'Escape'})
        await send({key})
      })
    })
    control.title = title
    control.setAttribute('aria-label',title)
    actions.append(control)
  }
  actions.append(toggle)
  screen.append(display,help,bar,status,actions)
  root.append(screen)

  let saved = file.text, modified = file.modified
  let frame = {text:saved}, run
  const observer = new ResizeObserver(reveal)
  observer.observe(display)
  ctx.signal.addEventListener('abort',()=>close(),{signal,once:true})
  function close(error) {
    if (signal.aborted) return
    life.abort()
    observer.disconnect()
    screen.remove()
    if (!ctx.signal.aborted) {
      ctx.setDraft(null)
      done(error)
    }
  }
  function stop(message) {
    if (signal.aborted) return
    if (!ctx.signal.aborted) ctx.recover()
    close(message)
  }
  function focus() {
    const target = help.hidden ? input : help
    target.focus({preventScroll:true})
  }
  function showHelp(open) {
    help.hidden = !open
    display.hidden = open
    toggle.textContent = open ? 'Back' : 'Keys'
    toggle.setAttribute('aria-expanded',String(open))
    focus()
  }
  function reveal() {
    if (!help.hidden || signal.aborted) return
    const box = display.getBoundingClientRect()
    const caret = cursor.getBoundingClientRect()
    if (caret.top < box.top) display.scrollTop -= box.top - caret.top
    else if (caret.bottom > box.top + display.clientHeight) display.scrollTop += caret.bottom - box.top - display.clientHeight
    if (caret.left < box.left) display.scrollLeft -= box.left - caret.left + 16
    else if (caret.right > box.left + display.clientWidth) display.scrollLeft += caret.right - box.left - display.clientWidth + 16
  }
  function paint() {
    const {text,cursor:at,command,prefix,message} = frame
    const head = text.slice(0,at)
    const char = at < text.length && !/[\r\n]/.test(text[at]) ? String.fromCodePoint(text.codePointAt(at)) : ''
    before.data = head
    glyph.data = char || ' '
    after.data = text.slice(at + char.length)
    screen.dataset.mode = frame.mode
    mode.textContent = frame.mode.toUpperCase()
    dirty.hidden = text === saved
    ctx.setDraft(dirty.hidden ? null : {name:file.name,text})
    const lines = head.split('\n')
    position.textContent = lines.length + ',' + ([...lines.at(-1)].length + 1)
    status.textContent = message || (frame.mode === 'command' ? prefix + command : modified ? '' : '[New file]')
    if (frame.mode === 'command') status.scrollLeft = status.scrollWidth
    reveal()
  }
  async function send(data) {
    if (signal.aborted) return
    const next = await run(data)
    if (signal.aborted) return
    frame = next
    paint()
    const {text} = frame
    const action = frame.action === 'saveIfChangedQuit' ? (text === saved ? 'quit' : 'saveQuit') : frame.action
    if (action === 'quit' && text !== saved) {
      status.textContent = 'Unsaved changes. Use :w to save or :q! to discard.'
    } else if (action === 'quit' || action === 'forceQuit') close()
    else if (action === 'save' || action === 'saveQuit' || action === 'saveCopy') {
      status.textContent = 'Saving…'
      let result
      try {
        const target = action === 'saveCopy' ? fileName(frame.command.slice(2).trim().replace(/^\/home\//,'')) : file.name
        const copy = target !== file.name
        result = await ctx.request('save',{name:target,text,modified:copy ? 0 : modified})
        if (copy) {
          status.textContent = 'Saved copy as ' + result.name + '. Still editing ' + file.name + '.'
          return
        }
      } catch (error) {
        status.textContent = error.message + ' Try :w newname'
        return
      }
      if (signal.aborted) return
      modified = result.modified
      saved = text
      dirty.hidden = true
      ctx.setDraft(null)
      if (action === 'saveQuit') close()
      else status.textContent = 'Saved ' + file.name
    }
  }
  let queue = Promise.resolve()
  function enqueue(task) {
    queue = queue.then(()=>{ if (!signal.aborted) return task() }).catch(error=>stop(error.message))
  }
  function command(value) {
    enqueue(async()=>{
      for (const key of ['Escape',...value,'Enter']) await send({key})
    })
  }
  function type(value) {
    enqueue(async()=>{
      if (frame.mode === 'insert') return send({paste:value})
      for (const key of value) await send({key})
    })
  }
  screen.addEventListener('keydown',event=>{
    const {key,ctrlKey,metaKey} = event
    if (key === 'Escape') event.stopPropagation()
    if (event.isComposing) return
    if (!help.hidden && key === 'Escape') showHelp(false)
    else if ((ctrlKey || metaKey) && key.toLowerCase() === 's') {
      showHelp(false)
      command(':w')
    }
    else if (key === 'Escape' || ctrlKey && key === '[') {
      focus()
      enqueue(()=>send({key:'Escape'}))
    } else if (event.target !== input || ctrlKey || metaKey || event.shiftKey && key === 'Tab') return
    else if (['Enter','Tab','Backspace','Delete','Home','End','ArrowLeft','ArrowDown','ArrowUp','ArrowRight'].includes(key)) {
      enqueue(()=>send({key}))
    } else return
    event.preventDefault()
    event.stopPropagation()
  },{signal})
  input.addEventListener('paste',event=>{
    event.preventDefault()
    const paste = event.clipboardData.getData('text/plain')
    if (paste) enqueue(()=>send({paste}))
  },{signal})
  input.addEventListener('beforeinput',event=>{
    if (event.isComposing || !event.cancelable) return
    if (event.inputType === 'insertText' && event.data) {
      event.preventDefault()
      type(event.data)
      return
    }
    const key = {deleteContentBackward:'Backspace',deleteContentForward:'Delete',insertLineBreak:'Enter'}[event.inputType]
    if (!key) return
    event.preventDefault()
    enqueue(()=>send({key}))
  },{signal})
  function consume() {
    const value = input.value
    input.value = ' '
    if (!value) enqueue(()=>send({key:'Backspace'}))
    else if (value !== ' ') type(value.startsWith(' ') ? value.slice(1) : value)
  }
  input.addEventListener('input',event=>{ if (!event.isComposing) consume() },{signal})
  input.addEventListener('compositionend',consume,{signal})
  display.addEventListener('click',()=>{ if (!getSelection().toString()) focus() },{signal})
  enqueue(async()=>{
    run = await ctx.startVim(signal,stop)
    await send({text:file.text})
  })
  focus()
  return {focus}
}

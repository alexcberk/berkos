import {exportText} from '../system/ui.js'
import {readMarkdown} from './markdown.js'

export function mount(root,ctx,payload={}) {
  root.classList.add('bk-notes')
  root.innerHTML = `
    <div class="doc-tools">
      <button>New</button><button>Open…</button><button>Reopen</button>
      <button class="doc-primary">Save</button><button>Save as…</button><button>Export .txt</button>
      <button aria-pressed="false" title="Read Markdown with Blood bmd">Preview</button>
    </div>
    <form class="doc-tools" hidden>
      <label>/home/ <input aria-label="File name" placeholder="File name" required autocomplete="off"></label>
      <button>Save</button><button type="button">Cancel</button>
    </form>
    <div class="doc-tools" hidden>
      <select aria-label="Saved notes"></select><button>Open</button><button>Cancel</button>
    </div>
    <div class="doc-tools doc-confirm" hidden>
      <span></span><button>Keep editing</button><button>Discard edits</button>
    </div>
    <textarea aria-label="Note text" placeholder="Start writing…" spellcheck="true"></textarea>
    <article class="doc-preview" aria-label="Markdown preview" tabindex="0" hidden></article>
    <div class="doc-status"><span role="status"></span><small></small></div>`
  const [tools,form,picker,confirm] = root.querySelectorAll('.doc-tools')
  const [create,open,reopen,save,copy,download,preview] = tools.children
  const field = form.querySelector('input')
  const [list,choose,cancel] = picker.children
  const [warning,keep,discard] = confirm.children
  const editor = root.querySelector('textarea')
  const article = root.querySelector('article')
  const status = root.querySelector('[role=status]')
  const meter = root.querySelector('small')
  const encoder = new TextEncoder()
  let file = null
  let baseline = ''
  let edits = 0
  let busy = false
  let message = ''
  const dirty = () => editor.value !== baseline
  const focusText = () => {
    if (root.closest('.front')) (article.hidden ? editor : article).focus()
  }

  function displayPreview(show) {
    article.hidden = !show
    editor.hidden = show
    preview.textContent = show ? 'Edit' : 'Preview'
    preview.setAttribute('aria-pressed',String(show))
    if (!show) article.replaceChildren()
  }
  preview.onclick = async () => {
    if (!article.hidden) {
      displayPreview(false)
      return dismiss()
    }
    if (busy) return
    if (!editor.value.trim()) {
      message = 'Write some Markdown first. Try # Heading on its own line.'
      update()
      editor.focus()
      return
    }
    const before = edits
    busy = true
    panel()
    message = 'Rendering with bmd…'
    update()
    try {
      const html = await ctx.tool('bmd',{input:editor.value})
      if (ctx.signal.aborted) return
      if (edits !== before) { message = 'Text changed. Choose Preview again.'; return }
      article.replaceChildren(readMarkdown(html))
      article.scrollTop = 0
      displayPreview(true)
      message = 'Markdown · Links and images are shown as text'
      focusText()
    } catch (error) { message = error.message }
    finally { busy = false; if (!ctx.signal.aborted) update() }
  }

  function update() {
    const changed = dirty()
    const bytes = encoder.encode(editor.value).length
    ctx.setDraft(changed ? {name:file?.name,text:editor.value} : null)
    ctx.setTitle((file?.name || 'Untitled') + (changed ? ' •' : '') + ' — Notes')
    meter.textContent = bytes.toLocaleString() + ' B'
    status.textContent = message || (bytes > 65536 ? 'Over 64 KiB. Shorten or export this note.' :
      changed ? 'Unsaved changes' : file ? 'Saved in this browser' : 'New note · Local to this browser')
    for (const button of root.querySelectorAll('button')) button.disabled = busy && button !== download
    reopen.disabled = busy || !file
  }
  function panel(active) {
    for (const item of [form,picker,confirm]) item.hidden = item !== active
  }
  function dismiss() {
    panel()
    message = ''
    update()
    focusText()
  }
  // A paused worker may resume later. A timed-out write can still commit.
  async function run(label,request,apply) {
    if (busy) return
    busy = true
    message = label
    update()
    let timer
    try {
      const result = await Promise.race([
        request(),
        new Promise((_,reject) => {
          timer = setTimeout(()=>reject(Error('Storage is slow. Check the saved file before retrying. You can export your draft.')),10000)
        })
      ])
      if (!ctx.signal.aborted) {
        message = ''
        apply(result)
      }
    } catch (error) {
      message = error.message
    } finally {
      clearTimeout(timer)
      busy = false
      if (!ctx.signal.aborted) update()
    }
  }
  function replace(next) {
    displayPreview(false)
    file = next
    editor.value = next?.text ?? ''
    editor.setSelectionRange(0,0)
    editor.scrollTop = 0
    baseline = editor.value
    dismiss()
  }
  function switchTo(name,previewOnOpen = false) {
    panel()
    if (!name) return replace(null)
    const before = edits
    run('Opening…',() => ctx.request('read',{name}),next => {
      if (!next) {
        if (file?.name === name) {
          baseline = null
          file = {...file,modified:0}
          message = 'Note deleted elsewhere. Save to restore it or export the text.'
        } else message = 'Note no longer exists in /home.'
      } else if (next.image) message = 'Run this executable in Terminal.'
      else if (edits !== before) message = 'Opening canceled because you typed.'
      else {
        replace(next)
        if (previewOnOpen) queueMicrotask(()=>{ if (!ctx.signal.aborted) preview.click() })
      }
    })
  }
  function requestSwitch(name) {
    if (!dirty()) return switchTo(name)
    panel(confirm)
    warning.textContent = name ? 'Discard edits and open “' + name + '”?' : 'Discard edits and start a new note?'
    discard.onclick = () => switchTo(name)
    keep.focus()
  }
  function write(name,modified) {
    if (busy) return
    const text = editor.value
    // Until the write is acknowledged, undoing to the last saved value can still lose an edit.
    baseline = null
    run('Saving…',() => ctx.request('save',{name,text,modified}),saved => {
      file = saved
      baseline = text
      panel()
      if (root.contains(document.activeElement)) focusText()
    })
  }
  function saveAs() {
    if (form.hidden) field.value = file?.name || ''
    panel(form)
    field.select()
    field.focus()
  }
  form.onsubmit = event => {
    event.preventDefault()
    write(field.value,0)
  }
  form.lastElementChild.onclick = cancel.onclick = keep.onclick = dismiss
  create.onclick = () => requestSwitch()
  reopen.onclick = () => requestSwitch(file.name)
  copy.onclick = saveAs
  save.onclick = () => {
    if (!form.hidden) form.requestSubmit()
    else if (file) write(file.name,file.modified)
    else saveAs()
  }
  open.onclick = () => {
    panel()
    run('Finding notes…',() => ctx.request('list'),files => {
      const entries = files.filter(file=>!file.executable)
      if (!entries.length) { message = 'No notes saved yet.'; return }
      list.replaceChildren(...entries.sort((a,b)=>b.modified-a.modified).map(({name})=>new Option(name,name)))
      panel(picker)
      list.focus()
    })
  }
  choose.onclick = () => requestSwitch(list.value)
  download.onclick = () => exportText(file?.name || 'Untitled',editor.value)
  editor.oninput = () => {
    edits++
    confirm.hidden = true
    if (!busy) message = ''
    update()
  }
  root.addEventListener('keydown',event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      event.stopPropagation()
      if (busy) return
      if (!form.hidden) form.requestSubmit()
      else if (event.shiftKey) saveAs()
      else save.click()
    } else if (event.key === 'Escape' && !busy && [form,picker,confirm].some(item=>!item.hidden)) {
      event.stopPropagation()
      dismiss()
    }
  },{signal:ctx.signal})
  update()
  if (payload.name) switchTo(payload.name,payload.preview)
  else if (payload.sample) {
    editor.value = baseline = [
      '# Notes in BerkOS', '', 'This page is rendered by **bmd**, written in Blood.',
      '', '## Make it yours', '', '1. Choose **Edit** to see the Markdown.',
      '2. Change a line and choose **Preview**.',
      '3. Save a copy in `/home` and reopen it from Files.',
      '', '> Notes stay in this browser. Export a copy to keep it on your device.',
    ].join('\n')
    preview.click()
  } else editor.focus()
}

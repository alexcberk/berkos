import catalog from '../content/catalog.js'
import {mountDatabase} from './database.js'
import {homeTarget} from '../system/ui.js'

const date = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'})

export function mount(root,ctx,payload={}) {
  root.classList.add('bk-files')
  root.innerHTML = `
    <nav aria-label="Folders" class="doc-tools">
      <button>/home</button><button>/projects</button><button>Database</button>
      <button class="doc-primary">New note</button>
    </nav>
    <div class="doc-tools">
      <input type="search" placeholder="Filter by name" aria-label="Filter by name">
      <button>Refresh</button>
    </div>
    <div class="doc-list" role="list" aria-label="Folder contents"></div>
    <div class="doc-tools doc-confirm" hidden>
      <span></span><button>Cancel</button><button>Delete permanently</button>
    </div>
    <div class="doc-status" role="status"></div>
    <section class="doc-sql" aria-label="SQLite database" hidden></section>`
  const [home,projects,sql,create,refresh,cancel,remove] = root.querySelectorAll('button')
  const database = root.querySelector('.doc-sql')
  const filter = root.querySelector('input')
  const list = root.querySelector('.doc-list')
  const confirm = root.querySelector('.doc-confirm')
  const status = root.querySelector('.doc-status')
  let directory = payload.database ? sql : payload.path === '/projects' ? projects : home
  let entries = []
  let generation = 0
  let selected

  async function open(app,data) {
    try { await ctx.open(app,data) }
    catch (error) { status.textContent = error.message }
  }
  function dismiss() {
    confirm.hidden = true
    selected = null
  }
  function render(result = entries) {
    const personal = directory === home
    const query = filter.value.trim().toLocaleLowerCase()
    const visible = result.filter(item => (item.name ?? item.title).toLocaleLowerCase().includes(query))
    status.textContent = visible.length + (visible.length === 1 ? ' item' : ' items') +
      (personal ? ' · Saved in this browser' : ' · Read only')
    // Activation can land between pointer down and click on the same row.
    if (personal && result !== entries && list.childElementCount && entries.length === result.length &&
        result.every(({name,modified},i) => entries[i].name === name && entries[i].modified === modified)) return
    entries = result
    const focused = document.activeElement
    let restore
    const rows = visible.map(item => {
      const row = document.createElement('div')
      row.setAttribute('role','listitem')
      const button = document.createElement('button')
      const label = document.createElement('bdi')
      label.textContent = item.name ?? item.title
      const detail = document.createElement('small')
      if (item.executable) button.className = 'doc-program'
      else if (personal && item.name.endsWith('.blood')) button.className = 'doc-source'
      detail.textContent = personal ? (item.executable ? 'Run · Blood executable' :
        item.name.endsWith('.blood') ? 'Edit in Vim' : date.format(item.modified)) + ' · ' + item.size + ' B'
        : [item.company || item.host || item.category, item.period].join(' · ')
      button.append(label,detail)
      button.onclick = () => {
        if (!personal) return open('collection',{id:item.id})
        return open(...homeTarget(item))
      }
      row.append(button)
      if (personal) {
        const del = document.createElement('button')
        del.textContent = 'Delete'
        del.setAttribute('aria-label','Delete ' + item.name)
        del.onclick = () => {
          selected = item
          confirm.firstElementChild.textContent = 'Delete “' + item.name + '”?'
          confirm.hidden = false
          cancel.focus()
        }
        row.append(del)
      }
      for (const control of row.children) {
        control.dataset.key = JSON.stringify([item.name ?? item.id,control === button])
        if (focused?.dataset.key === control.dataset.key) restore = control
      }
      return row
    })
    list.replaceChildren(...rows)
    restore?.focus({preventScroll:true})
    if (!rows.length) {
      const empty = document.createElement('p')
      empty.textContent = query ? 'No matching names.' : 'No notes yet. Choose New note to start writing.'
      list.append(empty)
    }
  }
  async function load() {
    const ticket = ++generation
    for (const folder of [home,projects,sql]) folder.setAttribute('aria-pressed',folder === directory)
    ctx.setTitle('Files — ' + directory.textContent)
    filter.parentElement.hidden = list.hidden = status.hidden = directory === sql
    database.hidden = directory !== sql
    if (directory === sql) {
      if (!database.childElementCount) mountDatabase(database,ctx)
      return
    }
    status.textContent = 'Loading…'
    try {
      const result = directory === projects ? catalog : (await ctx.request('list')).sort((a,b)=>b.modified-a.modified)
      if (ticket !== generation || ctx.signal.aborted) return
      render(result)
    } catch (error) {
      if (ticket === generation) status.textContent = error.message
    }
  }
  for (const folder of [home,projects,sql]) folder.onclick = () => {
    dismiss()
    directory = folder
    filter.value = ''
    entries = []
    list.replaceChildren()
    load()
  }
  filter.oninput = () => { dismiss(); render() }
  refresh.onclick = load
  create.onclick = () => open('notes',{})
  cancel.onclick = () => { dismiss(); filter.focus() }
  remove.onclick = async () => {
    const {name,modified} = selected
    dismiss()
    filter.focus()
    try {
      await ctx.request('remove',{name,modified})
      if (!ctx.signal.aborted) load()
    } catch (error) { status.textContent = error.message }
  }
  ctx.onActivate(() => { if (directory === home) load() })
  load()
}

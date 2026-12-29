import {element,exportFile} from '../system/ui.js'

const samples = [
  ['All projects','SELECT title, category, period FROM projects ORDER BY title'],
  ['Group by section','SELECT category, count(*) AS total FROM projects GROUP BY category ORDER BY total DESC'],
  ['Spawn games',"SELECT title, url FROM projects WHERE type = 'Spawn' ORDER BY title"],
  ['Tables',"SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') ORDER BY name"],
]

export function resultText({columns,rows}) {
  return [columns,...rows].map(row=>row.map(value=>
    /[\t\n\r"]/.test(value) ? '"' + value.replaceAll('"','""') + '"' : value
  ).join('\t')).join('\n')
}

export function mountDatabase(root,ctx) {
  root.innerHTML = `
    <div class="doc-tools db-source">
      <strong>projects.db</strong>
      <input type="file" hidden aria-label="Local SQLite file" accept=".sqlite,.sqlite3,.db,application/vnd.sqlite3">
      <button>Open .db…</button><button>Download .db</button>
    </div>
    <form class="db-query">
      <textarea aria-label="SQL query" rows="2" spellcheck="false" autocorrect="off" autocapitalize="off"></textarea>
      <div class="doc-tools">
        <select aria-label="Example query"></select>
        <button class="doc-primary">Run query</button>
        <button type="button" hidden>Cancel query</button>
        <button type="button" disabled>Save results…</button>
      </div>
    </form>
    <form class="doc-tools db-save" hidden>
      <label>/home/ <input required aria-label="Result file name" value="results.tsv" maxlength="80"></label>
      <button>Save</button><button type="button">Cancel</button>
    </form>
    <div class="db-results" role="region" aria-label="Query results" tabindex="0"></div>
    <div class="doc-status"><span role="status"></span><small>bsqlite · Read only</small></div>`
  const [source,form,save,results] = root.children
  const [filename,picker,open,toggle] = source.children
  const sql = form.querySelector('textarea')
  const examples = form.querySelector('select')
  const [run,cancel,store] = form.querySelectorAll('button')
  const name = save.querySelector('input')
  const status = root.querySelector('[role=status]')
  let database, result, task, busy = false

  function pending(active) {
    busy = active
    for (const control of root.querySelectorAll('button,select,textarea,input')) control.disabled = active
    run.hidden = !!task
    cancel.hidden = !task
    cancel.disabled = !task
    store.disabled = !result || result.truncated || active
    results.setAttribute('aria-busy',String(active))
  }
  function report(error) {
    status.textContent = error.message
  }
  function show({columns,rows,truncated}) {
    const table = element('table')
    const header = table.createTHead().insertRow()
    for (const label of columns) header.append(element('th','',label))
    const body = table.createTBody()
    for (const values of rows) {
      const row = body.insertRow()
      for (const value of values) row.insertCell().textContent = value
    }
    results.replaceChildren(table)
    results.scrollTo(0,0)
    status.textContent = rows.length + (rows.length === 1 ? ' row' : ' rows') +
      (truncated ? ' · Partial result. Narrow the query to save.' : ' · Local to this browser')
  }
  async function query() {
    if (busy) return
    task = new AbortController()
    result = undefined
    save.hidden = true
    pending(true)
    results.replaceChildren()
    status.textContent = 'Running bsqlite…'
    try {
      result = await ctx.tool('bsqlite',{query:sql.value,database},task.signal)
      if (!ctx.signal.aborted) show(result)
    } catch (error) {
      status.textContent = task.signal.aborted ? 'Query canceled.' : error.message
    } finally { task = undefined; pending(false) }
  }
  function selectFile(bytes, label) {
    database = bytes
    filename.textContent = label
    filename.title = label
    toggle.textContent = bytes ? 'Use projects.db' : 'Download .db'
    const options = bytes ? samples.slice(-1) : samples
    examples.replaceChildren(...options.map(([label,statement])=>new Option(label,statement)))
    const custom = new Option('Custom query','')
    custom.disabled = true
    examples.append(custom)
    sql.value = examples.value
    query()
  }
  examples.onchange = () => {
    sql.value = examples.value
    query()
  }
  sql.oninput = () => {
    examples.value = ''
    if (result) {
      result = undefined
      store.disabled = true
      save.hidden = true
      status.textContent = 'Query edited · Run to refresh the table'
    }
  }
  form.onsubmit = event => { event.preventDefault(); query() }
  cancel.onclick = () => task?.abort()
  sql.onkeydown = event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      run.click()
    }
  }
  open.title = 'Open a local SQLite snapshot up to 8 MiB. No upload.'
  open.onclick = () => picker.click()
  picker.onchange = async () => {
    const file = picker.files[0]
    picker.value = ''
    if (!file || busy) return
    if (!file.size || file.size > 8 * 1024 * 1024) {
      status.textContent = 'Choose a nonempty SQLite snapshot up to 8 MiB.'
      return
    }
    pending(true)
    let data
    try {
      data = new Uint8Array(await file.arrayBuffer())
      if (new TextDecoder().decode(data.subarray(0,16)) !== 'SQLite format 3\0')
        throw Error('Choose a SQLite 3 database.')
    } catch (error) { report(error); return }
    finally { pending(false) }
    if (!ctx.signal.aborted) selectFile(data,file.name)
  }
  toggle.onclick = async () => {
    if (database) return selectFile(undefined,'projects.db')
    pending(true)
    try {
      const bytes = await ctx.tool('bsqlite',{download:true})
      if (!ctx.signal.aborted) exportFile('projects.db',bytes,'application/vnd.sqlite3')
    } catch (error) { report(error) }
    finally { pending(false) }
  }
  store.onclick = () => {
    save.hidden = false
    name.focus()
    name.select()
  }
  save.lastElementChild.onclick = () => { save.hidden = true; store.focus() }
  save.onsubmit = async event => {
    event.preventDefault()
    if (busy || !result || result.truncated) return
    pending(true)
    try {
      const saved = await ctx.request('save',{name:name.value,text:resultText(result),modified:0})
      save.hidden = true
      status.textContent = 'Saved /home/' + saved.name
    } catch (error) { report(error) }
    finally { pending(false) }
  }
  selectFile(undefined,'projects.db')
}

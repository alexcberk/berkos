export function mount(root, ctx, payload = {}) {
  const {signal} = ctx
  ctx.setTitle('Activity Monitor')
  root.classList.add('bk-monitor')
  root.innerHTML = `
    <section aria-label="Supervisor totals">
      <div>Processes<strong></strong></div>
      <div>Page grants<strong></strong></div>
      <div>Turns<strong></strong></div>
      <div>Queued<strong></strong></div>
    </section>
    <progress aria-label="Page grants used" max="1024"></progress>
    <div class="bk-ledger" tabindex="0" aria-label="Process list">
      <table><thead><tr><th>PID</th><th>Process</th><th>State</th><th>Pages</th><th>Turns</th><th>Queue</th><th>Actions</th></tr></thead>
      <tbody></tbody></table>
    </div>
    <footer><div role="status"></div><span></span> · 64 KiB per page · Grants exclude browser memory</footer>`
  const totals = root.querySelectorAll('strong')
  const progress = root.querySelector('progress')
  const body = root.querySelector('tbody')
  const status = root.querySelector('[role=status]')
  const clock = root.querySelector('footer span')
  const rows = new Map()
  let confirming

  function add({pid, name}) {
    const row = body.insertRow()
    for (const value of [pid, name, '', '', '', '', '']) row.insertCell().textContent = value
    const actions = row.cells[6]
    if (pid === 1) actions.textContent = 'Protected'
    else if (pid === ctx.pid) actions.textContent = 'This window'
    else {
      const button = (label, action) => {
        const el = document.createElement('button')
        el.type = 'button'
        el.textContent = label
        el.setAttribute('aria-label', label + ' ' + name + ' PID ' + pid)
        el.addEventListener('click', action)
        actions.append(el)
      }
      button('Focus', () => ctx.focus(pid))
      button('End', () => {
        confirming = pid
        status.textContent = 'End ' + name + ' (' + pid + ')? Unsaved changes may be lost. '
        const finish = (label, action) => {
          const el = document.createElement('button')
          el.textContent = label
          el.onclick = () => {
            confirming = undefined
            status.textContent = ''
            action()
          }
          status.append(el)
          return el
        }
        finish('Cancel', () => actions.lastChild.focus()).focus()
        finish('End process', () => {
          status.textContent = ctx.kill(pid) ? 'Ended PID ' + pid : 'Could not end PID ' + pid
          refresh()
        })
      })
    }
    rows.set(pid, row)
    return row
  }

  function refresh() {
    const stats = ctx.stats()
    const live = ctx.list()
    totals[0].textContent = stats.count + ' / 32'
    totals[1].textContent = stats.pages + ' / 1024'
    totals[2].textContent = stats.turns.toLocaleString()
    totals[3].textContent = live.reduce((sum,p) => sum + p.queue, 0)
    progress.value = stats.pages
    clock.textContent = 'Uptime ' + Math.floor(stats.uptime) + ' s'
    for (const [pid,row] of rows) {
      if (live.some(p => p.pid === pid)) continue
      row.remove()
      rows.delete(pid)
      if (confirming === pid) {
        status.textContent = 'PID ' + pid + ' has exited.'
        confirming = undefined
      }
    }
    for (const p of live) {
      const {cells} = rows.get(p.pid) || add(p)
      cells[2].textContent = p.paused ? 'Paused' : 'Ready'
      cells[3].textContent = p.pages
      cells[4].textContent = p.turns
      cells[5].textContent = p.queue
    }
  }
  refresh()
  const timer = setInterval(refresh, 1000)
  signal.addEventListener('abort', () => clearInterval(timer), {once:true})
}

import catalog from '../content/catalog.js'
import {apps,element,button} from '../system/ui.js'
import {fileName} from '../system/disk.js'
import {resultText} from './database.js'
import {processView} from './process-view.js'
import {bloodCLI} from './blood-cli.js'
import {vimHelp,vimView} from './vim-view.js'

const examples = [
  ['Hello World', './hello'],
  ['Vim', 'vim hello.blood'],
  ['Blood', 'blood'],
  ['SQL', 'sql SELECT category, count(*) AS total FROM projects GROUP BY category'],
  ['Search', "bgrep '(?i)skyline'"],
  ['JSON', "bjq 'map(.title) | .[0:3]'"],
  ['Markdown', 'bmd'],
  ['Processes', 'vt'],
  ['Switchblade', 'switchblade'],
]
const tools = [
  'Blood programs · Examples use /home and the public catalog.',
  ...examples.map(([,command])=>'  ' + command),
  'sql or bsqlite opens Database in Files. Add SQL to run it here.',
  'bgrep pattern [file] searches lines. bjq filter [file] reads JSON.',
  'Use bmd /home/file.md to preview a saved note.',
  'save output.txt writes the last query, search or filter to a new file.',
  'vt shows live processes. Use ↑ ↓, Enter to focus, Q to quit.',
  'Ctrl C cancels an active query, filter or search.',
  'Use blood guide for the language, vim --help for editor keys.',
  'Type switchblade 72 F to C for a conversion. Enter copies the answer.',
].join('\n')

const readme = [
  'Explore Alex Berk’s work in /projects. Try find skyline, then open skyline.',
  'Save a new local note with write /home/ideas "First draft".',
  'Quote names with spaces. Use Notes to edit existing files.',
  'Notes stay in this browser. Clearing site data removes them.',
  'Use open with an app, file or URL. Try open https://example.com.',
  'Apps  ' + Object.keys(apps).join('  '),
  '↑ ↓  history    Ctrl L  clear screen    Ctrl C  discard input'
].join('\n')

function resolve(cwd, path) {
  const parts = path.startsWith('/') ? [] : cwd.split('/').filter(Boolean)
  for (const part of path.split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return '/' + parts.join('/')
}

function project(id) {
  return catalog.find(item => item.id === id)
}

function processes(rows) {
  return [' PID  STATE   PAGES  QUEUE    TURNS  PROGRAM', ...rows.map(row =>
    [String(row.pid).padStart(4), row.paused ? 'paused' : 'ready ',
      String(row.pages).padStart(5), String(row.queue).padStart(5),
      String(row.turns).padStart(7), row.name].join('  ')
  )].join('\n')
}

export function mount(root, ctx, payload = {}) {
  const {signal} = ctx
  const history = []
  let cwd = '/home'
  let cursor = 0
  let draft = ''
  let screen, lastOutput, task
  root.classList.add('bk-terminal')
  root.innerHTML = '<div role="log" tabindex="0" aria-label="Terminal output"></div>' +
    '<form><span></span><input aria-label="Command" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"></form>'
  const [log, form] = root.children
  const [prompt, input] = form.children
  const cancel = button('Cancel',()=>task?.abort())
  cancel.hidden = true
  form.append(cancel)
  const cli = bloodCLI(ctx,tool,path=>resolve(cwd,path))

  async function edit(path) {
    if (!path) throw Error('Usage  vim file   ·   Try vim hello.blood')
    if (path === '--help' || path === '-h') return vimHelp
    return openEditor(await cli.edit(path))
  }
  function openEditor(file) {
    if (signal.aborted) return
    ctx.setTitle('Vim · ' + file.name)
    screen = vimView(root,ctx,file,finishScreen)
  }
  function finishScreen(error) {
    screen = undefined
    ctx.setTitle('Terminal · ' + cwd)
    if (error) print(error,'bk-error')
    if (root.closest('.front')) focus()
  }

  async function tool(name,data) {
    task = new AbortController()
    cancel.hidden = false
    try { return await ctx.tool(name,data,task.signal) }
    catch (error) {
      if (task.signal.aborted) throw Error('Command canceled.')
      throw error
    } finally {
      task = undefined
      cancel.hidden = true
    }
  }

  function print(value, style = '') {
    if (!value) return
    const line = document.createElement('div')
    line.className = style
    line.textContent = value
    log.append(line)
    while (log.childElementCount > 400) log.firstChild.remove()
    log.scrollTop = log.scrollHeight
  }

  function change(path) {
    if (!['/', '/home', '/projects'].includes(path)) throw Error('No such directory.')
    cwd = path
    prompt.textContent = cwd + ' ›'
    ctx.setTitle('Terminal · ' + cwd)
  }

  async function list(path) {
    if (path === '/') return 'home/  projects/'
    if (path === '/projects') return catalog.map(p => p.id.padEnd(18) + '  ' + p.title).join('\n')
    if (path === '/home') {
      const notes = await ctx.request('list')
      return notes.map(n => n.name + (n.executable ? ' *  executable' : '') + '  ' + n.size + ' B').join('\n') || 'No files yet.'
    }
    throw Error('No such directory.')
  }

  async function access(path, open) {
    if (path.startsWith('/projects/')) {
      const item = project(path.slice(10))
      if (!item) throw Error('Project not found.')
      if (open) return launch('collection', {id:item.id})
      return [item.title, [item.company, item.period].filter(Boolean).join(' · '),
        item.summary, item.detail, item.url].filter(Boolean).join('\n')
    }
    if (!path.startsWith('/home/')) throw Error('Specify a file in /home or /projects.')
    const note = await ctx.request('read', {name:path.slice(6)})
    if (!note) throw Error('Note not found.')
    if (note.image) {
      if (open) return cli.execute(path,note.modified)
      throw Error('Binary executable. Read ' + note.source + ' instead.')
    }
    if (open && note.name.endsWith('.blood')) return openEditor(note)
    if (open) return launch('notes', {name:note.name})
    return note.text
  }

  async function launch(app, data = {}) {
    if (!signal.aborted) await ctx.open(app, data)
  }

  async function run(line) {
    if (line.length > 2048) throw Error('Command exceeds 2048 characters.')
    const {command, args, text} = await ctx.request('terminal', line)
    if (signal.aborted) return
    const [first, ...rest] = args
    const path = () => resolve(cwd, first)
    function requireArgs(usage, min = 1, max = 1) {
      if (!first || args.length < min || args.length > max) throw Error('Usage  ' + usage)
    }
    switch (command) {
      case 'tools': return tools
      case 'blood': return cli.run(args)
      case 'exec':
        requireArgs('./program')
        return cli.execute(first)
      case 'vim':
        requireArgs('vim file   ·   Try vim hello.blood')
        return edit(first)
      case 'bsqlite': {
        if (!first) return launch('files',{database:true})
        lastOutput = undefined
        const result = await tool('bsqlite',{query:first})
        const output = resultText(result)
        if (result.truncated) return output + '\nPartial result. Narrow the query to save.'
        lastOutput = output
        return output
      }
      case 'bgrep':
      case 'bjq': {
        requireArgs(command === 'bjq' ? 'bjq filter [file]' : 'bgrep pattern [file]',1,2)
        lastOutput = undefined
        const input = rest.length ? await access(resolve(cwd,rest[0]),false) :
          command === 'bjq' ? JSON.stringify(catalog) :
          catalog.map(p=>[p.id,p.title,p.company,p.summary].filter(Boolean).join('  ')).join('\n')
        lastOutput = await tool(command,{input,query:first})
        return lastOutput || 'No results.'
      }
      case 'save': {
        requireArgs('save file')
        if (lastOutput === undefined) throw Error('Run sql, bgrep or bjq first.')
        const target = path()
        if (!target.startsWith('/home/')) throw Error('Only /home is writable.')
        const name = fileName(target.slice(6))
        const note = await ctx.request('save',{name,text:lastOutput,modified:0})
        return 'Saved /home/' + note.name + ' · ' + note.size + ' B'
      }
      case 'bmd': {
        if (!args.length) return launch('notes',{sample:true})
        requireArgs('bmd [file]')
        const target = path()
        if (!target.startsWith('/home/')) throw Error('Choose a file in /home.')
        return launch('notes',{name:fileName(target.slice(6)),preview:true})
      }
      case 'vt': {
        if (args.length) throw Error('Usage  vt')
        screen = processView(root,ctx,finishScreen)
        return
      }
      case 'print': return text
      case 'error': throw Error(text)
      case 'pwd': return cwd
      case 'cd':
        if (args.length) requireArgs('cd path')
        return change(first ? path() : '/home')
      case 'ls':
        if (args.length) requireArgs('ls [path]')
        return list(first ? path() : cwd)
      case 'cat':
        requireArgs('cat file')
        return access(path(), false)
      case 'write': {
        requireArgs('write file text', 2, Infinity)
        const target = path()
        if (!target.startsWith('/home/')) throw Error('Only /home is writable.')
        const name = fileName(target.slice(6))
        if (await ctx.request('read', {name})) throw Error('File exists. Open /home/' + name + ' in Notes to edit.')
        if (signal.aborted) return
        // The disk checks this revision in the write transaction, even across tabs.
        const saved = await ctx.request('save', {name, text:rest.join(' '), modified:0})
        return 'Saved /home/' + saved.name + ' · ' + saved.size + ' B'
      }
      case 'switchblade': return ctx.switchblade(args.join(' '))
      case 'open':
        requireArgs('open app|project|file|URL')
        if (first === 'switchblade') return ctx.switchblade()
        if (/^https?:\/\//i.test(first)) return launch('browser', {url:first})
        if (Object.hasOwn(apps, first)) return launch(first)
        if (project(first)) return launch('collection', {id:first})
        return access(path(), true)
      case 'find': {
        requireArgs('find query', 1, Infinity)
        const query = args.join(' ')
        const ids = await ctx.request('search', query)
        const results = ids.map(id => '/projects/' + id + '  ' + project(id).title)
        try {
          for (const {name} of await ctx.request('list')) {
            if (name.toLowerCase().includes(query.toLowerCase())) results.push('/home/' + name)
          }
        } catch (error) {
          results.push('/home unavailable. ' + error.message)
        }
        return results.join('\n') || 'No matches.'
      }
      case 'ps': return processes(ctx.list())
      case 'top': return launch('monitor')
      case 'kill': {
        requireArgs('kill pid')
        const pid = Number(first)
        if (!/^[1-9]\d*$/.test(first) || !ctx.list().some(p => p.pid === pid)) throw Error('Unknown PID.')
        if (pid === 1) throw Error('Supervisor is protected.')
        if (!ctx.kill(pid)) throw Error('Process did not exit.')
        return 'Ended PID ' + pid
      }
      case 'df': {
        const notes = await ctx.request('list')
        return '/home  ' + notes.length + ' files · ' + notes.reduce((s,n) => s + n.size, 0) +
          ' B · 64 KiB per file\n/projects  ' + catalog.length + ' entries · read only'
      }
      case 'clear': return log.replaceChildren()
      case 'history': return history.map((s,i) => (i+1) + '  ' + s).join('\n')
      case 'echo': return args.join(' ')
      case 'whoami': return 'guest'
      case 'uname': return 'BerkOS · Blood · wasm32'
      case 'date': return new Date().toLocaleString()
      case 'about': return 'BerkOS · Alex Berk\nBlood runs the supervisor and command parser in WebAssembly. Your browser hosts the workers, windows and storage.'
      case 'readme': return readme
      case 'exit': return ctx.close()
      default: throw Error('Unsupported shell response.')
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (input.readOnly) return
    const line = input.value
    if (line.trim()) {
      history.push(line)
      if (history.length > 100) history.shift()
    }
    cursor = history.length
    draft = input.value = ''
    print(prompt.textContent + ' ' + line, 'bk-command')
    input.readOnly = true
    try {
      const output = await run(line)
      if (!signal.aborted) print(output)
    } catch (error) {
      if (!signal.aborted) print(error.message, 'bk-error')
    } finally {
      input.readOnly = false
    }
  }, {signal})

  input.addEventListener('keydown', event => {
    if (task && event.ctrlKey && event.key.toLowerCase() === 'c' && !getSelection().toString()) {
      event.preventDefault()
      task.abort()
      return
    }
    if (event.isComposing || input.readOnly) return
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      if (cursor === history.length) draft = input.value
      cursor = Math.max(0, Math.min(history.length, cursor + (event.key === 'ArrowUp' ? -1 : 1)))
      input.value = history[cursor] ?? draft
      input.setSelectionRange(input.value.length, input.value.length)
    } else if (event.ctrlKey && event.key === 'l') log.replaceChildren()
    else if (event.ctrlKey && event.key === 'c' && input.selectionStart === input.selectionEnd && !getSelection().toString()) {
      print(prompt.textContent + ' ' + input.value + '^C', 'bk-command')
      input.value = ''
      cursor = history.length
    } else return
    event.preventDefault()
  }, {signal})
  const focus = () => (screen || input).focus({preventScroll:true})
  root.addEventListener('click', () => { if (!screen && !getSelection().toString()) focus() }, {signal})
  ctx.onActivate(focus)
  change('/home')
  print('BerkOS  /  Blood shell    ·    PID ' + ctx.pid, 'bk-command')
  print('Try ./hello  ·  vim hello.blood  ·  blood run hello.blood')
  print('Type help for commands or tools for examples.')
  const shortcuts = element('div','bk-examples')
  for (const [label,command] of examples) {
    const shortcut = button(label,()=>{
      if (input.readOnly || screen) return
      input.value = command
      form.requestSubmit()
    })
    shortcut.title = command
    shortcuts.append(shortcut)
  }
  log.append(shortcuts)
  focus()
  // Files passes a name directly. It never supplies a shell command line.
  if (payload.edit || payload.executable) {
    input.readOnly = true
    const path = '/home/' + (payload.edit || payload.executable)
    print(prompt.textContent + ' ' + (payload.edit ? 'vim ' : '') + path,'bk-command')
    const start = payload.edit ? edit(path) : cli.execute(path,payload.modified)
    start.then(value=>print(value),error=>print(error.message,'bk-error'))
      .finally(()=>{ input.readOnly = false })
  }
}

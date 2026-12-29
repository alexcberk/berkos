import {fileName} from '../system/disk.js'

// Terminal owns the disk grants. A compiler process sees one source buffer
// or one explicit executable, without an IndexedDB or project handle.
export function bloodCLI(ctx,tool,resolve) {
  function home(path) {
    const target = resolve(path)
    if (!target.startsWith('/home/')) throw Error('Choose a file in /home.')
    return fileName(target.slice(6))
  }
  const read = name=>ctx.request('read',{name})
  const invoke = data=>tool('blood',data)

  async function edit(path) {
    const name = home(path)
    const file = await read(name)
    if (file?.image) throw Error('Edit the source instead. Try vim ' + file.source)
    return file ?? {name,text:'',modified:0}
  }
  async function execute(path,revision) {
    const file = await read(home(path))
    if (!file) throw Error('Executable not found. Use ls to list files.')
    if (revision && revision !== file.modified) throw Error('File changed. Refresh Files to run this version.')
    if (!file.image) throw Error('Not an executable. Try blood run ' + file.name)
    return invoke({verb:'exec',image:file.image})
  }
  async function run(args) {
    const [verb='help',arg,option,output] = args
    if (['-h','--help','help','-V','--version'].includes(verb)) return invoke({verb})
    if (verb === 'guide') {
      if (args.length > 2) throw Error('Usage  blood guide [topic]')
      return invoke({verb,arg})
    }
    if (verb === 'new') {
      if (args.length !== 2 || !arg) throw Error('Usage  blood new name')
      const name = home(arg.endsWith('.blood') ? arg : arg + '.blood')
      const stem = name.slice(0,-6)
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(stem)) throw Error('Use an identifier like hello or answer.')
      if (await read(name)) throw Error('File exists. Try vim ' + name)
      const text = await invoke({verb,arg:stem})
      if (ctx.signal.aborted) return
      await ctx.request('save',{name,text,modified:0})
      return 'Created /home/' + name + '\nTry vim ' + name + ' or blood run ' + name
    }
    if (!['run','check','build','map','show'].includes(verb))
      throw Error('Unavailable on BerkOS. Type blood for commands.')
    const build = verb === 'build', show = verb === 'show'
    if (!arg || (build ? !(args.length === 2 || args.length === 4 && option === '-o' && output) :
      show ? args.length !== 3 || !option : args.length !== 2))
      throw Error('Usage  blood ' + verb + ' file.blood' + (show ? ' symbol' : build ? ' [-o name]' : ''))
    const name = home(arg), file = await read(name)
    if (!file) throw Error('No /home/' + name + '. Try blood new answer.')
    if (file.image) throw Error('Use a Blood source file such as ' + file.source + '.')
    const request = {verb,source:file.text,symbol:option}
    if (!build) return invoke(request)
    const destination = output ? home(output) : fileName(name.endsWith('.blood') ? name.slice(0,-6) : name + '.wasm')
    const old = await read(destination)
    if (old && (!old.image || old.source !== name))
      throw Error('File exists. Choose another executable name with -o.')
    const image = await invoke(request)
    if (ctx.signal.aborted) return
    const result = await ctx.request('install',{name:destination,source:name,image,
      modified:old?.modified ?? 0,sourceModified:file.modified})
    return 'Built /home/' + result.name + ' · ' + result.size + ' B'
  }
  return {edit,execute,run}
}

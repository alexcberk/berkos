// BerkOS target for the stack program lowered by the Blood parser.
// Values stay in Wasm. The only host service is bounded UTF-8 output.
import {lower} from './blood-front.js'

const utf8 = new TextEncoder()
const unit = '()', i64 = 0x7e, i32 = 0x7f
const type = new Map([['i64',i64],['str',i64],['bool',i32],[unit,0x40]])
const binary = new Map([['+',0x7c],['-',0x7d],['*',0x7e],['/',0x7f],['%',0x81],
  ['==',0x51],['!=',0x52],['<',0x53],['>',0x55],['<=',0x57],['>=',0x59]])
function uint(n) {
  const out = []
  while (n >= 128) { out.push(128 | n & 127); n >>>= 7 }
  return [...out,n]
}
function signed(n) {
  const bytes = []
  while (n < -64n || n > 63n) { bytes.push(Number(n & 127n) | 128); n >>= 7n }
  return [...bytes,Number(n & 127n)]
}
const sized = bytes=>[...uint(bytes.length),...bytes]
const nameBytes = name=>sized(utf8.encode(name))
const block = (id,bytes)=>[id,...sized(bytes)]
const vector = values=>[...uint(values.length),...values.flat()]
const fail = (at,message)=>{ throw Error(at.line + ':' + at.column + ': ' + message) }

function functions(ops) {
  const entries = new Map()
  let fn
  for (const op of ops) {
    const {kind,name} = op
    if (kind === 'unsupported') fail(op,'BerkOS cannot build this ' + name + '.')
    if (kind === 'fn') {
      if (entries.has(name)) fail(op,'Duplicate function ' + name)
      fn = {index:entries.size + 1,params:[],ops:[],at:op}
      entries.set(name,fn)
    } else if (kind === 'param') fn.params.push({name})
    else if (kind === 'type' || kind === 'body') {
      if (!type.has(name) || kind === 'type' && name === unit)
        fail(op,'The local target supports i64, str, bool and unit results.')
      if (kind === 'body') fn.result = name
      else fn.params.at(-1).type = name
    } else fn.ops.push(op)
  }
  const main = entries.get('main')
  if (!main || main.params.length || main.result === 'str')
    throw Error('Provide a main() function returning i64, bool or no value.')
  return entries
}

// Save both operands in scratch locals to check signed overflow in Wasm.
function arithmetic(op,tmp) {
  const local = n=>[0x20,...uint(tmp+n)]
  const set = n=>[0x21,...uint(tmp+n)]
  const a = local(0), b = local(1), result = local(2)
  const begin = [...set(1),...set(0),...a,...b,binary.get(op),...set(2)]
  const trap = [0x04,0x40,0,0x0b] // if bad, unreachable, end
  // Blood traps on MIN % -1 whereas Wasm remainder would produce zero.
  if (op === '%') return [...set(1),...set(0),...a,0x42,...signed(-(1n<<63n)),0x51,
    ...b,0x42,0x7f,0x51,0x71,...trap,...a,...b,binary.get(op)]
  // For multiplication the product divided by a nonzero factor must
  // give the other operand. A signed division overflow also traps.
  if (op === '*') return [...begin,...b,0x50,0x45,0x04,0x40,...result,...b,0x7f,
    ...a,0x52,...trap,0x0b,...result]
  const [x,y] = op === '+' ? [result,b] : [b,a]
  return [...begin,...a,...x,0x85,...y,...result,0x85,0x83,0x42,0,0x53,...trap,...result]
}

function body(fn,entries,data) {
  const locals = [...fn.params], bindings = [...fn.params]
  const out = [], stack = [], marks = [], branches = []
  const tmp = locals.length
  for (let i=0; i<3; i++) locals.push({type:'i64'})
  function call(op) {
    const name = op.name.replaceAll(/\s/g,'')
    const args = stack.splice(marks.pop())
    if (['std.sys.Stdio.write_out','std.sys.Stdio.write_err_bytes','std.sys.Stdio.eprintln'].includes(name)) {
      if (args.length !== 1 || args[0] !== 'str') fail(op,'Stdio takes one string here.')
      out.push(0x10,0)
      if (name.endsWith('.eprintln')) { literalString('\n'); out.push(0x10,0) }
      stack.push(unit)
      return
    }
    const target = entries.get(name)
    if (!target || target.params.length !== args.length || target.params.some((p,i)=>p.type !== args[i]))
      fail(op,'Cannot lower this call to ' + name + '.')
    out.push(0x10,...uint(target.index))
    stack.push(target.result)
  }
  function literalString(s) {
    const bytes = utf8.encode(s)
    // A string is a length in the high word and a byte offset in the low word.
    out.push(0x42,...signed(BigInt(bytes.length) << 32n | BigInt(data.length)))
    if (data.length + bytes.length > 65536) throw Error('Too much text for one page.')
    for (const b of bytes) data.push(b)
  }
  for (const op of fn.ops) {
    const {kind,name} = op
    switch (kind) {
      case 'literal': {
        if (name === unit) { stack.push(unit); break }
        if (name === 'true' || name === 'false') {
          out.push(0x41,Number(name === 'true')); stack.push('bool'); break
        }
        let n
        const digits = name.replaceAll('_','').replace(/i64$/,'')
        try { n = digits.startsWith('-') ? -BigInt(digits.slice(1)) : BigInt(digits) }
        catch { fail(op,'Use a signed 64-bit integer.') }
        if (BigInt.asIntN(64,n) !== n) fail(op,'Integer outside the i64 range.')
        out.push(0x42,...signed(n)); stack.push('i64'); break
      }
      case 'string': literalString(name); stack.push('str'); break
      case 'read': {
        const local = bindings.findLast(v=>v.name === name)
        if (!local) fail(op,'Unknown local ' + name)
        out.push(0x20,...uint(locals.indexOf(local))); stack.push(local.type); break
      }
      case 'bind': {
        const local = {name,type:stack.pop()}
        if (!local.type || local.type === unit) fail(op,'Expected a value.')
        out.push(0x21,...uint(locals.length)); locals.push(local); bindings.push(local); break
      }
      case 'leave': bindings.pop(); break
      case 'args': marks.push(stack.length); break
      case 'call': call(op); break
      case 'propagate':
        if (stack.at(-1) !== unit) fail(op,'Only Stdio errors can propagate here.')
        break
      case 'unary':
        if (name === '-' && stack.at(-1) === 'i64') out.push(0x42,0x7f,...arithmetic('*',tmp))
        else if (name === '!' && stack.at(-1) === 'bool') out.push(0x45)
        else fail(op,'Unsupported unary operation ' + name)
        break
      case 'binary': {
        if (stack.pop() !== 'i64' || stack.pop() !== 'i64' || !binary.has(name))
          fail(op,'Use i64 arithmetic or comparisons.')
        if (['+','-','*','%'].includes(name)) out.push(...arithmetic(name,tmp))
        else out.push(binary.get(name))
        stack.push(binary.get(name) < 0x7c ? 'bool' : 'i64')
        break
      }
      case 'if':
        if (stack.pop() !== 'bool') fail(op,'Expected a condition.')
        out.push(0x04,0x40); branches.push({at:out.length-1}); break
      case 'else': branches.at(-1).then = stack.pop(); out.push(0x05); break
      case 'end': {
        const branch = branches.pop(), other = stack.pop()
        const result = branch.then === 'return' ? other : branch.then
        if (result !== other && other !== 'return') fail(op,'Branches have different types.')
        out[branch.at] = result === 'return' ? 0x40 : type.get(result)
        out.push(0x0b)
        if (result === 'return') out.push(0)
        stack.push(result); break
      }
      case 'return':
        if (stack.pop() !== fn.result) fail(op,'Return value has the wrong type.')
        out.push(0x0f); stack.push('return'); break
      case 'discard': if (![unit,'return'].includes(stack.pop())) out.push(0x1a); break
      default: fail(op,'Unknown instruction.')
    }
    if (out.length > 65536) throw Error('Program is too large.')
  }
  if (stack.length !== 1 || ![fn.result,'return'].includes(stack[0]))
    fail(fn.at,'Check this function’s result type.')
  const decls = locals.slice(fn.params.length).map(v=>[1,type.get(v.type)])
  return sized([...vector(decls),...out,0x0b])
}

export async function compile(source) {
  const entries = functions(await lower(source))
  const fns = [...entries.values()], main = entries.get('main')
  const data = [], bodies = fns.map(fn=>body(fn,entries,data))
  const signatures = fns.map(fn=>[0x60,...sized(fn.params.map(p=>type.get(p.type))),
    ...sized(fn.result === unit ? [] : [type.get(fn.result)])])
  const bytes = new Uint8Array([
    0,97,115,109,1,0,0,0,
    ...block(1,vector([[0x60,1,i64,0],...signatures])),
    ...block(2,[1,...nameBytes('env'),...nameBytes('write_out'),0,0]),
    ...block(3,vector(fns.map(fn=>uint(fn.index)))),
    ...block(5,[1,1,1,1]), // One page, fixed maximum.
    ...block(7,vector([[...nameBytes('memory'),2,0],[...nameBytes('main'),0,...uint(main.index)]])),
    ...block(10,vector(bodies)),
    ...block(11,[1,0,0x41,0,0x0b,...sized(data)])
  ])
  if (bytes.length > 65536) throw Error('Executable exceeds 64 KiB.')
  if (!WebAssembly.validate(bytes)) throw Error('This program needs the native Blood target.')
  return bytes
}

export async function execute(image) {
  if (!(image instanceof Uint8Array) || image.length > 65536) throw Error('Invalid executable.')
  const output = new Uint8Array(65536)
  let size = 0
  function write_out(slice) {
    const start = Number(slice & 0xffffffffn), length = Number(slice >> 32n)
    if (length < 0 || size + length > output.length) throw Error('Program output exceeded 64 KiB.')
    output.set(new Uint8Array(instance.exports.memory.buffer,start,length),size)
    size += length
  }
  const {instance} = await WebAssembly.instantiate(image,{env:{write_out}})
  const value = instance.exports.main()
  const decoder = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
  const text = decoder.decode(output.subarray(0,size))
  const result = typeof value === 'number' ? String(Boolean(value)) : String(value ?? '')
  return text + result
}

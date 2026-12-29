// Translate the core of berk_call in WABT's flat WAT to a bit-vector formula.
// All inputs and all arena words are symbolic. No Wasm execution is involved.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {programSpec} from '../public/system/machine.js'
import {checkEffects} from './kernel-effects.mjs'

const wat = readFileSync(process.argv[2], 'utf8')
// Function numbers, cut points and data segment layout require fresh
// inspection for a different binary or a different WAT printer.
if (createHash('sha256').update(wat).digest('hex') !==
    '719e9c89a03155de975ba5fca3548ccd4599cef212eef4e6434bad1a2f594f49')
  throw Error('Review the WAT before applying this translation to another build.')
const [,id] = wat.match(/\(export "berk_call" \(func (\d+)\)\)/)
function decode(number) {
  const body = wat.split('  (func (;'+number+';)')[1].split('\n  (')[0]
  const ops = body.split('\n').map(line=>line.trim().split(/\s+/))
  const blocks = [], outer = [], jumps = new Map()
  for (const [pc,[op,arg]] of ops.entries()) {
    if (op === 'block' || op === 'loop') {
      const block = {op,entry:pc+1}
      if (!blocks.length) outer.push(block)
      blocks.push(block)
    } else if (op === 'end') blocks.pop().exit = pc+1
    else if (op === 'br' || op === 'br_if') jumps.set(pc,blocks.at(-1-Number(arg)))
  }
  const arity = body.match(/\(param ([^)]+)\)/)[1].split(' ').length
  return {number,body,ops,outer,jumps,arity,stop:ops.length}
}
// Start after the C ABI slice descriptor is saved. Stop before cleanup.
const entry = decode(Number(id))
const helpers = new Map([16,17,18,19,20,21].map(n=>[n,decode(n)]))
const start = entry.ops.findIndex(([op,arg])=>op === 'i32.store' && arg === 'offset=8') + 1
entry.stop = entry.outer[1].exit
if (!start || !entry.stop || !entry.body.trimEnd().endsWith('local.get 11)'))
  throw Error('Review the entry point and ABI boundaries for this compiler.')

const [,base,encoded] = wat.match(/\(data \(;0;\) \(i32.const (\d+)\) "([^"]*)"\)/)
const bytes = encoded.replace(/\\([0-9a-f]{2})/g,(_,pair)=>String.fromCharCode(parseInt(pair,16)))
const word = n=>'(_ bv'+(n>>>0)+' 32)'
const wide = v=>'((_ zero_extend 32) '+v+')'
const outcome = (type,value)=>'(concat '+word(type)+' '+value+')'
const unsupported = outcome(3,word(0))
const helper = n=>outcome(1,word(n))
const ceiling = (index,mask)=>outcome(4+index,word(mask))
const choice = (c,a,b)=>'(ite '+c+' '+a+' '+b+')'
const bv = (op,...args)=>'('+op+' '+args.join(' ')+')'
const flag = expr=>choice(expr,word(1),word(0))
const definitions = new Map()
function term(expression,type='W') {
  if (definitions.has(expression)) return definitions.get(expression)
  const name = 'v'+definitions.size
  definitions.set(expression,name)
  console.log('(define-fun '+name+' () '+type+' '+expression+')')
  return name
}
console.log(`(set-logic QF_AUFBV)
(define-sort W () (_ BitVec 32))
(define-sort R () (_ BitVec 64))
(declare-const arena (Array W W))`)
for (const key of ['base','opcode','pid','a','b','c','scratch'])
  console.log('(declare-const '+key+' W)')

// A result is either an ordinary word, an encountered helper call, a read
// of the spawn ceiling, or an unsupported path. In the additional spawn
// query, continue past the ceiling and accumulate the ordered write trace.
const binary = {add:'bvadd',sub:'bvsub',mul:'bvmul',and:'bvand',or:'bvor'}
const relation = {eq:'=',ne:'distinct',gt_u:'bvugt',lt_u:'bvult',lt_s:'bvslt',
  le_u:'bvule',ge_u:'bvuge',ge_s:'bvsge'}
const descriptor = term(bv('bvadd','scratch',word(8)))
const word64 = n=>'(_ bv'+BigInt.asUintN(64,BigInt(n))+' 64)'
const aligned = (offset,last)=>bv('and',bv('bvule',offset,word(last)),bv('=',bv('bvand',offset,word(3)),word(0)))
function write(trace,offset,value) {
  const memory = term(bv('store',trace.memory,offset,value),'(Array W W)')
  if (trace.writes) return {...trace,memory,writes:[...trace.writes,[offset,value]]}
  return {...trace,memory,valid:term(bv('and',trace.valid,aligned(offset,3132)),'Bool')}
}
function follow(pc,locals,stack = [],trace) {
  const code = trace?.code ?? entry
  const {ops,jumps,stop} = code
  function pop() {
    if (!stack.length) throw Error('Missing operand at '+pc)
    return stack.pop()
  }
  for (;pc<stop;pc++) {
    const [op,arg] = ops[pc]
    if (trace?.finish && op==='memory.fill') {
      // Boot zeros the tail, leaving only the first three words untouched.
      const size = pop(), byte = pop(), to = pop()
      if (size!==word(3124) || byte!==word(0)) throw Error('Unexpected bulk fill')
      const valid = term(bv('and',trace.valid,bv('=',to,bv('bvadd','base',word(12)))),'Bool')
      let memory = '((as const (Array W W)) (_ bv0 32))'
      for (const i of [0,4,8])
        memory = bv('store',memory,word(i),bv('select',trace.memory,word(i)))
      trace = {...trace,memory:term(memory,'(Array W W)'),valid}
    } else if (trace?.finish && op==='i64.store' && arg==='align=4') {
      const value = pop(), offset = term(bv('bvsub',pop(),'base'))
      trace = write(trace,offset,'((_ extract 31 0) '+value+')')
      trace = write(trace,term(bv('bvadd',offset,word(4))),'((_ extract 63 32) '+value+')')
    } else if (trace && op==='i32.store' && !arg) {
      const value = pop(), offset = term(bv('bvsub',pop(),'base'))
      trace = write(trace,offset,value)
    } else if (op==='loop' && code.number===19) {
      // Induct over an arbitrary scheduler iteration. Check initialization
      // before generalizing the offset. Discard overwritten scratch locals.
      if (stack.length || trace.memory!=='arena') throw Error('Unexpected scan entry')
      const valid = term(bv('and',trace.valid,bv('=',locals[0],'base'),
        bv('=',locals[1],'cursor'),bv('=',locals[2],word(0))),'Bool')
      trace = {...trace,valid,header:pc+1}
      locals = ['base','cursor','step']
    } else if (op==='block' || op==='end' || (trace && op==='loop')) {
      if (stack.length) throw Error('Review block signature at '+pc)
    } else if (op==='local.get') {
      if (locals[arg]===undefined) throw Error('Unbound local '+arg)
      stack.push(locals[arg])
    } else if (op==='local.tee' || op==='local.set') {
      locals[arg] = pop()
      if (op==='local.tee') stack.push(locals[arg])
    } else if (op==='i32.const') stack.push(word(Number(arg)))
    else if (op==='i64.const') stack.push(word64(arg))
    else if (op==='i32.wrap_i64') stack.push(term('((_ extract 31 0) '+pop()+')'))
    else if (op==='i64.extend_i32_u') stack.push(term(wide(pop()),'R'))
    else if (op==='i32.eqz') stack.push(term(flag(bv('=',pop(),word(0)))))
    else if (op==='i64.load' && arg==='offset=8' && stack.at(-1)===descriptor) {
      pop()
      stack.push(wide(word(784)))
    } else if (op==='i32.load' && !arg && stack.at(-1)===descriptor) {
      pop()
      stack.push('base')
    } else if (op==='i32.load8_u' && arg) {
      const index = pop(), first = Number(arg.split('=')[1]) - Number(base)
      if (first<0 || first>=bytes.length) throw Error('Unmapped mask table')
      // In this pinned image the permission table ends at the end of data segment zero.
      const table = bytes.slice(first)
      let decision = unsupported
      for (let i=table.length-1;i>=0;i--)
        decision = choice(bv('=',index,word(i)),ceiling(i,table.charCodeAt(i)),decision)
      const access = term(decision,'R')
      if (!trace?.writes) return access
      stack.push(term('((_ extract 31 0) '+access+')'))
      return term(choice(bv('=',access,unsupported),unsupported,follow(pc+1,locals,stack,trace)),'R')
    } else if (op==='i32.load' || op==='i32.load8_u') {
      if (arg) throw Error('Unexpected memory immediate')
      const offset = term(bv('bvsub',pop(),'base'))
      // Aligned loads only. An in-range relative offset and a non-wrapping
      // arena guarantee that this byte address is valid.
      const valid = aligned(offset,3132)
      const data = bv('select',trace?.memory || 'arena',offset)
      stack.push(term(op==='i32.load' ? data : bv('bvand',data,word(255))))
      return term(choice(valid,follow(pc+1,locals,stack,trace),unsupported),'R')
    } else if (op==='br_if' || op==='br') {
      const condition = op==='br_if' ? pop() : null
      const target = jumps.get(pc)
      if (code.number===19 && target.op==='loop' && condition && !stack.length) {
        if (target.entry!==trace.header || trace.memory!=='arena') throw Error('Unexpected scan back edge')
        const continues = bv('and',trace.valid,'expected-more',bv('=',locals[0],'base'),
          bv('=',locals[1],'cursor'),bv('=',locals[2],bv('bvadd','step',word(1))),
          bv('bvult',locals[2],word(32)))
        return term(choice(bv('distinct',condition,word(0)),
          choice(continues,wide(word(0)),unsupported),follow(pc+1,locals,[],trace)),'R')
      }
      if (trace?.writes && target.op==='loop' && !condition && !stack.length) {
        // The compiled allocator probes two slots per iteration. Reaching
        // a seventeenth pair must be ruled out, never silently truncated.
        if (trace.backEdges===15) return unsupported
        return follow(target.entry,locals,[],{...trace,backEdges:trace.backEdges+1})
      }
      if (stack.length || target.op!=='block' || target.exit<=pc || target.exit>stop)
        throw Error('Invalid block exit at '+pc)
      const taken = follow(target.exit,locals.slice(),[],trace)
      if (!condition) return taken
      return term(choice(bv('distinct',condition,word(0)),taken,follow(pc+1,locals,[],trace)),'R')
    } else if (op==='call') {
      const child = helpers.get(Number(arg))
      if (!child) return unsupported
      if (!trace?.finish) return helper(child.number)
      if (child.arity!==stack.length || !child.ops[1][0].startsWith('(local'))
        throw Error('Unexpected helper ABI')
      function resume(value,final) {
        return follow(pc+1,locals.slice(),[value],{...trace,memory:final.memory,valid:final.valid})
      }
      return follow(2,stack,[],{...trace,code:child,resume})
    } else if (op==='return' && trace?.resume) {
      if (stack.length!==1) throw Error('Unexpected helper result')
      return trace.resume(pop(),trace)
    } else if ((op.startsWith('i32.') || op.startsWith('i64.')) && !arg) {
      const name = op.slice(4)
      if (!(name in binary || name in relation || name==='shl')) return unsupported
      const y = pop(), x = pop()
      if (name==='shl') stack.push(term(bv('bvshl',x,bv('bvand',y,word(31)))))
      else if (name in binary) stack.push(term(bv(binary[name],x,y),op.startsWith('i64.')?'R':'W'))
      else stack.push(term(flag(bv(relation[name],x,y))))
    } else return unsupported
  }
  if (code!==entry || stack.length || pc!==stop || !locals[11]) throw Error('Unexpected return shape')
  if (trace?.finish) return trace.finish(locals[11],trace)
  if (trace) return checkedSpawn(locals[11],trace.writes)
  return wide(locals[11])
}
const args = ['base',word(784),'opcode','pid','a','b','c','scratch']
args[10] = wide(word(784))
const result = follow(start,args.slice())

// The independent specification addresses fields with division remainders
// and byte strides. The live host manifest supplies the approved masks.
const manifest = Object.values(programSpec)
const masks = manifest.reduceRight((rest,[kind,mask])=>
  choice(bv('=','a',word(kind)),ceiling(kind-1,mask),rest),wide(word(0)))
console.log(`
(define-fun observed () R ${result})
(define-fun expected-mask () R ${masks})
(define-fun slot ((p W)) W (bvadd (_ bv64 32) (bvmul (_ bv96 32) (bvurem p (_ bv32 32)))))
(define-fun current () Bool
  (and (= (select arena (_ bv0 32)) #x424b0001)
       (bvuge pid (_ bv1 32)) (bvule pid #x7fffffff)
       (= (select arena (slot pid)) pid)))
(define-fun root () Bool (= pid (_ bv1 32)))
(define-fun grants () W (select arena (bvadd (slot pid) (_ bv8 32))))
(define-fun total () W (select arena (_ bv16 32)))
(define-fun chargeable () Bool
  (and (bvuge c (_ bv1 32)) (bvule c (_ bv256 32))
       (bvule (bvadd ${wide('total')} ${wide('c')}) (_ bv1024 64))))
(assert (= (bvand base (_ bv3 32)) (_ bv0 32)))
(assert (bvuge base (_ bv1049424 32)))
(assert (bvule base (_ bv4294964156 32)))
(assert (bvule total (_ bv1024 32)))
(check-sat)`)
const expected = [
  null,
  ['(and root chargeable)','expected-mask'],
  ['true',helper(16)],
  ['(and root (bvugt a (_ bv1 32)))',helper(17)],
  ['(and (distinct a (_ bv0 32)) (= (bvand grants a) a))',wide(word(1))],
  ['(= (bvand grants (_ bv1 32)) (_ bv1 32))',helper(18)],
  ['root',helper(19)],
  ['true',helper(20)],
  ['(not root)',helper(21)],
  ['(and (or root (= pid a)) (bvult b (_ bv8 32)))',helper(17)],
  ['(and root (bvult a (_ bv32 32)))',wide('(select arena (slot a))')],
  ['(and root (bvuge a (_ bv2 32)) (bvule a (_ bv5 32)))',wide('(select arena (bvmul a (_ bv4 32)))')]
]
// One counterexample query per opcode, plus all unknown post-boot opcodes.
for (let i=1;i<=expected.length;i++) {
  const [guard,value] = expected[i] || ['false',unsupported]
  const which = i===expected.length ? 'bvuge' : '='
  console.log(`(push)
(assert (${which} opcode ${word(i)}))
(assert (distinct observed (ite (and current ${guard}) ${value} (_ bv0 64))))
(check-sat)
(pop)`)
}

// A failed allocation has no writes. Success has exactly the specified
// writes, all at aligned, in-bounds destinations. The separately derived
// first-free PID below must agree with the actual return word.
function checkedSpawn(pid,writes) {
  if (!writes.length) return choice(bv('=',pid,word(0)),wide(word(0)),unsupported)
  if (writes.length!==8) return unsupported
  const values = ['c',word(1),'(bvand b ((_ extract 31 0) expected-mask))','a',
    pid,bv('bvadd',pid,word(1)),'(bvadd total c)','(bvadd count (_ bv1 32))']
  const destinations = [24,12,8,4,0].map(n=>bv('bvadd','(slot '+pid+')',word(n)))
  destinations.push(word(4),word(16),word(8))
  const correct = writes.map(([offset,value],i)=>
    bv('and',bv('=',offset,destinations[i]),bv('=',value,values[i])))
  return term(choice(bv('and',...correct,bv('distinct',pid,word(0)),
    bv('=',bv('bvand',writes[2][1],'#xffffff80'),word(0))),wide(pid),unsupported),'R')
}
console.log(`(define-fun next-id () W (select arena (_ bv4 32)))
(define-fun count () W (select arena (_ bv8 32)))`)
let firstFree = word(0)
for (let i=31;i>=0;i--) {
  const candidate = term(bv('bvadd','next-id',word(i)))
  const available = bv('and',bv('bvule',candidate,'#x7fffffff'),
    bv('=','(select arena (slot '+candidate+'))',word(0)))
  firstFree = term(choice(available,candidate,firstFree))
}
const spawn = follow(start,args.slice(),[],{writes:[],memory:'arena',backEdges:0})
console.log(`(define-fun issued () W
  (ite (and current root chargeable (distinct expected-mask (_ bv0 64))) ${firstFree} (_ bv0 32)))
(push)
(assert (= opcode (_ bv1 32)))
(assert (bvuge next-id (_ bv32 32)))
(assert (bvule next-id #x80000000))
(assert (bvuge count (_ bv1 32)))
(assert (bvule count (_ bv32 32)))
(push)
(assert (distinct issued (_ bv0 32)))
(check-sat)
(pop)
(assert (distinct ${spawn} ${wide('issued')}))
(check-sat)
(pop)`)

// Compare the complete return value and an arbitrary aligned post-state
// word. All supported paths must also establish that every store was valid.
console.log(`(declare-const probe W)
(declare-const expected-return W)
(declare-const expected-at W)
(declare-const expected-more Bool)
(declare-const step W)
(define-fun cursor () W (select arena (_ bv12 32)))
(assert (bvult step (_ bv32 32)))
(assert ${aligned('probe',3132)})
(assert (bvule scratch (_ bv1048448 32)))`)
function finish(value,{valid,memory}) {
  const matches = bv('and',valid,'(not expected-more)',bv('=',value,'expected-return'),
    bv('=',bv('select',memory,'probe'),'expected-at'))
  return term(choice(matches,wide(word(0)),unsupported),'R')
}
checkEffects(follow(start,args.slice(),[],{finish,memory:'arena',valid:'true'}))

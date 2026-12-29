// Web devices shared by Alex's local game builds. The page owns the game
// simulation and the browser supplies input, canvas, files and the clock.
import {unlock} from './sound.js'

const player = {name:'You',reduceMotion:!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches}
player.reduceFlashing = player.reduceMotion
export const view = {cutouts:[]}
function measure() {
  view.width = Math.max(1,innerWidth)
  view.height = Math.max(1,innerHeight)
  view.safeArea = [0,0,view.width,view.height]
}
measure()
const buttons = new Map()
const pressed = new Map()
const touches = new Map()
const fingers = Array.from({length:10},()=>({x:0,y:0,down:false,touch:false,wheel:0}))
const clock = {now:0,scale:1}
const things = new Set()
const events = new Map()
const loading = document.getElementById('loading')
const page = {breather(){},moment(){},query:{}}
export function emit(name,...args) {
  for (const callback of events.get(name) || []) callback(...args)
}
export function add(thing) {
  things.add(thing)
  return thing
}

export function component({schema,starts={}}) {
  const fields = {}
  for (const [key,type] of Object.entries(schema)) {
    if (Array.isArray(type)) { fields[key] = starts[key] ?? type[0]; continue }
    if (type === 'button' || type === 'stick') { fields[key] = {}; continue }
    const [,name,count] = /^(\w+)(?:\[(\d*)\])?$/.exec(type)
    const zero = name === 'bool' ? false : name === 'thing' ? null : name === 'text' ? '' : 0
    fields[key] = count == null ? starts[key] ?? zero :
      Array.from({length:+count},(_,i)=>starts[key]?.[i] ?? zero)
  }
  return fields
}
function spawn(thing) {
  if (thing.style != null) {
    const el = document.createElement('div')
    el.style.cssText = thing.style
    if (thing.text) el.textContent = thing.text
    Object.defineProperty(thing,'text',{set(value){ el.textContent = value },get(){ return el.textContent }})
    if (thing.press) {
      buttons.set(el,thing.press)
      el.tabIndex = 0
      el.setAttribute('role','button')
    }
    Object.defineProperty(thing,'style',{set(css){ el.style.cssText = css },get(){ return el.style.cssText }})
    thing.element = el
    for (const child of thing.children || []) el.appendChild(spawn(child).element)
    document.body.appendChild(el)
    return thing
  }
  if (Array.isArray(thing.at)) {
    const [space,x,y,z] = thing.at
    thing.at = {space,x,y,z}
  }
  if (Array.isArray(thing.size)) {
    const [x,y,z] = thing.size
    thing.size = {x,y,z}
  }
  return add(thing)
}
function destroy(thing) {
  things.delete(thing)
  if (thing.at) delete thing.at
  if (thing.element) {
    buttons.delete(thing.element)
    thing.element.remove()
  }
}

async function bytes(file) {
  if (typeof file !== 'string' || !/^[\w.-]+\.(webp|png|bin)$/.test(file)) return
  const response = await fetch(file)
  if (!response.ok) throw Error('The artwork could not be loaded.')
  return new Uint8Array(await response.arrayBuffer())
}
export async function bitmap(file) {
  return createImageBitmap(new Blob([await bytes(file)]))
}
Object.assign(globalThis,{
  time:clock,me:player,pointer:fingers[0],pointers:fingers,canvas:view,room:{},files:{bytes},haptic(){},page,
  having:(...names)=>Array.from(things).filter(t=>names.every(key=>key in t)),
  spawn,destroy,on(name,fn) {
    if (!events.has(name)) events.set(name,[])
    events.get(name).push(fn)
  }
})
export function display(label) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-label',label)
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d',{alpha:false})
  function size() {
    const scale = Math.min(devicePixelRatio || 1,2,Math.sqrt(1600000 / (view.width * view.height)))
    canvas.width = Math.round(view.width*scale)
    canvas.height = Math.round(view.height*scale)
    ctx.setTransform(canvas.width/view.width,0,0,canvas.height/view.height,0,0)
  }
  size()
  on('resize',size)
  return ctx
}
const keys = new Set()
export function held(...codes) { return codes.some(key=>keys.has(key)) }
export function controls(fields,{schema,starts}) {
  for (const [name,type] of Object.entries(schema)) {
    const bindings = starts[name]
    const field = fields[name]
    if (type === 'button') {
      const down = held(...bindings)
      field.pressed = down && !field.held
      field.released = !down && field.held
      field.held = down
    }
    if (type === 'stick') {
      const [left,right,back,forward] = bindings || []
      field.right = bindings ? held(right)-held(left) : held('KeyD','ArrowRight')-held('KeyA','ArrowLeft')
      field.forward = bindings ? held(forward)-held(back) : held('KeyW','ArrowUp')-held('KeyS','ArrowDown')
    }
  }
}

export function run({step,frame,ready=()=>true}) {
  let prev = performance.now(), failed = false, started = false
  const opened = prev
  function fail(error) {
    failed = true
    loading.textContent = 'Could not start this game. ' + String(error?.message || error).slice(0,150)
    document.body.appendChild(loading)
    console.error(error)
  }
  function tick(draw) {
    if (failed) return
    try {
      const now = performance.now()
      if (!started) {
        if (!ready()) {
          if (now - opened > 30000) fail('Artwork timed out. Please reload.')
          return
        }
        prev = now
        loading.remove()
        started = true
      }
      const dt = Math.min(.1,Math.max(0,(now - prev)/1000))
      prev = now
      clock.now += dt * clock.scale
      step(dt)
      if (draw) frame(clock.now,dt)
      for (const press of buttons.values()) press.pressed = false
    } catch (error) { fail(error) }
  }
  function paint() {
    tick(true)
    if (!failed) requestAnimationFrame(paint)
  }
  function press(target,id) {
    const button = buttons.get(target)
    if (!button) return false
    button.pressed = true
    button.held = true
    pressed.set(id,button)
    tick(false)
    return true
  }
  function letGo(id) {
    const press = pressed.get(id)
    if (!press) return false
    press.held = false
    pressed.delete(id)
    tick(false)
    return true
  }
  function pointerEvent(e) {
    if (!started || e.type === 'pointerdown' && e.button !== 0) return
    const down = e.type === 'pointerdown', moving = e.type === 'pointermove'
    let p = touches.get(e.pointerId)
    if (down) {
      e.preventDefault()
      unlock()
      if (!touches.size) fingers[0].touch = e.pointerType === 'touch'
      if (press(e.target,e.pointerId)) return
      p = fingers.find(q=>!q.down)
      if (!p) return
      touches.set(e.pointerId,p)
      try { e.target.setPointerCapture(e.pointerId) } catch {}
    }
    if (!p) {
      if (!moving) letGo(e.pointerId)
      return
    }
    if (e.type !== 'pointercancel') { p.x = e.clientX; p.y = e.clientY }
    p.touch = e.pointerType === 'touch'
    p.pointerType = e.pointerType
    p.down = down || moving
    if (!p.down) touches.delete(e.pointerId)
    tick(false)
  }
  for (const type of ['pointerdown','pointermove','pointerup','pointercancel']) addEventListener(type,pointerEvent)
  function keyEvent(e) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.key === 'Tab') return
    const down = e.type === 'keydown'
    const code = e.code || (e.key === ' ' ? 'Space' : e.key.length === 1 ? 'Key'+e.key.toUpperCase() : e.key)
    e.preventDefault()
    if (e.repeat) return
    if (down) {
      unlock()
      if ((e.key === 'Enter' || e.key === ' ') && press(e.target,code)) return
      keys.add(code)
    } else {
      if (letGo(code)) return
      keys.delete(code)
    }
    emit('key',code,down)
    tick(false)
  }
  addEventListener('keydown',keyEvent)
  addEventListener('keyup',keyEvent)
  function release() {
    for (const p of touches.values()) p.down = false
    for (const code of keys) emit('key',code,false)
    for (const button of pressed.values()) button.held = false
    pressed.clear()
    keys.clear()
    touches.clear()
    tick(false)
  }
  addEventListener('blur',release)
  addEventListener('resize',()=>{ release(); measure(); emit('resize'); tick(true) })
  addEventListener('contextmenu',e=>e.preventDefault())
  emit('gpu')
  paint()
}

import {component,controls,display,run,view} from './host.js'
import {drawing} from './drawing.js'
import * as keys from 'game/keys.js'
import * as saga from 'game/saga.js'
import {hands} from 'game/hands.js'
import {play,go,toTitle,told,HUES} from 'game/play.js'
import {show,wear,fresh,move} from 'game/view/show.js'
import {lightsOf} from 'game/view/staff.js'
import {poses,dress} from 'game/view/world.js'
import {ROWS_OF} from 'game/view/bones.js'
import {active} from 'game/view/models.js'

const c = display('Saber Budokai. Tap to duel. Move with your left thumb or WASD, swipe with the right or use J and K.')
const {line,ellipse,circle,label,rect,fade} = drawing(c)
const pad = component(keys)
play.saga = component(saga)
toTitle()
function dressFighters() {
  wear(0,'you',HUES[play.saga.hue])
  wear(1,play.other.wear,play.other.hue)
}
dressFighters()
const rgb = channels=>'rgb('+channels.map(n=>Math.min(255,Math.round(n))).join(',')+')'
const blue = '#5ccfff', gold = '#ffba68'
const tones = {
  dusk:['#170f28','#883b41','#ff995b'], fen:['#10222a','#426056','#ead683'],
  ember:['#190e1b','#962914','#ff9343'], snow:['#18243d','#697999','#e7e8fa'],
  violet:['#140e25','#592665','#ff96ab'], blood:['#1e0b1c','#93152d','#ffa656'],
  white:['#12131e','#726680','#ffefda']
}
function lake(w,h,now) {
  const [night,middle,sun] = tones[play.other.hour] || tones.dusk
  const shore = h*.55, cx = w*.55, cy = h*.34, r = Math.min(w*.115,h*.088)
  rect(0,0,w,shore,fade(0,shore,night,middle,sun))
  const halo = c.createRadialGradient(cx,cy,r*.8,cx,cy,4*r)
  halo.addColorStop(0,'#fffcba')
  halo.addColorStop(.12,sun)
  halo.addColorStop(1,sun+'00')
  rect(0,0,w,shore,halo)
  circle(cx,cy,r*1.045,'#fff3c0')
  circle(cx+1,cy-1,r,night)
  for (let i=0;i<65;i++) {
    const x = w*((i*37)%67)/67, y = ((i*i*19)%113)/113*h*.25
    rect(x,y,1,1.4,'#fff1c887')
  }
  for (let layer=0;layer<3;layer++) {
    c.beginPath()
    c.moveTo(0,shore)
    for (let i=0; i<=64; i++) {
      const side = Math.abs(i/32-1)
      const high = .032*(2-layer)+.038+side*.15
      const top = high*(.66+.19*Math.sin(i*.49+layer*7)+.09*Math.cos(i*1.37+layer)+.05*Math.cos(i*7.5))
      c.lineTo(i*w/64,shore-h*top)
    }
    c.lineTo(w,shore)
    c.fillStyle = [middle+'a0',night+'b7',night][layer]
    c.fill()
  }
  rect(0,shore,w,h-shore,fade(shore,h,middle,night,'#0c0a17'))
  for (let i=0;i<76;i++) {
    const a = i/76, x = cx + Math.sin(17*i+now)*w*(.02+a*.12)
    const y = shore+a*a*h*.39
    rect(x-w*.016,y,w*(.018+(i%5)*.008),1+a,sun+(i<54?'91':'38'))
  }
}

// Project the skinned meshes through a camera following both fighters.
function camera(w,h) {
  const [a,b] = show.seen.fighters, dx = b.x-a.x, dz = b.z-a.z
  const distance = Math.hypot(dx,dz) || .01
  const turn = w<h ? .74 : 1.02
  const x0 = (a.x+b.x)/2, z0 = (a.z+b.z)/2
  const right = (dx*Math.sin(turn)-dz*Math.cos(turn))/distance
  const front = (dz*Math.sin(turn)+dx*Math.cos(turn))/distance
  const span = Math.min(h*.205,w/(distance*Math.sin(turn)+2.25))
  return function project(x,y,z) {
    const across = (x-x0)*right + (z-z0)*front
    const depth = (x-x0)*front - (z-z0)*right
    const scale = span/(1+depth*.085)
    return [w/2+across*scale,h*.72-(y+depth*.165)*scale,depth,scale]
  }
}
function fighter(side,project) {
  const {head,words,faces} = active[side]
  const {vertices:n} = head
  const points = [], colors = [], triangles = []
  const base = side*ROWS_OF*4
  const unit = 4.8/65535
  const f = show.seen.fighters[side]
  const [x,y,,s] = project(f.x,0,f.z)
  ellipse(x,y,s*.52,s*.09,'#130e20bb')
  ellipse(x,y+1,s*.36,s*.05,'#05071db9')
  for (let m=0;m<16;m++) {
    const p = (side*16+m)*4
    const material = [dress[p],dress[p+1],dress[p+2]].map(v=>Math.sqrt(v))
    colors.push(Array.from({length:8},(_,step)=>rgb(material.map((v,j)=>
      v*(85+step*26)+[24,12,22][j]+(step>=6?[22,12,0][j]:0)))))
  }
  for (let i=0;i<n;i++) {
    const a = words[i], b = words[n+i]
    const x = (a&65535)*unit-2.4, y = (a>>>16)*unit-1.4, z = (b&65535)*unit-2.4
    const bones = words[3*n+i], weights = words[4*n+i]
    let u=0,v=0,w=0
    for (let k=0;k<32;k+=8) {
      const weight = ((weights>>>k)&255)/255
      if (!weight) continue
      let o = base+((bones>>>k)&255)*12
      u += (poses[o]*x+poses[o+1]*y+poses[o+2]*z+poses[o+3])*weight
      v += (poses[o+4]*x+poses[o+5]*y+poses[o+6]*z+poses[o+7])*weight
      w += (poses[o+8]*x+poses[o+9]*y+poses[o+10]*z+poses[o+11])*weight
    }
    points.push(project(u,v,w))
  }
  for (let i=0;i<faces.length;i+=3) {
    const a = points[faces[i]], b = points[faces[i+1]], d = points[faces[i+2]]
    const u=b[0]-a[0],v=b[1]-a[1],z=(b[2]-a[2])*s
    const r=d[0]-a[0],t=d[1]-a[1],q=(d[2]-a[2])*s
    const nx=v*q-t*z,ny=z*r-u*q,nz=u*t-v*r
    if (Math.abs(nz)<.04) continue
    const dot = Math.sign(nz)*(nx*.42-ny*.85+nz*.3)/Math.hypot(nx,ny,nz)
    const paint = (words[n+faces[i]]>>>16)&15
    triangles.push([a[2]+b[2]+d[2],a,b,d,colors[paint][Math.round(3.5+dot*3.45)]])
  }
  triangles.sort((a,b)=>b[0]-a[0])
  c.lineWidth = .66
  c.lineJoin = 'round'
  for (const [,a,b,d,color] of triangles) {
    c.beginPath()
    c.moveTo(a[0],a[1])
    c.lineTo(b[0],b[1])
    c.lineTo(d[0],d[1])
    c.closePath()
    c.fillStyle = c.strokeStyle = color
    c.fill()
    c.stroke()
  }
  const {hilt,way} = show.blades[side]
  const tip = length=>project(...hilt.map((v,i)=>v+way[i]*length))
  const [x1,y1] = tip(-.19), [x2,y2] = tip(.13)
  c.lineCap = 'round'
  line(x1,y1,x2,y2,'#241722',s*.044)
  line(x1,y1,x2,y2,'#dbc09a',s*.018)
  const hue = show.looks[side].hue
  const beam = '#'+hue.map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('')
  const ends = lightsOf(show.looks[side])
  ends.forEach(([from,to],j)=>{
    const lit = Math.min(1,f.lit*ends.length-j)
    if (lit<=0) return
    const [x0,y0] = tip(from), [x,y] = tip(from+(to-from)*lit)
    line(x0,y0,x,y,beam+'38',s*.17)
    line(x0,y0,x,y,beam+'7d',s*.09)
    line(x0,y0,x,y,beam,s*.048)
    line(x0,y0,x,y,'#fffdef',Math.max(1,s*.023))
  })
}

const hints = {
  cut:'Swipe to cut', lock:'Tap to break the lock', meet:'Guard on the side of the strike',
  thrust:'Swipe up to thrust', dash:'Flick your left thumb to dash', hurl:'Swipe up at range to throw'
}
function overlay(w,h) {
  const k = Math.min(w/370,h/355,1.3)
  const mode = play.mode, title = mode === 'title', end = mode === 'won' || mode === 'lost'
  const touch = pointer.touch || w < 540
  if (title || end) {
    label(title?'SABER BUDOKAI':mode==='won'?'VICTORY':'DEFEAT',w/2,h*.106,32*k,'#ffdc9c','center','serif')
    label('DUEL  0'+(play.rival+1)+'    /    '+play.other.name.toUpperCase(),w/2,h*.184,12*k,'#fff0d5')
    label(title?'Tap to duel':mode==='won'?'Tap to continue':'Tap to retry',w/2,h*.838,20*k,'#ffe2a5','center','serif')
    label(touch?'Left thumb moves   ·   Swipe with the right to strike':'Move  WASD    /    Cut  J    /    Thrust  K    /    Dash  Space',w/2,h*.931,11*k,'#f2dacf')
    return
  }
  const width = Math.min(242,w*.41)
  show.seen.fighters.forEach((f,i)=>{
    const x = i?w-width-17:17
    const hue = i?gold:blue
    const n = Math.ceil(f.most), segment = (width+3)/n
    label(i?play.other.name:'You',i?x+width:x,21*k,15*k,'#fff5e2',i?'right':'left','serif')
    for (let j=0;j<n;j++) {
      const remaining = Math.min(1,Math.max(0,f.vitality*n/f.most-j))
      rect(x+j*segment,38*k,segment-3,5*k,'#504653')
      if (remaining) rect(x+j*segment,38*k,(segment-3)*remaining,5*k,hue)
    }
    rect(x,47*k,width*f.poise,2*k,'#fff5e2')
  })
  label(hints[play.hint] || (touch?'Left thumb moves    ·    Right thumb guards':'J  Cut     K  Thrust     Space  Dash'),w/2,h*.921,14*k,'#ffe3ba')
}

run({
  ready:()=>show.whole.every(Boolean),
  step(dt) {
    controls(pad,keys)
    if (!show.whole.every(Boolean)) return
    go(dt,time.now,hands(pad))
    const events = play.d.events.splice(0)
    for (const event of events) told(event)
    const said = play.said.splice(0)
    if (said.some(e=>e.kind==='scene')) { dressFighters(); fresh(false) }
    move(play.d,play.ahead,events)
  },
  frame(now) {
    const {width:w,height:h} = view
    lake(w,h,now)
    if (!show.whole.every(Boolean)) return
    const project = camera(w,h)
    fighter(1,project)
    fighter(0,project)
    overlay(w,h)
  }
})

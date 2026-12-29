import {bitmap,component,display,held,run,view} from './host.js'
import {drawing} from './drawing.js'
import * as match from 'game/match.js'
import * as controls from 'game/controls.js'
import {progress,readRally,resetMatch,matchWon,INTRO,READY,PLAY,GOAL,WIN,REPLAY,RESULTS} from 'game/round.js'
import {QUICK} from 'game/modes.js'
import {HW,HD,GOAL as POST,CORNER} from 'game/court.js'
import {shotCharge,dodgeWait} from 'game/rally.js'

const c = display('Berk Ball. You are blue. Score on the right. Run with WASD, dodge with Space, shoot with J and grab with K.')
const {label,line,circle,ellipse,rect,fade} = drawing(c)
const portraits = []
for (let i=0;i<4;i++) bitmap('face'+i+'.png').then(face=>portraits[i]=face)
const m = component(match), pad = component(controls)
m.seats[0] = {player:me,controls:pad}
resetMatch(m,Math.floor(Math.random()*16777216))
let state = readRally(m.data), started = false, confirm = false
const was = {shoot:false,grab:false,dodge:false}
const names = ['YOU','ELLA','OLIVER','BEN']
const blue = '#38c4ff', red = '#ff5b65', lemon = '#ffdb52'
const colors = [blue,'#47e1c5',red,'#ff805f']
const sticks = new Map()
let stickX=0,stickY=0
function layout() {
  const {width:w,height:h} = view
  const wide = w>1.35*h
  const r = Math.min(39,w*.085,h*.082)
  const footer = wide?0:Math.min(.31*h,3.7*r)
  const top = Math.min(62,h*.145)
  const unit = Math.min((w-2*r*(wide?3.6:.9))/(2*HW+1.7),(h-top-footer-6)/(2*HD+1))
  const x = w/2, y = top+(h-top-footer)/2
  const bottom = h-r*1.65
  const buttons = [
    ['shoot',w-1.6*r,bottom,r*1.1],
    ['dodge',w-3.95*r,bottom+.25*r,r*.84],
    ['grab',w-2.95*r,bottom-1.72*r,r*.75]
  ]
  return {w,h,unit,x,y,r,buttons,wide,ring:[1.97*r,bottom-.1*r,1.32*r]}
}

function actions() {
  const {x,y,unit,buttons,ring} = layout()
  const hit = {shoot:held('KeyJ','KeyF'),grab:held('KeyK','ShiftLeft'),dodge:held('Space')}
  let dx=Number(held('KeyD','ArrowRight'))-held('KeyA','ArrowLeft')
  let dz=Number(held('KeyS','ArrowDown'))-held('KeyW','ArrowUp')
  let aim
  for (const p of pointers) {
    if (!p.down) { sticks.delete(p); continue }
    if (!sticks.has(p)) {
      const button = buttons.find(([,u,v,r])=>Math.hypot(u-p.x,v-p.y)<r*1.32)
      const role = button?.[0] || (p.x<view.width/2 && (p.touch || p.y>ring[1]-2*ring[2])?'stick':'aim')
      const centered = Math.hypot(p.x-ring[0],p.y-ring[1])<ring[2]*1.45
      sticks.set(p,{role,u:centered?ring[0]:p.x,v:centered?ring[1]:p.y})
    }
    const {role,u,v} = sticks.get(p)
    if (role==='stick') {
      dx = (p.x-u)/(.7*ring[2])
      dz = (p.y-v)/(.7*ring[2])
    } else if (role==='aim') {
      const a = state.players[0]
      aim = [p.x-x-a.x*unit,p.y-y-a.z*unit]
      hit.shoot = true
    } else hit[role]=true
  }
  const len = Math.max(1,Math.hypot(dx,dz))
  stickX=dx/len
  stickY=dz/len
  pad.axis[0]=stickX
  pad.axis[1]=stickY
  if (hit.shoot || was.shoot) {
    pad.axis[2]=aim?aim[0]:stickX
    pad.axis[3]=aim?aim[1]:stickY
    pad.aimKeys=aim?0:pointer.touch?16:1
  }
  pad.held[0]=Number(hit.shoot) | (Number(hit.grab)<<1)
  for (const [action,shift] of [['shoot',0],['dodge',8],['grab',24]]) {
    if (hit[action] && !was[action]) {
      const n=pad.actions[0], mask=255<<shift
      pad.actions[0]=(n&~mask)|((n+(1<<shift))&mask)
      if (action==='dodge') { pad.dive[0]=stickX; pad.dive[1]=stickY }
    }
    was[action]=hit[action]
  }
  const enter = held('Enter','Space')||pointers.some(p=>p.down)
  const tap = enter && !confirm
  confirm = enter
  return tap
}
function field({x,y,unit:u}) {
  c.save()
  c.translate(x,y)
  c.scale(u,u)
  c.lineCap='round'
  const edge = '#c5fff0', stripe = '#b9fae0a1'
  c.beginPath()
  for (let j=0;j<4;j++) {
    const a = (j+1)%4<2?1:-1, b = j<2?1:-1
    c.arc(a*(HW-CORNER),b*(HD-CORNER),CORNER,j*Math.PI/2,(j+1)*Math.PI/2)
  }
  c.closePath()
  c.strokeStyle='#07192b'
  c.lineWidth=.85
  c.stroke()
  c.strokeStyle=edge
  c.lineWidth=.27
  c.stroke()
  c.clip()
  rect(-HW,-HD,HW*2,HD*2,fade(-HD,HD,'#087f73','#139379','#0c786a'))
  for (let j=-12;j<12;j+=4) rect(j,-HD,2,HD*2,'#0521421f')
  for (let j=0;j<2;j++) {
    const sign = j?1:-1
    const half = j?'#f849561f':'#3085d633'
    rect(sign*HW, -HD, -sign*3, HD*2, half)
    c.beginPath()
    c.arc(sign*HW,0,4.1,0,Math.PI*2)
    c.strokeStyle=stripe
    c.lineWidth=.1
    c.stroke()
    circle(sign*(HW-2.9),0,.13,edge)
  }
  line(0,-HD,0,HD,stripe,.11)
  circle(0,0,2.76,'#163a593b')
  c.beginPath()
  c.arc(0,0,2.76,0,Math.PI*2)
  c.strokeStyle=stripe
  c.lineWidth=.12
  c.stroke()
  circle(0,0,.19,edge)
  c.restore()
  for (const side of [-1,1]) {
    const gx=x+side*HW*u, color=side<0?blue:red
    rect(gx,y-POST*u,side*.8*u,2*POST*u,color+'7a')
    for (let i=-4;i<=4;i++) line(gx,y+i*u*.5,gx+side*u*.77,y+i*u*.5,'#ffffff82')
    line(gx,y-POST*u,gx,y+POST*u,'#faf6df',2)
    for (const d of [-1,1]) {
      line(gx,y+d*POST*u,gx+side*.84*u,y+d*POST*u,color,u*.22)
      circle(gx,y+d*POST*u,u*.21,'white')
    }
    line(gx+side*.84*u,y-POST*u,gx+side*.84*u,y+POST*u,color,u*.15)
  }
}

function athletes({x,y,unit:u}) {
  const b = state.ball
  const order = [0,1,2,3].sort((a,b)=>state.players[a].z-state.players[b].z)
  for (const i of order) {
    const p = state.players[i], a=x+u*p.x, d=y+p.z*u
    const team = colors[i]
    const step = Math.sin(state.t*20+i)*Math.min(1,Math.hypot(p.vx,p.vz)*.16)
    ellipse(a,d,.86*u,.39*u,'#03172c88')
    if (p.wind>0 || i===0 && b.owner===0)
      line(a,d,a+p.fx*u*3.6,d+p.fz*u*3.6,lemon,u*.105)
    if (p.dash || p.tumble) line(a,d,a-p.vx*u*.13,d-p.vz*u*.13,team+'90',u*.75)
    c.save()
    c.translate(a,d)
    c.rotate(p.stun || p.tumble ? (i<2?1.2:-1.2) : p.dash?p.fx*.62:p.vx*.017)
    for (const side of [-1,1]) {
      const foot = u*(.14+side*step*.2)
      line(side*.21*u,-.57*u,side*foot,0,'#10243b',.25*u)
      circle(side*foot,0,.124*u,'#fff9de')
      const reach = p.grab || p.reach ? .8 : .15
      line(0,-.72*u,(side*.43+p.fx*reach)*u,(-.5+p.fz*reach+side*step*.23)*u,team,.27*u)
    }
    circle(0,-.67*u,.49*u,'#10243b')
    circle(0,-.67*u,.39*u,team)
    c.drawImage(portraits[i],-.79*u,-2.04*u,1.58*u,1.58*u)
    c.restore()
    const point = d-2.52*u
    const size = Math.max(8,u*.51)
    const length = (names[i].length*.64+1.05)*size
    rect(a-length/2,point-size*.71,length,size*1.37,i===0?lemon:'#08172be0')
    label(names[i],a,point,size,i===0?'#0b2236':'#fff')
    if (p.wind) rect(a-length/2,point+size*.77,length*shotCharge(p.wind,b.power),3,lemon)
  }
  const u0 = x+b.x*u, v = y+b.z*u
  const raised = v-b.y*u*.75
  ellipse(u0,v,.37*u,.19*u,'#08152a92')
  if (b.hot) line(u0,raised,u0-b.vx*u*.065,raised-b.vz*u*.065,'#ffcf5dbb',.5*u)
  circle(u0,raised,.46*u,'#60341b')
  circle(u0,raised,.39*u,lemon)
  circle(u0-.11*u,raised-.12*u,.15*u,'#fff9c2')
}

function hud({w,h,buttons,ring,wide,x,y,unit:u,r}) {
  const size = Math.min(19,h*.048,w*.047)
  const left = Math.ceil(m.remaining)
  const clock = m.overtime?'OT':Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
  const y0 = Math.max(16,size*1.43)
  label('BLUE   '+m.blue,x-size*2.3,y0,size,blue,'right')
  label('   '+clock+'   ',x,y0,size,'#fffbea')
  label(m.red+'   RED',x+size*2.3,y0,size,red,'left')
  const [a,b,s] = ring
  circle(a,b,s,'#ffffff36')
  circle(a,b,s-2,'#1a3656')
  circle(a+stickX*s*.53,b+stickY*s*.53,s*.49,blue)
  for (const [role,px,py,radius] of buttons) {
    const blocked = role==='dodge' && dodgeWait(state.players[0])>0
    const color = role==='shoot'?lemon:role==='grab'?'#54dcc5':blue
    circle(px,py+2,radius+1,'#040e23')
    circle(px,py,radius,blocked?'#657796':color)
    circle(px,py,radius*.91,was[role]?color:'#12294e')
    label(role.toUpperCase(),px,py,Math.min(r*.38,radius*.36),was[role]?'#091927':'white')
  }
  if (!started) {
    const yy=y+Math.min(3.85*u,h*.104)
    const s=Math.min(31,w*.071,h*.08)
    rect(x-s*4.9,yy-s*1.1,s*9.8,s*2.5,'#08172bea')
    label('BERK BALL',x,yy-s*.32,s,lemon)
    label('Tap to play   ·   Shoot right',x,yy+s*.7,s*.47)
  } else if (m.phase!==PLAY) {
    const item = {
      [INTRO]:'ROUND '+m.round, [READY]:'READY', [GOAL]:(m.scored?'RED':'BLUE')+' SCORES!',
      [WIN]:'WHISTLE', [REPLAY]:'ROUND '+m.round, [RESULTS]:(m.winner?'RED':'BLUE')+(matchWon(m)?' WINS THE MATCH':' WINS')
    }
    const title = item[m.phase]
    rect(x-u*6,y-.94*u,u*12,1.88*u,'#081831dc')
    label(title,x,y,Math.min(u*1.1,u*17/title.length),'#fff4cc')
  }
  if (!wide && w>=540 && !pointer.touch && h>385)
    label('Move  WASD    /    Shoot  J    /    Grab  K    /    Dodge  Space',x,h-8,Math.min(12,w/32),'#cfdfed')
}
run({
  ready:()=>portraits.filter(Boolean).length===4,
  step(dt) {
    const tap=actions()
    if (tap) started=true
    if (!started || !dt) return
    const command=match.consume(m,0,dt)
    progress(m,dt,[command,null,null,null],1,Number(tap),QUICK)
    state=readRally(m.data)
  },
  frame() {
    const box=layout()
    rect(0,0,box.w,box.h,fade(0,box.h,'#081b37','#143e5c','#08172e'))
    field(box)
    athletes(box)
    hud(box)
  }
})

import {component,controls,display,emit,bitmap,run,view} from './host.js'
import {drawing} from './drawing.js'
import * as hero from 'game/hero.js'
import * as cam from 'game/cam.js'
import * as spr from 'game/spr.js'
import * as life from 'game/life.js'
import * as G from 'game/ground.js'
import * as stage from 'game/stage.js'
import {step} from 'game/game.js'
import {SHOW,V,T,STICKERS,speaking} from 'game/hud.js'
import {stickerList} from 'game/story.js'
import {ORDER,CHAPTERS} from 'game/chapters/index.js'

const c = display("Judah’s Journey. Tap the Storyteller or a book to follow a story. Walk with the arrows or tap the ground.")
const {label,line,rect,circle} = drawing(c)
const eye = globalThis.mainCamera = having('cam')[0]
const child = spawn({player:me,hero:component(hero),at:[1,0,0,3],size:[.7,1.2,.5],
  spr:{name:'lead:creation',anim:'idle',face:'down'}})
let atlas
bitmap('pictures.png').then(image=>atlas=image)
const ink='#483223',gold='#ffcb55',paper='#fff3d5'
function fill(t,name,fields) {
  if (t[name] && t[name]!==t['old'+name]) {
    t[name] = Object.assign(component(fields),t[name])
    t['old'+name] = t[name]
  }
}
function walk(dt) {
  const {width:w,height:h} = view
  pointer.origin = {x:eye.at.x+(pointer.x/w-.5)*eye.size.x,y:eye.at.y,z:eye.at.z+(pointer.y/h-.5)*eye.size.y}
  pointer.direction = {x:0,y:-1,z:0}
  for (const t of having('life','at')) if (t.at.space===child.at.space) {
    fill(t,'life',life)
    life.step(t,dt)
  }
  step(dt)
  for (const t of having('stage')) fill(t,'stage',stage)
  cam.step(eye,dt)
  emit('frame',time.now,dt)
}
function tilemap(w,h,u,x,z) {
  const x0 = Math.floor(-x/u), z0 = Math.floor(-z/u)
  const x1 = Math.ceil((w-x)/u), z1 = Math.ceil((h-z)/u)
  for (let j=z0;j<z1;j++) for (let i=x0;i<x1;i++) {
    const id = G.tile(child.hero.place,i,j)
    const a=Math.floor(x+i*u), b=Math.floor(z+j*u)
    rect(a,b,Math.ceil(u)+1,Math.ceil(u)+1,G.base[id]||G.base.at(-1))
    const water = G.WATER[id]
    if (id===17) continue
    for (let k=0;k<6;k++) {
      const seed = Math.imul(i*31+j*951+k*1623,2654435761)>>>0
      const dx = ((seed>>>2)&63)/64
      const dy = ((seed>>>11)&63)/64
      const wave = water?Math.sin(time.now*1.35+seed)*u*.05:0
      rect(a+dx*u+wave,b+dy*u,u*(water?.18:.057),Math.max(1,u/34),k%2?'#fff5c82e':'#43382114')
    }
  }
}
function drawWorld(w,h) {
  const unit=w/eye.size.x
  const left=w/2-eye.at.x*unit, top=h/2-eye.at.z*unit
  tilemap(w,h,unit,left,top)
  c.imageSmoothingEnabled=false
  const visible = having('spr','at').filter(t=>t.at.space===eye.at.space && t.spr.op!==0)
  for (const t of visible) fill(t,'spr',spr)
  visible.sort((a,b)=>a.spr.layer-b.spr.layer || a.at.z-b.at.z)
  for (const t of visible) {
    const s=t.spr
    spr.step(t)
    if (!s.pw) continue
    const scale=s.scale*unit/s.ppm
    const width=s.pw*scale, height=s.ph*scale
    const x=Math.round(left+t.at.x*unit-width*.5)
    const y=Math.round(top+(t.at.z-s.lift)*unit-height*(s.center?.5:1))
    if (x+width<0 || x>w || y+height<0 || y>h) continue
    const frame = s.fs+Math.floor(time.now*s.fps)%s.fc
    c.globalAlpha=Math.min(1,s.op)
    c.drawImage(atlas,s.px+s.pw*frame,s.py,s.pw,s.ph,x,y,width,height)
  }
  c.globalAlpha=1
  if (spr.LIGHT[1]<.995) {
    c.globalAlpha=(1-spr.LIGHT[1])*.8
    rect(0,0,w,h,'#141733')
    c.globalAlpha=1
  }
}

// Use the same painted objects in the story and on its reward cards.
const pictures = {
  day1:'nature:beacon',day2:'nature:cloudShadow',day3:'nature:oak',day4:'nature:star',
  day5:'critter:fish',day6:'critter:elephant',day7:'nature:bench',
  noah_pairs:'critter:camel',noah_dove:'critter:dove',noah_rainbow:'nature:rainbow',
  abr_journey:'abraham:rolledTent',abr_stars:'abraham:star',abr_guests:'abraham:bread',abr_isaac:'abraham:babyBasket',
  isaac_camels:'critter:camel',isaac_go:'isaac:chest',isaac_home:'isaac:cradle',
  jacob_stew:'jacob:bowl',jacob_well:'item:water',jacob_hug:'ruth:heart',joseph_cows:'critter:cow',joseph_grain:'joseph:sack',
  moses_rules:'moses:tablets',moses_leave:'moses:sandals',joshua_wall:'joshua:horn',
  judges_deborah:'nature:palm',judges_jars:'room:jars',samson_baby:'samson:cradle',samson_prayer:'samson:cup',
  ruth_glean:'ruth:stalk',ruth_lunch:'item:bread',ruth_obed:'ruth:baby',samuel_prayer:'nature:star',
  samuel_listening:'room:lamp',saul_donkeys:'critter:donkey',saul_oil:'saul:flask',
  david_shepherd:'critter:sheep',david_king:'david:crown',david_stones:'david:stone',david_harp:'david:note',
  solomon_heart:'ruth:heart',solomon_garden:'nature:fruitTree',solomon_queen:'esther:crown',
  elijah_ravens:'critter:raven',elijah_flour:'item:flour',elijah_whisper:'item:leaf',
  elisha_oil:'elisha:jug',elisha_naaman:'item:water',elisha_room:'elisha:bed',
  esther_queen:'esther:crown',esther_message:'room:scroll',esther_feast:'room:bread',
  job_flocks:'critter:sheep',job_friends:'nature:bench',job_creatures:'critter:deer',job_blessed:'critter:goat',
  jeremiah_almond_tree:'jeremiah:almond',jeremiah_scroll_again:'jeremiah:scroll',jeremiah_new_pot:'room:pot',
  ezekiel_rainbow:'nature:rainbow',ezekiel_sheep:'critter:sheep',ezekiel_heart:'saul:heart',ezekiel_river:'item:water',
  daniel_veg:'item:leaf',daniel_lions:'critter:lion',daniel_window:'daniel:windowLit'
}
function icon(name,x,y,size) {
  const a=spr.look(name)
  if (!a) return
  const k=size/Math.max(a.w,a.h)
  c.drawImage(atlas,a.x,a.y,a.w,a.h,x-a.w*k/2,y-a.h*k/2,a.w*k,a.h*k)
}
function lines(text,width,size) {
  c.font=size+'px sans-serif'
  const result=[]
  let str=''
  for (const word of text.split(/\s+/)) {
    const next=str?str+' '+word:word
    if (str && c.measureText(next).width>width) {result.push(str); str=word}
    else str=next
  }
  if (str) result.push(str)
  return result
}
function card(key,x,y,size,chosen) {
  const name=STICKERS[key]?.[0]||key
  const art=pictures[key]||key.replace('_',':')
  const fig=spr.look(art)?art:'lead:'+key.split('_')[0]
  rect(x-size/2,y-size/2,size,size,chosen?gold:'#b6a27e')
  rect(x-size/2+3,y-size/2+3,size-6,size-6,paper)
  icon(fig,x,y-size*.14,size*.54)
  const font=Math.min(14,size*.125)
  lines(name,size-9,font).forEach((str,i)=>label(str,x,y+size*.215+font*1.08*i,font,ink,'center','sans-serif','normal'))
}
function rewards() {
  const result=[]
  ORDER.forEach((id,i)=>{
    if (child.hero.stickers[i]) {
      stickerList(CHAPTERS[id]).forEach((key,j)=>{
        if (child.hero.stickers[i]&(1<<j)) result.push(key)
      })
    }
  })
  return result
}
let bookPage=0,down=false,bookPress=false
function choices(w,h,tap) {
  if (SHOW.bookOpen) {
    rect(6,60,w-12,h-68,paper)
    const all = rewards()
    const columns = Math.max(2,Math.floor((w-23)/92))
    const rows = Math.max(1,Math.floor((h-142)/96))
    const per = columns*rows
    const pages=Math.max(1,Math.ceil(all.length/per))
    const step=Math.min((w-24)/columns,(h-112)/rows)
    if (tap && pointer.y>h-48 && pages>1) bookPage=(bookPage+(pointer.x>w/2?1:pages-1))%pages
    label('Sticker Book',w/2,82,18,ink)
    if (!all.length) label('Find stickers in each story.',w/2,h/2+30,15,ink)
    all.slice(bookPage*per,(bookPage+1)*per).forEach((key,i)=>
      card(key,w/2+((i%columns)+.5-columns/2)*step,105+(Math.floor(i/columns)+.5)*step,step-6))
    if (pages>1) label('‹    '+(bookPage+1)+' / '+pages+'    ›',w/2,h-28,17,ink)
    return
  }
  const ch=SHOW.choice
  if (!ch) return
  const gap=Math.min(w/(ch.options.length+.28),h*.33)
  ch.options.forEach((item,i)=>{
    const x=w/2+(i-(ch.options.length-1)/2)*gap,y=h*.44
    if (tap && Math.abs(pointer.x-x)<gap*.47 && Math.abs(pointer.y-y)<gap*.47) ch.picked=i
    c.globalAlpha=ch.wrong.includes(i)?.46:1
    card(item.sticker,x,y,gap*.94,item.ok && (ch.tries>=2 || ch.right))
    c.globalAlpha=1
  })
}
function hud(w,h) {
  rect(12,12,82,38,paper)
  icon('nature:bookOpen',36,31,32)
  label(String(SHOW.stickers),70,31,17,ink)
  const bag=SHOW.basket.join(' ')+(SHOW.wood?'  wood '+SHOW.wood:'')
  if (bag) label(bag,107,31,13,ink,'left')
  if (SHOW.arrow && !SHOW.bookOpen) {
    c.save()
    c.translate(w/2,h/2)
    c.rotate(SHOW.arrow.angle)
    const y=-Math.min(h*.31,w*.37)
    for (const [color,thick] of [[ink,10],[gold,6]]) {
      line(-10,y+10,0,y,color,thick)
      line(0,y,10,y+10,color,thick)
    }
    c.restore()
  }
  if (SHOW.dots) {
    for (let i=0;i<SHOW.dots;i++) circle(w/2+(i-(SHOW.dots-1)/2)*18,33,6,i<SHOW.filled?gold:ink)
  }
  if (T.key && time.now-T.at<4.5) card(T.key,w-57,63,92,true)
  if (speaking() && V.text) {
    const width=Math.min(550,w-32),font=Math.min(19,Math.max(14,h*.032))
    const words=lines(V.text,width-30,font)
    if (V.ref) words.push(V.ref)
    const height=words.length*font*1.3+25
    const y=h-14-height
    rect((w-width)/2,y+3,width,height,'#6c512e69')
    rect((w-width)/2,y,width,height,paper)
    if (V.ref) rect((w-width)/2,y,5,height,gold)
    words.forEach((str,i)=>label(str,w/2,y+13+(i+.5)*font*1.3,font,ink,'center','sans-serif','normal'))
  }
}
run({
  ready:()=>!!atlas,
  step(dt) {
    const {width:w,height:h}=view
    controls(child.hero,hero)
    const tap=pointer.down && !down
    down=pointer.down
    if (!down) bookPress=false
    if (tap && pointer.x<98 && pointer.y<55) bookPress=true
    if (tap && bookPress || child.hero.book.pressed) SHOW.bookOpen=!SHOW.bookOpen
    if (!SHOW.bookOpen && !bookPress) walk(dt)
    drawWorld(w,h)
    hud(w,h)
    choices(w,h,tap)
  },
  frame(){}
})

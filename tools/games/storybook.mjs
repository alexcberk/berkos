import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {PNG} from 'pngjs'

export async function storybook(game,out,scripts) {
  // Use the project's original atlas painter and placement table offline.
  // The studio uploader is deliberately outside the web build.
  const path = key=>join(game,key+'.js')
  const source = key=>readFile(path(key),'utf8')
  await import(path('art/index'))
  const {pack,PLACED} = await import(path('art/atlas'))
  const layout = await import(path('art/placed'))
  const {data,height} = pack()
  if (height !== layout.SIZE[1] || Object.keys(PLACED).length !== Object.keys(layout.PLACED).length)
    throw Error('Unexpected artwork sheet')
  for (const [name,row] of Object.entries(layout.PLACED)) {
    const {x,y,w,h} = PLACED[name]
    if ([x,y,w,h].some((n,i)=>n!==row[i])) throw Error('Misplaced sprite '+name)
  }
  await writeFile(join(out,'pictures.png'),PNG.sync.write({width:layout.SIZE[0],height,data:Buffer.from(data.buffer)}))

  const names = {}
  const {STICKERS} = await import(path('data/stickers'))
  for (const [key,[name]] of Object.entries(STICKERS)) names[key] = [name]
  scripts.set(path('data/stickers'),'export const STICKERS='+JSON.stringify(names))
  const {VOICE} = await import(path('data/voice'))
  const lines = {}
  for (const [key,[words,ref,speaker,,duration]] of Object.entries(VOICE))
    lines[key] = [words,ref,speaker,null,duration]
  scripts.set(path('data/voice'),'export const VOICE='+JSON.stringify(lines))
  const {PEOPLE} = await import(path('data/people'))
  const people = {}
  for (const [key,{name,say,like}] of Object.entries(PEOPLE)) people[key]={name,say,like}
  scripts.set(path('data/people'),'export const PEOPLE='+JSON.stringify(people))

  const hands = await source('game')
  const input = hands.replace(/^spawn\(\{ "sound\/source":.*$/m,'')
    .replace(/const onRing = .*?;/,'const onRing = () => false;')
  if (input.includes('sound/source') || !input.includes('onRing = () => false')) throw Error('Review story controls')
  scripts.set(path('game'),input)
  const stage = await source('stage')
  scripts.set(path('stage'),stage.slice(0,stage.indexOf('export const SFX'))+'export function soundOf() {} export {G}')
  const hud = await source('hud')
  scripts.set(path('hud'),hud.slice(0,hud.indexOf('on("frame"'))+'export { V, T, STICKERS }')
  scripts.set(path('light'),(await source('light')).replace('if (moved) gpu.writeBuffer(LIGHT);',''))
  const terrain = await source('ground')
  const base = [...terrain.matchAll(/(?:case \d+u|default): \{ return vec3f\((.*?)\);/g)]
    .map(m=>'#'+m[1].split(',').map(v=>Math.round(Number(v)*255).toString(16).padStart(2,'0')).join(''))
  if (base.length!==18) throw Error('Review story tile colors')
  scripts.set(path('ground'),terrain.slice(0,terrain.indexOf('on("frame"'))+'export const base = '+JSON.stringify(base))
  const sprite = await source('spr')
  scripts.set(path('spr'),sprite.slice(0,sprite.indexOf('export const vertexCount')).replace(/cdn\/value\.[0-9a-f]+\.png/,'pictures.png'))
}

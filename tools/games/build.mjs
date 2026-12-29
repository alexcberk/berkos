// Bundle only the resources reached from an edition's entry point. No Spawn
// runtime, login, publishing credentials, user data or source maps are served.
import {readFile, writeFile, readdir, mkdir, copyFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import catalog from '../../public/content/catalog.js'

const [id, source, extras] = process.argv.slice(2)
const entry = catalog.find(item => item.id === id && item.type === 'Spawn')
if (!entry || !source) throw Error('Pass the game ID, game directory and any local artwork directory')
const base = import.meta.dirname
const game = resolve(source)
const out = fileURLToPath(new URL('../../public/play/' + id + '/',import.meta.url))
await mkdir(out,{recursive:true})
const digest = data => createHash('sha256').update(data).digest('hex')
const substitutions = new Map()
const scripts = new Map()
const definitions = {
  chess:['#e9e4d8','Select a light piece and then its destination. The dots show legal moves.'],
  tanks:['#111129','Pick a tank, then a map. Hold and release to shoot.'],
  ball:['#102749','You play for Blue. Drag the stick to run. Hold Shoot, aim and release. Dodge through a rival to tackle.'],
  saber:['#161529','Tap to duel. Swipe with your right thumb to cut. Drag on the left to move.'],
  judah:['#acc894','Tap a place to walk there. Touch the Storyteller to find your first book.'],
  unwrapped:['#1b1f3f','Choose a day and press Start. Move with the arrows and act with Space.']
}
const [color,instructions] = definitions[id]
if (id === 'judah') {
  const {storybook} = await import('./storybook.mjs')
  await storybook(game,out,scripts)
}
if (id === 'ball') {
  const {Resvg} = await import('@resvg/resvg-js')
  const path = join(game,'controls.js')
  const schema = (await readFile(path,'utf8')).match(/export const schema = \{[^}]+\};/)
  if (!schema) throw Error('Review the Berk Ball input fields')
  scripts.set(path,schema[0])
  for (let i=0;i<4;i++) {
    const svg = await readFile(join(game,'face'+i+'.svg'))
    const face = new Resvg(svg,{font:{loadSystemFonts:false}})
    await writeFile(join(out,'face'+i+'.png'),face.render().asPng())
  }
}
if (id === 'saber') {
  const {simplify} = await import('./mesh.mjs')
  const path = name=>join(game,'view',name+'.js')
  const models = await readFile(path('models'),'utf8')
  const {FILES} = await import(path('models'))
  const files = {}
  for (const name of Object.keys(FILES)) {
    await simplify(extras,out,name)
    files[name] = name+'.bin'
  }
  scripts.set(path('models'),`
    export const active = []
    export const FILES = ${JSON.stringify(files)}
    export function put(side,model) { active[side] = model }
    ${models.slice(models.indexOf('// The one file'),models.indexOf('// Puts a model'))}
    ${models.slice(models.indexOf('const read ='))}`)
  const figure = await readFile(path('figure'),'utf8')
  scripts.set(path('figure'),figure.slice(figure.indexOf('export const STUFF'),figure.indexOf('const f =')))
  const stage = await readFile(path('show'),'utf8')
  const upload = 'gpu.writeBuffer(flesh); gpu.writeBuffer(seams);'
  if (!stage.includes(upload)) throw Error('Review the Saber model upload')
  scripts.set(path('show'),stage.replace(upload,'').replace('bodyOf, put, flesh, seams','bodyOf, put'))
}
if (id === 'chess') {
  // Use the game's built-in move evaluator on the web, including when
  // nested WebAssembly workers are unavailable.
  scripts.set(join(game,'chess/engine.js'),'export async function look() { return null }')
  await mkdir(join(out,'look'),{recursive:true})
  for (const name of await readdir(join(game,'look'))) {
    if (/^[a-z-]+\.svg$/.test(name)) await copyFile(join(game,'look',name),join(out,'look',name))
  }
  const path = join(game,'terry/clips.js')
  const {CLIPS} = await import(path)
  const spans = {}, audio = []
  let cursor = 0
  for (const [key,[file,duration]] of Object.entries(CLIPS)) {
    if (!/^[a-zA-Z0-9_.-]+$/.test(key)) throw Error('Invalid line name')
    const bytes = await readFile(join(extras,key + '.mp3'))
    if (!file.includes(digest(bytes))) throw Error('Wrong voice clip for ' + key)
    spans[key] = [[cursor,cursor+bytes.length],duration]
    cursor += bytes.length
    audio.push(bytes)
  }
  await writeFile(join(out,'terry.bin'),Buffer.concat(audio))
  scripts.set(path,'export const CLIPS = ' + JSON.stringify(spans))
}
if (id === 'unwrapped') {
  scripts.set(join(game,'view/sounds.js'),'export function play() {} export function dip() {}')
  // Keep shared keyboards and touch controls, without Spawn room invites
  // or the option to drop the last local player and spectate another device.
  const lobby = join(game,'view/menu.js')
  const menu = await readFile(lobby,'utf8')
  if (digest(menu) !== 'c41bef9ff790c094d480862ec8df2f4150620d38d753d40dc0a750828f6caebc')
    throw Error('Review the Unwrapped lobby')
  const empty = menu.indexOf('  if (!p) {',menu.indexOf('function crewSlot('))
  const look = menu.indexOf('  const look = mine',empty)
  const local = menu.slice(0,empty) + menu.slice(look)
  scripts.set(lobby,local
    .replace('470 * u), x =', 'Math.max(338,470 * u)), x =')
    .replace('w: w * 0.8', 'w: Math.min(w * 0.8,390 * u)')
    .replace('let several = !line.length',
      'let several = (!V.tall || V.W >= 540 || h?.count > 1) && !line.length')
    .replace('"Players on this screen"', '"Players"')
    .replace('Math.max(15.5 * u, 11.5)', 'Math.max(15.5 * u, V.tall && V.H < 400 ? 10 : 11.5)')
    .replace(/  for \(const seat of slotSeat\) if \(crewSlot.*$/m,`
      const seated = slotSeat.filter(seat => g.seats[seat])
      seated.forEach((seat,i) => crewSlot(c, V, g, who, seat,
        crew.x + (i - (seated.length - 1) / 2) * sw, crew.y, sw - 9 * u, crew.h, t, sw < 100));`)
    .replace('off: !n || early })) { if (n) h.count--; if (n < 2) room.spectating = here.watches = true; }',
      'off: n <= 1 || early }) && n > 1) h.count--;')
    .replace(/^    if \(none\) text\(c, people .*$/m,''))
  // The native client supplies a solo stick. Use the game's split-screen
  // thumb control for a single player on a touch screen too.
  const path = join(game,'hands.js')
  const source = await readFile(path,'utf8')
  const split = 'grips(walks && h.count > 1 ? here.thumbs : 0, pads.length > 0);'
  if (!source.includes(split)) throw Error('Review the Unwrapped stick controls')
  scripts.set(path,source.replace(split,`
    grips(walks ? here.thumbs : 0, pads.length > 0);
    if (walks && h.count === 1 && here.thumbs) {
      h.move.right = rings[0].x;
      h.move.forward = -rings[0].y;
    }`))
  const license = await readFile(join(base,'../../public/assets/fonts/inter.txt'),'utf8')
  await writeFile(join(out,'Grandstander-OFL.txt'),license
    .replace(/^[^\n]+/,'Copyright 2020 The Grandstander Project Authors').replace(/[ \t]+$/gm,''))
}
if (id === 'tanks') {
  const scene = await readFile(join(game,'daybreak.js'),'utf8')
  const pictures = [...new Set(scene.match(/cdn\/value\.[0-9a-f]{64}\.png/g))]
  if (pictures.length !== 6) throw Error('Review the map list')
  for (const [i,file] of pictures.entries()) {
    const src = join(extras,file)
    const expected = file.includes('23c7a565f0bb6cdb') ?
      '6f63f757238e1906a57f7356f76ad2a2eb1720f0509920fd59f62404265b5279' : file.split('.')[1]
    if (digest(await readFile(src)) !== expected) throw Error('Unexpected map ' + i)
    const dest = 'map-' + i + '.webp'
    const command = Bun.spawn(['timeout','-k','2','12','cwebp','-quiet','-q','85',src,'-o',join(out,dest)],
      {stdin:'ignore',stdout:'ignore',stderr:'inherit'})
    if (await command.exited) throw Error('Could not encode map ' + i)
    substitutions.set(file,dest)
  }
}
const built = await Bun.build({
  entrypoints:[join(base,id + '.js')], target:'browser', format:'iife',
  minify:true, sourcemap:'none',
  plugins:[{name:'play', setup(b) {
    b.onResolve({filter:/^game\//}, ({path})=>({path:join(game,path.slice(5))}))
    b.onResolve({filter:/^lib\/sound$/}, ()=>({path:join(base,'sound.js')}))
    b.onLoad({filter:/\.js$/}, ({path})=>{
      if (scripts.has(path)) return {contents:scripts.get(path),loader:'js'}
    })
  }}]
})
if (!built.success || built.outputs.length !== 1) throw new AggregateError(built.logs)
let js = await built.outputs[0].text()
for (const [find,replace] of substitutions) js = js.replaceAll(find,replace)
// Recorded effects belong to the native client. The single spoken-word
// pack above is embedded by range and requires no external service.
js = js.replace(/cdn\/value\.[a-f0-9]{64}\.mp3/g,'')
if (js.includes('/Users/') || js.includes('sourceMappingURL') || js.includes('SPAWN_TOKEN') ||
    js.includes('cdn/') || js.includes('spawn:invite'))
  throw Error('Unexpected build metadata')
const html = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">\n' +
  '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=contain">\n' +
  '<meta name="theme-color" content="' + color + '"><title>' + entry.title + '</title>\n' +
  '<style>html,body{margin:0;overflow:hidden;width:100%;height:100%;touch-action:none;overscroll-behavior:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;background:' + color + '}' +
  'canvas{display:block;width:100%;height:100%;touch-action:none}#loading{position:absolute;inset:0;display:grid;place-items:center;font:16px system-ui;color:white;background:#182935;text-align:center;padding:20px;z-index:999}</style></head>\n' +
  '<body aria-label="' + instructions + '"><div id="loading" role="status">Opening ' + entry.title + '…</div>' +
  '<script src="./play.js"></script></body></html>\n'
await writeFile(join(out,'index.html'),html)
await writeFile(join(out,'play.js'),js)
console.log(entry.title,Buffer.byteLength(js),'script bytes',digest(js).slice(0,16))

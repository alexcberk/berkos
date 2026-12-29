// Run with Bun 1.4.5 on clean, pinned source trees. No package manager is needed.
import {readFileSync, writeFileSync, mkdirSync, copyFileSync, chmodSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const typescript = new Bun.Transpiler({loader:'ts'})
const [browser,sdk,wasm,language] = process.argv.slice(2)
if (!browser || !sdk || !wasm || !language) throw Error('Supply a Blood Browser tree, unkernel tree, browser image and Blood notices.')
const root = fileURLToPath(new URL('../../',import.meta.url))
const client = resolve(root,'public/guest/live')
const host = resolve(root,'tools/transport')
const read = path => readFileSync(path,'utf8')
const update = (path, text) => writeFileSync(path,text.trimEnd()+'\n')
const source = (path) => resolve(browser,'experiments',path)
mkdirSync(client,{recursive:true})
for (const file of ['commands.mjs','device.mjs','gpu-api.mjs','graphics.mjs','hosts.js','net.js',
    'webtransport-api.mjs','webtransport-device.mjs','wire.mjs'])
  copyFileSync(source('live/'+file),resolve(client,file))
for (const file of ['engine.mjs','session.mjs','streams.mjs'])
  copyFileSync(source('port/'+file),resolve(client,file))
update(resolve(host,'relay.mjs'),read(source('live/relay.mjs'))
  .replace("from './hosts.js'","from '../../public/guest/live/hosts.js'"))
copyFileSync(wasm,resolve(client,'../spawn.wasm'))
chmodSync(resolve(client,'../spawn.wasm'),0o644)

// These three SDK modules import only one runtime value from the network
// stack. Keep the kernel, drivers and their embedded images out of the site.
const queue=read(resolve(sdk,'js/core/net.ts')).match(/^export const UDP_QUEUE = \d+;$/m)?.[0]
if (!queue) throw Error('Unexpected SDK queue definition.')
update(resolve(client,'queue.mjs'),queue)
for (const [module,out,dependency] of [
  ['core/net-wisp',resolve(client,'wisp.mjs'),'./queue.mjs'],
  ['core/net-policy',resolve(client,'policy.mjs'),'./queue.mjs'],
  ['node/net',resolve(host,'direct.mjs'),'../../public/guest/live/queue.mjs']
]) {
  const input=read(resolve(sdk,'js/'+module+'.ts'))
  const code=typescript.transformSync(module==='core/net-wisp' ? withProtocols(input) : input)
  const js=code.replace(/import \{\s*UDP_QUEUE\s*\} from ".*?net\.ts";/, 'import {UDP_QUEUE} from "'+dependency+'";')
  if (js===code || js.includes('.ts"')) throw Error('Unexpected dependency in '+module)
  const header=input.split('\n').slice(0,2).join('\n')
  update(out, (js.startsWith('// SPDX-') ? '' : header+'\n') + js)
}
update(resolve(client,'transport.mjs'),"export {wispBackend} from './wisp.mjs'\nexport {policyBackend} from './policy.mjs'")

// Request a fresh same-origin grant for every Wisp handshake, including reconnects.
function withProtocols(input) {
  const start = input.indexOf('for (const u of urls) {')
  const end = input.indexOf('\n\t\t});\n\t\tready.catch',start)
  if (start < 0 || end < 0 || !input.slice(start,end).includes('new WebSocket(u, wsInit)'))
    throw Error('Unexpected Wisp handshake')
  return input.slice(0,start) + `const open = (wsInit) => {
      if (settled) return;
      ${input.slice(start,end)}
    };
    if (opts.protocols) opts.protocols().then(open,fail);
    else open(wsInit);` + input.slice(end)
}
copyFileSync(resolve(sdk,'LICENSE-MIT'),resolve(client,'../credits/unkernel-MIT.txt'))
copyFileSync(resolve(browser,'THIRD-PARTY.md'),resolve(client,'../credits/Live-engine-notices.txt'))
if (!readFileSync(resolve(client,'../credits/Blood-MIT.txt')).equals(readFileSync(resolve(language,'LICENSE'))))
  throw Error('Blood license changed. Review the shared MIT license.')
copyFileSync(resolve(language,'THIRD-PARTY-NOTICES.md'),resolve(client,'../credits/Live-Blood-notices.txt'))
copyFileSync(resolve(language,'UNICODE-LICENSE.txt'),resolve(client,'../credits/Live-Blood-Unicode.txt'))
for (const [input,output] of [
  ['LICENSE','Browser-MIT.txt'],['UNICODE-LICENSE.txt','UNICODE-LICENSE.txt'],
  ['pkg/net/suffixes.blood','suffixes.blood'],['tests/net/psl.py','psl.py']
]) {
  const current = readFileSync(resolve(client,'../credits',output))
  if (!current.equals(readFileSync(resolve(browser,input)))) throw Error('Check shared credits for '+input)
}
if (!readFileSync(resolve(client,'../web.ttf')).equals(readFileSync(resolve(browser,'tests/corpus/assets/web.ttf'))))
  throw Error('Browser font changed. Review the font and its license.')

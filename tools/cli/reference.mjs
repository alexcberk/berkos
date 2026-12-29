import {execFileSync} from 'node:child_process'
import {readFileSync, writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {version} from '../../public/tools/blood-reference.js'

const release = resolve(process.argv[2] || '.local/browser/blood')
function blood(...args) {
  return execFileSync('timeout', ['-k', '1', '3', resolve(release, 'blood'), ...args], {
    encoding:'utf8', stdio:['ignore', 'pipe', 'inherit'], maxBuffer:32 * 1024,
    env:{...process.env, CI:'1', BLOOD_TOOLCHAIN:'local', BLOOD_TOOLCHAIN_AUTO:'0', BLOOD_JOBS:'2'}
  })
}

if (blood('--version').trim() !== version) throw Error('Unexpected Blood release')
const {topics} = JSON.parse(blood('guide', 'list', '--json'))
const pages = {list:blood('guide', 'list')}
for (const {id} of topics) {
  if (!/^[a-z]+$/.test(id) || Object.hasOwn(pages, id)) throw Error('Invalid guide index')
  pages[id] = blood('guide', id)
}
if (!pages.std || pages.overview !== blood('guide')) throw Error('Incomplete guide')
const license = readFileSync(resolve(release, 'LICENSE'), 'utf8')
const data = JSON.stringify({version, license, pages}, null, 2) + '\n'
if (Buffer.byteLength(data) > 128 * 1024 || data.includes('/Users/') || data.includes(process.cwd())) {
  throw Error('Unexpected guide size or local path')
}
writeFileSync(new URL('../../public/tools/blood-reference.json', import.meta.url), data)

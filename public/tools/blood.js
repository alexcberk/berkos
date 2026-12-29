import {guide,version,starter} from './blood-reference.js'
import {analyze} from './blood-front.js'
import {checkBlood} from './blood-semantic.js'
import {compile,execute} from './blood-code.js'

const help = [
  'Blood 0.0.25  ·  BerkOS single-file target',
  '  ./hello                      Run the saved executable',
  '  vim hello.blood              Edit the source, :wq to save',
  '  blood check hello.blood      Types and ownership',
  '  blood run hello.blood        Check, build and run',
  '  blood build hello.blood      Rebuild ./hello',
  '  blood new answer             Create answer.blood',
  '  blood map file.blood         List declarations',
  '  blood show file.blood main   Read a definition',
  '  blood guide [list|topic]     Read the upstream guide',
  '  blood --version              Toolchain version',
  '',
  'Use build file.blood -o name to keep another executable.',
  'Runs locally. The target supports functions, i64, bool, str,',
  'let, if, arithmetic and Stdio.write_out. No native shell,',
  'package installs or external I/O. Guide covers native Blood too.'
].join('\n')

export async function run({verb,arg,source,symbol,image}) {
  if (verb === 'exec') return execute(image)
  if (verb === '--help' || verb === '-h' || verb === 'help') return help
  if (verb === '--version' || verb === '-V') return version + '\nBerkOS · wasm32 · single-file target'
  if (verb === 'guide') return guide(arg)
  if (verb === 'new') return starter(arg)
  if (verb === 'map' || verb === 'show') {
    const {outline,symbols} = await analyze(source)
    if (verb === 'map') return outline || 'No declarations.'
    const item = symbols.find(s=>s.name === symbol && s.kind !== 'namespace')
    if (!item) throw Error('No declaration named ' + symbol + '. Try blood map.')
    return new TextDecoder().decode(new TextEncoder().encode(source).subarray(item.start,item.end))
  }
  if (!['check','build','run'].includes(verb)) throw Error('Unavailable on BerkOS. Type blood for commands.')
  const result = await checkBlood(source)
  if (!result.ok) throw Error(result.output)
  if (verb === 'check') return result.output
  const bytes = await compile(source)
  if (verb === 'build') return bytes
  return execute(bytes)
}

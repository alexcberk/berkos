import {encode,runText} from './wasm.js'

export async function run({input}) {
  return runText('bmd',[encode(input,'Markdown input',64)],1024 * 1024)
}

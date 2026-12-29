import {encode,runText} from './wasm.js'

export async function run({input,query}) {
  return runText('bgrep',[
    encode(input,'Search input',128),encode(query,'Search pattern',128)
  ],256 * 1024)
}

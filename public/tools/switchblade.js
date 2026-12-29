import {encode,runText} from './wasm.js'

// Keep the host's action closures and the user's files outside the Wasm heap.
export async function run({query,records,history,offset}) {
  const clock = Math.floor(Date.now()/1000) + '\t' + offset
  const result = await runText('switchblade',[
    encode(query,'Search',1),encode(records,'Index',192),
    encode(history,'Recent launches',8),encode(clock,'Clock',1)
  ],65536)
  const [first,...lines] = result.split('\n')
  const [kind,title,copy,detail,hex] = first.split('\t')
  const matches = lines.map(line=>{
    const [index,rank,mask] = line.split('\t')
    return {index:Number(index),rank:BigInt(rank),mask:BigInt(mask)}
  })
  matches.sort((a,b)=>a.rank > b.rank ? -1 : a.rank < b.rank ? 1 : 0)
  return {answer:title ? {kind,title,copy,detail,hex} : null,
    matches:matches.map(({index,mask})=>[index,mask.toString()])}
}

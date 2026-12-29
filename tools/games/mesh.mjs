// Keep the original skeleton, materials and vertex influences while reducing
// triangle count for the web edition's software rasterizer.
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {MeshoptSimplifier as mesh} from 'meshoptimizer'

export async function simplify(root, out, name) {
  await mesh.ready
  const bytes = await readFile(join(root,name + '.bin'))
  const offset = bytes.readUInt32LE(0) + 4
  const head = JSON.parse(bytes.subarray(4,offset))
  const n = head.vertices
  if (head.name !== name || head.range !== 2.4 || n > 34000 ||
      offset + n * 20 + head.indices * 2 !== bytes.length) throw Error('Unknown mesh format')
  const words = new Uint32Array(bytes.buffer,bytes.byteOffset + offset,5*n)
  const faces = new Uint16Array(bytes.buffer,bytes.byteOffset + offset + 20*n,head.indices)
  const xyz = new Float32Array(n*3)
  for (let i=0;i<n;i++) {
    xyz[3*i] = words[i] & 65535
    xyz[3*i+1] = words[i] >>> 16
    xyz[3*i+2] = words[n+i] & 65535
  }
  const [indices] = mesh.simplify(Uint32Array.from(faces),xyz,3,3*980,.1,['Permissive','Prune'])
  const [mapping,size] = mesh.compactMesh(indices)
  const skin = new Uint32Array(size*5)
  for (let i=0;i<n;i++) {
    if (mapping[i] >= size) continue
    for (let k=0;k<5;k++) skin[k*size+mapping[i]] = words[k*n+i]
  }
  head.vertices = size
  head.indices = indices.length
  const json = JSON.stringify(head)
  const header = Buffer.alloc(4 + Math.ceil(Buffer.byteLength(json)/4)*4,32)
  header.writeUInt32LE(header.length - 4)
  header.write(json,4)
  await writeFile(join(out,name+'.bin'),Buffer.concat([
    header, Buffer.from(skin.buffer), Buffer.from(Uint16Array.from(indices).buffer)
  ]))
  console.log(name,size,indices.length/3)
}

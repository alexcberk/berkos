import {helloImage,helloSource} from './hello.js'

// Upgrade home atomically. The database version remembers that the starter
// was offered, so deleting either file never causes it to reappear.
const storeName = 'home'
let opened
function disk() {
  if (!opened) opened = new Promise((resolve,reject)=>{
    const db = indexedDB.open('berkos.personal.v1',2)
    db.onupgradeneeded = event => {
      const dir = event.oldVersion ? db.transaction.objectStore(storeName) :
        db.result.createObjectStore(storeName,{keyPath:'name'})
      const program = dir.getKey('hello'), source = dir.getKey('hello.blood')
      source.onsuccess = () => {
        if (program.result || source.result) return
        const modified = Date.now()
        dir.add({name:'hello.blood',modified,text:helloSource,size:new TextEncoder().encode(helloSource).length})
        dir.add({name:'hello',modified,image:helloImage,size:helloImage.length,source:'hello.blood'})
      }
    }
    db.onsuccess = () => {
      db.result.onversionchange = () => {db.result.close(); opened=undefined}
      resolve(db.result)
    }
    db.onerror = () => reject(Error('Local storage is unavailable in this browser.'))
  })
  return opened
}
export function fileName(s) {
  const name = String(s ?? '').trim().normalize('NFC')
  if (!name || name.length > 80 || name.startsWith('.') || /[\x00-\x1f\x7f/\\]/.test(name))
    throw Error('Use a file name under 81 characters, without slashes or a leading dot.')
  return name
}
export async function file(op, data = {}) {
  const name = op === 'list' ? null : fileName(data.name)
  const db = await disk()
  const writing = op === 'save' || op === 'install' || op === 'remove'
  return new Promise((resolve,reject)=>{
    const tx = db.transaction(storeName,writing?'readwrite':'readonly')
    const dir = tx.objectStore(storeName)
    let result,reason
    tx.onabort = () => reject(Error(reason || 'Could not complete the storage operation.'))
    tx.oncomplete = () => resolve(result)
    if (op === 'list') {
      const q = dir.getAll()
      q.onsuccess = () => { result=q.result.map(({name,modified,size,image})=>({name,modified,size,executable:!!image})) }
      return
    }
    const request = dir.get(name)
    request.onsuccess = () => {
      const previous = request.result
      if (op === 'read') { result = previous || null; return }
      if (!writing || (previous?.modified || 0) !== data.modified) {
        reason = 'This file changed elsewhere. Reopen it or save a copy with another name.'
        tx.abort()
        return
      }
      if (op === 'remove') {
        dir.delete(name)
        result = !!previous
        return
      }
      const modified = Math.max(Date.now(),(previous?.modified || 0)+1)
      if (op === 'install') {
        const {image,source} = data
        if (!(image instanceof Uint8Array) || image.length > 65536 || !WebAssembly.validate(image) ||
            (previous && (!previous.image || previous.source !== source))) {
          reason = 'Cannot replace that file. Choose another name with -o.'
          tx.abort()
          return
        }
        const original = dir.get(source)
        original.onsuccess = () => {
          if (!original.result || original.result.image || original.result.modified !== data.sourceModified) {
            reason = 'Source changed while compiling. Build again.'
            tx.abort()
            return
          }
          result = {name,modified,size:image.length}
          dir.put({...result,image,source})
        }
        return
      }
      if (previous?.image) {
        reason = 'An executable already uses that name.'
        tx.abort()
        return
      }
      const text = String(data.text ?? '')
      const size = new TextEncoder().encode(text).length
      if (size > 65536) {
        reason = 'A note can contain up to 64 KiB.'
        tx.abort()
        return
      }
      result = {name,text,size,modified}
      dir.put(result)
    }
  })
}

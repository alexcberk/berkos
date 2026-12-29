export {apps,sections} from '../content/desktop.js'

export function homeTarget(item) {
  if (item.executable) return ['terminal',{executable:item.name,modified:item.modified}]
  if (item.name.endsWith('.blood')) return ['terminal',{edit:item.name}]
  return ['notes',{name:item.name}]
}

export function element(tag, className = '', text = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

export function button(label, action, className = '') {
  const node = element('button', className, label)
  node.type = 'button'
  node.addEventListener('click',action)
  return node
}

export function icon(name, sheet = 'icons') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('aria-hidden','true')
  svg.setAttribute('class','object')
  const ref = document.createElementNS(svg.namespaceURI,'use')
  ref.setAttribute('href',new URL('../assets/' + sheet + '.svg#' + name,import.meta.url).href)
  svg.append(ref)
  return svg
}

export function projectArt(item) {
  if (!item.art) return icon(item.id,'projects')
  const img = new Image()
  img.loading = 'lazy'
  img.alt = ''
  img.src = item.art
  if (item.miniature) img.className = 'miniature'
  else if (item.type === 'Spawn') img.className = 'cover'
  return img
}

export function exportText(name,text) {
  exportFile(/\.txt$/i.test(name) ? name : name + '.txt',text,'text/plain;charset=utf-8')
}

export function exportFile(name,content,type) {
  const link = element('a')
  link.download = name
  link.href = URL.createObjectURL(new Blob([content],{type}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

const notice = document.getElementById('notice')
let timer
export function notify(text) {
  clearTimeout(timer)
  notice.textContent = text
  timer = setTimeout(()=>notice.textContent = '',4000)
}

export function readSetting(store, key) {
  try { return JSON.parse(window[store].getItem('berkos.' + key)) } catch { return null }
}
export function saveSetting(store, key, value) {
  try {
    window[store].setItem('berkos.' + key, JSON.stringify(value))
    return true
  } catch { return false }
}

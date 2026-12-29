// Parse into an inert template. Only fresh formatting elements and text
// enter Notes. A remote image, link or style never reaches the live document.
const allowed = new Set('p h1 h2 h3 h4 h5 h6 blockquote code pre b i em strong hr br del s ul ol li table thead tbody tr th td sup sub kbd mark'.split(' '))

export function readMarkdown(html) {
  const template = document.createElement('template')
  template.innerHTML = html
  const fragment = document.createDocumentFragment()
  const walk = document.createTreeWalker(template.content,NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)
  const parents = new Map([[template.content,fragment]])
  while (walk.nextNode()) {
    const source = walk.currentNode
    const parent = parents.get(source.parentNode)
    if (!parent) continue
    if (source.nodeType === Node.TEXT_NODE) {
      parent.append(source.data)
    } else if (allowed.has(source.localName)) {
      const el = document.createElement(source.localName)
      if (el.localName === 'ol' && /^\d{1,9}$/.test(source.getAttribute('start')))
        el.start = Number(source.getAttribute('start'))
      parent.append(el)
      parents.set(source,el)
    } else if (source.localName === 'img') {
      parent.append(source.getAttribute('alt') || '[Image]')
    } else if (source.localName === 'input' && source.getAttribute('type') === 'checkbox') {
      parent.append(source.hasAttribute('checked') ? '☑ ' : '☐ ')
    } else if (['a','span','div'].includes(source.localName)) {
      parents.set(source,parent)
    }
  }
  return fragment
}

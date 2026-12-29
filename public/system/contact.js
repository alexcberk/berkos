import {button,element,icon} from './ui.js'
import {contacts,email} from '../content/desktop.js'

export {contacts,email}

export function contactLink(label,open) {
  const link = element('a')
  link.href = contacts[label]
  if (label !== 'Email') {
    link.setAttribute('aria-description','Opens in Blood Browser')
    link.onclick = event=>{
      event.preventDefault()
      link.closest('dialog')?.close()
      open('browser',{url:link.href})
    }
  }
  link.title = label === 'Email' ? 'Email '+email : label
  link.setAttribute('aria-label',link.title)
  return link
}

export function profileFooter({open,contact}) {
  const footer = element('footer','profile-links')
  footer.append(button('Get in touch',contact,'get-in-touch'))
  for (const label of Object.keys(contacts)) {
    if (label === 'Bluesky') continue
    const link = contactLink(label,open)
    link.append(icon(label.toLowerCase(),'social'))
    footer.append(link)
  }
  return footer
}

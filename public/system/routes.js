import catalog from '../content/catalog.js'
import {apps,contacts,sections} from '../content/desktop.js'
import {webAddress} from './address.js'

const groups = {work:'professional', personal:'personal', shows:'appearances'}
const profiles = Object.entries(contacts).filter(([,url])=>url.startsWith('https://'))
const gamePath = /^@([a-zA-Z0-9_-]{1,64})\/([a-zA-Z0-9_-]{1,160})$/
const firstVideo = catalog.find(item=>item.video)
export const panels = {credits:'Open Source Credits', switchblade:'Switchblade'}

// Paths can select published content. They cannot provide a remote origin,
// a private file, a search string or a command for Terminal to run.
export function destination(path) {
  const name = path.replace(/\/$/,'')
  if (name === 'desktop' || Object.hasOwn(panels,name)) return [name,{}]
  if (name === 'games' || name === 'personal/apps')
    return ['collection',{section:'personal',query:name === 'games' ? 'Games' : 'Apps'}]
  if (name === 'projects') return ['collection',{section:'work'}]
  for (const [section,slug] of Object.entries(groups))
    if (name === slug || name === section) return ['collection',{section}]
  if (Object.hasOwn(apps,name)) return [name,{}]
  const [app,id,edition,slug,extra] = name.split('/')
  if (app === 'browser' && id === 'spawn' && slug && extra === undefined && gamePath.test('@'+edition+'/'+slug))
    return ['browser',{url:'https://www.spawn.co/@'+edition+'/'+slug}]
  if (slug !== undefined) return
  if (app === 'browser' && id === 'profile') {
    const profile = profiles.find(([label])=>label.toLowerCase() === edition)
    if (profile) return ['browser',{url:profile[1]}]
    return
  }
  const item = catalog.find(item=>item.id === id)
  if (!item) return
  if (app === 'browser' && edition === 'local' && item.localUrl) return ['browser',{url:item.localUrl}]
  if (edition !== undefined) return
  if (app === 'project') return ['collection',{id}]
  if (app === 'browser' && item.url && !item.video || app === 'player' && item.video) return [app,{id}]
}

export function browserRoute({id,url}) {
  if (id && catalog.some(item=>item.id === id && item.url && !item.video)) return 'browser/'+id
  if (!url) return 'browser'
  const local = catalog.find(item=>item.localUrl === url)
  if (local) return 'browser/'+local.id+'/local'
  const profile = profiles.find(([,href])=>href === url)
  if (profile) return 'browser/profile/'+profile[0].toLowerCase()
  const address = webAddress(url)
  if (!address) return 'browser'
  if (address.origin === 'https://www.spawn.co' || address.origin === 'https://spawn.co') {
    const game = address.pathname.slice(1).replace(/(?:@dev)?\/?$/,'').match(gamePath)
    if (game) {
      const known = catalog.find(item=>item.localUrl && item.url === 'https://www.spawn.co/'+game[0])
      return known ? 'browser/'+known.id : 'browser/spawn/'+game[1]+'/'+game[2]
    }
  }
  const item = catalog.find(item=>item.url === url && !item.video)
  return item ? 'browser/'+item.id : 'browser'
}

export function route(app,payload = {}) {
  if (app === 'collection') {
    if (payload.id) return 'project/'+payload.id
    if (payload.section === 'personal') {
      if (payload.query === 'Games') return 'games'
      if (payload.query === 'Apps') return 'personal/apps'
    }
    return Object.hasOwn(groups,payload.section) ? groups[payload.section] : groups.work
  }
  if (app === 'browser') return browserRoute(payload)
  if (app === 'player') return 'player/'+(payload.id || firstVideo.id)
  return app
}

export function linkTo(name) {
  const target = destination(name)
  return new URL('/'+route(...target),location.origin).href
}

export function viewTitle(name) {
  if (!name || name === 'desktop') return 'BerkOS by Alex C. Berk'
  const [app,id,edition,game] = name.split('/')
  const item = catalog.find(item=>item.id === id)
  let title = apps[app]?.title || panels[app]
  if (app === 'browser') {
    const profile = profiles.find(([label])=>label.toLowerCase() === edition)
    const page = item?.title || profile?.[0] || game
    title = (page ? page + (edition === 'local' ? ' (local)' : '') + ' · ' : '') + 'Blood Browser'
  } else if (item) title = item.title
  else if (!title) {
    const [,payload] = destination(name)
    title = payload.query || sections[payload.section]
  }
  return title+' · BerkOS'
}

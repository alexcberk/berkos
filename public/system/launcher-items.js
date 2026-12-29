import catalog, {searchText} from '../content/catalog.js'
import {apps,sections,homeTarget,icon,projectArt} from './ui.js'
import {about,contact,credits,guide,settings} from './panels.js'
import {route} from './routes.js'

const aliases = {
  welcome:'Alex C. Berk profile software engineer about',
  player:'video media YouTube', terminal:'shell command line Blood CLI vim',
  browser:'Blood Browser web address URL', monitor:'processes CPU memory'
}

export function launcherItems(desktop,files) {
  const items = []
  for (const [key,{title}] of Object.entries(apps)) {
    items.push({key,title,keywords:aliases[key],detail:'Application',art:()=>icon(key),
      open:()=>desktop.launch(key),route:key})
  }
  for (const [key,title] of Object.entries(sections)) {
    items.push({key,title,keywords:key,detail:'Projects',art:()=>icon(key),
      open:()=>desktop.open('collection',{section:key}),route:key})
  }
  for (const title of new Set(catalog.map(p=>p.category))) {
    if (Object.values(sections).includes(title) || Object.hasOwn(sections,title.toLowerCase())) continue
    const payload = {section:'personal',query:title}
    items.push({key:'category/'+title,title,detail:'Personal',art:()=>icon(title==='Games'?'games':'personal'),
      open:()=>desktop.open('collection',payload),route:route('collection',payload)})
  }
  for (const item of catalog) {
    const app = item.video ? 'player' : 'collection'
    items.push({key:'project/'+item.id,title:item.title,keywords:searchText(item),
      detail:item.company || item.host || item.category,art:()=>projectArt(item),
      open:()=>desktop.open(app,{id:item.id}),verb:item.video?'Play':'Open',
      route:(item.video?'player/':'project/')+item.id,url:item.url})
  }

  function command(key,title,app,open,keywords) {
    items.push({key,title,detail:'Command',art:()=>icon(app),open,keywords,verb:'Run'})
  }
  command('new-note','New Note','notes',()=>desktop.open('notes'),'create write')
  command('new-browser','New Browser Window','browser',()=>desktop.open('browser'))
  command('new-terminal','New Terminal Window','terminal',()=>desktop.open('terminal'))
  command('settings','Desktop Settings','monitor',settings,'wallpaper preferences background motion')
  command('contact','Get in Touch','welcome',()=>contact(desktop),'contact email X LinkedIn GitHub')
  command('credits','Open Source Credits','files',credits,'oss license notices third party switchblade anomaly')
  command('about','About BerkOS','welcome',about,'kernel system')
  command('guide','Using the Desktop','files',guide,'help keyboard shortcuts')
  command('desktop','Show Desktop','welcome',()=>desktop.hide(),'hide windows')

  const win = desktop.current()
  if (win) {
    const pid = win.pid
    command('minimize','Minimize Window',win.app,()=>desktop.minimize(pid))
    if (!desktop.compact()) {
      command('zoom',desktop.zoomed(pid)?'Restore Window':'Zoom Window',win.app,()=>desktop.zoom(pid),'maximize')
      command('left','Tile Window Left',win.app,()=>desktop.tile(pid,false))
      command('right','Tile Window Right',win.app,()=>desktop.tile(pid,true))
    }
  }
  for (const {pid,app,title} of desktop.stack()) {
    items.push({title:title.textContent,detail:'Window',art:()=>icon(app),open:()=>desktop.focus(pid),verb:'Focus'})
  }
  for (const file of files) {
    const [app,payload] = homeTarget(file)
    items.push({title:file.name,detail:file.executable?'Executable':'/home',art:()=>icon(app),
      keywords:file.executable?'file home execute':'file home edit',verb:file.executable?'Run':'Edit',
      open:()=>desktop.open(app,payload)})
  }
  return items
}

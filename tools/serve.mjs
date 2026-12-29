#!/usr/bin/env node
// One loopback origin for local use and the dedicated tunnel.
import {createServer} from 'node:http'
import {transport} from './transport/http.mjs'
import {attachSpawnRelay} from './transport/relay.mjs'
import {directBackend} from './transport/direct.mjs'
import {policyBackend} from '../public/guest/live/policy.mjs'
import {RELAY_PATH} from '../public/guest/live/hosts.js'
import {destination,route,viewTitle} from '../public/system/routes.js'
import {createReadStream} from 'node:fs'
import {stat,realpath,readFile} from 'node:fs/promises'
import {basename,extname,sep} from 'node:path'
import {fileURLToPath} from 'node:url'
import {pipeline} from 'node:stream/promises'

const root = await realpath(fileURLToPath(new URL('../public',import.meta.url)))
const port = Number(process.env.PORT || 18107)
const types = {
  '.html':'text/html; charset=utf-8', '.json':'application/json', '.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8',
  '.wasm':'application/wasm', '.woff2':'font/woff2', '.ttf':'font/ttf', '.webp':'image/webp', '.svg':'image/svg+xml',
  '.png':'image/png', '.jpg':'image/jpeg', '.txt':'text/plain; charset=utf-8', '.md':'text/plain; charset=utf-8'
}
const policy = [
  "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
  "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "font-src 'self'",
  "worker-src 'self'", "img-src 'self' data:", "connect-src 'self'",
  'frame-src https://www.youtube-nocookie.com'
].join('; ')

const origins = await readFile(new URL('./relay-origins.json',import.meta.url),'utf8')
  .then(JSON.parse, error => { if (error.code !== 'ENOENT') throw error })
const development = ['127.0.0.1','localhost'].map(host=>'http://'+host+':'+port)
// Only Blood's dedicated renderer may use the local WebSocket and dial
// public, certificate-pinned HTTPS peers over the host's WebTransport API.
const rendererPolicy = policy.replace("connect-src 'self'", "connect-src 'self' https: " +
  (origins || development).map(url=>url.replace(/^http/,'ws')+RELAY_PATH).join(' '))

// Only a recognized desktop view can serve the shell at a nested path.
function desktopView(html,name) {
  const escape = text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
  const canonical = 'https://alexcberk.com/'+name
  const title = escape(viewTitle(name))
  return Buffer.from(html.replaceAll(viewTitle(),()=>title)
    .replaceAll('"https://alexcberk.com/"',()=>'"'+escape(canonical)+'"'))
}

const server = createServer(async (request,response)=>{
  const stop = status => response.writeHead(status,{'Cache-Control':'no-store'}).end()
  if (relay.handle(request,response)) return
  if (request.method === 'POST' && request.url === '/net/http') return transport(request,response)
  if (!['HEAD','GET'].includes(request.method)) return stop(405)
  let path
  try { path = decodeURIComponent(new URL(request.url,'http://localhost').pathname) }
  catch { return stop(400) }
  const target = destination(path.slice(1))
  if (target) path = '/index.html'
  else if (path.endsWith('/')) path += 'index.html'
  // A path prefix carries the release through relative imports and workers.
  const assetPath = path.replace(/^\/v[1-9]\d{0,3}\//,'/')
  const engine = /^\/guest\/(?:browser|spawn)\.wasm$/.test(assetPath) || /^\/tools\/[a-z-]+\.wasm$/.test(assetPath)
  const versionedEngine = assetPath !== path && engine
  path = assetPath
  // Older developer checkouts can still have the previous guest distribution.
  if (path.replace(/\/{2,}/g,'/').toLowerCase().startsWith('/guest/vendor/')) return stop(404)
  if (!/^\/[a-zA-Z0-9_+./-]+$/.test(path) || path.includes('/.')) return stop(404)
  try {
    const file = await realpath(root + path)
    if (!file.startsWith(root + sep)) return stop(404)
    let packed
    if (engine && request.headers['accept-encoding']?.split(',').some(token=>token.trim() === 'br')) {
      const candidate = fileURLToPath(new URL('./' + basename(path) + '.br',import.meta.url))
      try { packed = {file:candidate,info:await stat(candidate)} }
      catch (error) { if (error.code !== 'ENOENT') throw error }
    }
    const info = packed?.info ?? await stat(file)
    if (!info.isFile()) return stop(404)
    const text = /\/(LICENSE(-MIT)?|[^/]+\.(py|blood|dsc))$/.test(path)
    const type = text ? types['.txt'] : types[extname(file)] || 'application/octet-stream'
    const tag = 'W/"' + info.ino + '-' + info.size + '-' + info.mtimeMs + '"'
    response.setHeader('Content-Type',type)
    if (engine) response.setHeader('Vary','Accept-Encoding')
    if (packed) response.setHeader('Content-Encoding','br')
    if (path.endsWith('/SHA256SUMS'))
      response.setHeader('Content-Disposition','attachment; filename="SHA256SUMS"')
    response.setHeader('Content-Security-Policy',path === '/guest/runtime.js' ? rendererPolicy : policy)
    response.setHeader('X-Content-Type-Options','nosniff')
    response.setHeader('X-Frame-Options','DENY')
    response.setHeader('Referrer-Policy','strict-origin-when-cross-origin')
    response.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), payment=(), usb=()')
    const shareCard = path === '/assets/berkos-card.jpg'
    response.setHeader('Cross-Origin-Resource-Policy',shareCard ? 'cross-origin' : 'same-origin')
    response.setHeader('Cache-Control',path.endsWith('.html') ? 'no-store, no-transform' :
      shareCard ? 'public, max-age=3600, no-transform' :
      versionedEngine ? 'private, max-age=86400, no-transform' : 'private, no-cache, no-transform')
    if (target) {
      const html = desktopView(await readFile(file,'utf8'),route(...target))
      response.setHeader('Content-Length',html.length)
      return response.end(request.method === 'HEAD' ? undefined : html)
    }
    response.setHeader('ETag',tag)
    if (request.headers['if-none-match'] === tag) return response.writeHead(304).end()
    response.setHeader('Content-Length',info.size)
    if (request.method === 'HEAD') return response.end()
    await pipeline(createReadStream(packed?.file ?? file),response)
  } catch {
    if (!response.headersSent && !response.destroyed) stop(404)
    else response.destroy()
  }
})
const relay = attachSpawnRelay(server, {
  policyBackend,directBackend,origins:development,
  production: origins && {origin:origins,ingressAddress:'127.0.0.1',clientIpHeader:'cf-connecting-ip'},
})
server.on('upgrade',(request,socket)=>{ if (request.url !== RELAY_PATH) socket.destroy() })
server.setTimeout(60000, socket=>socket.destroy())
server.headersTimeout = 15000
server.requestTimeout = 30000
server.listen(port,'127.0.0.1',()=>console.log('BerkOS on http://127.0.0.1:'+port))
for (const signal of ['SIGINT','SIGTERM']) process.on(signal,()=>{
  relay.close()
  server.close()
  server.closeAllConnections()
})

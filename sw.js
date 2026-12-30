// Téléchargement direct sur le disque : la page donne les morceaux reçus, le navigateur les enregistre au fur et à mesure
// (rien n'est gardé en mémoire, quelle que soit la taille). Seules les adresses « dl/… » de cette page sont concernées.
const waiting = new Map()
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('message', (e) => {
  const d = e.data || {}
  const port = e.ports && e.ports[0]
  if (d.t !== 'open' || !port || typeof d.id !== 'string') return
  const stream = new ReadableStream({
    start(c) {
      port.onmessage = (m) => {
        if (m.data === 'end') c.close()
        else if (m.data === 'abort') c.error(new Error('arrêté'))
        else c.enqueue(new Uint8Array(m.data))
      }
    },
    cancel() {
      port.postMessage('cancel')
    }
  })
  const type = /^[a-z]+\/[A-Za-z0-9.+-]+$/.test(String(d.type)) ? String(d.type) : 'application/octet-stream'
  waiting.set(d.id, { stream, name: String(d.name || 'fichier'), size: Number(d.size) || 0, type })
  port.postMessage('ready')
})
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  const m = u.pathname.match(/\/dl\/([A-Za-z0-9]+)$/)
  if (!m || u.origin !== self.location.origin) return
  const d = waiting.get(m[1])
  if (!d) return
  waiting.delete(m[1])
  // encodeURIComponent laisse passer l'apostrophe, qui sépare les parties de cet en-tête : « L'été.mp4 » arrivait avec un nom au hasard
  const name = encodeURIComponent(d.name).replace(/['()*!~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
  const h = { 'Content-Type': d.type, 'Content-Disposition': "attachment; filename*=UTF-8''" + name, 'X-Content-Type-Options': 'nosniff' }
  if (d.size) h['Content-Length'] = String(d.size)
  e.respondWith(new Response(d.stream, { headers: h }))
})

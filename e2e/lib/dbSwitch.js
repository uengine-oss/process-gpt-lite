// A switch between a test's own BFF and the development database (change db-disconnect-no-crash): a TCP relay on a free port of this
// machine that the BFF is pointed at (PRO_DB_HOST · PRO_DB_PORT). cut() drops every connection through it at once and refuses new ones —
// what a database restart or a network drop does to that BFF — and restore() lets them through again. Only that BFF's connections pass
// here: the shared database itself and every other process on it are untouched (the database only sees those connections close).
import net from 'node:net'

export async function dbSwitch({ host = '127.0.0.1', port = 54322, from = 0 } = {}) {
  const pairs = new Set()
  let down = false
  let cuts = 0
  const server = net.createServer((a) => {
    if (down) { a.destroy(); return }
    const b = net.connect(port, host)
    const pair = { a, b }
    pairs.add(pair)
    const drop = () => { pairs.delete(pair); a.destroy(); b.destroy() }
    for (const s of [a, b]) { s.on('error', drop); s.on('close', drop) }
    a.pipe(b)
    b.pipe(a)
  })
  // a free port from `from` on (0: any)
  const listen = (p) => new Promise((ok, no) => { server.once('error', no); server.listen(p, '127.0.0.1', () => { server.off('error', no); ok() }) })
  for (let p = from, i = 0; ; p = from ? p + 1 : 0, i++) {
    try { await listen(p); break } catch (e) { if (e.code !== 'EADDRINUSE' || i > 40) throw e }
  }
  return {
    port: server.address().port,
    host: '127.0.0.1',
    // connections passing through now
    get open() { return pairs.size },
    get isDown() { return down },
    get cuts() { return cuts },
    // every connection dropped at once, new ones refused until restore() → how many were dropped
    cut() {
      down = true
      cuts++
      const n = pairs.size
      for (const { a, b } of [...pairs]) { a.destroy(); b.destroy() }
      pairs.clear()
      return n
    },
    restore() { down = false },
    close() {
      down = true
      for (const { a, b } of [...pairs]) { a.destroy(); b.destroy() }
      pairs.clear()
      return new Promise((r) => server.close(() => r()))
    },
  }
}

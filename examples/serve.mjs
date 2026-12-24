import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'

const page = readFileSync(new URL('./quickstart.html', import.meta.url))
createServer((req, res) => {
  if (req.url.split('?')[0] !== '/') return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(page)
}).listen(4190, '127.0.0.1', () => console.log('Example app at http://127.0.0.1:4190'))

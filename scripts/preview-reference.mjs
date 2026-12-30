// Serve only the supplied design reference; never expose the workspace or .env.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const html = await readFile(new URL('../Algions-Gym-V3 (2).html', import.meta.url))
createServer((request, response) => {
  if (request.url !== '/' && request.url !== '/reference') {
    response.writeHead(404).end()
    return
  }
  response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(html)
}).listen(4195, '127.0.0.1', () => console.log('Reference: http://127.0.0.1:4195'))

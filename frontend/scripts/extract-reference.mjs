import { readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { createHash } from 'node:crypto'

// Extract only static V3 assets. Never execute the reference or ship its demo runtime.
const source = await readFile(new URL('../Algions-Gym.html', import.meta.url), 'utf8')
const css = [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n')
const icons = JSON.parse(source.match(/const art=(\{.*?\});<\/script>/)?.[1] || '{}')
const licenses = source.match(/<script type="text\/plain" id="licences">([\s\S]*?)<\/script>/)?.[1]
if (!css.includes('.ironMetric') || !icons.Dumbbell || !licenses) throw Error('Incomplete V3 reference')
const paths = Object.entries(icons).map(([name, svg]) => {
  if (
    !/^\w+$/.test(name) ||
    !/^(?:<(?:path|rect|circle|ellipse|line|polyline|polygon)(?: [a-z][a-z0-9]*="[-., #a-zA-Z0-9]+")+\s*\/>)+$/.test(
      svg,
    )
  )
    throw Error('Unexpected V3 icon markup in ' + name)
  return '  ' + name + ': <>' + svg + '</>,'
})
await mkdir(new URL('../public/', import.meta.url), { recursive: true })
const assets = new URL('../public/v3/', import.meta.url)
await mkdir(assets, { recursive: true })
const writes = []
const styles = css.replace(/data:(image\/webp|font\/ttf);base64,([A-Za-z0-9+/=]+)/g, (_, type, data) => {
  const bytes = Buffer.from(data, 'base64')
  const file = createHash('sha256').update(bytes).digest('hex').slice(0, 20) + '.' + type.split('/')[1]
  writes.push(writeFile(new URL(file, assets), bytes))
  return '/v3/' + file
})
await Promise.all(writes)
await writeFile(new URL('../app/reference.css', import.meta.url), styles)
await writeFile(
  new URL('../app/reference-icons.tsx', import.meta.url),
  [
    '// Generated from Algions-Gym.html by scripts/extract-reference.mjs',
    'import type { ReactNode } from "react"',
    'export const paths: Record<string, ReactNode> = {',
    ...paths,
    '}',
    '',
  ].join('\n'),
)
await writeFile(new URL('../public/reference-licenses.txt', import.meta.url), licenses)
await rm(new URL('../public/gym-runtime.js', import.meta.url), { force: true })

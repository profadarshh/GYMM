import { readFile, writeFile, mkdir } from 'node:fs/promises'
const source = await readFile(new URL('../Algions-Gym-V3 (2).html', import.meta.url), 'utf8')
const css = [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map(m => m[1]).join('\n')
const scripts = [...source.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)]
let runtime = scripts.filter(m => !m[1].includes('text/plain')).map(m => m[2]).join('\n')
// Keep the supplied rendering and motion code. Remove demo data and startup.
runtime = runtime.replace(/function seed\(\)\{[\s\S]*?\nlet db;[^\n]*/, 'let db = emptyState();')
runtime = runtime.replace(/if\(db.remember===false\)[^\n]*\nsave\(\);render\(\);\s*intro\(\);/, '')
runtime = runtime.replace(/if\(type==='login'&&[^\n]+\n/, '')
runtime = runtime.replace(/const demoMail=\(\)=>[^;]+;/, "const demoMail=()=>'';")
// The reference HTML contains demo-only copy and credentials. They must not ship in the active bundle.
runtime = runtime.replaceAll('GymDemo', '')
runtime = runtime.replaceAll('Muscle Factory', 'Gym Portal')
runtime = runtime.replaceAll('Algions Gym', 'Gym Portal')
runtime = runtime.replaceAll('GYMM', 'Gym Portal')
runtime = runtime.replace('valid=m=>m.end>=today', "valid=m=>m.status==='active'&&m.end>=today&&(!m.starts_on||m.starts_on<=today)")
runtime = runtime.replace("document.title='Sign in · '+db.gym", "document.title=db.gym ? 'Sign in · '+db.gym : 'Sign in'")
if (runtime.includes('function seed(') || runtime.includes('db=seed()') && !runtime.includes("case 'resetYes'")) throw Error('Reference extraction mismatch')
const adapter = await readFile(new URL('../ui/production-adapter.js', import.meta.url), 'utf8')
runtime += '\n' + adapter
await mkdir(new URL('../public/', import.meta.url), { recursive: true })
await writeFile(new URL('../app/reference.css', import.meta.url), css)
await writeFile(new URL('../public/gym-runtime.js', import.meta.url), '(() => {\n'+runtime+'\n})();\n')
await writeFile(new URL('../public/reference-licenses.txt', import.meta.url), scripts.filter(m => m[1].includes('text/plain')).map(m => m[2]).join('\n'))
console.log('Extracted original styles, embedded assets, renderers and animations.')

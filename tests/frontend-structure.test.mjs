import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = (file) => readFile(new URL('../frontend/' + file, import.meta.url), 'utf8')

test('authentication and shared status CSS contracts are present', async () => {
  const [css, auth, components] = await Promise.all([
    read('styles.css'),
    read('views/auth.js'),
    read('views/components.js'),
  ])
  for (const selector of ['.signin', '.signin-story', '.signin section', '.check', '.check input', 'output:empty', '.calendar .selected'])
    assert.match(css, new RegExp(selector.replace(/[.]/g, '\\$&').replace(' ', '\\s+')))
  assert.match(css, /overflow-wrap:\s*normal/)
  assert.match(auth, /class="check"/)
  assert.match(components, /data-k=/)
})

test('navigation and interaction selectors remain wired', async () => {
  const [css, app, pages, components] = await Promise.all([
    read('styles.css'),
    read('app.js'),
    read('views/pages.js'),
    read('views/components.js'),
  ])
  assert.match(css, /\.owner nav\.open/)
  assert.match(css, /\.member nav \.nav-group/)
  for (const contract of ["k === 'show'", "k === 'menu'", "k === 'theme'"])
    assert.match(app, new RegExp(contract.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(components, /data-id=/)
  assert.match(components, /data-op=/)
  assert.match(pages, /btn\(icon\(routes\[n\]\)/)
})

import { build } from 'esbuild'
import { copyFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const root = new URL('./', import.meta.url)
await build({
  absWorkingDir: fileURLToPath(root),
  entryPoints: ['app.js', 'sw.js'],
  bundle: true,
  minify: true,
  outdir: 'dist',
  format: 'esm',
  splitting: true,
})
for (const f of ['index.html', 'styles.css']) await copyFile(new URL(f, root), new URL('dist/' + f, root))
await copyFile(new URL('../node_modules/leaflet/dist/leaflet.css', root), new URL('dist/leaflet.css', root))

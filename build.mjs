import {build} from 'esbuild'
import {copyFile} from 'node:fs/promises'
await build({entryPoints:['app.js','sw.js'],bundle:true,minify:true,outdir:'dist',format:'esm',splitting:true})
for(const f of ['index.html','styles.css'])await copyFile(f,'dist/'+f)

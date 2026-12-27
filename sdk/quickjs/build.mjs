// The same files come out wherever it runs, so anybody can check them.
// Makes runtime/public/quickjs.js and quickjs.wasm again from the published packages:
//   mkdir /tmp/quickjs && cd /tmp/quickjs && npm init -y
//   npm i --ignore-scripts quickjs-emscripten-core@0.32.0 @jitl/quickjs-wasmfile-release-sync@0.32.0 esbuild@0.28.2
//   node <this repository>/sdk/quickjs/build.mjs /tmp/quickjs
import {createRequire} from 'node:module'
import {readFileSync,realpathSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {meter} from './meter.mjs'
const from=process.argv[2],here=fileURLToPath(new URL('.',import.meta.url)),to=fileURLToPath(new URL('../../runtime/public/',import.meta.url))
const {build}=createRequire(join(from,'package.json'))('esbuild'),kit=join(from,'node_modules/@jitl/quickjs-wasmfile-release-sync/')
const notice=[kit+'LICENSE'].map(f=>readFileSync(f,'utf8').trim()).join('\n').replaceAll('*/','* /')
await build({absWorkingDir:realpathSync(from),stdin:{contents:readFileSync(here+'entry.mjs','utf8'),resolveDir:realpathSync(from),sourcefile:'entry.mjs'},bundle:true,format:'esm',platform:'browser',minifySyntax:true,outfile:to+'quickjs.js',nodePaths:[join(from,'node_modules')],
 alias:{glue:kit+'dist/emscripten-module.browser.mjs'},banner:{js:'/* Built by sdk/quickjs/build.mjs from quickjs-emscripten 0.32.0. Do not edit.\n\n'+notice+'\n*/'}})
const {wasm,stats}=meter(readFileSync(kit+'dist/emscripten-module.wasm'))
writeFileSync(to+'quickjs.wasm',wasm)
console.log(stats,wasm.length)

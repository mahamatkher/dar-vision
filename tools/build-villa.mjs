// src/villa.js -> site/villa/villa.js. Avant la première fois, dans ce dossier : npm i three@0.170.0 esbuild
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const p = f => fileURLToPath(new URL('../' + f, import.meta.url));
await build({ entryPoints: [p('src/villa.js')], outfile: p('site/villa/villa.js'), bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'eof', nodePaths: (process.env.NODE_PATH || '').split(';').concat(p('tools/node_modules')).filter(Boolean) });

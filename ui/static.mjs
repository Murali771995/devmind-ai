import {build} from 'esbuild';
import {copyFile, writeFile} from 'node:fs/promises';

await build({entryPoints:['ui/main.tsx'], bundle:true, minify:true, target:'es2022',
  outfile:'build/space/app.js', define:{STATIC_SPACE:'true'}});
await copyFile('src/main/resources/static/index.html', 'build/space/index.html');
await copyFile('src/main/resources/training.tsv', 'build/space/training.tsv');
await writeFile('build/space/README.md', `---
title: DevMind AI
emoji: 🧭
colorFrom: green
colorTo: blue
sdk: static
app_file: index.html
---

# DevMind AI

Run the log classifier in your browser. Other tools show prewritten examples.
See the [source and full local AI workspace](https://github.com/Murali771995/devmind-ai).
`);

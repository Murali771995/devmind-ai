import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';

const base = process.argv[2] ?? 'http://127.0.0.1:8181';
for (let i = 0; i < 45; i++) {
  if ((await fetch(base).catch(() => null))?.ok) break;
  await wait(1000);
}
assert.match(await (await fetch(base + '/app.js')).text(), /Generate tests/);
assert.equal((await (await fetch(base + '/api/mode')).json()).cloud, true);
const request = {method:'POST', headers:{'X-DevMind-Demo':'1'}};
const response = await fetch(base + '/api/demo/classify', request);
assert.equal((await response.json()).category, 'Database');
for (const mode of ['log','docs','review','tests']) {
  const result = await (await fetch(base + '/api/demo/' + mode, request)).json();
  assert.equal(result.fallback, true);
  assert.ok(result.text.length > 40);
}
assert.equal((await fetch(base + '/api/demo/docs', {...request, body:'not a demo'})).status, 413);
assert.equal((await fetch(base + '/api/pdf', request)).status, 404);

// node src/quality.test.mjs <main.js>: the starting picture quality for typical machines
import fs from 'node:fs'; import assert from 'node:assert';
const guess = eval('(' + fs.readFileSync(process.argv[2], 'utf8').match(/function guess\([\s\S]*?\n}/)[0] + ')');
for (const [want, ...a] of [
  [2, 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', false, 8, 8], [2, 'Apple GPU', false, undefined, 8],
  [2, 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', false, 8, 12], [2, 'AMD Radeon RX 6600', false, 8, 12], [2, 'Intel(R) Arc(TM) A750 Graphics', false, 8, 12],
  [1, 'NVIDIA GeForce GTX 1650', false, 8, 8], [1, 'AMD Radeon RX 580', false, 8, 8], [1, 'Intel(R) Iris(R) Xe Graphics', false, 8, 8], [1, 'Intel(R) Arc(TM) 140V GPU', false, 8, 8], [1, '', false],
  [0, 'Intel(R) UHD Graphics 620', false, 8, 8], [0, 'Google SwiftShader', false, 8, 16], [0, 'NVIDIA GeForce RTX 3050', false, 4, 8],
  [1, 'Adreno (TM) 740', true, 8, 8], [0, 'Mali-G57', true, 4, 8], [0, 'Apple GPU', true, undefined, 6]]) assert.equal(guess(...a), want, a.join());
console.log('ok');

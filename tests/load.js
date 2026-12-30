// Loads the game's scripts into Node, in the same order as index.html, without a browser.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..');

// These need a page to draw on; everything else can be tested here.
const NEEDS_PAGE = /js\/(badges|stadium|goal|ball|words|target|world|audio|input|pad|ui|matchday|game)\.js$/;

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const files = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !NEEDS_PAGE.test(f));
for (const f of files) {
  let code = fs.readFileSync(path.join(root, f), 'utf8');
  if (f.includes('three.min')) code += '\n;globalThis.THREE = THREE;';
  vm.runInThisContext('(function(){' + code + '\n})()', { filename: f });
}

// A random number generator that always gives the same series.
function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

module.exports = { PS: globalThis.PS, THREE: globalThis.THREE, seeded };

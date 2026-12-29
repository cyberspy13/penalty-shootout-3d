// The page: every file it asks for is there, and works from a subfolder, which is where GitHub Pages puts it.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { PS } = require('./load.js');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), css = read('css/style.css'), manifest = JSON.parse(read('manifest.webmanifest'));

test('every file the page asks for exists, with a relative address', () => {
  const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1]).concat([...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m => path.posix.join('css', m[1])).filter(f => !f.includes('data:')), manifest.icons.map(i => i.src));
  assert.ok(files.length > 25);
  for (const f of files) { assert.ok(!/^(\/|https?:|\.\.)/.test(f), `${f} would not work in a subfolder`); assert.ok(fs.existsSync(path.join(root, f)), `${f} is missing`); }
});

test('every script is loaded, once', () => {
  const used = [...html.matchAll(/<script src="js\/([^"]+)"/g)].map(m => m[1]); assert.deepEqual(used.slice().sort(), fs.readdirSync(path.join(root, 'js')).sort());
});

test('the icons have the sizes the manifest promises', () => {
  for (const i of manifest.icons) { const b = fs.readFileSync(path.join(root, i.src)); assert.equal(`${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, i.sizes, i.src); }
});

test('there is a letter for everything written in 3D', () => {
  const words = read('js/game.js').match(/const WORDS = \{[^}]+\}/)[0].match(/'[^']+'/g).join('') + 'IN OFF THE BAR! IN OFF THE POST! TOP CORNER! WHAT A SAVE! PENALTY SHOOT-OUT 3D';
  for (const c of new Set(words.replace(/[' ]/g, ''))) assert.ok(PS.LETTERS[c], `no 3D letter for ${c}`);
});

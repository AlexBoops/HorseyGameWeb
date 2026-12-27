// Packs game/data into data.tar.gz and game/sound into sound1.tar.gz + sound2.tar.gz (two archives of about equal
// size, balanced by each file's compressed size) as plain ustar + gzip.
// The loader (horseygame.js, RXC.loadPacks) reads manifest.json "packs", downloads each archive once at startup and
// keeps every file in memory, so no game/<file>.<n> chunk is fetched for those folders.
// Source: the chunked files in game/ (game/<path>.0, .1, ...), or with --from <dir> a plain folder of the game files.
// Usage: node tools/pack.js [--from <dir>] [--delete-chunks]
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const root = path.resolve(__dirname, '..'), args = process.argv.slice(2);
const from = args.includes('--from') ? args[args.indexOf('--from') + 1] : null;
const manifestPath = path.join(root, 'manifest.json'), m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const PACKS = [{ dir: 'data', parts: 1 }, { dir: 'sound', parts: 2 }];   // parts > 1: <dir>1.tar.gz, <dir>2.tar.gz, ...

function readGameFile(rel) {                        // rel uses backslashes, as in the manifest
  const p = rel.split('\\').join('/');
  if (from) return fs.readFileSync(path.join(from, p));
  const parts = [];
  for (let i = 0; fs.existsSync(path.join(root, 'game', p + '.' + i)); i++) parts.push(fs.readFileSync(path.join(root, 'game', p + '.' + i)));
  if (!parts.length) throw new Error('missing ' + rel);
  return Buffer.concat(parts);
}

function tarHeader(name, size) {
  const h = Buffer.alloc(512);
  if (Buffer.byteLength(name) > 100) throw new Error('name too long for ustar: ' + name);
  h.write(name, 0); h.write('0000644\0', 100); h.write('0000000\0', 108); h.write('0000000\0', 116);
  h.write(size.toString(8).padStart(11, '0') + '\0', 124); h.write('00000000000\0', 136);
  h.write('        ', 148); h.write('0', 156); h.write('ustar\0', 257); h.write('00', 263);
  let sum = 0; for (const b of h) sum += b;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148);
  return h;
}

for (const old of Object.keys(m.packs || {})) if (fs.existsSync(path.join(root, old))) fs.unlinkSync(path.join(root, old));
m.packs = {};
const jobs = [];
for (const { dir, parts } of PACKS) {
  const rels = Object.keys(m.files).filter(k => k.toLowerCase().startsWith(dir + '\\'));
  if (parts === 1) { jobs.push([dir + '.tar.gz', rels]); continue; }
  // greedy: biggest (compressed) file first, into the currently smallest archive
  const bins = Array.from({ length: parts }, () => ({ size: 0, rels: [] }));
  const est = rels.map(rel => [rel, zlib.deflateRawSync(readGameFile(rel), { level: 6 }).length]).sort((a, b) => b[1] - a[1]);
  for (const [rel, n] of est) { const b = bins.reduce((x, y) => (y.size < x.size ? y : x)); b.size += n; b.rels.push(rel); }
  bins.forEach((b, i) => jobs.push([dir + (i + 1) + '.tar.gz', b.rels.sort()]));
}
for (const [archive, rels] of jobs) {
  const out = [];
  for (const rel of rels) {
    const d = readGameFile(rel);
    if (d.length !== m.files[rel]) throw new Error(`${rel}: ${d.length} bytes, manifest says ${m.files[rel]}`);
    out.push(tarHeader(rel.split('\\').join('/'), d.length), d, Buffer.alloc((512 - d.length % 512) % 512));
  }
  out.push(Buffer.alloc(1024));
  const gz = zlib.gzipSync(Buffer.concat(out), { level: 9 });
  fs.writeFileSync(path.join(root, archive), gz);
  m.packs[archive] = { files: rels.length, size: gz.length, v: crypto.createHash('sha1').update(gz).digest('hex').slice(0, 10) };
  console.log(`${archive}: ${rels.length} files, ${(gz.length / 1048576).toFixed(1)} MB`);
  if (args.includes('--delete-chunks'))
    for (const rel of rels) { const p = rel.split('\\').join('/'); for (let i = 0; ; i++) { const f = path.join(root, 'game', p + '.' + i); if (!fs.existsSync(f)) break; fs.unlinkSync(f); } }
}
fs.writeFileSync(manifestPath, JSON.stringify(m));

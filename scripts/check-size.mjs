// Fails if everything the app downloads the first time comes to 4 MB or more, compressed.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const LIMIT = 4_000_000;
const dist = path.resolve(process.argv[2] ?? 'dist');

const worker = fs.readFileSync(path.join(dist, 'sw.js'), 'utf8');
const files = [...new Set([...worker.matchAll(/["']?url["']?:\s*["']([^"']+)["']/g)].map((m) => m[1]))];
for (const needed of ['index.html', 'body3d.bin', 'body3d.json']) {
  if (!files.includes(needed)) throw new Error(`${needed} is not saved for offline use`);
}

const sizes = files.map((file) => ({ file, size: gzipSync(fs.readFileSync(path.join(dist, file))).length })).sort((a, b) => b.size - a.size);
for (const { file, size } of sizes) console.log(`${String(size).padStart(9)}  ${file}`);
const total = sizes.reduce((sum, { size }) => sum + size, 0);
console.log(`${String(total).padStart(9)}  total, compressed (limit ${LIMIT})`);
if (total >= LIMIT) process.exitCode = 1;

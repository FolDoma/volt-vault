#!/usr/bin/env node
/**
 * Imports official Monster Energy Hungary can images from a saved browser HTML file
 * of https://www.monsterenergy.com/hu-hu/energy-drinks/ (Save Page As -> monster_hu.html)
 * OR a JSON array of { name, url } objects exported from DevTools.
 *
 * Usage:
 *   node scripts/import-monster-images.mjs monster_hu.html
 */
import fs from 'node:fs';
import path from 'node:path';

const inputPath = process.argv[2] || 'monster_hu.html';
if (!fs.existsSync(inputPath)) {
  console.error(`File not found: ${inputPath}`);
  console.error('Save https://www.monsterenergy.com/hu-hu/energy-drinks/ from your browser as monster_hu.html in the project root, then re-run.');
  process.exit(1);
}

const outDir = path.resolve('public/cans');
fs.mkdirSync(outDir, { recursive: true });

const raw = fs.readFileSync(inputPath, 'utf8');
const urlRegex = /https:\/\/web-assests\.monsterenergy\.com\/mnst\/[a-f0-9-]+\.(?:webp|png|jpg)/gi;
const uniqueUrls = Array.from(new Set(raw.match(urlRegex) || []));

if (!uniqueUrls.length) {
  console.error('No web-assests.monsterenergy.com/mnst/ image URLs found in', inputPath);
  process.exit(1);
}

console.log(`Found ${uniqueUrls.length} official Monster CDN images. Downloading to public/cans/ ...`);

const manifest = [];
for (let i = 0; i < uniqueUrls.length; i++) {
  const url = uniqueUrls[i];
  const fileName = path.basename(new URL(url).pathname);
  const dest = path.join(outDir, fileName);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(dest, buf);
    manifest.push({ file: `/cans/${fileName}`, url });
    console.log(`  [${i + 1}/${uniqueUrls.length}] Saved ${fileName} (${buf.length} bytes)`);
  } catch (err) {
    console.warn(`  Failed ${url}: ${err.message}`);
  }
}

fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Done! Saved ${manifest.length} official Monster assets + public/cans/manifest.json.`);

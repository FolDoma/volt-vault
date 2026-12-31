#!/usr/bin/env node
/**
 * VoltVault Barcode Verification & Audit Script (Zero Guessing)
 * - Uses Open Food Facts API v2 batch `code=` lookup (zero rate-limiting!) to verify EVERY existing barcode
 * - Searches HU & EU Open Food Facts for additional verified single-can EAN-13 / EAN-8 barcodes
 * - Rejects multipacks, wrong volumes (355ml/473ml/553ml/568ml Mega), US UPC-A, and wrong-flavor matches
 * - Enforces strict global uniqueness across all 57 drinks
 * - Run with `--apply` to write verified barcodes directly back into the 3 catalog TS files
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const APPLY = process.argv.includes('--apply');

const CATALOG_FILES = [
  { brand: 'monster', file: path.join(ROOT, 'src/data/monsterHuCatalog.ts') },
  { brand: 'hell', file: path.join(ROOT, 'src/data/hellCatalog.ts') },
  { brand: 'redbull', file: path.join(ROOT, 'src/data/redbullCatalog.ts') }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseCatalogFile(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const drinks = [];
  const blockRe = /\{\s*id:\s*'([^']+)'[\s\S]*?pattern:\s*'[^']+'\s*\}/g;
  let m;
  while ((m = blockRe.exec(src)) !== null) {
    const block = m[0];
    const id = m[1];
    const brand = (block.match(/brand:\s*'([^']+)'/) || [])[1] || '';
    const name = (block.match(/name:\s*'([^']+)'/) || [])[1] || '';
    const volumeMl = Number((block.match(/volumeMl:\s*(\d+)/) || [])[1] || 250);
    const zeroSugar = /zeroSugar:\s*true/.test(block);
    const bcRaw = (block.match(/barcodes:\s*\[([^\]]*)\]/) || [])[1] || '';
    const barcodes = [...bcRaw.matchAll(/'([^']+)'/g)].map((x) => x[1].trim()).filter(Boolean);
    drinks.push({ id, brand, name, volumeMl, zeroSugar, barcodes });
  }
  return drinks;
}

const MULTIPACK_RE =
  /\b(\d+\s*x\s*\d+|\d+\s*pcs|4\s*-?\s*pack|6\s*-?\s*pack|8\s*-?\s*pack|12\s*-?\s*pack|24\s*-?\s*pack|multipack|tray|karton|csomag|4er|6er|12er|pack\s+of|mega\s+monster)\b/i;

function isValidEuSingleCanCode(brand, code) {
  if (!/^\d{8}$|^\d{13}$/.test(code)) return false;
  if (code.length === 13 && code.startsWith('0')) return false; // US UPC-A
  if (brand === 'monster') return /^(506|505|599|544|500|800|406)/.test(code);
  if (brand === 'hell') return /^(599|594|872)/.test(code);
  if (brand === 'redbull') return /^(900|901|904|902|903)/.test(code);
  return true;
}

function isMultipackOrWrongVolume(product, expectedVolMl) {
  const text = `${product.product_name || ''} ${product.quantity || ''}`.toLowerCase();
  if (MULTIPACK_RE.test(text)) return true;
  if (/\b(1\s*l|1\.5\s*l|2\s*l|1000\s*ml|1500\s*ml|2000\s*ml|330\s*ml|355\s*ml|473\s*ml|553\s*ml|568\s*ml)\b/i.test(text)) {
    return true;
  }
  if (expectedVolMl === 250 && /\b500\s*ml\b/i.test(text)) return true;
  if (expectedVolMl === 500 && /\b250\s*ml\b/i.test(text)) return true;
  return false;
}

function norm(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const FLAVOR_RULES = {
  // MONSTER (23 cans — exact IDs from monsterHuCatalog.ts)
  'monster-original': { must: ['monster'], any: ['original', 'classic', 'green', 'energy'], ban: ['zero', 'sugar free', 'sugarfree', 'sans sucre', 'cukormentes', 'ultra', 'nitro', 'lewis', 'lh44', 'lando', 'mango', 'punch', 'juiced', 'rehab', 'peach', 'berry', 'white', 'paradise', 'rosa', 'gold', 'fiesta', 'strawberry', 'ruby', 'bad apple', 'monarch', 'khaotic', 'aussie', 'doctor', 'vr46', 'import', 'assault', 'mega', 'reserve', 'java', 'espresso'] },
  'monster-zero-sugar': { must: ['monster'], any: ['zero sugar', 'absolutely zero', 'sans sucre', 'sugar free', 'cukormentes'], ban: ['ultra', 'lewis', 'lando', 'vr46', 'doctor', 'peach', 'white', 'rosa', 'paradise', 'gold', 'fiesta', 'strawberry', 'ruby', 'nitro', 'full throttle'] },
  'monster-nitro-super-dry': { must: ['nitro'], any: ['super dry', 'nitro'], ban: ['cosmic', 'peach'] },
  'monster-the-doctor': { must: ['monster'], any: ['doctor', 'vr46', 'rossi'], ban: ['zero', 'sugar free'] },
  'monster-vr46-zero': { must: ['vr46'], any: ['zero'], ban: [] },
  'monster-full-throttle-zero': { must: ['monster'], any: ['lewis', 'hamilton', 'full throttle', 'lh44'], ban: [] },
  'monster-lando-norris-zero': { must: ['monster'], any: ['lando', 'norris', 'ln4'], ban: [] },
  'monster-ultra-white': { must: ['ultra'], any: ['white', 'zero ultra', 'energy ultra', 'monster ultra'], ban: ['paradise', 'rosa', 'fiesta', 'gold', 'peachy', 'strawberry', 'ruby', 'violet', 'blue', 'red', 'black', 'sunrise', 'watermelon', 'fantasy', 'citron', 'vice', 'mega', 'guava'] },
  'monster-ultra-paradise': { must: ['ultra'], any: ['paradise'], ban: [] },
  'monster-ultra-rosa': { must: ['ultra'], any: ['rosa'], ban: [] },
  'monster-ultra-fiesta-mango': { must: ['ultra'], any: ['fiesta'], ban: [] },
  'monster-ultra-gold': { must: ['ultra'], any: ['gold', 'pineapple', 'ananas'], ban: [] },
  'monster-ultra-peachy-keen': { must: ['ultra'], any: ['peachy', 'peach'], ban: [] },
  'monster-ultra-strawberry-dreams': { must: ['ultra'], any: ['strawberry'], ban: [] },
  'monster-ultra-fantasy-ruby-red': { must: ['ultra'], any: ['ruby', 'fantasy'], ban: [] },
  'monster-mango-loco': { must: ['mango loco'], any: ['mango loco'], ban: ['ultra', 'fiesta', 'mega'] },
  'monster-pipeline-punch': { must: ['pipeline'], any: ['pipeline'], ban: [] },
  'monster-pacific-punch': { must: ['pacific'], any: ['pacific'], ban: [] },
  'monster-monarch': { must: ['monster'], any: ['monarch', 'papillon', 'mariposa'], ban: [] },
  'monster-khaotic': { must: ['khaotic'], any: ['khaotic'], ban: [] },
  'monster-aussie-lemonade': { must: ['aussie'], any: ['aussie'], ban: [] },
  'monster-bad-apple': { must: ['bad apple'], any: ['bad apple'], ban: [] },
  'monster-rio-punch': { must: ['rio'], any: ['rio punch', 'rio'], ban: [] },
  'monster-viking-berry': { must: ['viking'], any: ['viking'], ban: [] },
  'monster-rehab-peach': { must: ['rehab'], any: ['peach'], ban: ['lemon', 'green'] },
  'monster-rehab-tea-lemonade': { must: ['rehab'], any: ['lemon', 'lemonade', 'tea'], ban: ['peach', 'green', 'berry'] },

  // HELL (27 cans)
  'hell-classic': { must: ['hell'], any: ['classic', 'clasic', 'energy drink'], ban: ['zero', 'sugarfree', 'sugar free', 'strong', 'apple', 'grape', 'cherry', 'watermelon', 'focus', 'new gen', 'coffee', 'latte', 'cappuccino', 'peach', 'berry', 'lemon', 'grapefruit', 'caffeine free', '500', 'maximus', 'ice', 'guava', 'lychee', 'yuzu', 'sparkler', 'pear', 'bubbles', 'lasso', 'jungle', 'tropical', 'moon', 'tutan', 'multivitamin', 'banana', 'candy', 'lime', 'goji', 'arcade', 'strawberry', 'pomegranate', 'melon', 'nova', 'ai'] },
  'hell-black-cherry': { must: ['hell'], any: ['black cherry', 'cherry'], ban: ['new gen', 'zero', '500', 'yuzu', 'nova'] },
  'hell-lemon-pink-grapefruit': { must: ['hell'], any: ['grapefruit', 'geapefruit'], ban: ['zero', '500'] },
  'hell-caffeine-free': { must: ['hell'], any: ['caffeine free', 'koffeinmentes'], ban: [] },
  'hell-strong-apple': { must: ['hell'], any: ['apple', 'alma'], ban: ['zero', 'new gen', 'green apple', 'pie', '500'] },
  'hell-strong-red-grape': { must: ['hell'], any: ['red grape', 'szolo', 'grape'], ban: ['grapefruit', 'zero', '500'] },
  'hell-strong-watermelon': { must: ['hell'], any: ['watermelon', 'gorogdinnye', 'dinnye'], ban: ['zero', '500'] },
  'hell-focus': { must: ['hell'], any: ['focus'], ban: [] },
  'hell-zero-classic': { must: ['hell'], any: ['zero', 'sugarfree', 'sugar free', 'cukormentes'], ban: ['apple', 'berry', 'peach', 'pomegranate', 'strawberry', 'tropical', 'moon', 'tutan', '500', 'coffee'] },
  'hell-zero-green-apple': { must: ['hell'], any: ['green apple'], ban: ['new gen', 'strong', '500'] },
  'hell-zero-berry': { must: ['hell'], any: ['berry'], ban: ['moon', '500', 'goji', 'strawberry'] },
  'hell-zero-white-peach': { must: ['hell'], any: ['white peach'], ban: ['lemon', '500'] },
  'hell-new-gen-classic-250-ml': { must: ['new gen'], any: ['classic'], ban: ['apple', 'guava', 'cherry'] },
  'hell-new-gen-green-apple-250-ml': { must: ['new gen'], any: ['green apple', 'apple'], ban: [] },
  'hell-new-gen-pink-guava-250-ml': { must: ['new gen'], any: ['pink guava', 'guava'], ban: [] },
  'hell-new-gen-black-cherry-250-ml': { must: ['new gen'], any: ['black cherry', 'cherry'], ban: [] },
  'hell-lychee-dragonfruit-flavour': { must: ['hell'], any: ['lychee', 'dragonfruit'], ban: [] },
  'hell-yuzu-cherry-flavour': { must: ['hell'], any: ['yuzu'], ban: [] },
  'hell-pink-sparkler': { must: ['hell'], any: ['pink sparkler', 'sparkler'], ban: [] },
  'hell-classicus-maximus-500-ml': { must: ['hell'], any: ['classic', 'maximus'], ban: ['zero', 'cherry', 'apple', 'grape', 'coffee'] },
  'hell-jungle-treasure-500-ml': { must: ['hell'], any: ['jungle treasure'], ban: [] },
  'hell-big-bubbles-500-ml': { must: ['hell'], any: ['big bubbles'], ban: [] },
  'hell-golden-lasso-500-ml': { must: ['hell'], any: ['golden lasso'], ban: [] },
  'hell-pirate-pear-500-ml': { must: ['hell'], any: ['pirate pear'], ban: [] },
  'hell-zero-tropical-ride-500-ml': { must: ['hell'], any: ['tropical ride'], ban: [] },
  'hell-zero-berry-moon-500-ml': { must: ['hell'], any: ['berry moon', 'moon berry'], ban: [] },
  'hell-zero-tutan-lemon-500-ml': { must: ['hell'], any: ['tutan lemon'], ban: [] },

  // RED BULL (7 cans)
  'redbull-original': { must: ['red bull'], any: ['energy drink', 'classic', 'original', 'red bull'], ban: ['sugarfree', 'sugar free', 'sans sucre', 'zuckerfrei', 'cukormentes', 'zero', 'edition', 'blue edition', 'red edition', 'white edition', 'green edition', 'yellow edition', 'apricot', 'juneberry', 'coconut', 'kokos', 'watermelon', 'winter', 'summer', 'spring', 'peach', 'curuba', 'elderflower', 'organics', 'cola', 'sea blue', 'kaktus', 'himbeere', 'mure'] },
  'redbull-sugarfree': { must: ['red bull'], any: ['sugarfree', 'sugar free', 'sans sucre', 'zuckerfrei', 'cukormentes'], ban: ['zero', 'edition', 'winter', 'summer', 'spring', 'apricot', 'juneberry', 'white edition', 'blue edition', 'red edition'] },
  'redbull-zero': { must: ['red bull'], any: ['zero'], ban: ['sugarfree', 'edition', 'winter', 'summer', 'spring'] },
  'redbull-blue-edition': { must: ['red bull'], any: ['blue edition', 'juneberry', 'myrtille', 'heidelbeere', 'fanyarka', 'sea blue'], ban: ['zero', 'sugarfree', 'sugar free'] },
  'redbull-apricot-edition': { must: ['red bull'], any: ['apricot', 'abricot', 'marille', 'barack'], ban: ['sugarfree', 'sugar free', 'zero'] },
  'redbull-white-edition': { must: ['red bull'], any: ['white edition', 'kokos', 'coconut', 'coco'], ban: ['sugarfree', 'sugar free', 'zero'] },
  'redbull-winter-edition': { must: ['red bull'], any: ['winter'], ban: ['sugarfree', 'sugar free', 'zero'] }
};

function matchesDrink(drink, product) {
  const full = norm(`${product.brands || ''} ${product.product_name || ''} ${product.generic_name || ''}`);
  if (!full) return false;
  if (isMultipackOrWrongVolume(product, drink.volumeMl)) return false;

  if (drink.brand === 'monster' && !full.includes('monster')) return false;
  if (drink.brand === 'hell' && !full.includes('hell')) return false;
  if (drink.brand === 'redbull' && !full.includes('red bull') && !full.includes('redbull')) return false;
  if (drink.brand === 'hell' && (full.includes('coffee') || full.includes('latte') || full.includes('cappuccino') || full.includes('hell hound') || full.includes('flying power'))) return false;

  const rule = FLAVOR_RULES[drink.id];
  if (!rule) return false;

  for (const b of rule.ban) {
    if (full.includes(norm(b))) return false;
  }
  for (const req of rule.must) {
    if (!full.includes(norm(req))) return false;
  }
  if (rule.any.length > 0 && !rule.any.map(norm).filter(Boolean).some((a) => full.includes(a))) return false;

  if (drink.id.startsWith('hell-zero-') && !/zero|sugarfree|sugar free|cukormentes/.test(full)) {
    return false;
  }

  return true;
}

async function fetchJson(url, retries = 2) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'VoltVaultBarcodeAuditor/1.0 (https://voltvault.app)' },
        signal: AbortSignal.timeout(15000)
      });
      if (res.status === 429) {
        await sleep(1200 * (attempt + 1));
        continue;
      }
      if (!res.ok) return null;
      return await res.json();
    } catch {
      await sleep(500);
    }
  }
  return null;
}

async function batchVerifyCodes(codes) {
  const map = new Map();
  const CHUNK = 40;
  for (let i = 0; i < codes.length; i += CHUNK) {
    const slice = codes.slice(i, i + CHUNK);
    const url = `https://world.openfoodfacts.org/api/v2/search?code=${slice.join(',')}&page_size=100&fields=code,product_name,generic_name,brands,quantity,countries_tags`;
    const data = await fetchJson(url);
    for (const p of data?.products || []) {
      if (p.code) map.set(p.code, p);
    }
    await sleep(350);
  }
  return map;
}

async function searchOffBrand(brandTerm, country) {
  const params = new URLSearchParams({
    brands_tags: brandTerm,
    page_size: '100',
    fields: 'code,product_name,generic_name,brands,quantity,countries_tags'
  });
  if (country) params.set('countries_tags_en', country);
  const url = `https://world.openfoodfacts.org/api/v2/search?${params.toString()}`;
  const data = await fetchJson(url);
  await sleep(350);
  return data?.products || [];
}

function applyBarcodesToFile(filePath, finalJson) {
  let src = fs.readFileSync(filePath, 'utf8');
  src = src.replace(
    /(\{\s*id:\s*'([^']+)'[\s\S]*?barcodes:\s*)\[[^\]]*\]/g,
    (match, prefix, id) => {
      const list = finalJson[id];
      if (!Array.isArray(list)) return match;
      const formatted = list.map((c) => `'${c}'`).join(', ');
      return `${prefix}[${formatted}]`;
    }
  );
  fs.writeFileSync(filePath, src, 'utf8');
}

async function main() {
  const allDrinks = CATALOG_FILES.flatMap((c) => parseCatalogFile(c.file));
  console.log(`Loaded ${allDrinks.length} drinks across Monster, HELL, and Red Bull.\n`);

  const verifiedMap = new Map(allDrinks.map((d) => [d.id, new Set()]));
  const removedMismatches = [];
  const reassigned = [];
  const newlyAdded = [];

  // STEP 1: Batch-verify every existing barcode via Open Food Facts API v2
  const existingCodes = [...new Set(allDrinks.flatMap((d) => d.barcodes))];
  console.log(`Step 1: Batch-verifying ${existingCodes.length} existing barcodes via Open Food Facts API v2...`);
  const productCache = await batchVerifyCodes(existingCodes);
  console.log(`API returned product records for ${productCache.size} of ${existingCodes.length} existing barcodes.`);

  for (const d of allDrinks) {
    for (const code of d.barcodes) {
      const prod = productCache.get(code);
      if (!isValidEuSingleCanCode(d.brand, code)) {
        removedMismatches.push({ drink: d.id, code, reason: 'Invalid non-HU/EU or US UPC format', apiName: prod?.product_name || 'N/A' });
        continue;
      }
      if (!prod) {
        removedMismatches.push({ drink: d.id, code, reason: 'Not found in Open Food Facts (removed unverified)', apiName: 'NOT FOUND' });
        continue;
      }
      if (matchesDrink(d, prod)) {
        verifiedMap.get(d.id).add(code);
      } else {
        const correctDrink = allDrinks.find((other) => other.id !== d.id && matchesDrink(other, prod));
        if (correctDrink && isValidEuSingleCanCode(correctDrink.brand, code)) {
          verifiedMap.get(correctDrink.id).add(code);
          reassigned.push({ from: d.id, to: correctDrink.id, code, apiName: `${prod.product_name || ''} (${prod.quantity || ''})` });
        } else {
          removedMismatches.push({
            drink: d.id,
            code,
            reason: 'Flavor/volume/multipack mismatch',
            apiName: `${prod.brands || ''} - ${prod.product_name || ''} (${prod.quantity || ''})`
          });
        }
      }
    }
  }

  // STEP 2: Discover verified HU & EU single-can barcodes from Open Food Facts
  console.log('Step 2: Querying Hungary & EU Open Food Facts for additional verified single-can barcodes...');
  const searches = [
    ['monster-energy', 'hungary'],
    ['monster', 'hungary'],
    ['monster-energy', 'austria'],
    ['monster-energy', 'germany'],
    ['hell', 'hungary'],
    ['hell-energy', 'hungary'],
    ['hell', 'austria'],
    ['red-bull', 'hungary'],
    ['red-bull', 'austria'],
    ['red-bull', 'germany']
  ];

  const discoveredProducts = new Map();
  for (const [brandTag, country] of searches) {
    const prods = await searchOffBrand(brandTag, country);
    for (const p of prods) {
      if (p.code && !discoveredProducts.has(p.code)) {
        discoveredProducts.set(p.code, p);
      }
    }
  }

  // Also check hu.openfoodfacts.org text search for Hungary-specific REpont & regional entries
  for (const term of ['monster energy', 'hell energy', 'red bull']) {
    const data = await fetchJson(
      `https://hu.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(term)}&search_simple=1&action=process&json=1&page_size=100&fields=code,product_name,generic_name,brands,quantity,countries_tags`
    );
    for (const p of data?.products || []) {
      if (p.code && !discoveredProducts.has(p.code)) {
        discoveredProducts.set(p.code, p);
      }
    }
    await sleep(350);
  }

  console.log(`Fetched ${discoveredProducts.size} candidate HU/EU Open Food Facts products.\n`);

  // Enforce strict global uniqueness
  const globalUsed = new Map();
  for (const d of allDrinks) {
    for (const c of verifiedMap.get(d.id)) {
      if (!globalUsed.has(c)) globalUsed.set(c, d.id);
      else verifiedMap.get(d.id).delete(c);
    }
  }

  for (const [code, prod] of discoveredProducts.entries()) {
    if (globalUsed.has(code)) continue;
    const matched = allDrinks.find((d) => isValidEuSingleCanCode(d.brand, code) && matchesDrink(d, prod));
    if (matched) {
      globalUsed.set(code, matched.id);
      verifiedMap.get(matched.id).add(code);
      newlyAdded.push({ drink: matched.id, code, apiName: `${prod.product_name || ''} (${prod.quantity || ''})` });
    }
  }

  const finalJson = {};
  const zeroBarcodes = [];
  for (const d of allDrinks) {
    const list = [...verifiedMap.get(d.id)].sort();
    finalJson[d.id] = list;
    if (list.length === 0) zeroBarcodes.push(`${d.brand.toUpperCase()} · ${d.name} (${d.id})`);
  }

  fs.writeFileSync(
    path.join(ROOT, 'scripts/verified-barcodes.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), barcodesByDrink: finalJson, reassigned, removedMismatches, newlyAdded, zeroBarcodes }, null, 2)
  );

  if (APPLY) {
    for (const c of CATALOG_FILES) {
      applyBarcodesToFile(c.file, finalJson);
    }
    console.log('Applied verified barcodes directly to monsterHuCatalog.ts, hellCatalog.ts, and redbullCatalog.ts!\n');
  }

  console.log('================ BARCODE AUDIT REPORT ================');
  console.log(`\n(A) REASSIGNED MISMATCHES (${reassigned.length}):`);
  reassigned.forEach((r) => console.log(`  - ${r.code}: ${r.from} -> ${r.to}  [OFF: ${r.apiName}]`));

  console.log(`\n(A2) REMOVED UNVERIFIED / MISMATCHED CODES (${removedMismatches.length}):`);
  removedMismatches.forEach((r) => console.log(`  - ${r.drink}: ${r.code} (${r.reason}) [OFF: ${r.apiName}]`));

  console.log(`\n(B) NEWLY VERIFIED HU/EU BARCODES ADDED (${newlyAdded.length}):`);
  newlyAdded.slice(0, 80).forEach((n) => console.log(`  + ${n.drink}: ${n.code}  [OFF: ${n.apiName}]`));
  if (newlyAdded.length > 80) console.log(`  ... and ${newlyAdded.length - 80} more`);

  console.log(`\n(C) DRINKS WITH 0 VERIFIED BARCODES ONLINE (${zeroBarcodes.length}):`);
  zeroBarcodes.forEach((z) => console.log(`  ! ${z}`));

  const seen = new Set();
  let dupes = 0;
  for (const [id, codes] of Object.entries(finalJson)) {
    for (const c of codes) {
      if (seen.has(c)) dupes++;
      seen.add(c);
    }
  }
  console.log(`\nTotal verified unique HU/EU barcodes across ${allDrinks.length} drinks: ${seen.size} (duplicates: ${dupes})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

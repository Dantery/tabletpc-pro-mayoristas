import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const IVA_RATE = 0.15;

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function detectBrand(name) {
  const s = name.toLowerCase();
  if (/\b(iphone|ipad|apple)\b/.test(s)) return 'Apple';
  if (/\b(samsung|galaxy|z\s*flip|z\s*fold|j2|j5|a0[1-6]|a1[0-6]|a2[0-6]|a3[0-6]|a5[0-6]|a7[0-3]|s[6-9]|s10|s2[0-5])\b/.test(s)) return 'Samsung';
  if (/\b(xiaomi|redmi|poco)\b/.test(s)) return 'Xiaomi / Redmi / Poco';
  if (/\b(honor)\b/.test(s)) return 'Honor';
  if (/\b(huawei|p\s*smart|mate\s*\d|y9|p20|p30|p40)\b/.test(s)) return 'Huawei';
  if (/\b(motorola|moto\s*[eg]|edge\s*\d)\b/.test(s)) return 'Motorola';
  if (/\b(infinix|hot\s*\d|smart\s*\d|note\s*\d+i?)\b/.test(s)) return 'Infinix';
  if (/\b(tecno|spark|camon|pova)\b/.test(s)) return 'Tecno';
  if (/\b(pixel|google)\b/.test(s)) return 'Google Pixel';
  if (/\b(realme|oppo)\b/.test(s)) return 'Realme / Oppo';
  if (/\b(nokia)\b/.test(s)) return 'Nokia';
  return 'Otras / Universal';
}

function detectTechnology(name) {
  const s = name.toLowerCase();
  const tags = [];
  if (/\boled\b/.test(s)) tags.push('OLED');
  if (/\bincell\b/.test(s)) tags.push('INCELL');
  if (/\btft\b/.test(s)) tags.push('TFT');
  if (/\boriginal\b/.test(s)) tags.push('Original');
  if (/\boem\b/.test(s)) tags.push('OEM');
  if (/\bdeji\b/.test(s)) tags.push('DEJI');
  if (/\btlida\b/.test(s)) tags.push('TLIDA');
  if (/\bdiagnostic|dignsotic|genuina\b/.test(s)) tags.push('Diagnostic / Genuina');
  if (/\bjcid\b/.test(s)) tags.push('JCID');
  return tags.length > 0 ? tags.join(' · ') : 'Estándar';
}

function extractModelHint(name, brand) {
  return name
    .replace(/\b(bater[ií]a|display|pantalla|flex|m[oó]dulo|original|incell|oled|tft|deji|tlida|oem|ck|diagnostic|dignsotic|genuina|sin\s*flex)\b/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function buildMasterCatalog() {
  const rawPath = path.join(__dirname, 'catalog.json');
  const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
  const nowIso = new Date().toISOString().slice(0, 10);

  const skuMap = new Map();
  const duplicateSkus = [];
  const multilineNames = [];
  const zeroOrMissingPrice = [];

  const unified = raw.map((item, idx) => {
    const cleanName = String(item.name || '').replace(/\r?\n/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (String(item.name || '').includes('\n')) {
      multilineNames.push({ sku: item.sku, raw: item.name });
    }
    const sku = String(item.sku || `NO-SKU-${idx + 1}`).trim();
    const priceWithIva = round2(item.price || 0);
    if (!priceWithIva || priceWithIva <= 0) {
      zeroOrMissingPrice.push({ sku, name: cleanName, price: item.price });
    }
    const priceWithoutIva = round2(priceWithIva / (1 + IVA_RATE));
    const brand = detectBrand(cleanName);
    const technology = detectTechnology(cleanName);
    const model = extractModelHint(cleanName, brand);

    if (skuMap.has(sku)) {
      const prev = skuMap.get(sku);
      duplicateSkus.push({
        sku,
        first: { name: prev.name, price_with_iva: prev.price_with_iva, page: prev.source_page },
        duplicate: { name: cleanName, price_with_iva: priceWithIva, page: item.page || null },
        price_diff: round2(priceWithIva - prev.price_with_iva)
      });
    } else {
      skuMap.set(sku, { name: cleanName, price_with_iva: priceWithIva, source_page: item.page || null });
    }

    return {
      id: `wh-${idx + 1}-${sku}`,
      sku,
      name: cleanName,
      category: item.category || 'Otros repuestos',
      brand,
      model,
      technology,
      price_with_iva: priceWithIva,
      price_without_iva: priceWithoutIva,
      image: item.image || null,
      stock: item.stock ?? null,
      product_url: `https://www.tabletpc.ec/buscar/?buscar=${encodeURIComponent(sku)}&busqueda_inteligente=1`,
      source: 'Catálogo PDF histórico',
      source_page: item.page || null,
      updated_at: nowIso
    };
  });

  const byCategory = {};
  const byBrand = {};
  for (const p of unified) {
    byCategory[p.category] = (byCategory[p.category] || 0) + 1;
    byBrand[p.brand] = (byBrand[p.brand] || 0) + 1;
  }

  const qualityReport = {
    generated_at: new Date().toISOString(),
    total_records: unified.length,
    unique_skus: skuMap.size,
    duplicate_skus_count: duplicateSkus.length,
    duplicate_skus: duplicateSkus,
    multiline_names_cleaned: multilineNames.length,
    zero_or_missing_price_count: zeroOrMissingPrice.length,
    records_without_image: unified.filter(p => !p.image).length,
    records_without_live_stock: unified.filter(p => p.stock === null).length,
    by_category: byCategory,
    by_brand: byBrand
  };

  fs.writeFileSync(path.join(__dirname, 'master-catalog.json'), JSON.stringify(unified, null, 2), 'utf8');
  fs.writeFileSync(path.join(__dirname, 'data-quality-report.json'), JSON.stringify(qualityReport, null, 2), 'utf8');
  fs.writeFileSync(
    path.join(__dirname, 'catalog.js'),
    `window.MASTER_CATALOG = ${JSON.stringify(unified)};\nwindow.CATALOG_QUALITY_REPORT = ${JSON.stringify(qualityReport)};\n`,
    'utf8'
  );

  return { unified, qualityReport };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const { unified, qualityReport } = buildMasterCatalog();
  console.log(`Built master catalog: ${unified.length} products, ${qualityReport.duplicate_skus_count} duplicate SKUs flagged.`);
}

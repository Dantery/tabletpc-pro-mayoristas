(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TabletPCSearchEngine = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VARIANT_TOKENS = new Set(['pro', 'max', 'plus', 'ultra', 'lite', '4g', '5g', 'mini', 'fe', 'se']);

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9.+#]+/g, ' ')
      .trim();
  }

  function tokenize(str) {
    const norm = normalizeText(str);
    return norm ? norm.split(/\s+/).filter(Boolean) : [];
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const al = a.length;
    const bl = b.length;
    if (al === 0) return bl;
    if (bl === 0) return al;
    if (Math.abs(al - bl) > 2) return 3;

    const prev = new Array(bl + 1);
    const curr = new Array(bl + 1);
    for (let j = 0; j <= bl; j++) prev[j] = j;
    for (let i = 1; i <= al; i++) {
      curr[0] = i;
      for (let j = 1; j <= bl; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= bl; j++) prev[j] = curr[j];
    }
    return prev[bl];
  }

  function createSearchIndex(products) {
    const tokenIndex = new Map();
    const docs = products.map((p, idx) => {
      const skuNorm = normalizeText(p.sku);
      const nameNorm = normalizeText(p.name);
      const modelNorm = normalizeText(p.model || p.name);
      const brandNorm = normalizeText(p.brand || '');
      const techNorm = normalizeText(p.technology || '');
      const catNorm = normalizeText(p.category || '');
      const fullText = `${skuNorm} ${nameNorm} ${brandNorm} ${techNorm} ${catNorm}`;
      const tokens = Array.from(new Set(tokenize(fullText)));
      const variantSet = new Set(tokens.filter(t => VARIANT_TOKENS.has(t)));

      for (const tok of tokens) {
        if (!tokenIndex.has(tok)) tokenIndex.set(tok, []);
        tokenIndex.get(tok).push(idx);
      }

      return {
        product: p,
        skuNorm,
        nameNorm,
        modelNorm,
        fullText,
        tokens,
        tokenSet: new Set(tokens),
        variantSet
      };
    });

    const allIndexedTokens = Array.from(tokenIndex.keys());

    function search(query, filters = {}) {
      const qNorm = normalizeText(query);
      const qTokens = tokenize(query);
      const qVariants = new Set(qTokens.filter(t => VARIANT_TOKENS.has(t)));

      const matchesFilters = (p) => {
        if (filters.category && p.category !== filters.category) return false;
        if (filters.brand && p.brand !== filters.brand) return false;
        if (filters.technology && !String(p.technology || '').toLowerCase().includes(filters.technology.toLowerCase())) return false;
        return true;
      };

      if (!qNorm) {
        return docs
          .filter(d => matchesFilters(d.product))
          .map(d => ({ product: d.product, score: 0, matchType: 'all', isApproximate: false }));
      }

      const candidateIndices = new Set();
      let usedFuzzy = false;

      for (const qt of qTokens) {
        if (tokenIndex.has(qt)) {
          for (const idx of tokenIndex.get(qt)) candidateIndices.add(idx);
        }
        // Prefix matches on indexed tokens
        for (const tok of allIndexedTokens) {
          if (tok.startsWith(qt) || (qt.length >= 3 && tok.includes(qt))) {
            for (const idx of tokenIndex.get(tok)) candidateIndices.add(idx);
          }
        }
      }

      // Fuzzy fallback if few candidates
      if (candidateIndices.size < 15) {
        for (const qt of qTokens) {
          if (qt.length < 3) continue;
          const maxDist = qt.length >= 6 ? 2 : 1;
          for (const tok of allIndexedTokens) {
            if (Math.abs(tok.length - qt.length) <= maxDist && levenshtein(qt, tok) <= maxDist) {
              usedFuzzy = true;
              for (const idx of tokenIndex.get(tok)) candidateIndices.add(idx);
            }
          }
        }
      }

      const results = [];
      for (const idx of candidateIndices) {
        const doc = docs[idx];
        if (!matchesFilters(doc.product)) continue;

        let score = 0;
        let matchType = 'partial';
        let isApproximate = false;

        if (doc.skuNorm === qNorm) {
          score = 10000;
          matchType = 'exact_sku';
        } else if (doc.modelNorm === qNorm) {
          score = 8000;
          matchType = 'exact_model';
        } else if (doc.nameNorm === qNorm) {
          score = 6000;
          matchType = 'exact_name';
        } else {
          let exactTokensHit = 0;
          let partialTokensHit = 0;
          let fuzzyTokensHit = 0;

          for (const qt of qTokens) {
            if (doc.tokenSet.has(qt)) {
              exactTokensHit++;
            } else if (doc.fullText.includes(qt)) {
              partialTokensHit++;
            } else if (qt.length >= 3) {
              const maxDist = qt.length >= 6 ? 2 : 1;
              const hasApprox = doc.tokens.some(dt => Math.abs(dt.length - qt.length) <= maxDist && levenshtein(qt, dt) <= maxDist);
              if (hasApprox) fuzzyTokensHit++;
            }
          }

          const totalMatched = exactTokensHit + partialTokensHit + fuzzyTokensHit;
          if (totalMatched === 0) continue;

          if (doc.skuNorm.includes(qNorm)) score += 1500;
          if (doc.nameNorm.includes(qNorm)) score += 1200;

          score += exactTokensHit * 400 + partialTokensHit * 200 + fuzzyTokensHit * 80;
          if (exactTokensHit + partialTokensHit === qTokens.length) {
            score += 1000;
            matchType = 'partial';
          } else if (fuzzyTokensHit > 0 || usedFuzzy) {
            matchType = 'approximate';
            isApproximate = true;
          }

          // Strict variant differentiation (e.g. iPhone 13 vs 13 Pro vs 13 Pro Max; 4G vs 5G)
          for (const qv of qVariants) {
            if (doc.variantSet.has(qv)) score += 350;
            else score -= 500;
          }
          for (const dv of doc.variantSet) {
            if (!qVariants.has(dv)) {
              score -= 220;
            }
          }
        }

        if (score > 0) {
          results.push({ product: doc.product, score, matchType, isApproximate });
        }
      }

      results.sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name));
      return results;
    }

    function autocomplete(prefix, limit = 8) {
      const q = normalizeText(prefix);
      if (!q || q.length < 2) return [];
      return search(q).slice(0, limit).map(r => r.product);
    }

    return { search, autocomplete, size: docs.length };
  }

  return { normalizeText, tokenize, levenshtein, createSearchIndex };
}));

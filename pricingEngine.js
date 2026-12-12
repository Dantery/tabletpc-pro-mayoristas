(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TabletPCPricingEngine = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_IVA_RATE = 0.15;
  const MAX_ORDINARY_DISCOUNT_PCT = 9;
  const DISTRIBUTOR_THRESHOLD_USD = 8000;

  const DEFAULT_TIERS = [
    { name: 'Basic', minWithoutIva: 0, discountPct: 0 },
    { name: 'Bronze', minWithoutIva: 250, discountPct: 2 },
    { name: 'Silver', minWithoutIva: 500, discountPct: 3 },
    { name: 'Gold', minWithoutIva: 1000, discountPct: 5 },
    { name: 'Platinum', minWithoutIva: 2000, discountPct: 7 },
    { name: 'Diamond', minWithoutIva: 4000, discountPct: 9 }
  ];

  function toCents(amount) {
    return Math.round((Number(amount || 0) + Number.EPSILON) * 100);
  }

  function fromCents(cents) {
    return Math.round(cents) / 100;
  }

  function round2(amount) {
    return fromCents(toCents(amount));
  }

  function calculatePriceWithoutIva(priceWithIva, ivaRate = DEFAULT_IVA_RATE) {
    return round2(Number(priceWithIva || 0) / (1 + Number(ivaRate)));
  }

  function resolveTier(regularSubtotalWithoutIva, tiers = DEFAULT_TIERS) {
    const sourceTiers = Array.isArray(tiers) && tiers.length > 0 ? tiers : DEFAULT_TIERS;
    const sorted = [...sourceTiers].sort((a, b) => a.minWithoutIva - b.minWithoutIva);
    let current = sorted[0];
    for (const t of sorted) {
      if (regularSubtotalWithoutIva + 1e-8 >= t.minWithoutIva) {
        current = t;
      }
    }
    const safePct = Math.min(MAX_ORDINARY_DISCOUNT_PCT, Math.max(0, Number(current.discountPct || 0)));
    const nextTier = sorted.find(t => t.minWithoutIva > regularSubtotalWithoutIva + 1e-8) || null;
    return {
      current: { ...current, discountPct: safePct },
      nextTier,
      amountToNextTier: nextTier ? round2(nextTier.minWithoutIva - regularSubtotalWithoutIva) : 0
    };
  }

  /**
   * Computes full commercial totals using cent-accurate arithmetic.
   * Each item: { price_with_iva, quantity } (or { price_without_iva, quantity }).
   */
  function calculateCartTotals(items, ivaRate = DEFAULT_IVA_RATE, tiers = DEFAULT_TIERS) {
    let regularCentsWithIva = 0;
    let totalUnits = 0;
    const lineItems = [];

    for (const item of items) {
      const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
      const unitWithIvaCents = toCents(item.price_with_iva);
      const unitWithoutIva = item.price_without_iva !== undefined
        ? round2(item.price_without_iva)
        : calculatePriceWithoutIva(fromCents(unitWithIvaCents), ivaRate);

      regularCentsWithIva += unitWithIvaCents * qty;
      totalUnits += qty;
      lineItems.push({
        ...item,
        quantity: qty,
        unit_price_with_iva: fromCents(unitWithIvaCents),
        unit_price_without_iva: unitWithoutIva
      });
    }

    const regularTotalWithIva = fromCents(regularCentsWithIva);
    const regularSubtotalWithoutIva = items.length === 1 && items[0].exact_subtotal_without_iva !== undefined
      ? round2(items[0].exact_subtotal_without_iva)
      : round2(regularTotalWithIva / (1 + Number(ivaRate)));

    const { current: tier, nextTier, amountToNextTier } = resolveTier(regularSubtotalWithoutIva, tiers);
    const discountPct = tier.discountPct;

    const discountedSubtotalCents = Math.round(toCents(regularSubtotalWithoutIva) * (1 - discountPct / 100));
    const discountedSubtotalWithoutIva = fromCents(discountedSubtotalCents);
    const discountAmountWithoutIva = round2(regularSubtotalWithoutIva - discountedSubtotalWithoutIva);

    const ivaCents = Math.round(discountedSubtotalCents * Number(ivaRate));
    const ivaAmount = fromCents(ivaCents);
    const finalTotalWithIva = fromCents(discountedSubtotalCents + ivaCents);

    const regularTotalAtRate = round2(regularSubtotalWithoutIva * (1 + Number(ivaRate)));
    const savingsWithIva = round2(Math.max(0, regularTotalAtRate - finalTotalWithIva));
    const isDistributorEligible = regularSubtotalWithoutIva + 1e-8 >= DISTRIBUTOR_THRESHOLD_USD;

    const enrichedLines = lineItems.map(li => {
      const discountedUnitWithoutIva = round2(li.unit_price_without_iva * (1 - discountPct / 100));
      const lineSubtotalWithoutIva = round2(discountedUnitWithoutIva * li.quantity);
      return {
        ...li,
        discount_pct: discountPct,
        discounted_unit_without_iva: discountedUnitWithoutIva,
        line_subtotal_without_iva: lineSubtotalWithoutIva
      };
    });

    return {
      iva_rate: Number(ivaRate),
      references_count: lineItems.length,
      total_units: totalUnits,
      regular_subtotal_without_iva: regularSubtotalWithoutIva,
      regular_total_with_iva: regularTotalAtRate,
      tier: tier.name,
      discount_pct: discountPct,
      discount_amount_without_iva: discountAmountWithoutIva,
      discounted_subtotal_without_iva: discountedSubtotalWithoutIva,
      iva_amount: ivaAmount,
      final_total_with_iva: finalTotalWithIva,
      savings_with_iva: savingsWithIva,
      next_tier: nextTier ? nextTier.name : null,
      next_tier_discount_pct: nextTier ? nextTier.discountPct : null,
      amount_to_next_tier: amountToNextTier,
      is_distributor_eligible: isDistributorEligible,
      items: enrichedLines
    };
  }

  return {
    DEFAULT_IVA_RATE,
    DEFAULT_TIERS,
    DISTRIBUTOR_THRESHOLD_USD,
    round2,
    calculatePriceWithoutIva,
    resolveTier,
    calculateCartTotals
  };
}));

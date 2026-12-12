import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Pricing = require('../pricingEngine.js');
const ProformaUI = require('../proformaComponents.js');

test('PRO-20261212-702 financial validation ($300 regular sin IVA, Bronze 2%)', () => {
  const calc = Pricing.calculateCartTotals([
    { price_with_iva: 345.00, exact_subtotal_without_iva: 300.00, quantity: 1 }
  ]);

  assert.equal(calc.regular_subtotal_without_iva, 300.00);
  assert.equal(calc.tier, 'Bronze');
  assert.equal(calc.discount_pct, 2);
  assert.equal(calc.discount_amount_without_iva, 6.00);
  assert.equal(calc.discounted_subtotal_without_iva, 294.00);
  assert.equal(calc.iva_amount, 44.10);
  assert.equal(calc.final_total_with_iva, 338.10);
  assert.equal(calc.savings_with_iva, 6.90);
  assert.equal(Math.round(calc.savings_with_iva * 12 * 100) / 100, 82.80);
  assert.equal(calc.next_tier, 'Silver');
  assert.equal(calc.amount_to_next_tier, 200.00);

  const extras = {
    cType: 'Mayorista',
    isRetailOrService: false,
    partsRegularWithIva: 345.00,
    laborWithIva: 0,
    totalGoodsAndLaborWithIva: 338.10,
    totalSavingsWithIva: 6.90,
    laborDiscountPct: 0,
    laborSavingsWithIva: 0
  };

  const heroHtml = ProformaUI.renderSavingsHero(calc, extras);
  assert.match(heroHtml, /\$6\.90 DE AHORRO/);
  assert.match(heroHtml, /\$345\.00/);
  assert.match(heroHtml, /\$338\.10/);
  assert.match(heroHtml, /\$82\.80/);

  const oppHtml = ProformaUI.renderNextBenefitOpportunity(calc);
  assert.match(oppHtml, /Silver/);
  assert.match(oppHtml, /\$200\.00/);
  assert.match(oppHtml, /EXPLORAR PRODUCTOS PARA MEJORAR MI BENEFICIO/);

  const progHtml = ProformaUI.renderMembershipProgress(calc, Pricing.DEFAULT_TIERS);
  assert.match(progHtml, /role="progressbar"/);
  assert.match(progHtml, /aria-valuenow="60"/);
});

test('QuoteValidity, CTA, Payment/Trust, PostProforma & Privacy-safe Analytics', () => {
  const issuedMs = Date.UTC(2026, 11, 12, 5, 0, 0); // 2026-12-12 00:00 America/Guayaquil
  const validity = ProformaUI.computeQuoteValidity(issuedMs, 48, issuedMs + 3600000);
  assert.equal(validity.validityHours, 48);
  assert.equal(validity.isExpired, false);
  assert.match(validity.remainingLabel, /47h 00m/);
  assert.equal(ProformaUI.getGuayaquilDateStamp(new Date(issuedMs)), '20261212');

  const valHtml = ProformaUI.renderQuoteValidity(validity, false);
  assert.match(valHtml, /Proforma Preliminar/);
  assert.match(valHtml, /Stock sujeto a confirmación/);

  const ctaHtml = ProformaUI.renderConfirmOrderCTA('096 337 5201');
  assert.match(ctaHtml, /TU PRÓXIMO PEDIDO, CON MÁS BENEFICIOS\./);
  assert.match(ctaHtml, /CONFIRMAR MI PEDIDO CON UN ASESOR/);
  assert.match(ctaHtml, /096 337 5201/);

  const trustHtml = ProformaUI.renderPaymentAndTrustCenter(true);
  assert.match(trustHtml, /2212782050/);
  assert.match(trustHtml, /12000273711/);
  assert.match(trustHtml, /Garantía Extendida 1 mes/);

  const brandsHtml = ProformaUI.renderBrandShowcase({ compact: true });
  assert.match(brandsHtml, /HUNLUV/);
  assert.match(brandsHtml, /DEJI/);
  assert.match(brandsHtml, /FORWARD/);
  assert.match(brandsHtml, /SUNSHINE/);
  assert.match(brandsHtml, /assets\/brands\/hunluv\.jpg/);
  assert.match(brandsHtml, /assets\/brands\/deji\.png/);
  assert.match(brandsHtml, /assets\/brands\/forward\.png/);
  assert.match(brandsHtml, /assets\/brands\/sunshine\.png/);

  const postHtml = ProformaUI.renderPostProformaSuccess({
    code: 'PRO-20261212-702',
    totalWithExtras: 338.10,
    savingsWithIva: 6.90,
    tierLabel: 'Bronze (2%)',
    validityLabel: validity.expiresLabel
  });
  assert.match(postHtml, /¡TU PROFORMA TABLETPC PRO ESTÁ LISTA!/);
  assert.match(postHtml, /PRO-20261212-702/);

  const ev = ProformaUI.trackAnalyticsEvent('quote_generated', {
    tier: 'Bronze',
    references_count: 3,
    total_with_iva: 338.10,
    phone: '0999999999' // must not be stored
  }, null);
  assert.equal(ev.event, 'quote_generated');
  assert.equal(ev.phone, undefined);
});

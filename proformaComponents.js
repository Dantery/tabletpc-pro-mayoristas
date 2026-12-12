(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TabletPCProformaUI = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const GUAYAQUIL_TZ = 'America/Guayaquil';

  const TIER_STYLES = {
    Basic: { badge: 'bg-slate-700 text-white', border: 'border-slate-300', accent: 'text-slate-700', bar: 'bg-slate-600', hex: '#475569' },
    Bronze: { badge: 'bg-amber-700 text-white', border: 'border-amber-300', accent: 'text-amber-800', bar: 'bg-amber-600', hex: '#B45309' },
    Silver: { badge: 'bg-slate-600 text-white', border: 'border-slate-300', accent: 'text-slate-700', bar: 'bg-slate-600', hex: '#475569' },
    Gold: { badge: 'bg-yellow-600 text-white', border: 'border-yellow-400', accent: 'text-yellow-800', bar: 'bg-yellow-500', hex: '#B8860B' },
    Platinum: { badge: 'bg-blue-600 text-white', border: 'border-blue-300', accent: 'text-blue-800', bar: 'bg-blue-600', hex: '#2563EB' },
    Diamond: { badge: 'bg-emerald-600 text-white', border: 'border-emerald-300', accent: 'text-emerald-800', bar: 'bg-emerald-600', hex: '#059669' },
    Distribuidor: { badge: 'bg-slate-900 text-amber-300 border border-amber-500', border: 'border-amber-400', accent: 'text-slate-900', bar: 'bg-amber-500', hex: '#0F172A' }
  };

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, m => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function money(n) {
    return `$${Number(n || 0).toFixed(2)}`;
  }

  function round2(n) {
    return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
  }

  function getGuayaquilDateStamp(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: GUAYAQUIL_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(date);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    return `${map.year}${map.month}${map.day}`;
  }

  function formatGuayaquilDateTime(date = new Date()) {
    return new Intl.DateTimeFormat('es-EC', {
      timeZone: GUAYAQUIL_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(date);
  }

  function computeQuoteValidity(issuedAtMs, validityHours = 48, nowMs = Date.now()) {
    const issued = new Date(issuedAtMs || nowMs);
    const expires = new Date(issued.getTime() + validityHours * 3600 * 1000);
    const remainingMs = Math.max(0, expires.getTime() - nowMs);
    const remainingHours = Math.floor(remainingMs / 3600000);
    const remainingMins = Math.floor((remainingMs % 3600000) / 60000);
    return {
      issuedAtIso: issued.toISOString(),
      expiresAtIso: expires.toISOString(),
      issuedLabel: formatGuayaquilDateTime(issued),
      expiresLabel: formatGuayaquilDateTime(expires),
      validityHours,
      isExpired: remainingMs <= 0,
      remainingLabel: remainingMs <= 0 ? 'Vencida' : `${remainingHours}h ${String(remainingMins).padStart(2, '0')}m restantes`
    };
  }

  /**
   * 4. SavingsHero: Displays economic benefit using only values from the existing pricing engine.
   */
  function renderSavingsHero(calc, extras) {
    const regularCombinedWithIva = round2(extras.partsRegularWithIva + extras.laborWithIva);
    const annualEstSavings = round2(extras.totalSavingsWithIva * 12);
    const style = TIER_STYLES[calc.tier] || TIER_STYLES.Basic;

    if (extras.isRetailOrService) {
      return `
        <section data-component="SavingsHero" class="tp-avoid-break rounded-xl border ${extras.laborSavingsWithIva > 0 ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'} p-4 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">TU BENEFICIO TABLETPC PRO</span>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${extras.laborDiscountPct > 0 ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-white'}">
              ${extras.laborDiscountPct > 0 ? `${esc(extras.cType)} · ${extras.laborDiscountPct}% OFF Mano de Obra` : `${esc(extras.cType)} · Tarifa Oficial`}
            </span>
          </div>
          ${extras.laborSavingsWithIva > 0 ? `
            <div class="text-xl font-black text-emerald-700 font-mono">${money(extras.laborSavingsWithIva)} DE AHORRO</div>
            <div class="text-xs text-slate-700">
              Valor regular: <span class="line-through font-mono text-slate-500">${money(regularCombinedWithIva)}</span> ·
              Tu precio final: <strong class="font-mono text-slate-900">${money(extras.totalGoodsAndLaborWithIva)}</strong>
            </div>
          ` : `
            <div class="text-sm font-bold text-slate-900">Respaldo técnico oficial en Av. 6 de Diciembre</div>
            <div class="text-[11px] text-slate-600">Repuestos verificados y mano de obra especializada con garantía escrita.</div>
          `}
        </section>
      `;
    }

    return `
      <section data-component="SavingsHero" class="tp-avoid-break rounded-xl border ${style.border} bg-gradient-to-br from-emerald-50/90 to-slate-50 p-4 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">TU BENEFICIO TABLETPC PRO</span>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${style.badge}">
            Beneficio ${esc(calc.tier)}: ${calc.discount_pct}%
          </span>
        </div>
        ${extras.totalSavingsWithIva > 0 ? `
          <div class="text-xl font-black text-emerald-700 font-mono">${money(extras.totalSavingsWithIva)} DE AHORRO</div>
          <div class="text-xs text-slate-700 space-y-0.5">
            <div>Precio regular (c/IVA): <span class="line-through font-mono text-slate-500">${money(regularCombinedWithIva)}</span></div>
            <div>Tu precio mayorista (c/IVA): <strong class="font-mono text-slate-900">${money(extras.totalGoodsAndLaborWithIva)}</strong></div>
            <div class="text-[11px] text-emerald-800 pt-0.5">Ahorro anual estimado (12 pedidos similares): <strong class="font-mono">${money(annualEstSavings)}</strong></div>
          </div>
        ` : `
          <div class="text-sm font-black text-slate-900">Tarifa Mayorista Base (${esc(calc.tier)} 0%)</div>
          <div class="text-[11px] text-slate-600">Al alcanzar <strong>$250.00</strong> s/IVA desbloqueas automáticamente el beneficio <strong>Bronze (2%)</strong> en esta cotización.</div>
        `}
      </section>
    `;
  }

  /**
   * 5. MembershipProgress: Accessible progress bar & clear distinction of quote-level benefit.
   */
  function renderMembershipProgress(calc, tiers) {
    const sorted = [...(tiers || [])].sort((a, b) => a.minWithoutIva - b.minWithoutIva);
    const nextTierObj = calc.next_tier ? sorted.find(t => t.name === calc.next_tier) : null;
    const targetMin = nextTierObj ? nextTierObj.minWithoutIva : (sorted[sorted.length - 1]?.minWithoutIva || 4000);
    const pct = calc.next_tier ? Math.min(100, Math.max(0, Math.round((calc.regular_subtotal_without_iva / targetMin) * 100))) : 100;
    const style = TIER_STYLES[calc.tier] || TIER_STYLES.Basic;

    return `
      <section data-component="MembershipProgress" class="tp-avoid-break rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span class="font-bold text-slate-900">Escala Comercial Aplicada: <span class="${style.accent}">${esc(calc.tier)} (${calc.discount_pct}%)</span></span>
          <span class="font-mono text-slate-600">${calc.next_tier ? `Siguiente: ${esc(calc.next_tier)} (${calc.next_tier_discount_pct}%)` : 'Nivel máximo automático (Diamond 9%)'}</span>
        </div>
        <div role="progressbar" aria-label="Progreso hacia el siguiente nivel mayorista" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" class="w-full rounded-full overflow-hidden border border-slate-200" style="height:10px;background-color:#E2E8F0;">
          <div class="h-full ${style.bar} transition-all duration-300" style="width:${pct}%;height:100%;background-color:${style.hex};"></div>
        </div>
        <div class="flex flex-wrap justify-between gap-2 text-[10px] text-slate-600">
          <span>Volumen regular s/IVA: <strong class="font-mono text-slate-800">${money(calc.regular_subtotal_without_iva)}</strong></span>
          <span>${calc.next_tier ? `Faltan <strong class="font-mono text-blue-700">${money(calc.amount_to_next_tier)}</strong> s/IVA para umbral ${money(targetMin)} (${pct}%)` : '100% completado · +$8,000 elegible para Distribuidor'}</span>
        </div>
        <div class="text-[9px] text-slate-400">Beneficio aplicado al volumen de esta cotización (no constituye membresía mensual permanente).</div>
      </section>
    `;
  }

  /**
   * 6. NextBenefitOpportunity: Transparent comparison between current order & next tier.
   */
  function renderNextBenefitOpportunity(calc) {
    if (!calc.next_tier) return '';
    const nextSubtotal = round2(calc.regular_subtotal_without_iva + calc.amount_to_next_tier);
    const nextDiscountPct = Number(calc.next_tier_discount_pct || 0);
    const nextDiscountNoIva = round2(nextSubtotal * (nextDiscountPct / 100));
    const nextNetNoIva = round2(nextSubtotal - nextDiscountNoIva);
    const nextIva = round2(nextNetNoIva * calc.iva_rate);
    const nextTotalWithIva = round2(nextNetNoIva + nextIva);
    const nextRegularWithIva = round2(nextSubtotal * (1 + calc.iva_rate));
    const nextSavingsWithIva = round2(nextRegularWithIva - nextTotalWithIva);

    return `
      <section data-component="NextBenefitOpportunity" class="tp-avoid-break rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5 text-[11px]">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-extrabold text-slate-900">Oportunidad de Subir a Nivel ${esc(calc.next_tier)} (${nextDiscountPct}% OFF)</div>
          <span class="px-2 py-0.5 rounded bg-blue-600 text-white font-mono text-[10px] font-bold">+${money(calc.amount_to_next_tier)} s/IVA</span>
        </div>
        <div class="grid grid-cols-2 gap-2 bg-white rounded-lg border border-blue-100 p-2.5 text-[10px]">
          <div>
            <div class="text-slate-500 font-semibold">Pedido Actual (${esc(calc.tier)} ${calc.discount_pct}%)</div>
            <div class="font-mono font-bold text-slate-800">Total c/IVA: ${money(calc.final_total_with_iva)}</div>
            <div class="font-mono text-emerald-700">Ahorro: ${money(calc.savings_with_iva)}</div>
          </div>
          <div class="border-l border-blue-100 pl-2">
            <div class="text-blue-700 font-semibold">Alcanzando ${esc(calc.next_tier)} (${nextDiscountPct}%)</div>
            <div class="font-mono font-bold text-slate-900">Total est. c/IVA: ${money(nextTotalWithIva)}</div>
            <div class="font-mono text-emerald-700 font-bold">Ahorro est.: ${money(nextSavingsWithIva)}</div>
          </div>
        </div>
        <button id="btnExploreNextTier" type="button" class="no-print w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] transition cursor-pointer">
          EXPLORAR PRODUCTOS PARA MEJORAR MI BENEFICIO
        </button>
      </section>
    `;
  }

  /**
   * 7. QuoteValidity: Real America/Guayaquil emission, expiration & status.
   */
  function renderQuoteValidity(validity, isPersisted) {
    return `
      <div data-component="QuoteValidity" class="tp-avoid-break flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-[10px] text-slate-600">
        <div>
          <strong>Estado:</strong>
          <span class="px-1.5 py-0.5 rounded font-bold ${isPersisted ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
            ${isPersisted ? 'Emitida en Sistema' : 'Proforma Preliminar'}
          </span>
          · <strong>Emisión:</strong> <span class="font-mono">${esc(validity.issuedLabel)}</span> (EC)
        </div>
        <div>
          <strong>Vigencia (${validity.validityHours}h):</strong> <span class="font-mono">${esc(validity.expiresLabel)}</span>
          · <span class="font-bold text-slate-800">${esc(validity.remainingLabel)}</span>
          · <em>Stock sujeto a confirmación</em>
        </div>
      </div>
    `;
  }

  /**
   * 8. ConfirmOrderCTA: Clear conversion block using authorized 6 de Diciembre phone.
   */
  function renderConfirmOrderCTA(whatsappDisplay = '096 337 5201') {
    return `
      <section data-component="ConfirmOrderCTA" class="no-print tp-avoid-break rounded-xl bg-slate-900 text-white p-4 space-y-2.5 border border-slate-800">
        <div>
          <div class="text-xs font-black tracking-wide text-amber-400 uppercase">TU PRÓXIMO PEDIDO, CON MÁS BENEFICIOS.</div>
          <p class="text-[11px] text-slate-300 mt-0.5">Aprovecha las condiciones comerciales de tu cotización y coordina con nuestro equipo (${esc(whatsappDisplay)}) la disponibilidad de tus productos.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" data-cta-action="confirm-wa" class="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer">
            CONFIRMAR MI PEDIDO CON UN ASESOR
          </button>
          <button type="button" data-cta-action="improve-tier" class="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] cursor-pointer">
            MEJORAR MI BENEFICIO MAYORISTA
          </button>
          <button type="button" data-cta-action="download-pdf" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] border border-white/20 cursor-pointer">
            DESCARGAR PROFORMA PDF
          </button>
        </div>
      </section>
    `;
  }

  /**
   * 9 & 10. PaymentMethods + TrustCenter: Verifiable store data & copyable bank accounts.
   */
  function renderPaymentAndTrustCenter(hasExtendedWarranty) {
    return `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[10px] leading-relaxed">
        <section data-component="PaymentMethods" class="tp-avoid-break bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-1.5">
          <div class="font-extrabold text-slate-900 uppercase tracking-wide">Medios de Pago Autorizados</div>
          <div><strong>Titular:</strong> Alex Fabián Barreno · <strong>RUC:</strong> 1720101052001</div>
          <div class="flex items-center justify-between gap-2 bg-white/80 px-2 py-1 rounded border border-sky-100">
            <span><strong>Banco Pichincha (Aho.):</strong> <span class="font-mono font-bold">2212782050</span></span>
            <button type="button" data-copy-bank="2212782050" class="no-print px-1.5 py-0.5 rounded bg-sky-600 text-white font-bold text-[9px] cursor-pointer">Copiar</button>
          </div>
          <div class="flex items-center justify-between gap-2 bg-white/80 px-2 py-1 rounded border border-sky-100">
            <span><strong>Produbanco (Aho.):</strong> <span class="font-mono font-bold">12000273711</span></span>
            <button type="button" data-copy-bank="12000273711" class="no-print px-1.5 py-0.5 rounded bg-sky-600 text-white font-bold text-[9px] cursor-pointer">Copiar</button>
          </div>
          <div><strong>Tarjeta de Crédito / Payphone:</strong> Solicitar link de pago (+ recargo aplicable).</div>
          <div class="text-[9px] text-slate-600">Confirma disponibilidad y condiciones con un asesor antes de realizar tu transferencia. Comprobantes al <a href="https://wa.me/593963375201" target="_blank" rel="noopener" class="text-sky-700 font-bold underline">096 337 5201</a> o <span class="font-mono">alexx8846@hotmail.com</span>.</div>
        </section>

        <section data-component="TrustCenter" class="tp-avoid-break bg-amber-50/70 border border-amber-200 rounded-xl p-3 space-y-1">
          <div class="font-extrabold text-amber-950 uppercase tracking-wide">Respaldo y Políticas de Garantía</div>
          <div><strong>Repuestos (Estándar):</strong> Probar antes de instalar. Debe conservar sellos, plásticos protectores intactos y no presentar daños físicos, humedad ni pegamento.</div>
          <div><strong>Envíos a Provincias (48 horas):</strong> Garantía de 48 horas desde la recepción con <strong>registro y validación obligatoria en video</strong>, manteniendo la integridad de sellos y plásticos protectores.</div>
          <div><strong>Envíos por Garantía:</strong> El envío de retorno hacia nuestra sucursal es responsabilidad del cliente; el envío de retorno al cumplirse la garantía aprobada corre por cuenta de TabletPc.ec.</div>
          <div><strong>Garantía Extendida (+$10.00 / 1 mes):</strong> Cobertura ampliada de 1 mes adicional sobre el funcionamiento del repuesto/servicio (no cubre golpes, trizaduras ni humedad).</div>
          <div id="pfWarrantySelectedBadge" class="${hasExtendedWarranty ? '' : 'hidden '}mt-1 px-2 py-0.5 bg-amber-200/80 text-amber-950 font-bold rounded inline-block">✓ Garantía Extendida 1 mes ($10.00) incluida en esta proforma</div>
        </section>
      </div>
    `;
  }

  /**
   * 14. PostProformaSuccessView: Shown after quote generation/registration.
   */
  function renderPostProformaSuccess({ code, totalWithExtras, savingsWithIva, tierLabel, validityLabel }) {
    return `
      <div data-component="PostProformaSuccessView" class="no-print bg-gradient-to-br from-emerald-50 via-white to-slate-50 border-2 border-emerald-500 rounded-2xl p-5 space-y-4 shadow-md">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div class="text-xs font-black uppercase tracking-wider text-emerald-700">Confirmación de Cotización</div>
            <h4 class="text-lg font-black text-slate-900">¡TU PROFORMA TABLETPC PRO ESTÁ LISTA!</h4>
            <p class="text-xs text-slate-600">Código <strong class="font-mono text-slate-900">${esc(code)}</strong> · Vigencia: ${esc(validityLabel)}</p>
          </div>
          <span class="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold">${esc(tierLabel)}</span>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-white border border-emerald-200 rounded-xl p-3 text-xs">
          <div><div class="text-slate-500 text-[10px]">Total de Proforma</div><div class="text-base font-black font-mono text-slate-900">${money(totalWithExtras)}</div></div>
          <div><div class="text-slate-500 text-[10px]">Ahorro Obtenido</div><div class="text-base font-black font-mono text-emerald-700">${money(savingsWithIva)}</div></div>
          <div class="col-span-2 sm:col-span-1"><div class="text-slate-500 text-[10px]">Siguiente Paso</div><div class="text-xs font-bold text-slate-800">Confirmar stock con asesor</div></div>
        </div>

        <div class="flex flex-wrap gap-2 text-xs">
          <button type="button" data-post-action="wa" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer">Confirmar disponibilidad por WhatsApp</button>
          <button type="button" data-post-action="pdf" class="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer">Descargar PDF</button>
          <button type="button" data-post-action="improve" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold cursor-pointer">Mejorar mi descuento</button>
          <button type="button" data-post-action="edit" class="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer">Editar pedido</button>
          <button type="button" data-post-action="continue" class="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer">Continuar comprando</button>
          <button type="button" data-post-action="copy" class="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer">Copiar resumen</button>
          <button type="button" data-post-action="duplicate" class="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold cursor-pointer">Duplicar pedido</button>
        </div>
      </div>
    `;
  }

  /**
   * 15. Privacy-safe Conversion Analytics (no PII stored).
   */
  const ALLOWED_EVENTS = new Set([
    'quote_preview',
    'quote_generated',
    'quote_downloaded',
    'whatsapp_clicked',
    'next_tier_clicked',
    'cart_updated',
    'quote_duplicated',
    'order_confirmed'
  ]);

  function trackAnalyticsEvent(eventName, meta = {}, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
    if (!ALLOWED_EVENTS.has(eventName)) return null;
    const entry = {
      event: eventName,
      at: new Date().toISOString(),
      tier: meta.tier || null,
      references_count: Number(meta.references_count || 0),
      total_with_iva: round2(meta.total_with_iva || 0)
    };
    if (storage) {
      try {
        const list = JSON.parse(storage.getItem('tabletpc_pro_analytics') || '[]');
        list.push(entry);
        storage.setItem('tabletpc_pro_analytics', JSON.stringify(list.slice(-200)));
      } catch (_) {}
    }
    return entry;
  }

  /**
   * Brand Showcase: Inline SVG logos for Hunluv, DEJI, Forward & Sunshine (100% PDF/CORS safe).
   */
  function renderBrandShowcase({ compact = false } = {}) {
    const brands = [
      {
        name: 'HUNLUV',
        subtitle: 'Operaciones & Mayorista',
        accent: '#059669',
        svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" fill="#0F172A"/><path d="M7 7V17M17 7V17M7 12H17" stroke="#10B981" stroke-width="2.4" stroke-linecap="round"/></svg>`
      },
      {
        name: 'DEJI',
        subtitle: 'Baterías Certificadas',
        accent: '#059669',
        svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="6" width="16" height="12" rx="2.5" stroke="#0F172A" stroke-width="2"/><rect x="19" y="9.5" width="2.5" height="5" rx="1" fill="#0F172A"/><rect x="5.5" y="8.5" width="11" height="7" rx="1" fill="#059669"/><path d="M11.5 9.5L9.5 12.2H11.5L10.5 14.5L13 11.8H11L11.5 9.5Z" fill="#FFFFFF"/></svg>`
      },
      {
        name: 'FORWARD',
        subtitle: 'Repuestos & Pantallas',
        accent: '#2563EB',
        svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/><path d="M7 8L12 12L7 16M12.5 8L17.5 12L12.5 16" stroke="#2563EB" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
      },
      {
        name: 'SUNSHINE',
        subtitle: 'Herramientas de Taller',
        accent: '#D97706',
        svg: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="#F59E0B"/><path d="M12 3V5.5M12 18.5V21M3 12H5.5M18.5 12H21M5.6 5.6L7.4 7.4M16.6 16.6L18.4 18.4M18.4 5.6L16.6 7.4M7.4 16.6L5.6 18.4" stroke="#B45309" stroke-width="2" stroke-linecap="round"/></svg>`
      }
    ];

    return `
      <section data-component="BrandShowcase" class="tp-avoid-break ${compact ? 'bg-slate-50 border border-slate-200 rounded-lg p-2.5' : 'max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4'}">
        <div class="${compact ? 'space-y-1.5' : 'bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3'}">
          <div class="${compact ? 'text-[9px] font-extrabold uppercase tracking-wider text-slate-500' : 'text-[11px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0'}">
            Marcas y Líneas Comercializadas
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 ${compact ? '' : 'flex-1'}">
            ${brands.map(b => `
              <div class="flex items-center gap-2 ${compact ? 'bg-white border border-slate-200 rounded-lg px-2 py-1.5' : 'bg-slate-50 border border-slate-200 rounded-xl px-3 py-2'}">
                <div class="shrink-0">${b.svg}</div>
                <div class="min-w-0">
                  <div class="${compact ? 'text-[10px]' : 'text-xs'} font-black tracking-tight text-slate-900 leading-none">${esc(b.name)}</div>
                  <div class="${compact ? 'text-[8px]' : 'text-[10px]'} text-slate-500 truncate mt-0.5">${esc(b.subtitle)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>
    `;
  }

  return {
    GUAYAQUIL_TZ,
    getGuayaquilDateStamp,
    formatGuayaquilDateTime,
    computeQuoteValidity,
    renderSavingsHero,
    renderMembershipProgress,
    renderNextBenefitOpportunity,
    renderQuoteValidity,
    renderConfirmOrderCTA,
    renderPaymentAndTrustCenter,
    renderBrandShowcase,
    renderPostProformaSuccess,
    trackAnalyticsEvent
  };
}));

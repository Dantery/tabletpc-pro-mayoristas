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
        <section data-component="SavingsHero" class="tp-avoid-break rounded-xl border ${extras.laborSavingsWithIva > 0 ? 'border-emerald-300 bg-emerald-50/70' : 'border-slate-200 bg-slate-50'} p-3.5 space-y-1.5">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">TU AHORRO HOY</span>
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${extras.laborDiscountPct > 0 ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-white'}">
              ${extras.laborDiscountPct > 0 ? `${esc(extras.cType)} · ${extras.laborDiscountPct}% menos en mano de obra` : `${esc(extras.cType)} · Tarifa oficial`}
            </span>
          </div>
          ${extras.laborSavingsWithIva > 0 ? `
            <div class="text-xl font-black text-emerald-700 font-mono">${money(extras.laborSavingsWithIva)} DE AHORRO</div>
            <div class="text-xs text-slate-700">
              Precio normal: <span class="line-through font-mono text-slate-500">${money(regularCombinedWithIva)}</span> → Pagas hoy: <strong class="font-mono text-slate-900">${money(extras.totalGoodsAndLaborWithIva)}</strong>
            </div>
          ` : `
            <div class="text-sm font-bold text-slate-900">Respaldo técnico en Av. 6 de Diciembre</div>
            <div class="text-[11px] text-slate-600">Repuestos probados e instalación profesional con garantía escrita.</div>
          `}
        </section>
      `;
    }

    return `
      <section data-component="SavingsHero" class="tp-avoid-break rounded-xl border ${style.border} bg-gradient-to-br from-emerald-50/90 to-slate-50 p-3.5 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">TU AHORRO HOY</span>
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${style.badge}">
            Nivel ${esc(calc.tier)}: ${calc.discount_pct}% menos
          </span>
        </div>
        ${extras.totalSavingsWithIva > 0 ? `
          <div class="text-xl font-black text-emerald-700 font-mono">${money(extras.totalSavingsWithIva)} DE AHORRO</div>
          <div class="text-xs text-slate-700 space-y-0.5">
            <div>Precio normal (c/IVA): <span class="line-through font-mono text-slate-500">${money(regularCombinedWithIva)}</span> → Pagas hoy: <strong class="font-mono text-slate-900">${money(extras.totalGoodsAndLaborWithIva)}</strong></div>
            <div class="text-[11px] text-emerald-800">Con un pedido similar al mes, ahorrarías <strong class="font-mono">${money(annualEstSavings)}</strong> al año.</div>
          </div>
        ` : `
          <div class="text-sm font-black text-slate-900">Tarifa Base (${esc(calc.tier)} 0%)</div>
          <div class="text-[11px] text-slate-600">Suma <strong>$250.00</strong> sin IVA y activa automáticamente <strong>2% de descuento</strong> (Nivel Bronze).</div>
        `}
      </section>
    `;
  }

  /**
   * 5 & 6 Combined: Compact Level Progress + Next Benefit Opportunity strip (reduces visual clutter).
   */
  function renderMembershipProgress(calc, tiers) {
    const sorted = [...(tiers || [])].sort((a, b) => a.minWithoutIva - b.minWithoutIva);
    const nextTierObj = calc.next_tier ? sorted.find(t => t.name === calc.next_tier) : null;
    const targetMin = nextTierObj ? nextTierObj.minWithoutIva : (sorted[sorted.length - 1]?.minWithoutIva || 4000);
    const pct = calc.next_tier ? Math.min(100, Math.max(0, Math.round((calc.regular_subtotal_without_iva / targetMin) * 100))) : 100;
    const style = TIER_STYLES[calc.tier] || TIER_STYLES.Basic;

    return `
      <section data-component="MembershipProgress" class="tp-avoid-break rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 space-y-1.5">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span class="font-bold text-slate-900">
            Tu nivel hoy: <span class="${style.accent}">${esc(calc.tier)} (${calc.discount_pct}% menos)</span>
          </span>
          <span class="text-[10px] text-slate-600">
            ${calc.next_tier
              ? `Te faltan <strong class="font-mono text-blue-700">${money(calc.amount_to_next_tier)}</strong> para subir a <strong>${esc(calc.next_tier)} (${calc.next_tier_discount_pct}% menos)</strong>`
              : '¡Alcanzaste el descuento automático máximo (9%)!' }
          </span>
        </div>
        <div role="progressbar" aria-label="Progreso hacia el siguiente nivel mayorista" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" class="w-full rounded-full overflow-hidden border border-slate-200" style="height:8px;background-color:#E2E8F0;">
          <div class="h-full ${style.bar} transition-all duration-300" style="width:${pct}%;height:100%;background-color:${style.hex};"></div>
        </div>
      </section>
    `;
  }

  /**
   * 6. NextBenefitOpportunity: Concise single-strip callout (only shown on screen when a next tier exists).
   */
  function renderNextBenefitOpportunity(calc) {
    if (!calc.next_tier) return '';
    const nextSubtotal = round2(calc.regular_subtotal_without_iva + calc.amount_to_next_tier);
    const nextDiscountPct = Number(calc.next_tier_discount_pct || 0);
    const nextNetNoIva = round2(nextSubtotal * (1 - nextDiscountPct / 100));
    const nextTotalWithIva = round2(nextNetNoIva * (1 + calc.iva_rate));
    const nextSavingsWithIva = round2(nextSubtotal * (1 + calc.iva_rate) - nextTotalWithIva);

    return `
      <section data-component="NextBenefitOpportunity" class="no-print tp-avoid-break rounded-xl border border-blue-200 bg-blue-50/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div>
          <span class="font-extrabold text-slate-900">Sube a ${esc(calc.next_tier)} (${nextDiscountPct}% menos):</span>
          <span class="text-slate-700"> suma <strong class="font-mono text-blue-700">${money(calc.amount_to_next_tier)}</strong> en repuestos y ahorra <strong class="font-mono text-emerald-700">${money(nextSavingsWithIva)}</strong> en total.</span>
        </div>
        <button id="btnExploreNextTier" type="button" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px] transition cursor-pointer shrink-0">
          AGREGAR MÁS PRODUCTOS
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
          <div class="text-xs font-black tracking-wide text-amber-400 uppercase">¿LISTO PARA ASEGURAR TUS REPUESTOS?</div>
          <p class="text-[11px] text-slate-300 mt-0.5">Confirma el stock y coordina tu entrega en minutos con nuestro equipo al ${esc(whatsappDisplay)}.</p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" data-cta-action="confirm-wa" class="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] cursor-pointer">
            CONFIRMAR POR WHATSAPP
          </button>
          <button type="button" data-cta-action="improve-tier" class="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[11px] cursor-pointer">
            SUBIR DE NIVEL
          </button>
          <button type="button" data-cta-action="download-pdf" class="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] border border-white/20 cursor-pointer">
            DESCARGAR PDF
          </button>
        </div>
      </section>
    `;
  }

  /**
   * 9 & 10. PaymentMethods + TrustCenter: Scannable, concise, and verifiable.
   */
  function renderPaymentAndTrustCenter(hasExtendedWarranty) {
    return `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[10px] leading-snug">
        <section data-component="PaymentMethods" class="tp-avoid-break bg-sky-50/60 border border-sky-200 rounded-xl p-2.5 space-y-1">
          <div class="font-extrabold text-slate-900 uppercase tracking-wide text-[9.5px]">Cómo Pagar</div>
          <div><strong>Titular:</strong> Alex Fabián Barreno · <strong>RUC:</strong> 1720101052001</div>
          <div class="flex items-center justify-between gap-2 bg-white/90 px-2 py-0.5 rounded border border-sky-100">
            <span><strong>Pichincha (Aho.):</strong> <span class="font-mono font-bold">2212782050</span></span>
            <button type="button" data-copy-bank="2212782050" class="no-print px-1.5 py-0.5 rounded bg-sky-600 text-white font-bold text-[9px] cursor-pointer">Copiar</button>
          </div>
          <div class="flex items-center justify-between gap-2 bg-white/90 px-2 py-0.5 rounded border border-sky-100">
            <span><strong>Produbanco (Aho.):</strong> <span class="font-mono font-bold">12000273711</span></span>
            <button type="button" data-copy-bank="12000273711" class="no-print px-1.5 py-0.5 rounded bg-sky-600 text-white font-bold text-[9px] cursor-pointer">Copiar</button>
          </div>
          <div class="text-[9.5px] text-slate-600"><strong>Payphone / Tarjeta:</strong> Pide tu link de pago (+ recargo). Confirma stock antes de transferir · Comprobantes: <a href="https://wa.me/593963375201" target="_blank" rel="noopener" class="text-sky-700 font-bold underline">096 337 5201</a>.</div>
        </section>

        <section data-component="TrustCenter" class="tp-avoid-break bg-amber-50/60 border border-amber-200 rounded-xl p-2.5 space-y-1">
          <div class="font-extrabold text-amber-950 uppercase tracking-wide text-[9.5px]">Tu Garantía TabletPc.ec</div>
          <div>• <strong>Prueba previa:</strong> prueba antes de pegar; conserva sellos y plásticos sin golpes ni humedad.</div>
          <div>• <strong>Provincias (48h):</strong> envía un video de prueba dentro de las 48h de recibido.</div>
          <div>• <strong>Envíos por garantía:</strong> tú cubres la ida al local; nosotros cubrimos el regreso aprobado.</div>
          <div>• <strong>Garantía extendida (+$10 / 1 mes):</strong> cubre fallas de funcionamiento (no golpes ni humedad).</div>
          <div id="pfWarrantySelectedBadge" class="${hasExtendedWarranty ? '' : 'hidden '}px-2 py-0.5 bg-amber-200/80 text-amber-950 font-bold rounded inline-block">✓ Garantía Extendida 1 mes ($10.00) incluida</div>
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
        img: 'assets/brands/hunluv.jpg'
      },
      {
        name: 'DEJI',
        subtitle: 'Baterías Certificadas',
        img: 'assets/brands/deji.png'
      },
      {
        name: 'FORWARD',
        subtitle: 'Repuestos & Pantallas',
        img: 'assets/brands/forward.png'
      },
      {
        name: 'SUNSHINE',
        subtitle: 'Herramientas de Taller',
        img: 'assets/brands/sunshine.png'
      }
    ];

    return `
      <section data-component="BrandShowcase" class="tp-avoid-break ${compact ? 'bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5' : 'max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4'}">
        <div class="${compact ? 'flex flex-wrap items-center justify-between gap-2' : 'bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3'}">
          <div class="${compact ? 'text-[8.5px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0' : 'text-[11px] font-extrabold uppercase tracking-wider text-slate-500 shrink-0'}">
            ${compact ? 'Líneas Oficiales:' : 'Marcas y Líneas Oficiales'}
          </div>
          <div class="${compact ? 'flex flex-wrap items-center gap-3 flex-1 justify-end' : 'grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1'}">
            ${brands.map(b => compact ? `
              <div class="flex items-center gap-1.5 bg-white border border-slate-200 rounded px-2 py-1">
                <img src="${esc(b.img)}" alt="Logo ${esc(b.name)}" class="h-4 max-w-[68px] object-contain shrink-0">
              </div>
            ` : `
              <div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <img src="${esc(b.img)}" alt="Logo ${esc(b.name)}" class="h-7 max-w-[110px] object-contain shrink-0">
                <div class="min-w-0 text-right">
                  <div class="text-[11px] font-black tracking-tight text-slate-900 leading-none">${esc(b.name)}</div>
                  <div class="text-[9px] text-slate-500 truncate mt-0.5">${esc(b.subtitle)}</div>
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

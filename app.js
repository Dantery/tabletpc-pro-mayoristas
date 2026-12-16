(function () {
  'use strict';

  const API_BASE = (window.TABLETPC_PRO_CONFIG?.WHOLESALE_API_BASE_URL || '').replace(/\/$/, '');
  const WHATSAPP_NUMBER = '593963375201';
  const STORAGE_CART_KEY = 'tabletpc_pro_cart_v1';
  const STORAGE_ZERO_SEARCH_KEY = 'tabletpc_pro_zero_searches_v1';
  const PAGE_SIZE = 24;
  let currentIdempotencyKey = null;
  let currentProformaCode = null;
  let currentIssuedAtMs = null;
  let currentQuotePersisted = false;

  const Search = window.TabletPCSearchEngine;
  const Pricing = window.TabletPCPricingEngine;
  const ProformaUI = window.TabletPCProformaUI;
  const CATALOG = Array.isArray(window.MASTER_CATALOG) ? [...window.MASTER_CATALOG] : [];
  const STORAGE_CUSTOM_PRODS_KEY = 'tabletpc_pro_custom_products_v1';

  const money = (n) => `$${Number(n || 0).toFixed(2)}`;
  const esc = (s) => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = {
    view: 'compact',
    page: 0,
    query: '',
    category: '',
    brand: '',
    technology: '',
    sort: 'relevance',
    cart: new Map()
  };

  let searchIndex = Search.createSearchIndex(CATALOG);

  function mergeCustomProductsIntoCatalog(list) {
    if (!Array.isArray(list) || list.length === 0) return;
    let added = false;
    for (const cp of list) {
      const cleanSku = String(cp.sku || '').trim().toUpperCase();
      if (!cleanSku) continue;
      const idx = CATALOG.findIndex(x => x.sku === cleanSku);
      const existing = idx >= 0 ? CATALOG[idx] : null;
      const isGenericCat = !cp.category || cp.category === 'Catálogo PDF' || cp.category === 'Personalizado';
      const isGenericBrand = !cp.brand || cp.brand === 'TabletPC / Proveedor' || cp.brand === 'Genérico / Taller';
      const normalized = {
        ...(existing || {}),
        id: existing?.id || cp.id || `wcp-${cleanSku}`,
        sku: cleanSku,
        name: cp.name || existing?.name || cleanSku,
        category: (existing && isGenericCat) ? existing.category : (cp.category || 'Personalizado'),
        brand: (existing && isGenericBrand) ? existing.brand : (cp.brand || 'Genérico / Taller'),
        model: cp.name || existing?.model || cleanSku,
        technology: existing?.technology || cp.technology || 'Personalizado',
        price_with_iva: Number(cp.price_with_iva),
        price_without_iva: Pricing.calculatePriceWithoutIva(Number(cp.price_with_iva), 0.15),
        is_custom: true
      };
      if (idx >= 0) CATALOG[idx] = normalized;
      else CATALOG.unshift(normalized);
      added = true;
    }
    if (added) {
      searchIndex = Search.createSearchIndex(CATALOG);
      populateFilterSelects();
      renderResults();
    }
  }

  try {
    const localCustom = JSON.parse(localStorage.getItem(STORAGE_CUSTOM_PRODS_KEY) || '[]');
    mergeCustomProductsIntoCatalog(localCustom);
  } catch {}

  function loadCart() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_CART_KEY) || '[]');
      if (Array.isArray(saved)) {
        saved.forEach(([id, qty]) => {
          const prod = CATALOG.find(p => p.id === id);
          if (prod && qty > 0) state.cart.set(id, qty);
        });
      }
    } catch {}
  }

  function saveCart() {
    try {
      localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(Array.from(state.cart.entries())));
    } catch {}
  }

  function logZeroResultSearch(query) {
    if (!query || query.trim().length < 2) return;
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_ZERO_SEARCH_KEY) || '[]');
      list.unshift({ query: query.trim(), at: new Date().toISOString() });
      localStorage.setItem(STORAGE_ZERO_SEARCH_KEY, JSON.stringify(list.slice(0, 50)));
    } catch {}
  }

  function populateFilterSelects() {
    const cats = Array.from(new Set(CATALOG.map(p => p.category).filter(Boolean))).sort();
    const brands = Array.from(new Set(CATALOG.map(p => p.brand).filter(Boolean))).sort();
    const catEl = document.getElementById('filterCategory');
    const brandEl = document.getElementById('filterBrand');
    if (catEl) {
      const prevCat = catEl.value;
      const defaultLabel = catEl.options[0]?.textContent || 'Todas las categorías';
      catEl.innerHTML = `<option value="">${defaultLabel}</option>`;
      cats.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        catEl.appendChild(opt);
      });
      if (prevCat && cats.includes(prevCat)) catEl.value = prevCat;
    }
    if (brandEl) {
      const prevBrand = brandEl.value;
      const defaultLabel = brandEl.options[0]?.textContent || 'Todas las marcas';
      brandEl.innerHTML = `<option value="">${defaultLabel}</option>`;
      brands.forEach(b => {
        const opt = document.createElement('option');
        opt.value = b;
        opt.textContent = b;
        brandEl.appendChild(opt);
      });
      if (prevBrand && brands.includes(prevBrand)) brandEl.value = prevBrand;
    }
  }

  function getFilteredResults() {
    let rows = searchIndex.search(state.query, {
      category: state.category,
      brand: state.brand,
      technology: state.technology
    });
    if (state.sort === 'price_asc') {
      rows = [...rows].sort((a, b) => a.product.price_with_iva - b.product.price_with_iva);
    } else if (state.sort === 'price_desc') {
      rows = [...rows].sort((a, b) => b.product.price_with_iva - a.product.price_with_iva);
    } else if (state.sort === 'name_asc') {
      rows = [...rows].sort((a, b) => a.product.name.localeCompare(b.product.name));
    }
    return rows;
  }

  function renderResults() {
    const rows = getFilteredResults();
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page >= totalPages) state.page = totalPages - 1;
    if (state.page < 0) state.page = 0;

    document.getElementById('resultsCount').textContent = `${total} referencia${total === 1 ? '' : 's'}`;
    document.getElementById('pageIndicator').textContent = `Página ${state.page + 1} de ${totalPages}`;
    document.getElementById('btnPrevPage').disabled = state.page === 0;
    document.getElementById('btnNextPage').disabled = (state.page + 1) >= totalPages;

    const hasApprox = rows.some(r => r.isApproximate);
    document.getElementById('approxWarning').classList.toggle('hidden', !hasApprox);

    const container = document.getElementById('resultsContainer');
    if (total === 0) {
      logZeroResultSearch(state.query);
      container.innerHTML = `
        <div class="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-2">
          <p class="text-sm font-bold text-slate-700">No encontramos coincidencias exactas para "${esc(state.query)}"</p>
          <p class="text-xs text-slate-500">Prueba buscando por código SKU, marca o consulta disponibilidad directa por WhatsApp (096 337 5201).</p>
        </div>
      `;
      return;
    }

    const slice = rows.slice(state.page * PAGE_SIZE, (state.page + 1) * PAGE_SIZE);

    if (state.view === 'compact') {
      container.innerHTML = `
        <div class="overflow-x-auto border border-slate-200 rounded-xl">
          <table class="w-full text-left text-xs border-collapse">
            <thead>
              <tr class="bg-slate-100 text-slate-600 uppercase text-[10px] border-b border-slate-200">
                <th class="p-2.5">Producto</th>
                <th class="p-2.5">SKU</th>
                <th class="p-2.5 text-right">Precio sin IVA</th>
                <th class="p-2.5 text-right">Precio con IVA</th>
                <th class="p-2.5 text-center">Cantidad</th>
                <th class="p-2.5 text-right">Agregar</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              ${slice.map(({ product: p, isApproximate }) => `
                <tr class="hover:bg-slate-50">
                  <td class="p-2.5">
                    <div class="font-bold text-slate-900">${esc(p.name)}</div>
                    <div class="text-[10px] text-slate-500">${esc(p.brand)} · ${esc(p.technology)}${isApproximate ? ' · <span class="text-amber-700 font-semibold">Aprox.</span>' : ''}</div>
                  </td>
                  <td class="p-2.5 font-mono text-[11px] text-slate-700">${esc(p.sku)}</td>
                  <td class="p-2.5 text-right font-mono font-bold text-teal-700">${money(p.price_without_iva)}</td>
                  <td class="p-2.5 text-right font-mono text-slate-700">${money(p.price_with_iva)}</td>
                  <td class="p-2.5 text-center">
                    <input type="number" min="1" max="9999" value="1" data-qty-input="${esc(p.id)}" class="w-16 p-1 text-center border border-slate-200 rounded font-mono">
                  </td>
                  <td class="p-2.5 text-right">
                    <button type="button" data-add-id="${esc(p.id)}" class="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-bold text-[11px] cursor-pointer">+ Agregar</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          ${slice.map(({ product: p, isApproximate }) => `
            <article class="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-col justify-between space-y-3 hover:border-teal-400 transition">
              <div class="space-y-1">
                <div class="flex items-center justify-between gap-1 text-[10px]">
                  <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold">${esc(p.brand)}</span>
                  <span class="font-mono text-slate-500">${esc(p.sku)}</span>
                </div>
                <h3 class="text-xs font-bold text-slate-900 leading-snug">${esc(p.name)}</h3>
                <div class="text-[10px] text-slate-500">${esc(p.category)} · ${esc(p.technology)}${isApproximate ? ' · <span class="text-amber-700 font-semibold">Coincidencia aprox.</span>' : ''}</div>
              </div>
              <div class="space-y-2 pt-2 border-t border-slate-100">
                <div class="flex items-baseline justify-between">
                  <span class="text-sm font-black text-teal-700 font-mono">${money(p.price_without_iva)} <small class="font-normal text-[10px] text-slate-500">sin IVA</small></span>
                  <span class="text-xs font-semibold text-slate-600 font-mono">${money(p.price_with_iva)} c/IVA</span>
                </div>
                <div class="flex items-center gap-2">
                  <input type="number" min="1" max="9999" value="1" data-qty-input="${esc(p.id)}" class="w-16 p-1.5 text-center border border-slate-200 rounded-lg font-mono text-xs">
                  <button type="button" data-add-id="${esc(p.id)}" class="flex-1 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-bold text-xs cursor-pointer">Agregar</button>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      `;
    }
  }

  function getCartCalc() {
    const items = [];
    for (const [id, quantity] of state.cart.entries()) {
      const p = CATALOG.find(x => x.id === id);
      if (p) items.push({ ...p, quantity });
    }
    return Pricing.calculateCartTotals(items);
  }

  function renderCart() {
    const calc = getCartCalc();
    document.getElementById('cartMetaBadge').textContent = `${calc.references_count} referencia${calc.references_count === 1 ? '' : 's'} · ${calc.total_units} unidad${calc.total_units === 1 ? '' : 'es'}`;

    const cartEl = document.getElementById('cartItemsContainer');
    if (calc.items.length === 0) {
      cartEl.innerHTML = '<p class="text-slate-400 italic py-4 text-center">Agrega repuestos del catálogo para calcular tu descuento.</p>';
    } else {
      cartEl.innerHTML = calc.items.map(it => `
        <div class="py-2 flex items-center justify-between gap-2">
          <div class="min-w-0 flex-1">
            <div class="font-bold text-slate-900 truncate">${esc(it.name)}</div>
            <div class="text-[10px] text-slate-500 font-mono">${esc(it.sku)} · ${money(it.unit_price_without_iva)} s/IVA</div>
          </div>
          <div class="flex items-center space-x-1.5 shrink-0">
            <input type="number" min="1" max="9999" value="${it.quantity}" data-cart-qty="${esc(it.id)}" class="w-14 p-1 text-center border border-slate-200 rounded font-mono">
            <button type="button" data-cart-del="${esc(it.id)}" class="text-rose-500 hover:text-rose-700 font-bold px-1.5">✕</button>
          </div>
        </div>
      `).join('');
    }

    document.getElementById('tierNameBadge').textContent = `${calc.tier} (${calc.discount_pct}%)`;
    document.getElementById('savingsBadge').textContent = `Ahorro: ${money(calc.savings_with_iva)}`;

    const msgEl = document.getElementById('neuroDynamicMsg');
    const barEl = document.getElementById('tierProgressBar');
    if (calc.next_tier) {
      msgEl.textContent = `Estás a ${money(calc.amount_to_next_tier)} sin IVA de alcanzar el nivel ${calc.next_tier} (${calc.next_tier_discount_pct}%).`;
      const targetMin = Pricing.DEFAULT_TIERS.find(t => t.name === calc.next_tier)?.minWithoutIva || 1;
      barEl.style.width = `${Math.min(100, Math.round((calc.regular_subtotal_without_iva / targetMin) * 100))}%`;
    } else {
      msgEl.textContent = `¡Nivel Diamond alcanzado (9%)! Tu pedido actual genera un ahorro de ${money(calc.discount_amount_without_iva)} sin IVA.`;
      barEl.style.width = '100%';
    }

    document.getElementById('sumRegularNoIva').textContent = money(calc.regular_subtotal_without_iva);
    document.getElementById('sumTierLabel').textContent = `${calc.tier} ${calc.discount_pct}%`;
    document.getElementById('sumDiscountNoIva').textContent = `-${money(calc.discount_amount_without_iva)}`;
    document.getElementById('sumDiscountedNoIva').textContent = money(calc.discounted_subtotal_without_iva);
    document.getElementById('sumIvaAmount').textContent = money(calc.iva_amount);
    document.getElementById('sumFinalTotal').textContent = money(calc.final_total_with_iva);
    document.getElementById('sumSavingsWithIva').textContent = money(calc.savings_with_iva);

    document.getElementById('simMonthlySavings').textContent = `${money(calc.savings_with_iva * 4)}/mes`;
    document.getElementById('simAnnualSavings').textContent = `${money(calc.savings_with_iva * 48)}/año`;

    document.getElementById('btnRequestDistributor').classList.toggle('hidden', !calc.is_distributor_eligible);
    saveCart();
  }

  function showToast(message, isError = false) {
    let toast = document.getElementById('tpProToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'tpProToast';
      toast.className = 'no-print fixed bottom-5 right-5 z-[60] px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold transition-opacity duration-200';
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.className = `no-print fixed bottom-5 right-5 z-[60] px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold transition-opacity duration-200 ${isError ? 'bg-rose-600 text-white' : 'bg-slate-900 text-white border border-teal-500/40'}`;
    toast.style.opacity = '1';
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, 2800);
  }

  function getProformaExtras(calc) {
    const cType = document.getElementById('pfQuoteType')?.value || 'Mayorista';
    const isRetailOrService = cType === 'Cliente Normal' || cType === 'Servicio Técnico';

    const rawShipping = Number(document.getElementById('pfShipping')?.value || 0);
    const shippingCost = Number.isFinite(rawShipping) && rawShipping > 0 ? Math.round(rawShipping * 100) / 100 : 0;
    const hasExtendedWarranty = Boolean(document.getElementById('pfExtendedWarranty')?.checked);
    const extendedWarrantyCost = hasExtendedWarranty ? 10 : 0;

    // Parts: Wholesale uses tier discount; Cliente Normal / Servicio Técnico uses 0% wholesale discount
    const partsRegularNoIva = calc.regular_subtotal_without_iva;
    const partsRegularWithIva = Math.round(partsRegularNoIva * (1 + calc.iva_rate) * 100) / 100;
    const partsDiscountNoIva = isRetailOrService ? 0 : calc.discount_amount_without_iva;
    const partsNetNoIva = isRetailOrService ? partsRegularNoIva : calc.discounted_subtotal_without_iva;
    const partsIva = isRetailOrService ? Math.round((partsRegularWithIva - partsNetNoIva) * 100) / 100 : calc.iva_amount;
    const partsFinalWithIva = isRetailOrService ? partsRegularWithIva : calc.final_total_with_iva;
    const partsSavingsWithIva = isRetailOrService ? 0 : calc.savings_with_iva;

    // Labor (only for Cliente Normal / Servicio Técnico)
    const laborDesc = (document.getElementById('pfLaborDesc')?.value || 'Mano de Obra e Instalación Técnica').trim();
    const rawLabor = Number(document.getElementById('pfLaborAmount')?.value || 0);
    const laborWithIva = isRetailOrService && Number.isFinite(rawLabor) && rawLabor > 0 ? Math.round(rawLabor * 100) / 100 : 0;
    const rawLaborPct = Number(document.getElementById('pfLaborDiscountPct')?.value || 0);
    const laborDiscountPct = isRetailOrService && Number.isFinite(rawLaborPct) ? Math.min(50, Math.max(0, Math.round(rawLaborPct))) : 0;

    const laborNoIva = laborWithIva > 0 ? Math.round((laborWithIva / (1 + calc.iva_rate)) * 100) / 100 : 0;
    const laborDiscountNoIva = Math.round((laborNoIva * (laborDiscountPct / 100)) * 100) / 100;
    const laborNetNoIva = Math.round((laborNoIva - laborDiscountNoIva) * 100) / 100;
    const laborIva = Math.round((laborNetNoIva * calc.iva_rate) * 100) / 100;
    const laborFinalWithIva = Math.round((laborNetNoIva + laborIva) * 100) / 100;
    const laborSavingsWithIva = Math.round(Math.max(0, laborWithIva - laborFinalWithIva) * 100) / 100;

    const totalNetNoIva = Math.round((partsNetNoIva + laborNetNoIva) * 100) / 100;
    const totalIva = Math.round((partsIva + laborIva) * 100) / 100;
    const totalGoodsAndLaborWithIva = Math.round((partsFinalWithIva + laborFinalWithIva) * 100) / 100;
    const totalSavingsWithIva = Math.round((partsSavingsWithIva + laborSavingsWithIva) * 100) / 100;
    const finalTotalWithExtras = Math.round((totalGoodsAndLaborWithIva + shippingCost + extendedWarrantyCost) * 100) / 100;

    return {
      cType,
      isRetailOrService,
      shippingCost,
      hasExtendedWarranty,
      extendedWarrantyCost,
      partsRegularNoIva,
      partsRegularWithIva,
      partsDiscountNoIva,
      partsNetNoIva,
      partsIva,
      partsFinalWithIva,
      partsSavingsWithIva,
      laborDesc,
      laborWithIva,
      laborNoIva,
      laborDiscountPct,
      laborDiscountNoIva,
      laborNetNoIva,
      laborIva,
      laborFinalWithIva,
      laborSavingsWithIva,
      totalNetNoIva,
      totalIva,
      totalGoodsAndLaborWithIva,
      totalSavingsWithIva,
      finalTotalWithExtras
    };
  }

  function renderProformaPreview() {
    const calc = getCartCalc();
    const extras = getProformaExtras(calc);
    const laborSection = document.getElementById('pfLaborSection');
    if (laborSection) laborSection.classList.toggle('hidden', !extras.isRetailOrService);
    const laborPctLabel = document.getElementById('pfLaborDiscountLabel');
    if (laborPctLabel) laborPctLabel.textContent = `${extras.laborDiscountPct}%`;

    if (!currentIssuedAtMs) currentIssuedAtMs = Date.now();
    if (!currentProformaCode) {
      currentProformaCode = `PRO-${ProformaUI.getGuayaquilDateStamp(new Date(currentIssuedAtMs))}-${String(Math.floor(100 + Math.random() * 900))}`;
    }
    const code = currentProformaCode;
    const validity = ProformaUI.computeQuoteValidity(currentIssuedAtMs, 48);
    document.getElementById('pfPreviewCode').textContent = code;
    document.getElementById('pfPreviewDates').textContent = `Emisión: ${validity.issuedLabel} · Vigencia: 48h (EC)`;

    const cName = document.getElementById('pfName').value || 'Por completar';
    const cShop = document.getElementById('pfShop').value || 'Por completar';
    const cPhone = document.getElementById('pfPhone').value || 'Por completar';
    const cCity = document.getElementById('pfCity').value || 'Quito';
    const cDoc = document.getElementById('pfDocId').value || 'Consumidor / Sin RUC';
    const cDel = document.getElementById('pfDelivery').value;
    const cType = extras.cType;
    const cOperator = document.getElementById('pfOperator')?.value || 'Cliente Web';
    const cNotes = document.getElementById('pfNotes').value.trim();

    const titleEl = document.getElementById('pfPreviewTitle');
    const typeBadgeEl = document.getElementById('pfPreviewTypeBadge');
    if (titleEl && typeBadgeEl) {
      if (cType === 'Cliente Normal') {
        titleEl.innerHTML = 'TABLETPC <span class="text-teal-600">EC</span> · PROFORMA CLIENTE <span class="text-xs font-bold text-slate-400">· TabletPc.ec</span>';
        typeBadgeEl.textContent = 'Proforma Cliente Normal';
      } else if (cType === 'Servicio Técnico') {
        titleEl.innerHTML = 'TABLETPC <span class="text-teal-600">SERVICIO TÉCNICO</span> <span class="text-xs font-bold text-slate-400">· TabletPc.ec</span>';
        typeBadgeEl.textContent = 'Proforma Servicio Técnico';
      } else {
        titleEl.innerHTML = 'TABLETPC <span class="text-teal-600">PRO</span> MAYORISTAS <span class="text-xs font-bold text-slate-400">· TabletPc.ec</span>';
        typeBadgeEl.textContent = 'Proforma Mayorista';
      }
    }

    document.getElementById('pfPreviewClientBox').innerHTML = `
      <div><strong>Tipo:</strong> ${esc(cType)}</div>
      <div><strong>Cotizado por:</strong> ${esc(cOperator)}</div>
      <div><strong>Cliente:</strong> ${esc(cName)}</div>
      <div><strong>Taller / Negocio:</strong> ${esc(cShop)}</div>
      <div><strong>Teléfono:</strong> ${esc(cPhone)}</div>
      <div><strong>Ciudad / Entrega:</strong> ${esc(cCity)} (${esc(cDel)})</div>
      <div><strong>Cédula / RUC:</strong> ${esc(cDoc)}</div>
      <div><strong>Tarifa Aplicada:</strong> ${extras.isRetailOrService ? 'Estándar + Mano de Obra' : `${esc(calc.tier)} (${calc.discount_pct}%)`}</div>
      ${cNotes ? `<div class="col-span-2"><strong>Observaciones:</strong> ${esc(cNotes)}</div>` : ''}
    `;

    const partsRowsHtml = calc.items.map(it => {
      const unitNoIva = it.unit_price_without_iva;
      const discPct = extras.isRetailOrService ? 0 : it.discount_pct;
      const unitDiscNoIva = extras.isRetailOrService ? unitNoIva : it.discounted_unit_without_iva;
      const lineSubNoIva = extras.isRetailOrService ? Math.round(unitNoIva * it.quantity * 100) / 100 : it.line_subtotal_without_iva;
      return `
        <tr>
          <td class="p-2 font-mono">${esc(it.sku)}</td>
          <td class="p-2">${esc(it.name)}</td>
          <td class="p-2 text-center font-mono">${it.quantity}</td>
          <td class="p-2 text-right font-mono">${money(unitNoIva)}</td>
          <td class="p-2 text-center font-mono">${discPct}%</td>
          <td class="p-2 text-right font-mono">${money(unitDiscNoIva)}</td>
          <td class="p-2 text-right font-mono font-bold">${money(lineSubNoIva)}</td>
        </tr>
      `;
    }).join('');

    const laborRowHtml = extras.laborWithIva > 0 ? `
      <tr class="bg-indigo-50/40">
        <td class="p-2 font-mono text-indigo-800 font-bold">SERV-MO</td>
        <td class="p-2 font-semibold text-indigo-950">${esc(extras.laborDesc)}</td>
        <td class="p-2 text-center font-mono">1</td>
        <td class="p-2 text-right font-mono">${money(extras.laborNoIva)}</td>
        <td class="p-2 text-center font-mono text-indigo-700 font-bold">${extras.laborDiscountPct}%</td>
        <td class="p-2 text-right font-mono">${money(extras.laborNetNoIva)}</td>
        <td class="p-2 text-right font-mono font-bold">${money(extras.laborNetNoIva)}</td>
      </tr>
    ` : '';

    document.getElementById('pfPreviewItemsBody').innerHTML = partsRowsHtml + laborRowHtml;

    const badge = document.getElementById('pfWarrantySelectedBadge');
    if (badge) badge.classList.toggle('hidden', !extras.hasExtendedWarranty);

    document.getElementById('pfValidityMount').innerHTML = ProformaUI.renderQuoteValidity(validity, currentQuotePersisted);
    document.getElementById('pfMembershipMount').innerHTML = extras.isRetailOrService
      ? ''
      : ProformaUI.renderMembershipProgress(calc, Pricing.DEFAULT_TIERS);

    document.getElementById('pfPreviewTotalsBox').innerHTML = `
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch text-left">
        ${ProformaUI.renderSavingsHero(calc, extras)}

        <div class="tp-avoid-break bg-white border border-slate-200 rounded-xl p-3.5 space-y-1.5 text-xs">
          <div class="flex justify-between text-slate-600">
            <span>Repuestos (sin IVA)</span>
            <span class="font-mono font-semibold">${money(extras.partsRegularNoIva)}</span>
          </div>
          ${!extras.isRetailOrService ? `
          <div class="flex justify-between text-emerald-700 font-bold">
            <span>Tu descuento ${esc(calc.tier)} (${calc.discount_pct}%)</span>
            <span class="font-mono">-${money(extras.partsDiscountNoIva)}</span>
          </div>` : ''}
          ${extras.laborWithIva > 0 ? `
          <div class="flex justify-between text-indigo-900">
            <span>Mano de Obra (sin IVA)</span>
            <span class="font-mono font-semibold">${money(extras.laborNoIva)}</span>
          </div>
          ${extras.laborDiscountPct > 0 ? `
          <div class="flex justify-between text-emerald-700 font-bold">
            <span>Descuento Mano de Obra (${extras.laborDiscountPct}%)</span>
            <span class="font-mono">-${money(extras.laborDiscountNoIva)}</span>
          </div>` : ''}` : ''}
          <div class="flex justify-between text-slate-800 font-semibold border-t border-slate-100 pt-1">
            <span>Subtotal neto (sin IVA)</span>
            <span class="font-mono">${money(extras.totalNetNoIva)}</span>
          </div>
          <div class="flex justify-between text-slate-600">
            <span>IVA (${Math.round(calc.iva_rate * 100)}%)</span>
            <span class="font-mono">${money(extras.totalIva)}</span>
          </div>
          <div class="flex justify-between text-slate-800 font-semibold">
            <span>${extras.laborWithIva > 0 ? 'Total Repuestos + Mano de Obra (c/IVA)' : 'Total repuestos (IVA incluido)'}</span>
            <span class="font-mono">${money(extras.totalGoodsAndLaborWithIva)}</span>
          </div>
          <div class="flex justify-between text-slate-600">
            <span>Envío / Courier</span>
            <span class="font-mono">${extras.shippingCost > 0 ? `+${money(extras.shippingCost)}` : '$0.00 (Retiro / Por confirmar)'}</span>
          </div>
          ${extras.hasExtendedWarranty ? `
          <div class="flex justify-between text-amber-800 font-semibold">
            <span>Garantía Extendida (1 mes)</span>
            <span class="font-mono">+${money(extras.extendedWarrantyCost)}</span>
          </div>` : ''}
          <div class="flex justify-between items-center bg-slate-900 text-white rounded-lg px-3 py-2 mt-1.5">
            <span class="font-bold uppercase tracking-wide text-[11px]">Total a Pagar</span>
            <span class="text-base font-black font-mono">${money(extras.finalTotalWithExtras)}</span>
          </div>
        </div>
      </div>
    `;

    document.getElementById('pfOpportunityMount').innerHTML = extras.isRetailOrService
      ? ''
      : ProformaUI.renderNextBenefitOpportunity(calc);
    document.getElementById('pfCtaMount').innerHTML = ProformaUI.renderConfirmOrderCTA('096 337 5201');
    document.getElementById('pfPaymentTrustMount').innerHTML = ProformaUI.renderPaymentAndTrustCenter(extras.hasExtendedWarranty);
    const brandsMount = document.getElementById('pfBrandsMount');
    if (brandsMount) brandsMount.innerHTML = ProformaUI.renderBrandShowcase({ compact: true });

    return { code, calc, extras, validity };
  }

  function buildWhatsAppSummary(code, calc) {
    const extras = getProformaExtras(calc);
    const cName = document.getElementById('pfName').value || 'Cliente';
    const cShop = document.getElementById('pfShop').value || 'Taller';
    const cDel = document.getElementById('pfDelivery').value;
    const cType = extras.cType;
    const cOperator = document.getElementById('pfOperator')?.value || 'Cliente Web';
    const lines = [
      `*TABLETPC (${cType.toUpperCase()}) — PROFORMA ${code}*`,
      `Cotizado por: ${cOperator}`,
      `Cliente: ${cName} (${cShop})`,
      `Entrega: ${cDel}`,
      `Referencias: ${calc.references_count} · Unidades: ${calc.total_units}`,
      extras.isRetailOrService
        ? `Repuestos (c/IVA): ${money(extras.partsFinalWithIva)}`
        : `Categoría simulada: ${calc.tier} (${calc.discount_pct}% desc.) · Productos (c/IVA): ${money(extras.partsFinalWithIva)}`,
      extras.laborWithIva > 0 ? `Mano de Obra (${extras.laborDesc}): ${money(extras.laborFinalWithIva)} (${extras.laborDiscountPct}% desc.)` : '',
      extras.shippingCost > 0 ? `Envío: ${money(extras.shippingCost)}` : '',
      extras.hasExtendedWarranty ? `Garantía Extendida (1 mes): ${money(extras.extendedWarrantyCost)}` : '',
      `*Total Final: ${money(extras.finalTotalWithExtras)}*`,
      '',
      'Detalle:',
      ...calc.items.slice(0, 15).map(it => `- ${it.quantity}x ${it.sku} (${it.name})`),
      calc.items.length > 15 ? `...y ${calc.items.length - 15} ítems más en el PDF.` : '',
      '',
      'Transferencias: Alex Barreno (RUC 1720101052001) · Pichincha Aho. 2212782050 / Produbanco Aho. 12000273711.',
      'Por favor confirmar disponibilidad y condiciones en Local 6 de Diciembre.'
    ].filter(Boolean);
    return lines.join('\n');
  }

  populateFilterSelects();
  loadCart();

  document.getElementById('searchInput').addEventListener('input', (e) => {
    state.query = e.target.value;
    state.page = 0;
    const portalBrandsStrip = document.getElementById('portalBrandsStrip');
  if (portalBrandsStrip && ProformaUI?.renderBrandShowcase) {
    portalBrandsStrip.innerHTML = ProformaUI.renderBrandShowcase({ compact: false });
  }

  renderResults();

    const dd = document.getElementById('autocompleteDropdown');
    const sug = searchIndex.autocomplete(state.query, 6);
    if (state.query.trim().length >= 2 && sug.length > 0) {
      dd.innerHTML = sug.map(p => `
        <button type="button" data-sug-sku="${esc(p.sku)}" class="w-full text-left px-3 py-2 hover:bg-teal-50 flex justify-between items-center gap-2">
          <span class="truncate font-semibold text-slate-800">${esc(p.name)}</span>
          <span class="font-mono text-[10px] text-teal-700 shrink-0">${esc(p.sku)} · ${money(p.price_without_iva)}</span>
        </button>
      `).join('');
      dd.classList.remove('hidden');
    } else {
      dd.classList.add('hidden');
    }
  });

  document.getElementById('autocompleteDropdown').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sug-sku]');
    if (!btn) return;
    document.getElementById('searchInput').value = btn.dataset.sugSku;
    state.query = btn.dataset.sugSku;
    state.page = 0;
    document.getElementById('autocompleteDropdown').classList.add('hidden');
    const portalBrandsStrip = document.getElementById('portalBrandsStrip');
  if (portalBrandsStrip && ProformaUI?.renderBrandShowcase) {
    portalBrandsStrip.innerHTML = ProformaUI.renderBrandShowcase({ compact: false });
  }

  renderResults();
  });

  ['filterCategory', 'filterBrand', 'filterTech', 'sortOrder'].forEach(id => {
    document.getElementById(id).addEventListener('change', (e) => {
      if (id === 'filterCategory') state.category = e.target.value;
      if (id === 'filterBrand') state.brand = e.target.value;
      if (id === 'filterTech') state.technology = e.target.value;
      if (id === 'sortOrder') state.sort = e.target.value;
      state.page = 0;
      const portalBrandsStrip = document.getElementById('portalBrandsStrip');
  if (portalBrandsStrip && ProformaUI?.renderBrandShowcase) {
    portalBrandsStrip.innerHTML = ProformaUI.renderBrandShowcase({ compact: false });
  }

  renderResults();
    });
  });

  document.getElementById('btnViewCompact').addEventListener('click', () => {
    state.view = 'compact';
    document.getElementById('btnViewCompact').className = 'px-3 py-1.5 rounded-lg font-bold bg-slate-900 text-white transition';
    document.getElementById('btnViewCards').className = 'px-3 py-1.5 rounded-lg font-bold text-slate-600 hover:text-slate-900 transition';
    const portalBrandsStrip = document.getElementById('portalBrandsStrip');
  if (portalBrandsStrip && ProformaUI?.renderBrandShowcase) {
    portalBrandsStrip.innerHTML = ProformaUI.renderBrandShowcase({ compact: false });
  }

  renderResults();
  });

  document.getElementById('btnViewCards').addEventListener('click', () => {
    state.view = 'cards';
    document.getElementById('btnViewCards').className = 'px-3 py-1.5 rounded-lg font-bold bg-slate-900 text-white transition';
    document.getElementById('btnViewCompact').className = 'px-3 py-1.5 rounded-lg font-bold text-slate-600 hover:text-slate-900 transition';
    const portalBrandsStrip = document.getElementById('portalBrandsStrip');
  if (portalBrandsStrip && ProformaUI?.renderBrandShowcase) {
    portalBrandsStrip.innerHTML = ProformaUI.renderBrandShowcase({ compact: false });
  }

  renderResults();
  });

  document.getElementById('btnPrevPage').addEventListener('click', () => { state.page--; renderResults(); });
  document.getElementById('btnNextPage').addEventListener('click', () => { state.page++; renderResults(); });

  document.getElementById('resultsContainer').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add-id]');
    if (!btn) return;
    const id = btn.dataset.addId;
    const qtyEl = document.querySelector(`[data-qty-input="${CSS.escape(id)}"]`);
    const addQty = Math.max(1, Math.min(9999, Math.floor(Number(qtyEl?.value) || 1)));
    state.cart.set(id, Math.min(9999, (state.cart.get(id) || 0) + addQty));
    renderCart();
  });

  document.getElementById('cartItemsContainer').addEventListener('change', (e) => {
    const inp = e.target.closest('[data-cart-qty]');
    if (!inp) return;
    const qty = Math.max(1, Math.min(9999, Math.floor(Number(inp.value) || 1)));
    state.cart.set(inp.dataset.cartQty, qty);
    renderCart();
  });

  document.getElementById('cartItemsContainer').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cart-del]');
    if (!btn) return;
    state.cart.delete(btn.dataset.cartDel);
    renderCart();
  });

  document.getElementById('btnClearCart').addEventListener('click', () => {
    state.cart.clear();
    renderCart();
  });

  document.getElementById('btnOpenBenefitsModal').addEventListener('click', () => {
    document.getElementById('modalBenefits').classList.remove('hidden');
  });
  document.getElementById('btnCloseBenefitsModal').addEventListener('click', () => {
    document.getElementById('modalBenefits').classList.add('hidden');
  });

  async function syncQuoteToRenderIfConfigured(requireContact = false) {
    if (!API_BASE) return null;
    const nameEl = document.getElementById('pfName');
    const phoneEl = document.getElementById('pfPhone');
    const cName = nameEl.value.trim();
    const cPhone = phoneEl.value.trim();
    if (!cName || !cPhone) {
      if (requireContact) {
        showToast('Completa Nombre y Teléfono para registrar la proforma en Hunluv Operaciones.', true);
        (!cName ? nameEl : phoneEl).focus();
      }
      return null;
    }

    if (!currentIdempotencyKey) {
      currentIdempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    const items = [];
    for (const [id, quantity] of state.cart.entries()) {
      const p = CATALOG.find(x => x.id === id);
      if (p) {
        items.push(p.is_custom
          ? { product_id: p.id, sku: p.sku, name: p.name, price_with_iva: p.price_with_iva, category: p.category, is_custom: true, quantity }
          : { product_id: p.id, sku: p.sku, quantity });
      }
    }
    try {
      const extras = getProformaExtras(getCartCalc());
      const baseNotes = document.getElementById('pfNotes').value.trim();
      const cType = document.getElementById('pfQuoteType')?.value || 'Mayorista';
      const cOperator = document.getElementById('pfOperator')?.value || 'Cliente Web';
      const extraTags = [
        `Tipo: ${cType}`,
        `Operario: ${cOperator}`,
        extras.laborWithIva > 0 ? `Mano de Obra: $${extras.laborFinalWithIva.toFixed(2)} (${extras.laborDiscountPct}% desc.)` : '',
        extras.shippingCost > 0 ? `Envío: $${extras.shippingCost.toFixed(2)}` : '',
        extras.hasExtendedWarranty ? 'Garantía Extendida 1 mes: $10.00' : ''
      ].filter(Boolean).join(' · ');
      const mergedNotes = [extraTags, baseNotes].filter(Boolean).join(' | ') || null;

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch(`${API_BASE}/api/wholesale/public/quotes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: ctrl.signal,
        body: JSON.stringify({
          idempotency_key: currentIdempotencyKey,
          client: {
            name: cName,
            business_name: document.getElementById('pfShop').value.trim() || null,
            phone: cPhone,
            email: document.getElementById('pfEmail').value.trim() || null,
            city: document.getElementById('pfCity').value.trim() || 'Quito',
            tax_id: document.getElementById('pfDocId').value.trim() || null,
            delivery_method: document.getElementById('pfDelivery').value,
            issued_by: cOperator,
            notes: mergedNotes
          },
          items
        })
      });
      clearTimeout(timer);
      const data = await res.json();
      if (data.success && data.quote?.quote_number) {
        currentProformaCode = data.quote.quote_number;
        currentQuotePersisted = true;
        document.getElementById('pfPreviewCode').textContent = currentProformaCode;
        const calc = getCartCalc();
        const extras = getProformaExtras(calc);
        const validity = ProformaUI.computeQuoteValidity(currentIssuedAtMs || Date.now(), 48);
        ProformaUI.trackAnalyticsEvent('quote_generated', {
          tier: calc.tier,
          references_count: calc.references_count,
          total_with_iva: extras.finalTotalWithExtras
        });
        const postEl = document.getElementById('pfPostSuccessMount');
        if (postEl) {
          postEl.innerHTML = ProformaUI.renderPostProformaSuccess({
            code: currentProformaCode,
            totalWithExtras: extras.finalTotalWithExtras,
            savingsWithIva: extras.totalSavingsWithIva,
            tierLabel: extras.isRetailOrService ? extras.cType : `${calc.tier} (${calc.discount_pct}%)`,
            validityLabel: validity.expiresLabel
          });
          postEl.classList.remove('hidden');
        }
        renderProformaPreview();
        if (!data.deduplicated) {
          showToast(`Proforma ${data.quote.quote_number} registrada en Hunluv Operaciones.`);
        }
        return data.quote;
      }
      if (data.error) {
        showToast(`No se pudo registrar en sistema: ${data.error}`, true);
      }
    } catch (err) {
      console.warn('[TABLETPC PRO] API Render temporalmente no disponible; usando proforma local:', err.message);
      showToast('No se pudo conectar con Hunluv Operaciones; usando proforma local.', true);
    }
    return null;
  }

  document.getElementById('btnOpenProformaModal').addEventListener('click', () => {
    if (state.cart.size === 0) return showToast('Agrega al menos un repuesto al pedido primero.', true);
    currentIdempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    currentIssuedAtMs = Date.now();
    currentQuotePersisted = false;
    currentProformaCode = `PRO-${ProformaUI.getGuayaquilDateStamp(new Date(currentIssuedAtMs))}-${String(Math.floor(100 + Math.random() * 900))}`;
    document.getElementById('pfPostSuccessMount')?.classList.add('hidden');
    const preview = renderProformaPreview();
    ProformaUI.trackAnalyticsEvent('quote_preview', {
      tier: preview.calc.tier,
      references_count: preview.calc.references_count,
      total_with_iva: preview.extras.finalTotalWithExtras
    });
    document.getElementById('modalProforma').classList.remove('hidden');
  });

  document.getElementById('pfDelivery').addEventListener('change', (e) => {
    if (e.target.value === 'Retiro en Sucursal 6 de Diciembre') {
      document.getElementById('pfShipping').value = '0.00';
    }
    renderProformaPreview();
  });

  const urlOperatorRaw = new URLSearchParams(window.location.search).get('operator') || '';
  const knownOperators = ['Alex', 'Nico', 'Kelly', 'Michael'];
  const matchedUrlOperator = knownOperators.find(op => urlOperatorRaw.toLowerCase().includes(op.toLowerCase()));
  const savedOperator = matchedUrlOperator || localStorage.getItem('tabletpc_pro_operator');
  if (savedOperator && document.getElementById('pfOperator')) {
    document.getElementById('pfOperator').value = savedOperator;
    if (matchedUrlOperator) localStorage.setItem('tabletpc_pro_operator', matchedUrlOperator);
  }
  document.getElementById('pfOperator')?.addEventListener('change', (e) => {
    localStorage.setItem('tabletpc_pro_operator', e.target.value);
    renderProformaPreview();
  });

  ['pfQuoteType', 'pfOperator', 'pfName', 'pfShop', 'pfPhone', 'pfCity', 'pfDocId', 'pfShipping', 'pfLaborDesc', 'pfLaborAmount', 'pfLaborDiscountPct', 'pfExtendedWarranty', 'pfNotes'].forEach(id => {
    document.getElementById(id).addEventListener('input', renderProformaPreview);
    document.getElementById(id).addEventListener('change', renderProformaPreview);
  });

  const closeProforma = () => document.getElementById('modalProforma').classList.add('hidden');
  document.getElementById('btnCloseProformaModal').addEventListener('click', closeProforma);
  document.getElementById('btnModifyOrder').addEventListener('click', closeProforma);

  document.getElementById('btnSaveProformaOnly').addEventListener('click', async () => {
    await syncQuoteToRenderIfConfigured(true);
  });

  document.getElementById('btnPrintProforma').addEventListener('click', async () => {
    await syncQuoteToRenderIfConfigured(false);
    window.print();
  });

  async function generateProformaPdfBlob(code) {
    if (typeof window.html2pdf !== 'function') return null;
    const srcEl = document.getElementById('printableProformaArea');
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:0;top:0;width:720px;background:#ffffff;z-index:-9999;pointer-events:none;margin:0;padding:0;';
    const clone = srcEl.cloneNode(true);
    clone.classList.add('tp-pdf-exporting');
    host.appendChild(clone);
    document.body.appendChild(host);
    try {
      const worker = window.html2pdf().set({
        margin: [6, 7, 6, 7],
        filename: `${code}.pdf`,
        image: { type: 'jpeg', quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: 0, x: 0, y: 0, width: 720, windowWidth: 720 },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(clone);
      return await worker.outputPdf('blob');
    } finally {
      host.remove();
    }
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function downloadProformaPdf() {
    await syncQuoteToRenderIfConfigured(true);
    const code = document.getElementById('pfPreviewCode').textContent || 'Proforma';
    const calc = getCartCalc();
    ProformaUI.trackAnalyticsEvent('quote_downloaded', {
      tier: calc.tier,
      references_count: calc.references_count,
      total_with_iva: calc.final_total_with_iva
    });
    const blob = await generateProformaPdfBlob(code);
    if (blob) {
      triggerBlobDownload(blob, `${code}.pdf`);
    } else {
      window.print();
    }
  }

  function returnToCatalogForNextTier() {
    const calc = getCartCalc();
    ProformaUI.trackAnalyticsEvent('next_tier_clicked', {
      tier: calc.tier,
      references_count: calc.references_count,
      total_with_iva: calc.final_total_with_iva
    });
    closeProforma();
    document.getElementById('searchInput')?.focus();
    showToast('Carrito conservado. Agrega más productos para mejorar tu beneficio.');
  }

  document.getElementById('btnDownloadProformaPdf').addEventListener('click', downloadProformaPdf);

  document.getElementById('btnCopyProformaSummary').addEventListener('click', async () => {
    await syncQuoteToRenderIfConfigured(false);
    const code = document.getElementById('pfPreviewCode').textContent;
    const msg = buildWhatsAppSummary(code, getCartCalc());
    navigator.clipboard.writeText(msg).then(() => showToast('Resumen copiado al portapapeles.'));
  });

  document.getElementById('btnShareProformaWa').addEventListener('click', async () => {
    await syncQuoteToRenderIfConfigured(true);
    const code = document.getElementById('pfPreviewCode').textContent || 'Proforma';
    const calc = getCartCalc();
    ProformaUI.trackAnalyticsEvent('whatsapp_clicked', {
      tier: calc.tier,
      references_count: calc.references_count,
      total_with_iva: calc.final_total_with_iva
    });
    const msg = buildWhatsAppSummary(code, calc);
    const pdfBlob = await generateProformaPdfBlob(code);

    if (pdfBlob && typeof File === 'function' && navigator.canShare) {
      const pdfFile = new File([pdfBlob], `${code}.pdf`, { type: 'application/pdf' });
      if (navigator.canShare({ files: [pdfFile] })) {
        try {
          await navigator.share({
            files: [pdfFile],
            title: `Proforma ${code}`,
            text: msg
          });
          showToast(`Proforma ${code}.pdf compartida con archivo adjunto.`);
          return;
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
      }
    }

    if (pdfBlob) {
      triggerBlobDownload(pdfBlob, `${code}.pdf`);
      showToast(`PDF ${code}.pdf descargado. Adjúntalo en la ventana de WhatsApp.`);
    }
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });

  document.getElementById('modalProforma').addEventListener('click', (e) => {
    const copyBankBtn = e.target.closest('[data-copy-bank]');
    if (copyBankBtn) {
      navigator.clipboard.writeText(copyBankBtn.dataset.copyBank).then(() => showToast('Cuenta bancaria copiada al portapapeles.'));
      return;
    }
    if (e.target.closest('#btnExploreNextTier') || e.target.closest('[data-cta-action="improve-tier"]')) {
      returnToCatalogForNextTier();
      return;
    }
    if (e.target.closest('[data-cta-action="confirm-wa"]')) {
      document.getElementById('btnShareProformaWa').click();
      return;
    }
    if (e.target.closest('[data-cta-action="download-pdf"]')) {
      downloadProformaPdf();
      return;
    }
    const postBtn = e.target.closest('[data-post-action]');
    if (!postBtn) return;
    const action = postBtn.dataset.postAction;
    if (action === 'wa') document.getElementById('btnShareProformaWa').click();
    else if (action === 'pdf') downloadProformaPdf();
    else if (action === 'improve' || action === 'continue') returnToCatalogForNextTier();
    else if (action === 'edit') document.getElementById('pfPostSuccessMount')?.classList.add('hidden');
    else if (action === 'copy') document.getElementById('btnCopyProformaSummary').click();
    else if (action === 'duplicate') {
      currentIdempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      currentIssuedAtMs = Date.now();
      currentQuotePersisted = false;
      currentProformaCode = `PRO-${ProformaUI.getGuayaquilDateStamp(new Date(currentIssuedAtMs))}-${String(Math.floor(100 + Math.random() * 900))}`;
      document.getElementById('pfPostSuccessMount')?.classList.add('hidden');
      ProformaUI.trackAnalyticsEvent('quote_duplicated', {
        tier: getCartCalc().tier,
        references_count: state.cart.size,
        total_with_iva: getCartCalc().final_total_with_iva
      });
      renderProformaPreview();
      showToast('Cotización duplicada con nuevo código. Puedes editarla y registrarla.');
    }
  });

  document.getElementById('btnRequestDistributor').addEventListener('click', () => {
    const calc = getCartCalc();
    const msg = `Hola Sucursal 6 de Diciembre, solicito negociación especial de Distribuidor para un pedido mayorista de ${money(calc.regular_subtotal_without_iva)} sin IVA (${calc.total_units} unidades).`;
    window.open(`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
  });

  const portalBrandsStrip = document.getElementById('portalBrandsStrip');
  if (portalBrandsStrip && ProformaUI?.renderBrandShowcase) {
    portalBrandsStrip.innerHTML = ProformaUI.renderBrandShowcase({ compact: false });
  }

  const customPanel = document.getElementById('customProductPanel');
  document.getElementById('btnToggleCustomProduct')?.addEventListener('click', () => {
    customPanel?.classList.toggle('hidden');
  });
  document.getElementById('btnCloseCustomProduct')?.addEventListener('click', () => {
    customPanel?.classList.add('hidden');
  });
  document.getElementById('btnAddCustomProduct')?.addEventListener('click', () => {
    const sku = (document.getElementById('cpSku')?.value || '').trim().toUpperCase();
    const name = (document.getElementById('cpName')?.value || '').trim();
    const priceWithIva = Math.round(Number(document.getElementById('cpPrice')?.value) * 100) / 100;
    const qty = Math.max(1, Math.min(9999, Math.floor(Number(document.getElementById('cpQty')?.value) || 1)));

    if (!sku) return showToast('Ingresa el Código / SKU del producto.', true);
    if (!name) return showToast('Ingresa la descripción del producto.', true);
    if (!Number.isFinite(priceWithIva) || priceWithIva <= 0) return showToast('Ingresa un valor con IVA mayor a $0.00.', true);

    const newProd = {
      id: `wcp-${sku}`,
      sku,
      name,
      category: 'Personalizado',
      brand: 'Genérico / Taller',
      price_with_iva: priceWithIva,
      is_custom: true
    };
    mergeCustomProductsIntoCatalog([newProd]);
    try {
      const existingLocal = JSON.parse(localStorage.getItem(STORAGE_CUSTOM_PRODS_KEY) || '[]').filter(x => x.sku !== sku);
      existingLocal.unshift(newProd);
      localStorage.setItem(STORAGE_CUSTOM_PRODS_KEY, JSON.stringify(existingLocal.slice(0, 100)));
    } catch {}

    const addedProd = CATALOG.find(x => x.sku === sku);
    if (addedProd) {
      state.cart.set(addedProd.id, Math.min(9999, (state.cart.get(addedProd.id) || 0) + qty));
      renderCart();
    }
    document.getElementById('cpSku').value = '';
    document.getElementById('cpName').value = '';
    document.getElementById('cpPrice').value = '';
    document.getElementById('cpQty').value = '1';
    customPanel?.classList.add('hidden');
    showToast(`Producto ${sku} agregado a la proforma y al catálogo.`);
  });

  async function loadQuoteFromUrlParam() {
    if (!API_BASE) return;
    const sp = new URLSearchParams(window.location.search);
    const quoteCode = sp.get('quote');
    if (!quoteCode) return;
    const autoDownload = sp.get('autoDownload') === '1' || sp.get('autoDownload') === 'true';
    try {
      const res = await fetch(`${API_BASE}/api/wholesale/public/quotes/${encodeURIComponent(quoteCode)}`);
      const data = await res.json();
      if (!data.success || !data.quote) {
        showToast(data.error || `No se encontró la proforma ${quoteCode}`, true);
        return;
      }
      const q = data.quote;
      state.cart.clear();
      const customItemsToMerge = [];
      for (const it of q.items || []) {
        const skuUpper = String(it.sku || '').trim().toUpperCase();
        let prod = CATALOG.find(p => p.sku.toUpperCase() === skuUpper);
        if (!prod) {
          customItemsToMerge.push({
            id: it.product_id || `wcp-${skuUpper}`,
            sku: skuUpper,
            name: it.name,
            price_with_iva: Number(it.price_with_iva || 0)
          });
        }
      }
      if (customItemsToMerge.length) {
        mergeCustomProductsIntoCatalog(customItemsToMerge);
      }
      for (const it of q.items || []) {
        const skuUpper = String(it.sku || '').trim().toUpperCase();
        const prod = CATALOG.find(p => p.sku.toUpperCase() === skuUpper);
        if (prod) {
          state.cart.set(prod.id, Math.max(1, Number(it.quantity || 1)));
        }
      }

      if (document.getElementById('pfQuoteType') && q.quote_type) document.getElementById('pfQuoteType').value = q.quote_type;
      if (document.getElementById('pfOperator') && q.issued_by) document.getElementById('pfOperator').value = q.issued_by;
      if (document.getElementById('pfName')) document.getElementById('pfName').value = q.customer_name || '';
      if (document.getElementById('pfShop')) document.getElementById('pfShop').value = q.business_name || '';
      if (document.getElementById('pfPhone')) document.getElementById('pfPhone').value = q.customer_phone || '';
      if (document.getElementById('pfCity')) document.getElementById('pfCity').value = q.customer_city || 'Quito';
      if (document.getElementById('pfDelivery') && q.delivery_method) document.getElementById('pfDelivery').value = q.delivery_method;
      if (document.getElementById('pfNotes')) document.getElementById('pfNotes').value = q.notes || '';
      if (document.getElementById('pfShipping')) document.getElementById('pfShipping').value = Number(q.shipping_cost || 0).toFixed(2);
      if (document.getElementById('pfExtendedWarranty')) document.getElementById('pfExtendedWarranty').checked = Boolean(q.extended_warranty);
      if (q.labor) {
        if (document.getElementById('pfLaborDesc')) document.getElementById('pfLaborDesc').value = q.labor.description || '';
        if (document.getElementById('pfLaborAmount')) document.getElementById('pfLaborAmount').value = Number(q.labor.amount_with_iva || 0).toFixed(2);
        if (document.getElementById('pfLaborDiscountPct')) document.getElementById('pfLaborDiscountPct').value = Number(q.labor.discount_pct || 0);
      }

      currentProformaCode = q.quote_number;
      currentQuotePersisted = true;
      currentIssuedAtMs = Date.parse(q.created_at) || Date.now();
      renderCart();
      renderProformaPreview();
      document.getElementById('modalProforma')?.classList.remove('hidden');
      showToast(`Proforma ${q.quote_number} cargada desde ChatGPT / Hunluv.`);

      if (autoDownload) {
        setTimeout(() => {
          downloadProformaPdf();
        }, 450);
      }
    } catch (_) {
      showToast('No se pudo cargar la proforma solicitada.', true);
    }
  }

  if (API_BASE) {
    fetch(`${API_BASE}/api/wholesale/public/custom-products`)
      .then(r => r.json())
      .then(d => {
        if (d.success && Array.isArray(d.items)) {
          mergeCustomProductsIntoCatalog(d.items);
          const addSku = new URLSearchParams(window.location.search).get('addSku');
          if (addSku) {
            const match = CATALOG.find(p => p.sku.toUpperCase() === addSku.trim().toUpperCase());
            if (match) {
              state.cart.set(match.id, Math.min(9999, (state.cart.get(match.id) || 0) + 1));
              renderCart();
              showToast(`Producto ${match.sku} cargado desde Hunluv Operaciones.`);
            }
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        loadQuoteFromUrlParam();
      });
  }

  renderResults();
  renderCart();
  if (window.lucide) window.lucide.createIcons();
})();

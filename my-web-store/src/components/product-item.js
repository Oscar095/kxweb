import { formatMoney } from '../utils/format.js';
import { bfBeforePrice } from '../utils/blackfriday.js?v=2';

// Tope de espera del bulk-inventory. La promesa global la crea cada página, pero no
// todas la resuelven; sin este tope una tarjeta se quedaría fija en "Consultando...".
const ESPERA_BULK_MS = 2500;

export function productItemTemplate(p) {
  const priceNum = (() => {
    const raw = p.price ?? p.precio ?? 0;
    const num = typeof raw === 'string' ? Number(raw.replace(/[^\d.-]/g, '')) : Number(raw);
    return Number.isFinite(num) ? num : 0;
  })();
  const cantidadNum = (() => {
    const raw = p.cantidad ?? p.Cantidad ?? p.cant ?? null;
    const n = raw == null ? null : (typeof raw === 'string' ? Number(raw.replace(/[^\d.-]/g, '')) : Number(raw));
    return Number.isFinite(n) ? n : null;
  })();
  const unitPrice = (() => {
    const uRaw = p.price_unit ?? p.precio_unitario ?? null;
    const u = uRaw == null ? null : (typeof uRaw === 'string' ? Number(uRaw.replace(/[^\d.-]/g, '')) : Number(uRaw));
    if (Number.isFinite(u)) return u;
    if (cantidadNum && priceNum) return priceNum / cantidadNum;
    return 0;
  })();
  const totalPerBox = cantidadNum ? (unitPrice * cantidadNum) : unitPrice;
  const totalConIva = Math.round(totalPerBox * 1.19);
  const imgSrc = (Array.isArray(p.images) && p.images[0]) || p.image || '/images/placeholder.svg';
  const qtyInputId = `v2-qty-${p.id}`;
  const skuAttr = p.codigo_siesa || p.sku || p.SKU || p.item_ext || p.codigo || '';
  const bfBefore = bfBeforePrice(totalConIva);

  return /* html */`
    <article class="v2-card reveal" data-id="${p.id}" data-sku="${skuAttr}" onclick="if(!event.target.closest('button') && !event.target.closest('input')) { window.location.href='/product?id=${p.id}'; }">
      <div class="v2-card-img-wrap">
        <div class="v2-oos-badge" style="display: none;">AGOTADO</div>
        <span class="bf-badge" aria-hidden="true">40%</span>
        <img class="product-img" src="${imgSrc}" alt="${p.name}" loading="lazy" onload="this.classList.add('loaded')" onerror="this.onerror=null;this.src='/images/placeholder.svg'">
        ${Array.isArray(p.images) && p.images.length > 1 ? `
          <button class="v2-img-nav prev">‹</button>
          <button class="v2-img-nav next">›</button>
        ` : ''}
      </div>

      <div class="v2-card-body">
        <h3 class="v2-card-name">${p.name}</h3>
        <div class="v2-card-price">
          <p class="price" data-base-price="${unitPrice}" data-cantidad="${cantidadNum ?? ''}" data-codigo="${skuAttr}">
            <span class="bf-price-old"><span class="bf-price-label">Antes</span>$${formatMoney(bfBefore)}</span>
            <span class="price-amount bf-price-now"><span class="bf-price-label">Ahora</span>$${formatMoney(totalConIva)}</span>
            <span class="price-unit">${cantidadNum ? '/ ' + new Intl.NumberFormat('es-CO').format(cantidadNum) + ' und caja' : '/ caja'}</span>
            <span class="iva-tag">IVA incluido</span>
          </p>
        </div>
      </div>

      <div class="v2-card-actions">
        <div class="qty-control-premium" style="width: 105px; flex-shrink: 0; height: 36px;">
          <button type="button" class="qty-btn qty-btn-minus">-</button>
          <input id="${qtyInputId}" type="number" class="v2-qty-input qty-input" min="1" value="1" data-dynamic-price="1" style="width: 33px; padding: 0; border: none; height: 100%;">
          <button type="button" class="qty-btn qty-btn-plus">+</button>
        </div>
        <button class="v2-add-btn add-to-cart" data-id="${p.id}"${skuAttr ? ' disabled data-verificando="1" title="Consultando inventario..."' : ''}>
          ${skuAttr ? 'Consultando...' : 'Agregar'}
        </button>
      </div>
    </article>
  `;
}

/**
 * Aplica el estilo de "No disponible" a una tarjeta de producto dada.
 * Se usa desde páginas que hacen su propio bulk-check (ej: search-page.js).
 * @param {HTMLElement} card - El elemento de la tarjeta de producto
 */
/**
 * Apply out of stock styles to a card element
 */
export function applyOutOfStockToCard(card) {
  if (!card) return;
  card.classList.add('is-out-of-stock', 'oos-applied');

  // 1. Badge ligero
  const badge = card.querySelector('.v2-oos-badge') || card.querySelector('.out-of-stock-badge');
  if (badge) {
    badge.textContent = 'No disponible';
    badge.style.cssText = `
      display: block !important;
      visibility: visible !important;
      opacity: 1 !important;
      background: #ef4444 !important;
      color: #fff !important;
      padding: 2px 8px !important;
      border-radius: 4px !important;
      font-size: 11px !important;
      position: absolute !important;
      top: 5px !important;
      left: 5px !important;
      z-index: 100 !important;
      text-transform: uppercase !important;
    `;
  }

  // 2. Imagen (solo opacidad suave)
  const img = card.querySelector('.product-img') || card.querySelector('.bs-card-img') || card.querySelector('img');
  if (img) {
    img.style.setProperty('opacity', '0.7', 'important');
    img.style.setProperty('filter', 'none', 'important');
  }

  // 3. Botón desactivado
  const btn = card.querySelector('.add-to-cart') || card.querySelector('.v2-add-btn') || card.querySelector('button');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = 'No disponible';
    btn.style.cssText = `
      background-color: #f5f5f5 !important;
      color: #aaa !important;
      cursor: not-allowed !important;
      border: 1px solid #eee !important;
      box-shadow: none !important;
      pointer-events: none !important;
    `;
  }
}

export function attachDynamicPriceBehavior(rootEl) {
  if (!rootEl) return;
  const skuAttr = rootEl.getAttribute('data-sku');

  if (skuAttr) {
    const productId = Number(rootEl.dataset.id);

    const applyOutOfStock = () => {
      applyOutOfStockToCard(rootEl);
    };

    // El botón nace deshabilitado con "Consultando...". Sólo se habilita cuando el
    // inventario confirma existencia: antes se renderizaba disponible y se apagaba
    // después, lo que hacía parpadear "Agregar" en cada tarjeta durante la consulta.
    const marcarDisponible = () => {
      const btn = rootEl.querySelector('.add-to-cart');
      if (!btn) return;
      btn.disabled = false;
      btn.removeAttribute('data-verificando');
      btn.textContent = 'Agregar';
      btn.title = '';
    };

    // Non-blocking stock check: espera al bulk-inventory antes de decidir.
    // Esto evita la race condition donde el caché aún no está listo y se asume 'Agotado'.
    const checkStock = async () => {
      try {
        // Se espera la consulta masiva de la página en vez de pedir una por tarjeta,
        // pero con un tope: hay páginas que crean la promesa y nunca la resuelven.
        if (window._inventoryReady) {
          try {
            await Promise.race([
              window._inventoryReady,
              new Promise(resolve => setTimeout(resolve, ESPERA_BULK_MS))
            ]);
          } catch { /* se cae a la consulta individual */ }
        }
        const cache = window._inventoryCache;

        // Si el caché ya tiene este producto, usarlo directamente (sin fetch)
        if (cache && cache.has(productId)) {
          if (cache.get(productId) !== 'disponible') applyOutOfStock();
          else marcarDisponible();
          return;
        }

        // Fallback: individual check
        try {
          const sku = (rootEl.getAttribute('data-sku') || '').trim();
          if (!sku) return;
          const r = await fetch(`/api/inventario/${encodeURIComponent(sku)}`);
          // Aun si el status es 502, el body puede traer { estado: 'Agotado' }
          const data = await r.json().catch(() => ({}));
          const estado = (data && (data.estado || data.status || '')).toString();

          if (estado !== 'En Existencia') {
            applyOutOfStock();
            if (cache) {
              cache.set(productId, 'no-disponible');
              window.dispatchEvent(new CustomEvent('inventory-updated', { detail: { productId, status: 'no-disponible' } }));
            }
          } else {
            marcarDisponible();
            if (cache) {
              cache.set(productId, 'disponible');
              window.dispatchEvent(new CustomEvent('inventory-updated', { detail: { productId, status: 'disponible' } }));
            }
          }
        } catch {
          // Si no se pudo consultar, no se deja el botón colgado en "Consultando...".
          applyOutOfStock();
        }
      } catch (e) {
        // Error inesperado — no marcar como agotado
        console.warn('[checkStock] Error inesperado:', e);
      }
    };
    checkStock();
  }

  const qtyInput = rootEl.querySelector('.v2-qty-input[data-dynamic-price], .qty-input[data-dynamic-price]');
  const priceEl = rootEl.querySelector('.price');
  if (!qtyInput || !priceEl) return;
  
  const skuAttrFromRoot = rootEl.getAttribute('data-sku');
  const codigo = priceEl.getAttribute('data-codigo') || skuAttrFromRoot;
  if (!codigo) return;

  let controller = null;
  const upbStr = priceEl.getAttribute('data-cantidad');
  const BOX_SIZE = (Number.isFinite(Number(upbStr)) && Number(upbStr) > 0) ? Number(upbStr) : 1000;
  const fmt = (n) => new Intl.NumberFormat('es-CO').format(Math.round(n));

  qtyInput.addEventListener('keydown', (e) => {
    const blocked = ['.', ',', 'e', 'E', '+', '-'];
    if (blocked.includes(e.key)) e.preventDefault();
  });
  qtyInput.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text') || '';
    const digits = text.replace(/\D+/g, '');
    qtyInput.value = digits || '1';
    qtyInput.dispatchEvent(new Event('input', { bubbles: true }));
  });

  function sanitizeToInteger() {
    let v = String(qtyInput.value || '').replace(/\D+/g, '');
    if (v === '' || v === '0') v = '1';
    qtyInput.value = v;
    return Number(v);
  }

  function renderUnitBoxPrice(data, fallbackBase) {
    let unitario = Number(data?.precioUnitario);
    if (!Number.isFinite(unitario) || unitario <= 0) {
      const totalEscalon = Number(data?.precio);
      const escalon = Number(data?.escalonUsado);
      if (Number.isFinite(totalEscalon) && Number.isFinite(escalon) && escalon > 0) {
        unitario = (totalEscalon / escalon);
      } else {
        unitario = Number(fallbackBase);
      }
    }
    const precioCaja = unitario * BOX_SIZE;
    const precioConIva = Math.round(precioCaja * 1.19);
    const hasCantidad = !!priceEl.getAttribute('data-cantidad');
    const labelTexto = hasCantidad ? '/ ' + new Intl.NumberFormat('es-CO').format(BOX_SIZE) + ' und caja' : '/ caja';
    const bfBefore = bfBeforePrice(precioConIva);
    priceEl.innerHTML = `<span class="bf-price-old"><span class="bf-price-label">Antes</span>$${fmt(bfBefore)}</span> <span class="price-amount bf-price-now"><span class="bf-price-label">Ahora</span>$${fmt(precioConIva)}</span> <span class="price-unit">${labelTexto}</span> <span class="iva-tag">IVA incluido</span>`;
    priceEl.dataset.precioCaja = String(precioCaja);
    if (data?.escalonUsado) {
      priceEl.dataset.dynamicEscalon = String(data.escalonUsado);
    }
  }

  async function recalc() {
    const mult = sanitizeToInteger();
    if (!Number.isFinite(mult) || mult <= 0) return;
    try {
      if (controller) controller.abort();
      controller = new AbortController();
      priceEl.classList.add('loading');
      const r = await fetch(`/api/precio?codigo=${encodeURIComponent(codigo)}&n=${encodeURIComponent(mult)}`, {
        signal: controller.signal
      });
      const base = priceEl.getAttribute('data-base-price') || '0';
      if (!r.ok) {
        try { await r.json(); } catch { }
        renderUnitBoxPrice(null, base);
        priceEl.classList.remove('loading');
        return;
      }
      const data = await r.json();
      renderUnitBoxPrice(data, base);
      priceEl.classList.remove('loading');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      const base = priceEl.getAttribute('data-base-price') || '0';
      renderUnitBoxPrice(null, base);
      priceEl.classList.remove('loading');
    }
  }

  let localStock = null;
  let stockFetched = false;

  const validateLimit = () => {
    const btn = rootEl.querySelector('.add-to-cart');
    if (!btn || localStock === null) return;
    
    // Si la API arrojó NaN o falta inventario (y no está Agotado), asumimos ilimitado.
    if (!Number.isFinite(localStock)) {
      btn.disabled = false;
      btn.textContent = 'Agregar';
      btn.style.setProperty('opacity', '1', 'important');
      btn.style.setProperty('pointer-events', 'auto', 'important');
      btn.style.cursor = 'pointer';
      return;
    }

    const upbStr = priceEl?.getAttribute('data-cantidad');
    const upb = (Number.isFinite(Number(upbStr)) && Number(upbStr) > 0) ? Number(upbStr) : 1000;
    const req = sanitizeToInteger() * upb;

    if (req > localStock) {
      btn.disabled = true;
      btn.textContent = 'Agotado';
      btn.style.setProperty('opacity', '0.5', 'important');
      btn.style.setProperty('pointer-events', 'none', 'important');
      btn.style.cursor = 'not-allowed';
    } else {
      btn.disabled = false;
      btn.textContent = 'Agregar';
      btn.style.setProperty('opacity', '1', 'important');
      btn.style.setProperty('pointer-events', 'auto', 'important');
      btn.style.cursor = 'pointer';
    }
  };

  qtyInput.addEventListener('input', () => {
    sanitizeToInteger();
    clearTimeout(qtyInput._tTimer);
    qtyInput._tTimer = setTimeout(recalc, 180);

    const skuAttr = rootEl.getAttribute('data-sku') || priceEl?.getAttribute('data-codigo');
    if (skuAttr && !stockFetched) {
      stockFetched = true;
      fetch(`/api/inventario/${encodeURIComponent(skuAttr)}`).then(r => r.json()).then(data => {
        if (data && data.estado === 'En Existencia') {
          localStock = Number(data.inventario);
        } else if (data && data.estado === 'Agotado') {
          localStock = 0;
        } else {
          localStock = NaN; // Sin cantidad específica, sin límite simulado.
        }
        validateLimit();
      }).catch(() => {
        localStock = NaN;
        validateLimit();
      });
    } else {
      validateLimit();
    }
  });

  recalc();
}

if (typeof window !== 'undefined' && !window._qtyStepperGlobalListener) {
  window._qtyStepperGlobalListener = true;
  document.addEventListener('click', (e) => {
    const control = e.target.closest('.qty-control-premium');
    if (control) {
      e.stopPropagation();
      const minus = e.target.closest('.qty-btn-minus');
      const plus = e.target.closest('.qty-btn-plus');
      if (minus) {
        const input = minus.parentElement.querySelector('input');
        if (input) {
          input.value = Math.max(1, Number(input.value) - 1);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      } else if (plus) {
        const input = plus.parentElement.querySelector('input');
        if (input) {
          input.value = Number(input.value) + 1;
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    }
  });
}


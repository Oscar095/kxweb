import { renderHeader } from './components/header.js?v=999';
import { renderProducts } from './components/product-list.js';
import { applyOutOfStockToCard } from './components/product-item.js';
import { attachDynamicPriceBehavior } from './components/product-item.js';
import { renderCartDrawer } from './components/cart-drawer.js';
import { cartService } from './services/cart-service.js';
import { formatMoney } from './utils/format.js';
import { bfBeforePrice } from './utils/blackfriday.js?v=2';

console.log('[KosXpress] app.js?v=38.0 (módulo) cargado');
window._inventoryCache = window._inventoryCache || new Map();

function renderBestSellers(products, mount) {
  if (!mount || !products.length) return;
  mount.innerHTML = products.map((p, idx) => {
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
    const skuAttr = p.codigo_siesa || p.sku || p.SKU || p.item_ext || p.codigo || '';
    const bfBefore = bfBeforePrice(totalConIva);
    return `
      <article class="bs-card" data-id="${p.id}" data-sku="${skuAttr}" style="opacity:1;">
        <div class="bs-card-visual" style="position:relative; cursor:pointer;" onclick="if(!event.target.closest('button') && !event.target.closest('input')) { window.location.href='/product?id=${p.id}'; }">
          <div class="out-of-stock-badge" style="display: none; position: absolute; bottom: 8px; right: 8px; background-color: var(--secondary, #f28c30); color: #fff; padding: 4px 10px; border-radius: 6px; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.5px; z-index: 2; pointer-events: none; text-transform: uppercase; box-shadow: 0 2px 8px rgba(0,0,0,0.15);">No disponible</div>
          <span class="bs-card-rank">#${idx + 1}</span>
          <span class="bf-badge" aria-hidden="true">40%</span>
          <img class="bs-card-img" src="${imgSrc}" alt="${p.name}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='/images/placeholder.svg'">
          <span class="bs-card-flame">🔥</span>
        </div>
        <div class="bs-card-body">
          <a href="/product?id=${p.id}" class="bs-card-name-link">
            <h3 class="bs-card-name">${p.name}</h3>
          </a>
          <p class="price bs-card-price" data-base-price="${unitPrice}" data-cantidad="${cantidadNum ?? ''}" data-codigo="${skuAttr}">
            <span class="bf-price-old"><span class="bf-price-label">Antes</span>$${formatMoney(bfBefore)}</span>
            <span class="bf-price-now"><span class="bf-price-label">Ahora</span>$${formatMoney(totalConIva)}</span><span class="bs-per-box"> / caja</span> <span style="font-size:0.65rem;color:#4CAF50;font-weight:600;">IVA incluido</span>
          </p>
          <div class="bs-card-actions">
            <div class="qty-control-premium" style="width: 105px; flex-shrink: 0; height: 36px;">
              <button type="button" class="qty-btn qty-btn-minus">-</button>
              <input id="bs-qty-${p.id}" type="number" class="qty-input" min="1" step="1" inputmode="numeric" pattern="[0-9]*" value="1" aria-label="Cantidad" data-dynamic-price="1" style="width: 33px; padding: 0;">
              <button type="button" class="qty-btn qty-btn-plus">+</button>
            </div>
            <button class="add-to-cart bs-add-btn btn-primary" data-id="${p.id}"${skuAttr ? ' disabled title="Consultando inventario..."' : ''}>${skuAttr ? 'Consultando...' : 'Agregar'}</button>
          </div>
        </div>
      </article>
    `;
  }).join('');

  const items = Array.from(mount.querySelectorAll('.bs-card'));

  // Bulk inventory check for best sellers (non-blocking)
  const bsSkus = items.map(it => it.getAttribute('data-sku')).filter(Boolean);
  if (bsSkus.length > 0) {
    fetch('/api/inventario-bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ skus: [...new Set(bsSkus)] })
    }).then(r => r.ok ? r.json() : {}).then(data => {
      // Las tarjetas nacen con el botón en "Consultando...": aquí se resuelve a
      // disponible o agotado. Nunca se muestran como disponibles antes de saberlo.
      items.forEach(it => {
        const sku = it.getAttribute('data-sku');
        if (!sku) return;
        const inv = data[sku];
        // Solo marcar como agotado si la respuesta es positiva Y dice "Agotado".
        // Si no hay info (inv undefined) no se alarma al usuario.
        const isOk = (inv && inv.estado === 'En Existencia');
        const btn = it.querySelector('.add-to-cart');
        if (inv && !isOk) {
          applyOutOfStockToCard(it);
        } else if (btn) {
          // El botón nace en "Consultando...": aquí se habilita.
          btn.disabled = false;
          btn.textContent = 'Agregar';
          btn.title = '';
        }
      });
    }).catch(() => {
      // Si la consulta falla no se deja el botón colgado en "Consultando...".
      items.forEach(it => applyOutOfStockToCard(it));
    });
  }

  items.forEach(it => {
    attachDynamicPriceBehavior(it);
  });
}

async function init() {
  try {
    const headerMount = document.getElementById('site-header');
    if (headerMount) renderHeader(headerMount);

    const drawerMount = document.getElementById('cart-drawer');
    if (drawerMount) renderCartDrawer(drawerMount);

    // Rotator carousel moved after product fetch

    console.log('Fetch: cargando ./data/products.json ... desde', location.href);
    const [resProd, resCat] = await Promise.all([
      fetch('/api/products'),
      fetch('/api/categories')
    ]);

    if (!resProd.ok) throw new Error(`Error al cargar productos: ${resProd.status}`);
    const allProducts = await resProd.json();
    const products = allProducts.filter(p => p.habilitado !== false && p.habilitado !== 0);
    const categories = resCat.ok ? await resCat.json() : [];

    // Bulk inventory check para todos los productos y llenar el caché local
    const getSku = (p) => (p.codigo_siesa || p.sku || p.SKU || p.item_ext || p.codigo || '').toString().trim();
    const allSkus = products.map(getSku).filter(Boolean);

    if (allSkus.length > 0) {
      console.log('[KosXpress] Iniciando bulk inventory check para', allSkus.length, 'SKUs');
      fetch('/api/inventario-bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skus: [...new Set(allSkus)] })
      })
        .then(async r => {
          const data = await r.json();
          console.log('[KosXpress] Bulk inventory data recibida:', Object.keys(data).length, 'items');

          products.forEach(p => {
            const sku = getSku(p);
            const inv = data[sku];
            if (inv) {
              const isOk = (inv.estado === 'En Existencia');
              // Si el estado no es "En Existencia", lo marcamos como agotado (incluyendo casos de error upstream)
              if (!isOk) {
                window._inventoryCache.set(Number(p.id), 'no-disponible');
              } else {
                window._inventoryCache.set(Number(p.id), 'disponible');
              }
            }
          });

          // Aplicar estilos a tarjetas ya renderizadas (Best Sellers)
          const currentCards = document.querySelectorAll('.v2-card, .bs-card');
          console.log('[KosXpress] Aplicando estilos a', currentCards.length, 'tarjetas existentes');
          currentCards.forEach(card => {
            const pid = Number(card.dataset.id);
            if (window._inventoryCache.get(pid) === 'no-disponible') {
              applyOutOfStockToCard(card);
            }
          });
        })
        .catch(err => console.error('[KosXpress] Error en bulk inventory check:', err));
    }

    const productsMount = document.getElementById('products');
    const categoryHub = document.getElementById('category-grid');
    const catalogNav = document.getElementById('catalog-nav');
    const btnBack = document.getElementById('btn-back-categories');
    const catalogTitle = document.getElementById('current-category-title');

    // Populate Best Sellers
    const bestSellersGrid = document.getElementById('best-sellers-grid');
    if (bestSellersGrid && products.length > 0) {
      let bsProducts = products.filter(p => p.image && !p.image.includes('placeholder')).slice(0, 4);
      if (bsProducts.length < 4) {
        bsProducts.push(...products.slice(0, 4 - bsProducts.length));
      }
      renderBestSellers(bsProducts, bestSellersGrid);
    }

    // Hero Product Rotator - Use predefined HTML items
    const rotatorContainer = document.querySelector('.product-rotator');
    if (rotatorContainer) {
      const newRotatorItems = document.querySelectorAll('.rotator-item');
      if (newRotatorItems.length > 1) {
        let currentIdx = 0;
        setInterval(() => {
          const currentItem = newRotatorItems[currentIdx];
          currentItem.classList.remove('active');
          currentItem.classList.add('exiting');
          setTimeout(() => {
            currentItem.classList.remove('exiting');
          }, 800);

          currentIdx = (currentIdx + 1) % newRotatorItems.length;
          const nextItem = newRotatorItems[currentIdx];
          nextItem.classList.remove('exiting');
          setTimeout(() => {
            nextItem.classList.add('active');
          }, 100);
        }, 4000);
      }
    }

    // Helper: find DB category by nombre or descripcion (case-insensitive)
    const findCategory = (name) => {
      const q = String(name || '').trim().toLowerCase();
      return categories.find(c =>
        String(c.nombre || '').toLowerCase() === q ||
        String(c.descripcion || '').toLowerCase() === q
      ) || null;
    };

    // Funciones de navegación (SPA mode)
    // Matcher: filters products by DB category ID (no fuzzy text)
    window.pMatcher = (p, cQuery) => {
      const catNameLower = String(cQuery || '').trim().toLowerCase();
      // Exact match by category_name (c.descripcion from DB)
      if (String(p.category_name || '').toLowerCase() === catNameLower) return true;
      // Match via DB category ID
      const matchedCat = findCategory(cQuery);
      if (matchedCat && String(p.category) === String(matchedCat.id)) return true;
      return false;
    };

    const showCategories = () => {
      if (productsMount) productsMount.style.display = 'none';
      if (catalogNav) catalogNav.style.display = 'none';
      if (categoryHub) {

        // Categorías solicitadas por el cliente mapeadas a imágenes y rutas id
        // Categorías solicitadas por el cliente mapeadas a imágenes
        const userCategories = [
          { id: "Bebidas calientes", nombre: "Bebidas calientes", img: "https://datalakekos.blob.core.windows.net/images/site-assets/bebidashot.webp" },
          { id: "Bebidas Frías", nombre: "Bebidas Frías", img: "https://datalakekos.blob.core.windows.net/images/products/1769629716983-obzb88-bf.jpg" },
          { id: "Contenedores", nombre: "Contenedores", img: "https://datalakekos.blob.core.windows.net/images/products/1769629736581-hmztu7-contenedores.jpg" },
          { id: "Empaques", nombre: "Empaques", img: "https://datalakekos.blob.core.windows.net/images/products/1769629749077-mg4feg-empaques.jpg" },
          { id: "Platos", nombre: "Platos", img: "https://datalakekos.blob.core.windows.net/images/products/1769629764583-4y38gx-platos.jpg" },
          { id: "Porta vasos", nombre: "Porta vasos", img: "https://datalakekos.blob.core.windows.net/images/products/1769629787369-kao1o8-porta-vasos.jpg" },
          { id: "Tapas para Contenedores", nombre: "Tapas para Contenedores", img: "https://datalakekos.blob.core.windows.net/images/products/1769629814468-tugjuk-tapascontenedores.jpg" },
          { id: "Tapas para Vasos", nombre: "Tapas para Vasos", img: "https://datalakekos.blob.core.windows.net/images/products/1769629834934-5ceoiw-tapasvaso.jpg" },
          { id: "Accesorios", nombre: "Accesorios", img: "https://datalakekos.blob.core.windows.net/images/products/1772141806562-oycteh-accesorios.png" }
        ];

        // Cambiamos wrapper base
        categoryHub.className = "category-hub-modern container";
        categoryHub.style.display = 'block';

        categoryHub.innerHTML = `
          <div class="category-grid-modern" id="cat-grid">
            ${userCategories.map(c => {
          const displayImg = c.img;
          const imagesJson = JSON.stringify([c.img]).replace(/"/g, '&quot;');

          return `
              <div class="category-card-modern" data-cat="${c.id}">
                <div class="cat-card-bg">
                  <img src="${displayImg}" alt="${c.nombre}" loading="lazy" draggable="false" class="cat-hero-img" data-images="${imagesJson}">
                  <div class="cat-card-overlay"></div>
                </div>
                <div class="cat-card-content">
                  <h3>${c.nombre}</h3>
                  <span class="btn-explore-pill">Explorar &rarr;</span>
                </div>
              </div>
            `}).join('')}
          </div>
        `;

        // Obtener elementos recién creados buscando DENTRO de categoryHub
        const track = categoryHub.querySelector('#cat-grid');

        // Las imágenes de las categorías se mantienen estáticas, no se rotan.
      }
    };

    const showProducts = (catVal) => {
      if (categoryHub) categoryHub.style.display = 'none';
      if (catalogNav) {
        catalogNav.style.display = 'flex';
        // Attempt to find the full category name if catVal is an id
        const staticCat = userCategories && userCategories.find(c => String(c.id) === String(catVal));
        const foundCat = categories.find(c => String(c.id) === String(catVal) || String(c.nombre) === String(catVal) || (staticCat && String(c.descripcion).toLowerCase() === staticCat.nombre.toLowerCase()));

        catalogTitle.textContent = staticCat ? staticCat.nombre : ((foundCat && foundCat.descripcion) ? foundCat.descripcion : (catVal || 'Resultados de Búsqueda'));

        const descEl = document.getElementById('current-category-desc');
        if (descEl) {
          if (foundCat && foundCat.descripcion) {
            descEl.textContent = foundCat.descripcion;
            descEl.style.display = 'block';
          } else {
            descEl.style.display = 'none';
          }
        }
      }
      if (productsMount) {
        const filtered = catVal ? products.filter(p => window.pMatcher(p, catVal)) : products;
        if (filtered.length === 0) {
          productsMount.style.display = 'block';
          productsMount.innerHTML = `
            <div style="text-align:center; padding: 60px 24px; width: 100%; grid-column: 1 / -1;">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 64px; height: 64px; color: var(--muted); margin-bottom: 16px; margin: 0 auto; display: block;">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
              </svg>
              <h3 style="font-size: 1.5rem; color: var(--text-main); margin-bottom: 8px;">Sin disponibilidad</h3>
              <p style="color: var(--muted); font-size: 1.1rem;">En este momento no hay disponibilidad de estos productos.</p>
            </div>
          `;
        } else {
          productsMount.style.display = 'grid';
          renderProducts(filtered, productsMount);
        }
      }
    };

    // Inicializar con categorías si existen, si no con todos los productos
    if (categories.length > 0 && categoryHub) {
      showCategories();

      // Manejo click de categoría
      categoryHub.addEventListener('click', (e) => {
        const card = e.target.closest('.category-card-modern');
        if (!card) return;
        const cat = card.dataset.cat;
        window.location.href = '/products?cat=' + encodeURIComponent(cat);
      });

      // Manejo botón volver
      btnBack?.addEventListener('click', () => {
        const searchInput = document.getElementById('search-input');
        if (searchInput) searchInput.value = '';
        showCategories();
        document.getElementById('catalog').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } else if (productsMount) {
      renderProducts(products, productsMount);
    }

    // Toast notification system
    const showToast = (msg, type = 'success') => {
      let root = document.getElementById('toast-root');
      if (!root) {
        root = document.createElement('div');
        root.id = 'toast-root';
        document.body.appendChild(root);
      }
      const toast = document.createElement('div');
      toast.className = type === 'error' ? 'toast-error' : 'toast-success';
      toast.textContent = msg;

      root.appendChild(toast);

      // Trigger animation
      setTimeout(() => toast.classList.add('visible'), 10);

      setTimeout(() => {
        toast.classList.remove('visible');
        setTimeout(() => toast.remove(), 400);
      }, 3500);
    };

    // Delegado: manejar clicks "Agregar" y leer cantidad del input
    document.addEventListener('click', async (e) => {
      const btn = e.target.closest('.add-to-cart');
      if (!btn || btn.disabled) return;
      const id = Number(btn.dataset.id);
      const product = products.find(p => p.id === id);
      if (!product) return;
      const card = btn.closest('.v2-card') || btn.closest('.product') || btn.closest('.bs-card');
      const qtyInput = card?.querySelector('.qty-input');
      const qty = Math.max(1, Number(qtyInput?.value) || 1);

      const sku = (product.codigo_siesa || product.sku || product.SKU || product.item_ext || '').toString().trim();

      const onAddSuccess = () => {
        cartService.add(product, qty);
        btn.classList.add('added');
        showToast('Agregado exitosamente');
        setTimeout(() => btn.classList.remove('added'), 350);
      };

      const setBtnLoading = (loading) => {
        btn.disabled = loading;
        btn.textContent = loading ? '...' : 'Agregar';
      };

      if (!sku) {
        // No sku means we can't check inventory, just allow it
        onAddSuccess();
        return;
      }

      try {
        setBtnLoading(true);
        const r = await fetch(`/api/inventario/${encodeURIComponent(sku)}`);
        if (!r.ok) throw new Error('inventario_error');
        const data = await r.json();
        const estado = (data && (data.estado || data.status || '')).toString();
        const inventarioExistencia = Number(data?.inventario);

        if (estado !== 'En Existencia') {
          showToast('Producto agotado', 'error');
          return;
        }

        // Validate units. Las unidades por caja vienen del servidor (resueltas contra la
        // BD); el dato local es respaldo. Si no se conocen no se inventa 1000, porque eso
        // marcaba como agotados productos que sí tenían existencia.
        const rawUnits = data?.unidades_por_caja ?? product.cantidad ?? product.Cantidad ?? null;
        const unitsPerBox = Number(rawUnits) > 0 ? Number(rawUnits) : null;

        if (unitsPerBox && Number.isFinite(inventarioExistencia) && qty * unitsPerBox > inventarioExistencia) {
          showToast('Producto agotado', 'error');
          return;
        }

        onAddSuccess();
      } catch (err) {
        console.error('Error checando inventario', err);
        // Fallback if network issue
        showToast('Producto agotado', 'error');
      } finally {
        setBtnLoading(false);
      }
    });

    // Delegado: navegación de imágenes (prev/next) por tarjeta
    document.addEventListener('click', (e) => {
      const prev = e.target.closest('.img-prev');
      const next = e.target.closest('.img-next');
      const nav = prev || next;
      if (!nav) return;
      e.preventDefault();
      e.stopPropagation();
      const card = nav.closest('.product');
      const id = Number(card?.dataset.id);
      const product = products.find(p => p.id === id);
      if (!product) return;
      const imgs = Array.isArray(product.images) && product.images.length ? product.images : [product.image];
      const wrap = card.querySelector('.product-img-wrap');
      const imgEl = card.querySelector('.product-img');
      let idx = Number(wrap?.dataset.index || 0);
      if (prev) idx = (idx - 1 + imgs.length) % imgs.length;
      if (next) idx = (idx + 1) % imgs.length;
      if (wrap) wrap.dataset.index = String(idx);
      if (imgEl) imgEl.src = imgs[idx] || '/images/placeholder.svg';
    });

    // search filter (global event dispatched from header)
    window.addEventListener('search', (e) => {
      const q = (e.detail || '').toLowerCase();
      if (!q) {
        if (categories.length > 0) showCategories();
        else renderProducts(products, productsMount);
        return;
      }
      const filtered = products.filter(p => {
        const pName = (p.name || '').toLowerCase();
        const pCat = String(p.category_name || p.category_nombre || p.category_desc || p.category || '').toLowerCase();
        return pName.includes(q) || pCat.includes(q);
      });
      if (categoryHub) categoryHub.style.display = 'none';
      if (catalogNav) {
        catalogNav.style.display = 'flex';
        catalogTitle.textContent = 'Resultados de Búsqueda';
        const descEl = document.getElementById('current-category-desc');
        if (descEl) descEl.style.display = 'none';
      }
      if (filtered.length === 0) {
        productsMount.style.display = 'block';
        productsMount.innerHTML = `
          <div style="text-align:center; padding: 60px 24px; width: 100%; grid-column: 1 / -1;">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 64px; height: 64px; color: var(--muted); margin-bottom: 16px; margin: 0 auto; display: block;">
              <circle cx="12" cy="12" r="10"></circle>
              <line x1="12" y1="8" x2="12" y2="12"></line>
              <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
            <h3 style="font-size: 1.5rem; color: var(--text-main); margin-bottom: 8px;">Sin disponibilidad</h3>
            <p style="color: var(--muted); font-size: 1.1rem;">En este momento no hay disponibilidad de estos productos.</p>
          </div>
        `;
      } else {
        productsMount.style.display = 'grid';
        renderProducts(filtered, productsMount);
      }
    });

  } catch (err) {
    console.error('Error en init():', err);
    const mount = document.getElementById('products') || document.body;
    mount.innerHTML = `<div style="color:red;padding:16px">Error al cargar productos: ${err.message}</div>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const main = document.querySelector('main');
  if (main && !document.querySelector('.hero')) {
    const hero = document.createElement('section');
    hero.id = 'hero';
    hero.className = 'hero';
    hero.innerHTML = `
      <div class="hero-inner">
        <!-- Puedes agregar aquí un título o slogan si lo deseas -->
      </div>
    `;
    main.insertBefore(hero, main.firstChild);
  }
});

init();

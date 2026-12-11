// Modo Black Friday: activa el tema y los descuentos visuales de la tienda
// durante una ventana de fechas fija. No modifica el precio real que se cobra:
// el precio "ahora" sigue siendo el precio normal de catálogo; el precio
// "antes" es solo una referencia inflada para mostrar el -40% tachado.

export const BF_CONFIG = {
  // Interruptor maestro: mientras esté en false, Black Friday queda
  // completamente apagado — sin importar la fecha, ?bf=1 en la URL o
  // cualquier localStorage de pruebas que haya quedado guardado en algún
  // navegador. Todo el código y los estilos quedan intactos en el repo,
  // listos para la próxima campaña: solo hay que poner esto en true y
  // actualizar las fechas de abajo.
  enabled: false,
  start: '2026-11-27T00:00:00-05:00', // 27 nov 12:00am hora Colombia
  end: '2026-12-01T00:00:00-05:00',   // 1 dic 12:00am hora Colombia (fin del 30 nov)
  discount: 0.4,
};

/**
 * ¿Está activo el Black Friday ahora mismo?
 * Soporta override manual por URL para probar en local antes de la fecha real:
 *   ?bf=1 fuerza el tema encendido, ?bf=0 lo fuerza apagado.
 * Ninguno de los dos funciona si BF_CONFIG.enabled es false.
 */
export function isBlackFridayActive(now = new Date()) {
  if (!BF_CONFIG.enabled) return false;
  try {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.has('bf')) return params.get('bf') === '1';
      if (typeof localStorage !== 'undefined' && localStorage.getItem('bf_preview')) {
        return localStorage.getItem('bf_preview') === '1';
      }
    }
  } catch { /* noop */ }
  const start = new Date(BF_CONFIG.start);
  const end = new Date(BF_CONFIG.end);
  return now >= start && now < end;
}

// Páginas de tienda: las únicas que reciben el rediseño oscuro completo
// (fondo, tarjetas, precios, filtros). El resto del sitio (Nosotros,
// Contáctanos, Personalizar, Canal Ético, etc.) tiene su propio diseño claro
// con colores de texto fijos (no basados en variables) — forzarles el tema
// oscuro los deja con títulos claros sobre fondos claros, ilegibles. Esas
// páginas solo heredan el header/franja/footer de Black Friday, que ya
// tienen su propio contraste resuelto.
const SHOP_PATHS = ['/', '/index', '/products', '/catalogo', '/product', '/search'];

function isShopRoute(pathname) {
  const path = pathname.replace(/\.html$/i, '').replace(/\/+$/, '') || '/';
  return SHOP_PATHS.includes(path);
}

/** Activa/desactiva las clases globales que disparan el CSS de Black Friday. */
export function applyBlackFridayTheme() {
  if (typeof document === 'undefined') return;
  const active = isBlackFridayActive();
  document.documentElement.classList.toggle('bf-theme', active);
  document.documentElement.classList.toggle('bf-shop', active && isShopRoute(window.location.pathname));
  // Recordar el override de ?bf= en localStorage para que persista en la navegación SPA.
  try {
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.has('bf')) localStorage.setItem('bf_preview', params.get('bf'));
    }
  } catch { /* noop */ }
}

/** Precio "antes" (tachado): el precio real dividido por (1 - descuento), redondeado. */
export function bfBeforePrice(nowPrice) {
  const n = Number(nowPrice);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n / (1 - BF_CONFIG.discount));
}

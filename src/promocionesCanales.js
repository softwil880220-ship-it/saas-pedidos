/** Canales de venta configurables en promociones (sin Caja / presencial). */
export const CANALES_PROMOCION_VALIDOS = ['mostrador', 'recoger_domicilio', 'mesas'];

export const CANALES_PROMOCION_DEFAULT = [...CANALES_PROMOCION_VALIDOS];

export const ETIQUETAS_CANAL_PROMOCION = {
  mostrador: 'Mostrador',
  recoger_domicilio: 'Recoger/Domicilio',
  mesas: 'Mesas',
};

/**
 * Mapea pedidos.tipo (o equivalente) al canal guardado en promociones.canales.
 * @returns {string | null} null = sin promociones (Caja / presencial).
 */
export function canalPromocionDesdeTipoPedido(tipo) {
  if (tipo == null || tipo === '') return null;

  const normalizado = String(tipo).trim().toLowerCase();

  if (normalizado === 'mostrador') return 'mostrador';
  if (normalizado === 'whatsapp') return 'recoger_domicilio';
  if (normalizado === 'mesa' || normalizado === 'mesas') return 'mesas';
  if (normalizado === 'presencial') return null;

  return null;
}

/** Modo de captura del carrito → canal promo (misma semántica que tipo de pedido). */
export function canalPromocionDesdeModoCaptura(modoCaptura) {
  if (modoCaptura === 'mostrador') return canalPromocionDesdeTipoPedido('mostrador');
  if (modoCaptura === 'whatsapp') return canalPromocionDesdeTipoPedido('whatsapp');
  if (modoCaptura === 'mesa') return canalPromocionDesdeTipoPedido('mesa');
  return canalPromocionDesdeTipoPedido('presencial');
}
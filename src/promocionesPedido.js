import {
  buscarProductoPorId,
  redondearMoneda,
} from './pedidoCarritoCalculos';
import { esLineaFlete } from './pedidoFleteHelpers';
import { calcularPromociones } from './promociones';
import {
  UNIDAD_VENTA_PESO,
  esProductoPorPeso,
  normalizarUnidadVenta,
} from './productoUnidadVenta';

export function lineaDetalleCuentaPiezasPromocion(linea, productos) {
  if (!linea || esLineaFlete(linea) || linea.es_flete === true) {
    return false;
  }

  const unidad = normalizarUnidadVenta(linea.unidad_venta);
  if (unidad === UNIDAD_VENTA_PESO) {
    return false;
  }

  if (linea.productoId != null && linea.productoId !== '') {
    const producto = buscarProductoPorId(productos || [], linea.productoId);
    if (producto && esProductoPorPeso(producto)) {
      return false;
    }
  }

  return true;
}

/** Campos de insert/update en `pedidos` a partir del detalle del carrito. */
export function camposPromocionPayloadDesdeDetalle(detallePedido) {
  const descuentoPromocion = Number(detallePedido?.descuento_promocion) || 0;
  if (descuentoPromocion <= 0) {
    return { descuento_promocion: 0, promociones_detalle: null };
  }

  return {
    descuento_promocion: redondearMoneda(descuentoPromocion),
    promociones_detalle: detallePedido?.promociones_detalle ?? null,
  };
}

export function construirPromocionesDetalleJson(descuentoPromo, detallePromo) {
  const descuento = redondearMoneda(Number(descuentoPromo) || 0);
  if (descuento <= 0) {
    return null;
  }

  return {
    descuentoTotal: descuento,
    detalle: Array.isArray(detallePromo) ? detallePromo : [],
  };
}

/**
 * @param {{ detalleLineas: object[], promos: object[], instante: object, canal: string | null, productos?: object[] }} params
 */
export function aplicarPromocionesADetallePedido({
  detalleLineas,
  promos,
  instante,
  canal,
  productos,
}) {
  const lineas = Array.isArray(detalleLineas) ? detalleLineas : [];
  const subtotalLista = redondearMoneda(
    lineas.reduce((suma, linea) => suma + (Number(linea?.subtotal) || 0), 0)
  );

  const sinPromo = {
    lineas,
    subtotalLista,
    descuentoPromo: 0,
    detallePromo: [],
    total: subtotalLista,
    promociones_detalle: null,
    descuento_promocion: 0,
  };

  if (!canal || !Array.isArray(promos) || promos.length === 0) {
    return sinPromo;
  }

  try {
    const lineasMotor = lineas.filter((linea) =>
      lineaDetalleCuentaPiezasPromocion(linea, productos)
    );

    const { descuentoTotal, detalle } = calcularPromociones({
      lineas: lineasMotor,
      promos,
      instante,
      canal,
      productos,
    });

    const descuentoPromo = redondearMoneda(Number(descuentoTotal) || 0);
    if (descuentoPromo <= 0) {
      return sinPromo;
    }

    const total = redondearMoneda(Math.max(0, subtotalLista - descuentoPromo));
    const detallePromo = Array.isArray(detalle) ? detalle : [];

    return {
      lineas,
      subtotalLista,
      descuentoPromo,
      detallePromo,
      total,
      descuento_promocion: descuentoPromo,
      promociones_detalle: construirPromocionesDetalleJson(descuentoPromo, detallePromo),
    };
  } catch {
    return sinPromo;
  }
}

/** Tras un select parcial o merge realtime, asegura forma estable de campos de promo. */
export function normalizarCamposPromocionPedido(pedido) {
  if (!pedido || typeof pedido !== 'object') {
    return pedido;
  }

  const descuento = Number(pedido.descuento_promocion);
  const descuentoPromocion = Number.isFinite(descuento) && descuento > 0 ? redondearMoneda(descuento) : 0;

  let promocionesDetalle = pedido.promociones_detalle ?? null;
  if (typeof promocionesDetalle === 'string') {
    try {
      promocionesDetalle = JSON.parse(promocionesDetalle);
    } catch {
      promocionesDetalle = null;
    }
  }

  if (descuentoPromocion <= 0) {
    return {
      ...pedido,
      descuento_promocion: 0,
      promociones_detalle: null,
    };
  }

  return {
    ...pedido,
    descuento_promocion: descuentoPromocion,
    promociones_detalle: promocionesDetalle,
  };
}

/** Simula fila devuelta por Supabase tras `select` con lista de columnas. */
export function pedidoDesdeFilaConsulta(fila, columnasSelect) {
  if (!fila || typeof fila !== 'object') {
    return fila;
  }

  const campos = String(columnasSelect || '')
    .split(',')
    .map((campo) => campo.trim())
    .filter(Boolean);

  if (campos.length === 0 || campos.includes('*')) {
    return normalizarCamposPromocionPedido(fila);
  }

  const recortado = {};
  campos.forEach((campo) => {
    if (Object.prototype.hasOwnProperty.call(fila, campo)) {
      recortado[campo] = fila[campo];
    }
  });

  return normalizarCamposPromocionPedido(recortado);
}
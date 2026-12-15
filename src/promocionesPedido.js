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
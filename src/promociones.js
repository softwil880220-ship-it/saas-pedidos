import {
  crearIndicesProductosCatalogo,
  normalizarNombreCategoria,
  resolverProductoDeLinea,
} from './categoriaFrecuenciaPedidos';
import { disponibilidadVentanaVigente } from './productoDisponibilidad';
import { CANALES_PROMOCION_VALIDOS } from './promocionesCanales';

function parseCantidadPiezas(cantidad) {
  const n = parseInt(cantidad, 10);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

function parsePrecioBase(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function categoriaLineaPromocion(linea, indices) {
  if (linea?.categoria != null && String(linea.categoria).trim() !== '') {
    return normalizarNombreCategoria(linea.categoria);
  }

  const producto = resolverProductoDeLinea(linea, indices.porId, indices.porNombre);
  if (!producto) return null;
  return normalizarNombreCategoria(producto.categoria);
}

function precioBaseLineaPromocion(linea, indices) {
  const directo = parsePrecioBase(linea?.precioBase ?? linea?.precio_base);
  if (directo != null) return directo;

  const producto = resolverProductoDeLinea(linea, indices.porId, indices.porNombre);
  if (!producto) return null;
  return parsePrecioBase(producto.precio);
}

export function recolectarPreciosBasePorCategoria(lineas, productos) {
  const porCategoria = new Map();
  const indices = crearIndicesProductosCatalogo(productos);

  (lineas || []).forEach((linea) => {
    const categoria = categoriaLineaPromocion(linea, indices);
    if (!categoria) return;

    const precioBase = precioBaseLineaPromocion(linea, indices);
    if (precioBase == null) return;

    const cantidad = parseCantidadPiezas(linea?.cantidad);
    if (cantidad <= 0) return;

    if (!porCategoria.has(categoria)) {
      porCategoria.set(categoria, []);
    }

    const lista = porCategoria.get(categoria);
    for (let i = 0; i < cantidad; i += 1) {
      lista.push(precioBase);
    }
  });

  return porCategoria;
}

export function promoVigente(promo, instante, canal) {
  if (!promo || promo.activo === false) return false;

  const canalTexto = canal != null ? String(canal).trim() : '';
  if (!canalTexto) return false;

  const canales = promo.canales;
  if (!Array.isArray(canales) || canales.length === 0 || !canales.includes(canalTexto)) {
    return false;
  }

  return disponibilidadVentanaVigente(
    {
      dias: promo.dias_semana ?? promo.diasSemana,
      horaInicio: promo.hora_inicio ?? promo.horaInicio,
      horaFin: promo.hora_fin ?? promo.horaFin,
    },
    instante
  );
}

function descuentoPaquetesPromo(preciosPiezas, promo) {
  const cantidadPaquete = parseInt(promo?.cantidad, 10);
  const precioPaquete = Number(promo?.precio_paquete ?? promo?.precioPaquete);

  if (!Number.isFinite(cantidadPaquete) || cantidadPaquete < 2) return 0;
  if (!Number.isFinite(precioPaquete) || precioPaquete <= 0) return 0;

  const precios = (preciosPiezas || []).filter((p) => Number.isFinite(p));
  const numPaquetes = Math.floor(precios.length / cantidadPaquete);
  if (numPaquetes <= 0) return 0;

  const ordenados = [...precios].sort((a, b) => b - a);
  let descuento = 0;

  for (let indice = 0; indice < numPaquetes; indice += 1) {
    const inicio = indice * cantidadPaquete;
    const trozo = ordenados.slice(inicio, inicio + cantidadPaquete);
    if (trozo.length < cantidadPaquete) break;

    const sumaPrecioLista = trozo.reduce((suma, precio) => suma + precio, 0);
    const ahorro = sumaPrecioLista - precioPaquete;
    if (ahorro > 0) {
      descuento += ahorro;
    }
  }

  return descuento;
}

function categoriaPromocion(promo) {
  return normalizarNombreCategoria(promo?.categoria);
}

/**
 * @param {{ lineas: object[], promos: object[], instante: { diaIso: number, minutos: number }, canal: string, productos?: object[] }} params
 */
export function calcularPromociones({ lineas, promos, instante, canal, productos }) {
  const vacio = { descuentoTotal: 0, detalle: [] };

  if (!Array.isArray(lineas) || lineas.length === 0 || !Array.isArray(promos) || promos.length === 0) {
    return vacio;
  }

  const piezasPorCategoria = recolectarPreciosBasePorCategoria(lineas, productos);
  if (piezasPorCategoria.size === 0) {
    return vacio;
  }

  const promosPorCategoria = new Map();

  promos.forEach((promo) => {
    if (!promoVigente(promo, instante, canal)) return;

    const cat = categoriaPromocion(promo);
    if (!cat || cat === 'Sin categoría') return;

    if (!promosPorCategoria.has(cat)) {
      promosPorCategoria.set(cat, []);
    }
    promosPorCategoria.get(cat).push(promo);
  });

  const detalle = [];

  promosPorCategoria.forEach((listaPromos, categoria) => {
    const precios = piezasPorCategoria.get(categoria);
    if (!precios || precios.length === 0) return;

    let mejor = null;

    listaPromos.forEach((promo) => {
      const descuento = descuentoPaquetesPromo(precios, promo);
      if (descuento <= 0) return;

      if (!mejor || descuento > mejor.descuento) {
        mejor = { promo, descuento };
      }
    });

    if (!mejor) return;

    const cantidadPaquete = parseInt(mejor.promo.cantidad, 10);
    const paquetes = Math.floor(precios.length / cantidadPaquete);

    detalle.push({
      promoId: mejor.promo.id,
      nombre: mejor.promo.nombre,
      paquetes,
      descuento: mejor.descuento,
    });
  });

  const descuentoTotal = detalle.reduce((suma, item) => suma + item.descuento, 0);

  return { descuentoTotal, detalle };
}

export function esCanalPromocionValido(canal) {
  return CANALES_PROMOCION_VALIDOS.includes(canal);
}
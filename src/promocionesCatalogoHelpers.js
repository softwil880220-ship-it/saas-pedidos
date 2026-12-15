import { normalizarNombreCategoria } from './categoriaFrecuenciaPedidos';
import {
  DIAS_ISO,
  diasSemanaEfectivos,
  ETIQUETAS_DIA_CORTA,
  formatearHoraCapturaParaInput,
} from './productoDisponibilidad';
import {
  crearDisponibilidadFormVacia,
  disponibilidadFormDesdeProducto,
  payloadDisponibilidadDesdeForm,
  validarDisponibilidadForm,
} from './productoDisponibilidadCatalogo';
import {
  CANALES_PROMOCION_DEFAULT,
  CANALES_PROMOCION_VALIDOS,
  ETIQUETAS_CANAL_PROMOCION,
} from './promocionesCanales';
import { formatearMoneda } from './pedidosShared';

/** Quitar cuando las promos apliquen en ventas (Fase 1c). */
export const AVISO_PROMOCIONES_EN_PREPARACION =
  'Función en preparación: por ahora puedes configurar promociones, pero todavía no se aplican en las ventas.';

function segmentosDiasConsecutivos(diasOrdenados) {
  if (diasOrdenados.length === 0) return [];

  const segmentos = [];
  let inicio = diasOrdenados[0];
  let anterior = diasOrdenados[0];

  for (let indice = 1; indice < diasOrdenados.length; indice += 1) {
    const actual = diasOrdenados[indice];
    if (actual === anterior + 1) {
      anterior = actual;
      continue;
    }

    segmentos.push(
      inicio === anterior ? [inicio] : Array.from({ length: anterior - inicio + 1 }, (_, i) => inicio + i)
    );
    inicio = actual;
    anterior = actual;
  }

  segmentos.push(
    inicio === anterior ? [inicio] : Array.from({ length: anterior - inicio + 1 }, (_, i) => inicio + i)
  );

  return segmentos;
}

function unirEtiquetasListaEspanol(etiquetas) {
  if (etiquetas.length === 0) return '';
  if (etiquetas.length === 1) return etiquetas[0];
  if (etiquetas.length === 2) return `${etiquetas[0]} y ${etiquetas[1]}`;
  return `${etiquetas.slice(0, -1).join(', ')} y ${etiquetas[etiquetas.length - 1]}`;
}

function describirDiasPromocion(diasIso) {
  const ordenados = [...diasIso].sort((a, b) => a - b);

  if (ordenados.length === DIAS_ISO.length && DIAS_ISO.every((dia) => ordenados.includes(dia))) {
    return 'Todos los días';
  }

  if (ordenados.length === 1) {
    return `Solo ${ETIQUETAS_DIA_CORTA[ordenados[0]]}`;
  }

  const segmentos = segmentosDiasConsecutivos(ordenados);
  const partes = segmentos.map((segmento) => {
    if (segmento.length === 1) {
      return ETIQUETAS_DIA_CORTA[segmento[0]];
    }
    return `${ETIQUETAS_DIA_CORTA[segmento[0]]} a ${ETIQUETAS_DIA_CORTA[segmento[segmento.length - 1]]}`;
  });

  const soloDiasSueltos = segmentos.every((segmento) => segmento.length === 1);
  if (soloDiasSueltos) {
    return unirEtiquetasListaEspanol(partes);
  }

  return partes.join(' y ');
}

/**
 * Texto para la tarjeta "Cuándo:" en el catálogo de promociones.
 */
export function describirCuandoPromocion(promo) {
  const dias = diasSemanaEfectivos(promo?.dias_semana);
  const partes = [describirDiasPromocion(dias)];

  const desde = formatearHoraCapturaParaInput(promo?.hora_inicio);
  const hasta = formatearHoraCapturaParaInput(promo?.hora_fin);
  if (desde && hasta) {
    partes.push(`${desde}–${hasta}`);
  }

  return partes.join(' · ');
}

export function crearPromocionFormVacia() {
  return {
    nombre: '',
    categoria: '',
    cantidad: '2',
    precioPaquete: '',
    canales: [...CANALES_PROMOCION_DEFAULT],
    activo: true,
    ...crearDisponibilidadFormVacia(),
  };
}

export function promocionFormDesdeRegistro(promo) {
  const disp = disponibilidadFormDesdeProducto({
    dias_disponibles: promo?.dias_semana,
    hora_desde: promo?.hora_inicio,
    hora_hasta: promo?.hora_fin,
  });

  const canalesRaw = Array.isArray(promo?.canales) ? promo.canales : [];
  const canales = canalesRaw.filter((c) => CANALES_PROMOCION_VALIDOS.includes(c));

  return {
    nombre: promo?.nombre ?? '',
    categoria: promo?.categoria ?? '',
    cantidad: promo?.cantidad != null ? String(promo.cantidad) : '2',
    precioPaquete: promo?.precio_paquete != null ? String(promo.precio_paquete) : '',
    canales: canales.length > 0 ? canales : [...CANALES_PROMOCION_DEFAULT],
    activo: promo?.activo !== false,
    ...disp,
  };
}

export function validarPromocionForm(form) {
  const nombre = String(form?.nombre ?? '').trim();
  if (!nombre) {
    return { valido: false, mensaje: 'Indica un nombre para la promoción.' };
  }

  const categoria = String(form?.categoria ?? '').trim();
  if (!categoria) {
    return { valido: false, mensaje: 'Indica la categoría de productos que aplica.' };
  }

  const cantidad = parseInt(form?.cantidad, 10);
  if (!Number.isFinite(cantidad) || cantidad < 2) {
    return { valido: false, mensaje: 'La cantidad del paquete debe ser 2 o más.' };
  }

  const precioPaquete = Number(form?.precioPaquete);
  if (!Number.isFinite(precioPaquete) || precioPaquete <= 0) {
    return { valido: false, mensaje: 'El precio del paquete debe ser mayor que cero.' };
  }

  const canales = (form?.canales || []).filter((c) => CANALES_PROMOCION_VALIDOS.includes(c));
  if (canales.length === 0) {
    return { valido: false, mensaje: 'Selecciona al menos un canal de venta.' };
  }

  const disponibilidad = validarDisponibilidadForm(form);
  if (!disponibilidad.valido) {
    return disponibilidad;
  }

  return {
    valido: true,
    nombre,
    categoria,
    cantidad,
    precioPaquete,
    canales,
    disponibilidad,
  };
}

export function payloadPromocionDesdeForm(form, negocioId) {
  const validacion = validarPromocionForm(form);
  if (!validacion.valido) {
    return { ok: false, mensaje: validacion.mensaje };
  }

  const payloadDisp = payloadDisponibilidadDesdeForm(form);
  if (!payloadDisp.ok) {
    return payloadDisp;
  }

  return {
    ok: true,
    payload: {
      negocio_id: negocioId,
      nombre: validacion.nombre,
      categoria: validacion.categoria,
      cantidad: validacion.cantidad,
      precio_paquete: validacion.precioPaquete,
      dias_semana: payloadDisp.payload.dias_disponibles,
      hora_inicio: payloadDisp.payload.hora_desde,
      hora_fin: payloadDisp.payload.hora_hasta,
      canales: validacion.canales,
      activo: form?.activo !== false,
    },
  };
}

export function categoriasProductosParaPromo(productos) {
  const conjunto = new Set();

  (productos || []).forEach((producto) => {
    const nombre = normalizarNombreCategoria(producto?.categoria);
    if (nombre !== 'Sin categoría') {
      conjunto.add(nombre);
    }
  });

  return [...conjunto].sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

export function resumenPromocionLista(promo) {
  const cantidad = promo?.cantidad;
  const precio = promo?.precio_paquete;
  const paquete =
    cantidad != null && precio != null
      ? `${cantidad} por ${formatearMoneda(precio)}`
      : '—';

  const canales = (promo?.canales || [])
    .map((c) => ETIQUETAS_CANAL_PROMOCION[c] || c)
    .join(', ');

  return { paquete, disponibilidad: describirCuandoPromocion(promo), canales };
}

export { CANALES_PROMOCION_VALIDOS, ETIQUETAS_CANAL_PROMOCION };
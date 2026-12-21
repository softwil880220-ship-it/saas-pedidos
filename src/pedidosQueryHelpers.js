import { pedidoPerteneceJornada } from './jornadaHelpers';
import {
  clienteEtiquetaMesa,
  esPedidoMesa,
  esPedidoMostrador,
  esPedidoWhatsapp,
  formatearClaveFecha,
  obtenerRangoFechaClave,
  pedidoEsRondaMesaEnviada,
  pedidoPendienteEntregaMostrador,
} from './pedidosShared';

export const MODULO_POR_MODO = {
  presencial: 'habilitar_caja',
  mostrador: 'habilitar_mostrador',
  whatsapp: 'habilitar_recoger_domicilio',
  mesas: 'habilitar_mesas',
};

export function modoDashboardDesdeTipoPedido(tipo) {
  if (tipo == null || tipo === '' || tipo === 'whatsapp') {
    return 'whatsapp';
  }

  if (tipo === 'presencial' || tipo === 'mostrador' || tipo === 'mesa') {
    return tipo === 'mesa' ? 'mesas' : tipo;
  }

  return null;
}

export function canalModuloHabilitado(modo, modulosNegocio) {
  const flag = MODULO_POR_MODO[modo];
  if (!flag) return false;
  return modulosNegocio?.[flag] === true;
}

export function pedidoCanalHabilitado(pedido, modulosNegocio) {
  const modo = modoDashboardDesdeTipoPedido(pedido?.tipo);
  if (!modo) return false;
  return canalModuloHabilitado(modo, modulosNegocio);
}

/** Incluir en todo select explícito de pedidos si la UI muestra totales/desglose con promos. */
export const CAMPOS_PROMOCION_PEDIDO = ['descuento_promocion', 'promociones_detalle'];

export const COLUMNAS_PEDIDOS_MOSTRADOR = [
  'id',
  'negocio_id',
  'folio',
  'created_at',
  'updated_at',
  'status',
  'total',
  'descuento_promocion',
  'promociones_detalle',
  'referencia',
  'producto',
  'lineas_detalle',
  'tipo',
  'tipo_entrega',
  'forma_pago',
  'deleted_at',
  'status_cocina1',
  'status_cocina2',
  'mostrador_listo_at',
  'mostrador_en_preparacion_at',
  'mostrador_entregado_at',
  'jornada_id',
].join(', ');

export function pedidoEntregadoMostradorEnJornada(pedido, jornada) {
  if (!esPedidoMostrador(pedido) || pedido.deleted_at != null) {
    return false;
  }

  if (pedido.status !== 'entregado') {
    return false;
  }

  return pedidoPerteneceJornada(pedido, jornada);
}

export function pedidoCoincideFiltroMostrador(pedido, { jornada = null } = {}) {
  if (!esPedidoMostrador(pedido) || pedido.deleted_at != null) {
    return false;
  }

  if (pedidoPendienteEntregaMostrador(pedido)) {
    return true;
  }

  if (!jornada?.id) {
    return false;
  }

  return pedidoEntregadoMostradorEnJornada(pedido, jornada);
}

export function pedidoPresencialEnFechaCalendario(pedido, filtroFechaClave) {
  if (pedido?.tipo !== 'presencial' || pedido.deleted_at != null || !pedido.created_at) {
    return false;
  }

  return formatearClaveFecha(new Date(pedido.created_at)) === filtroFechaClave;
}

export function pedidoCoincideFiltroListaCaja(
  pedido,
  { filtroFechaClave, hoyClave, jornada = null }
) {
  if (pedido?.tipo !== 'presencial' || pedido.deleted_at != null) {
    return false;
  }

  if (filtroFechaClave !== hoyClave) {
    return pedidoPresencialEnFechaCalendario(pedido, filtroFechaClave);
  }

  if (!jornada?.id) {
    return false;
  }

  return pedidoPerteneceJornada(pedido, jornada, hoyClave);
}

export function filtrarPedidosListaCaja(pedidos, opciones) {
  return (pedidos || []).filter((pedido) => pedidoCoincideFiltroListaCaja(pedido, opciones));
}

export function pedidoCoincideFiltroMesaFolio(pedido, { numeroMesa, abiertaEn }) {
  return pedidoEsRondaMesaEnviada(pedido, { numeroMesa, abiertaEn });
}

export function aplicarFiltrosQueryMesaFolio(
  query,
  { numeroMesa, abiertaEn, jornadaId = null }
) {
  const abiertaEnDate = abiertaEn ? new Date(abiertaEn) : null;

  if (
    numeroMesa == null ||
    !abiertaEnDate ||
    Number.isNaN(abiertaEnDate.getTime())
  ) {
    return query.eq('tipo', 'mesa').eq('cliente', '__mesa_folio_sin_rango__');
  }

  let filtered = query
    .eq('tipo', 'mesa')
    .eq('cliente', clienteEtiquetaMesa(numeroMesa))
    .is('deleted_at', null)
    .gte('created_at', abiertaEnDate.toISOString());

  if (jornadaId) {
    filtered = filtered.or(`jornada_id.eq.${jornadaId},jornada_id.is.null`);
  }

  return filtered;
}

/** Fetch intencionalmente vacío (p. ej. jornada cerrada); evita filtros con ids imposibles. */
export function aplicarFiltrosQueryPedidosVacios(query) {
  return query.limit(0);
}

export function aplicarFiltrosQueryMostrador(query, { jornadaId = null } = {}) {
  const queryBase = query.eq('tipo', 'mostrador').is('deleted_at', null);

  if (!jornadaId) {
    return queryBase.neq('status', 'entregado');
  }

  return queryBase.or(
    `status.neq.entregado,and(status.eq.entregado,jornada_id.eq.${jornadaId})`
  );
}

export function aplicarFiltrosQueryListaCaja(
  query,
  { jornadaId = null, jornadaAbiertaEn = null, filtroFechaClave, hoyClave }
) {
  const querySinEliminados = query.is('deleted_at', null).eq('tipo', 'presencial');

  if (filtroFechaClave !== hoyClave) {
    const { inicio, fin } = obtenerRangoFechaClave(filtroFechaClave);
    return querySinEliminados
      .gte('created_at', inicio.toISOString())
      .lte('created_at', fin.toISOString());
  }

  if (!jornadaId) {
    return aplicarFiltrosQueryPedidosVacios(querySinEliminados);
  }

  if (jornadaAbiertaEn) {
    return querySinEliminados.or(
      `jornada_id.eq.${jornadaId},and(jornada_id.is.null,created_at.gte.${new Date(jornadaAbiertaEn).toISOString()})`
    );
  }

  return querySinEliminados.eq('jornada_id', jornadaId);
}

export function pedidoCoincideFiltroDashboard(
  pedido,
  { jornadaId = null, jornadaAbiertaEn = null, filtroFechaClave }
) {
  if (pedido?.deleted_at != null) {
    return false;
  }

  if (
    jornadaId &&
    pedidoPerteneceJornada(
      pedido,
      { id: jornadaId, abierta_en: jornadaAbiertaEn },
      filtroFechaClave
    )
  ) {
    return true;
  }

  if (pedido?.tipo === 'presencial' && pedido.created_at && filtroFechaClave) {
    return formatearClaveFecha(new Date(pedido.created_at)) === filtroFechaClave;
  }

  return false;
}

export function pedidoCoincideFiltroDashboardOperativo(
  pedido,
  { jornadaId = null, jornadaAbiertaEn = null, filtroFechaClave, hoyClave }
) {
  if (pedido?.deleted_at != null) {
    return false;
  }

  if (pedidoCoincideFiltroListaCaja(pedido, {
    filtroFechaClave,
    hoyClave,
    jornada: jornadaId ? { id: jornadaId, abierta_en: jornadaAbiertaEn } : null,
  })) {
    return true;
  }

  if (
    jornadaId &&
    pedidoPerteneceJornada(
      pedido,
      { id: jornadaId, abierta_en: jornadaAbiertaEn },
      hoyClave
    )
  ) {
    return true;
  }

  return false;
}

export function aplicarFiltrosQueryDashboardOperativo(
  query,
  { jornadaId = null, jornadaAbiertaEn = null, filtroFechaClave, hoyClave }
) {
  const { inicio, fin } = obtenerRangoFechaClave(filtroFechaClave);
  const base = query.is('deleted_at', null);

  if (filtroFechaClave !== hoyClave) {
    if (jornadaId) {
      return base.or(
        `jornada_id.eq.${jornadaId},and(tipo.eq.presencial,created_at.gte.${inicio.toISOString()},created_at.lte.${fin.toISOString()})`
      );
    }

    return base
      .eq('tipo', 'presencial')
      .gte('created_at', inicio.toISOString())
      .lte('created_at', fin.toISOString());
  }

  if (!jornadaId) {
    return aplicarFiltrosQueryPedidosVacios(base);
  }

  const presencialJornada = jornadaAbiertaEn
    ? `and(tipo.eq.presencial,or(jornada_id.eq.${jornadaId},and(jornada_id.is.null,created_at.gte.${new Date(jornadaAbiertaEn).toISOString()})))`
    : `and(tipo.eq.presencial,jornada_id.eq.${jornadaId})`;

  return base.or(`jornada_id.eq.${jornadaId},${presencialJornada}`);
}

export function aplicarFiltrosQueryDashboard(query, { jornadaId = null, filtroFechaClave }) {
  const { inicio, fin } = obtenerRangoFechaClave(filtroFechaClave);
  const querySinEliminados = query.is('deleted_at', null);

  if (jornadaId) {
    return querySinEliminados.or(
      `jornada_id.eq.${jornadaId},and(tipo.eq.presencial,created_at.gte.${inicio.toISOString()},created_at.lte.${fin.toISOString()})`
    );
  }

  return querySinEliminados
    .eq('tipo', 'presencial')
    .gte('created_at', inicio.toISOString())
    .lte('created_at', fin.toISOString());
}

/**
 * Superconjunto mínimo de lo que cocina puede mostrar.
 *
 * Capa de pantalla (cliente, no este filtro):
 * - Mesas: tipo=mesa, status=en-cocina, líneas de esa cocina aún en-cocina.
 * - Mostrador: flujo>0; status en-cocina|en-preparacion (status_cocina de esa
 *   cocina en-cocina); flujo 3 también listo-para-recoger si esa cocina tiene líneas.
 * - WhatsApp tiempo real / programados: status=en-cocina; la pestaña depende
 *   del umbral y de jornada_id (= jornada abierta al activar en tiempo real).
 *
 * Fetch/Realtime: jornada_id de la jornada abierta (misma regla en negocio).
 * No usa status_cocina (datos viejos null). productos y flujo mostrador en memoria.
 */
export const FILTRO_COCINA_TIPOS_OR =
  'tipo.in.(mesa,mostrador,whatsapp),tipo.is.null';

export const FILTRO_COCINA_STATUS_OR =
  'status.eq.en-cocina,and(tipo.eq.mostrador,status.in.(en-preparacion,listo-para-recoger))';

export function pedidoTieneStatusVisibleEnCocinaFetch(pedido) {
  if (pedido?.status === 'en-cocina') return true;
  if (
    esPedidoMostrador(pedido) &&
    (pedido.status === 'en-preparacion' || pedido.status === 'listo-para-recoger')
  ) {
    return true;
  }
  return false;
}

export function pedidoCoincideFiltroCocinaFetch(
  pedido,
  { jornadaId = null } = {}
) {
  if (!pedido || pedido.deleted_at != null) return false;
  if (pedido.tipo === 'presencial') return false;
  if (
    !esPedidoMesa(pedido) &&
    !esPedidoMostrador(pedido) &&
    !esPedidoWhatsapp(pedido)
  ) {
    return false;
  }
  if (!pedidoTieneStatusVisibleEnCocinaFetch(pedido)) return false;
  if (!jornadaId) return false;

  return pedido.jornada_id === jornadaId;
}

export function aplicarFiltrosQueryCocina(query, { jornadaId = null } = {}) {
  const queryBase = query.is('deleted_at', null);

  if (!jornadaId) {
    return aplicarFiltrosQueryPedidosVacios(queryBase);
  }

  return queryBase
    .or(FILTRO_COCINA_TIPOS_OR)
    .or(FILTRO_COCINA_STATUS_OR)
    .eq('jornada_id', jornadaId);
}

/** Equivale a esPedidoWhatsapp en servidor: tipo vacío/null o whatsapp. */
export const FILTRO_REPARTIDOR_TIPOS_OR = 'tipo.eq.whatsapp,tipo.is.null';

export function filtroRepartidorStatusOr(jornadaId) {
  return `status.eq.enviado,and(status.eq.entregado,jornada_id.eq.${jornadaId})`;
}

/**
 * Superconjunto de filtrarPedidosRepartidorRealtime acotado en servidor.
 * Por entregar: status=enviado de cualquier jornada.
 * Entregados: solo status=entregado de la jornada abierta (si existe).
 */
export function aplicarFiltrosQueryRepartidor(query, { jornadaId = null } = {}) {
  const queryBase = query
    .is('deleted_at', null)
    .eq('tipo_entrega', 'domicilio')
    .eq('repartidor_externo', false)
    .or(FILTRO_REPARTIDOR_TIPOS_OR);

  if (!jornadaId) {
    return queryBase.eq('status', 'enviado');
  }

  return queryBase.or(filtroRepartidorStatusOr(jornadaId));
}

function normalizarEventTypeCocina(payload) {
  return String(payload.eventType ?? payload.type ?? '').toUpperCase();
}

export function eventoPedidoSugiereRecargarJornadaAbierta(
  payload,
  jornadaAbiertaId = null
) {
  const eventType = normalizarEventTypeCocina(payload);
  if (eventType !== 'INSERT' && eventType !== 'UPDATE') {
    return false;
  }

  const registro =
    payload?.new && Object.keys(payload.new).length > 0 ? payload.new : null;
  const jornadaEvento = registro?.jornada_id;

  if (jornadaEvento == null || jornadaEvento === '') {
    return false;
  }

  if (!jornadaAbiertaId) {
    return true;
  }

  return String(jornadaEvento) !== String(jornadaAbiertaId);
}

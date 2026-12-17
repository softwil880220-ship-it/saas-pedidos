import {
  calcularPromocionesDelDia,
  totalVentasNetasMesasFolios,
  ventaNetaFolioMesa,
} from './dashboardJornadaVentasHelpers';
import { redondearMoneda } from './pedidoCarritoCalculos';
import { esPedidoMostrador, esPedidoWhatsapp } from './pedidosShared';
import { filtrarPedidosReporteVentasJornada } from './reportesHelpers';
import { queryConNegocio } from './tenantHelpers';

const ZONA_FECHA_NEGOCIO = 'America/Merida';

export const TIPO_LINEA_VENTA_FOLIO_MESA = 'mesa_folio_cobrado';

export function esPedidoRondaMesaReporte(pedido) {
  return pedido?.tipo === 'mesa';
}

function fechaCalendarioMeridaReporte(instante) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_FECHA_NEGOCIO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instante);

  const mapa = {};
  partes.forEach((parte) => {
    if (parte.type !== 'literal') {
      mapa[parte.type] = parte.value;
    }
  });

  return `${mapa.year}-${mapa.month}-${mapa.day}`;
}

/** Misma regla que fecha_venta_negocio / pedidos del reporte por jornada. */
export function fechaNegocioFolioReporte(folio, jornadasPorId = {}) {
  const jornadaId = folio?.jornada_id;
  if (jornadaId && jornadasPorId[jornadaId]?.abierta_en) {
    return fechaCalendarioMeridaReporte(new Date(jornadasPorId[jornadaId].abierta_en));
  }

  if (folio?.cerrada_en) {
    return fechaCalendarioMeridaReporte(new Date(folio.cerrada_en));
  }

  if (folio?.abierta_en) {
    return fechaCalendarioMeridaReporte(new Date(folio.abierta_en));
  }

  return null;
}

export function folioCerradoEnRangoFechasReporte(
  folio,
  fechaDesde,
  fechaHasta,
  jornadasPorId = {}
) {
  if (!folio || folio.estado !== 'cerrada') return false;

  const fecha = fechaNegocioFolioReporte(folio, jornadasPorId);
  if (!fecha) return false;

  return fecha >= fechaDesde && fecha <= fechaHasta;
}

export function filtrarFoliosCerradosReporteVentana(
  folios,
  fechaDesde,
  fechaHasta,
  jornadasPorId = {}
) {
  return (folios || []).filter((folio) =>
    folioCerradoEnRangoFechasReporte(folio, fechaDesde, fechaHasta, jornadasPorId)
  );
}

export function filaListaVentaDesdeFolioMesa(folio) {
  return {
    id: `mesa-folio-${folio.id}`,
    es_folio_mesa_cobrado: true,
    folio: folio.folio,
    created_at: folio.cerrada_en || folio.abierta_en,
    jornada_id: folio.jornada_id ?? null,
    tipo: TIPO_LINEA_VENTA_FOLIO_MESA,
    cliente: folio.numero_mesa != null ? `Mesa ${folio.numero_mesa}` : 'Mesa',
    referencia: null,
    forma_pago: folio.forma_pago ?? null,
    producto: 'Cobro de mesa',
    lineas_detalle: [],
    total: ventaNetaFolioMesa(folio),
    descuento_promocion: Number(folio.descuento_promocion) || 0,
  };
}

function pedidosSinRondasMesa(pedidos) {
  return (pedidos || []).filter((pedido) => !esPedidoRondaMesaReporte(pedido));
}

function incluyeMesasEnFiltroReporte(filtroVenta) {
  return filtroVenta === 'todos' || filtroVenta === 'mesas';
}

function pedidosMostradorYRecogerParaPromos(pedidos) {
  return (pedidos || []).filter(
    (pedido) => esPedidoMostrador(pedido) || esPedidoWhatsapp(pedido)
  );
}

function foliosParaResumenSegunFiltro(folios, filtroVenta, habilitarMesas) {
  if (habilitarMesas !== true || !incluyeMesasEnFiltroReporte(filtroVenta)) {
    return [];
  }
  return folios || [];
}

export function construirListaVentasReporte({
  pedidos,
  foliosCerrados = [],
  filtroVenta,
  habilitarMesas = true,
}) {
  const pedidosBase = filtrarPedidosReporteVentasJornada(
    pedidosSinRondasMesa(pedidos),
    filtroVenta
  );

  const filasFolio =
    habilitarMesas === true && incluyeMesasEnFiltroReporte(filtroVenta)
      ? (foliosCerrados || []).map(filaListaVentaDesdeFolioMesa)
      : [];

  if (filtroVenta === 'mesas') {
    return filasFolio.sort(
      (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
    );
  }

  return [...pedidosBase, ...filasFolio].sort(
    (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
  );
}

export function calcularResumenVentasReporte({
  pedidos,
  foliosCerrados = [],
  filtroVenta,
  habilitarMesas = true,
}) {
  const pedidosFiltrados = filtrarPedidosReporteVentasJornada(
    pedidosSinRondasMesa(pedidos),
    filtroVenta
  );
  const folios = foliosParaResumenSegunFiltro(foliosCerrados, filtroVenta, habilitarMesas);

  const montoPedidos = redondearMoneda(
    pedidosFiltrados.reduce((suma, pedido) => suma + (Number(pedido.total) || 0), 0)
  );
  const montoMesas =
    habilitarMesas === true && incluyeMesasEnFiltroReporte(filtroVenta)
      ? totalVentasNetasMesasFolios(folios)
      : 0;

  const montoAcumulado =
    filtroVenta === 'mesas' ? montoMesas : redondearMoneda(montoPedidos + montoMesas);

  const totalPedidos =
    filtroVenta === 'mesas' ? folios.length : pedidosFiltrados.length + folios.length;

  const pedidosPromo = filtrarPedidosReporteVentasJornada(
    pedidosMostradorYRecogerParaPromos(pedidosSinRondasMesa(pedidos)),
    filtroVenta
  );
  const foliosPromo =
    filtroVenta === 'mesas' || filtroVenta === 'todos' ? folios : [];
  const promocionesDelPeriodo = calcularPromocionesDelDia({
    pedidosMostradorYRecoger: pedidosPromo,
    foliosMesas: habilitarMesas === true ? foliosPromo : [],
  });

  return {
    totalPedidos,
    montoAcumulado,
    montoMesas,
    montoPedidos,
    promocionesDelPeriodo,
  };
}

export const NOTA_MESAS_NETO_REPORTE =
  'Mesas: neto de promociones y descuentos, sin propina.';

export const ETIQUETA_TOTAL_FACTURADO_BRUTO_REPORTE =
  'Los importes por categoría y producto son bruto de línea (antes de promociones y descuentos manuales).';

export function sumarTotalFacturadoBrutoCategorias(categorias = []) {
  return redondearMoneda(
    (categorias || []).reduce(
      (suma, fila) => suma + (Number(fila?.totalFacturado) || 0),
      0
    )
  );
}

export function sumarDescuentoManualFolios(folios = []) {
  return redondearMoneda(
    (folios || []).reduce(
      (suma, folio) => suma + (Number(folio?.descuento_monto_aplicado) || 0),
      0
    )
  );
}

function incluyeMesasEnConciliacionReporte(filtroVenta, habilitarMesas) {
  return habilitarMesas === true && (filtroVenta === 'todos' || filtroVenta === 'mesas');
}

/**
 * Conciliación bruto − promos − manuales = monto (RPC o fallback cliente).
 */
export function calcularConciliacionBrutoReporteVentas({
  categorias = [],
  totalBrutoLineas,
  promociones,
  descuentosManuales,
  montoAcumulado,
  filtroVenta,
  foliosCerrados = [],
  resumenPromocionesDelPeriodo = 0,
  habilitarMesas = true,
}) {
  const brutoCategorias = sumarTotalFacturadoBrutoCategorias(categorias);
  const bruto =
    totalBrutoLineas != null && Number.isFinite(Number(totalBrutoLineas))
      ? redondearMoneda(Number(totalBrutoLineas))
      : brutoCategorias;

  const promos =
    promociones != null && Number.isFinite(Number(promociones))
      ? redondearMoneda(Number(promociones))
      : redondearMoneda(Number(resumenPromocionesDelPeriodo) || 0);

  const manuales =
    descuentosManuales != null && Number.isFinite(Number(descuentosManuales))
      ? redondearMoneda(Number(descuentosManuales))
      : incluyeMesasEnConciliacionReporte(filtroVenta, habilitarMesas)
        ? sumarDescuentoManualFolios(foliosCerrados)
        : 0;

  const montoNetoConciliado = redondearMoneda(bruto - promos - manuales);
  const montoResumen =
    montoAcumulado != null && Number.isFinite(Number(montoAcumulado))
      ? redondearMoneda(Number(montoAcumulado))
      : montoNetoConciliado;

  return {
    totalBrutoLineas: bruto,
    promociones: promos,
    descuentosManuales: manuales,
    montoNetoConciliado,
    montoResumen,
    cuadraConResumen: montoNetoConciliado === montoResumen,
  };
}

export const COLUMNAS_FOLIOS_REPORTE_VENTAS =
  'id, folio, jornada_id, numero_mesa, estado, cerrada_en, abierta_en, forma_pago, total_cobrado, propina_monto_aplicado, descuento_monto_aplicado, descuento_promocion';

const TAMANO_PAGINA_FOLIOS_REPORTE = 500;

export async function consultarFoliosCerradosReporteVentanaJornada({
  supabase,
  negocioId,
  fechaDesde,
  fechaHasta,
  jornadasPorId = {},
}) {
  if (!negocioId || !fechaDesde || !fechaHasta) {
    return { data: [], error: null };
  }

  const jornadaIds = Object.entries(jornadasPorId || {})
    .filter(([, jornada]) => {
      if (!jornada?.abierta_en) return false;
      const fecha = fechaCalendarioMeridaReporte(new Date(jornada.abierta_en));
      return fecha >= fechaDesde && fecha <= fechaHasta;
    })
    .map(([id]) => id);

  const acumulado = new Map();

  const agregarLote = (lote) => {
    (lote || []).forEach((folio) => {
      if (folio?.id) {
        acumulado.set(folio.id, folio);
      }
    });
  };

  if (jornadaIds.length > 0) {
    for (let i = 0; i < jornadaIds.length; i += TAMANO_PAGINA_FOLIOS_REPORTE) {
      const trozo = jornadaIds.slice(i, i + TAMANO_PAGINA_FOLIOS_REPORTE);
      const { data, error } = await queryConNegocio(
        supabase
          .from('mesas_folios')
          .select(COLUMNAS_FOLIOS_REPORTE_VENTAS)
          .eq('estado', 'cerrada')
          .in('jornada_id', trozo),
        negocioId
      );

      if (error) {
        return { data: [], error };
      }

      agregarLote(data);
    }
  }

  let offset = 0;
  while (true) {
    const { data, error } = await queryConNegocio(
      supabase
        .from('mesas_folios')
        .select(COLUMNAS_FOLIOS_REPORTE_VENTAS)
        .eq('estado', 'cerrada')
        .is('jornada_id', null)
        .range(offset, offset + TAMANO_PAGINA_FOLIOS_REPORTE - 1),
      negocioId
    );

    if (error) {
      return { data: [], error };
    }

    const lote = (data || []).filter((folio) =>
      folioCerradoEnRangoFechasReporte(folio, fechaDesde, fechaHasta, jornadasPorId)
    );
    agregarLote(lote);

    if (!data || data.length < TAMANO_PAGINA_FOLIOS_REPORTE) {
      break;
    }

    offset += TAMANO_PAGINA_FOLIOS_REPORTE;
  }

  const foliosEnRango = Array.from(acumulado.values()).filter((folio) =>
    folioCerradoEnRangoFechasReporte(folio, fechaDesde, fechaHasta, jornadasPorId)
  );

  return { data: foliosEnRango, error: null };
}
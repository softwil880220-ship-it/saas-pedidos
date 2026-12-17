import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  crearIndicesProductosCatalogo,
  normalizarNombreCategoria,
  resolverProductoDeLinea,
} from './categoriaFrecuenciaPedidos';
import { formatearMoneda, normalizarTipoEntrega, TIPOS_ENTREGA } from './pedidosShared';
import { redondearMoneda } from './pedidoCarritoCalculos';
import { formatearDescripcionLineaFlete } from './pedidoFleteHelpers';
import {
  cargarJornadaAbierta,
  JORNADA_ESTADO_CERRADA,
  normalizarMeridianoHoraEs,
} from './jornadaHelpers';
import {
  concentradoCobrosPorFormaPago,
  pedidoEntregadoEnJornadaRepartidor,
  pedidoEsDomicilioRepartidor,
  pedidoRepartidorExterno,
} from './repartidorHelpers';
import {
  formatearFechaHoraEncabezadoJornadaNegocio,
  formatearHoraZonaNegocio,
} from './negocioTiempo';
import { queryConNegocio } from './tenantHelpers';
import {
  esProductoPorPeso,
  formatearLineaDetalleGuardada,
  calcularSubtotalPorUnidadVenta,
  parseCantidadPieza,
  parseGramosLinea,
} from './productoUnidadVenta';

export const PERIODOS_REPORTE = {
  SEMANA: 'semana',
  MES: 'mes',
};

export const FILTROS_VENTA_REPORTE = [
  { value: 'todos', label: 'Todos' },
  { value: 'caja', label: 'Caja' },
  { value: 'mostrador', label: 'Mostrador' },
  { value: 'whatsapp_domicilio', label: 'A domicilio' },
  { value: 'whatsapp_sucursal', label: 'Para recoger en sucursal' },
  { value: 'whatsapp', label: 'A domicilio / para recoger en sucursal (ambos)' },
  { value: 'mesas', label: 'Mesas' },
];

const CLIENTE_PUBLICO = 'Público general';

function inicioDelDia(fecha) {
  const copia = new Date(fecha);
  copia.setHours(0, 0, 0, 0);
  return copia;
}

function finDelDia(fecha) {
  const copia = new Date(fecha);
  copia.setHours(23, 59, 59, 999);
  return copia;
}

function parsearFechaLocal(valor) {
  if (!valor) return null;

  const [anio, mes, dia] = valor.split('-').map(Number);
  if (!anio || !mes || !dia) return null;

  return new Date(anio, mes - 1, dia);
}

function obtenerLunesSemanaActual(fecha = new Date()) {
  const copia = inicioDelDia(fecha);
  const diaSemana = copia.getDay();
  const diasDesdeLunes = (diaSemana + 6) % 7;
  copia.setDate(copia.getDate() - diasDesdeLunes);
  return copia;
}

export function rangoPersonalizadoActivo(fechaDesde, fechaHasta) {
  return Boolean(fechaDesde?.trim() && fechaHasta?.trim());
}

export const MODOS_FILTRO_ENTREGAS = {
  RANGO: 'rango',
  JORNADA: 'jornada',
};

export function deriveModoFiltroEntregas({
  jornadaFocoId = null,
  usaRangoPersonalizado = false,
}) {
  if (jornadaFocoId) {
    return MODOS_FILTRO_ENTREGAS.JORNADA;
  }

  if (usaRangoPersonalizado) {
    return MODOS_FILTRO_ENTREGAS.RANGO;
  }

  return null;
}

export function entregasReportePeriodoActivo({ jornadaFocoId = null, usaRangoPersonalizado = false }) {
  return Boolean(jornadaFocoId || usaRangoPersonalizado);
}

export const ESTADOS_VISTA_ENTREGAS_REPORTE = {
  PENDIENTE_MODO: 'pendiente_modo',
  RANGO_INVALIDO: 'rango_invalido',
  CARGANDO: 'cargando',
  ERROR: 'error',
  SIN_RESULTADOS: 'sin_resultados',
  DATOS: 'datos',
};

export function resolverEstadoVistaEntregasReporte({
  entregasPeriodoActivo = false,
  rangoInvalido = false,
  cargandoEntregas = false,
  errorEntregas = null,
  cantidadPedidosVisibles = 0,
}) {
  if (!entregasPeriodoActivo) {
    return ESTADOS_VISTA_ENTREGAS_REPORTE.PENDIENTE_MODO;
  }

  if (rangoInvalido) {
    return ESTADOS_VISTA_ENTREGAS_REPORTE.RANGO_INVALIDO;
  }

  if (cargandoEntregas) {
    return ESTADOS_VISTA_ENTREGAS_REPORTE.CARGANDO;
  }

  if (errorEntregas) {
    return ESTADOS_VISTA_ENTREGAS_REPORTE.ERROR;
  }

  if (cantidadPedidosVisibles === 0) {
    return ESTADOS_VISTA_ENTREGAS_REPORTE.SIN_RESULTADOS;
  }

  return ESTADOS_VISTA_ENTREGAS_REPORTE.DATOS;
}

export function timestampEntregaParaReporte(pedido) {
  if (pedido?.entregado_en) {
    return new Date(pedido.entregado_en);
  }

  return null;
}

export function pedidoEntregadoEnVentanaReporte(pedido, inicio, fin) {
  const timestamp = timestampEntregaParaReporte(pedido);
  if (!timestamp || !inicio || !fin) return false;
  if (!Number.isFinite(timestamp.getTime())) return false;
  return timestamp >= inicio && timestamp <= fin;
}

export function etiquetaPeriodoEntregasPdf({ jornadaFoco, jornadaFocoOrigen, configPeriodo }) {
  if (jornadaFoco) {
    return formatearEtiquetaJornadaFocoReporte(jornadaFoco, jornadaFocoOrigen);
  }

  if (rangoPersonalizadoActivo(configPeriodo?.fechaDesde, configPeriodo?.fechaHasta)) {
    return etiquetaPeriodoReporte(configPeriodo);
  }

  return 'Sin período seleccionado';
}

export const TAMANO_PAGINA_PEDIDOS_REPORTE = 1000;

export async function consultarPedidosReporteVentana(supabase, negocioId, inicio, fin) {
  if (!negocioId || !inicio || !fin) {
    return { data: [], error: null };
  }

  const isoInicio = inicio.toISOString();
  const isoFin = fin.toISOString();
  const acumulado = [];
  let offset = 0;

  while (true) {
    const { data, error } = await queryConNegocio(
      supabase
        .from('pedidos')
        .select('*')
        .is('deleted_at', null)
        .gte('created_at', isoInicio)
        .lte('created_at', isoFin),
      negocioId
    )
      .order('created_at', { ascending: false })
      .range(offset, offset + TAMANO_PAGINA_PEDIDOS_REPORTE - 1);

    if (error) {
      return { data: [], error };
    }

    const lote = data || [];
    acumulado.push(...lote);

    if (lote.length < TAMANO_PAGINA_PEDIDOS_REPORTE) {
      break;
    }

    offset += TAMANO_PAGINA_PEDIDOS_REPORTE;
  }

  return { data: acumulado, error: null };
}

export async function consultarPedidosReporteVentanaJornada({
  supabase,
  negocioId,
  fechaDesde,
  fechaHasta,
}) {
  if (!negocioId || !fechaDesde || !fechaHasta) {
    return { data: [], error: null };
  }

  const acumulado = [];
  let offset = 0;

  while (true) {
    const { data, error } = await supabase
      .rpc('listar_pedidos_reporte_ventas_jornada', {
        p_negocio_id: negocioId,
        p_fecha_desde: fechaDesde,
        p_fecha_hasta: fechaHasta,
      })
      .range(offset, offset + TAMANO_PAGINA_PEDIDOS_REPORTE - 1);

    if (error) {
      return { data: [], error };
    }

    const lote = data || [];
    acumulado.push(...lote);

    if (lote.length < TAMANO_PAGINA_PEDIDOS_REPORTE) {
      break;
    }

    offset += TAMANO_PAGINA_PEDIDOS_REPORTE;
  }

  return { data: acumulado, error: null };
}

export const TAMANO_PAGINA_REGISTROS_REPORTE = 1000;

export async function consultarRegistrosReportePaginados(
  supabase,
  negocioId,
  { tabla, select = '*', columnaFecha = 'created_at', inicio = null, fin = null } = {}
) {
  if (!negocioId || !tabla) {
    return { data: [], error: null };
  }

  const acumulado = [];
  let offset = 0;
  const aplicarFiltroFecha = Boolean(inicio && fin);

  while (true) {
    let query = queryConNegocio(supabase.from(tabla).select(select), negocioId);

    if (aplicarFiltroFecha) {
      query = query
        .gte(columnaFecha, inicio.toISOString())
        .lte(columnaFecha, fin.toISOString());
    }

    const { data, error } = await query
      .order(columnaFecha, { ascending: false })
      .range(offset, offset + TAMANO_PAGINA_REGISTROS_REPORTE - 1);

    if (error) {
      return { data: [], error };
    }

    const lote = data || [];
    acumulado.push(...lote);

    if (lote.length < TAMANO_PAGINA_REGISTROS_REPORTE) {
      break;
    }

    offset += TAMANO_PAGINA_REGISTROS_REPORTE;
  }

  return { data: acumulado, error: null };
}

export async function consultarPedidosEntregadosEnVentana(
  supabase,
  negocioId,
  inicio,
  fin
) {
  if (!negocioId || !inicio || !fin) {
    return { data: [], error: null };
  }

  const isoInicio = inicio.toISOString();
  const isoFin = fin.toISOString();
  const acumulado = [];
  let offset = 0;

  while (true) {
    const { data, error } = await queryConNegocio(
      supabase
        .from('pedidos')
        .select('*')
        .is('deleted_at', null)
        .eq('status', 'entregado')
        .gte('entregado_en', isoInicio)
        .lte('entregado_en', isoFin),
      negocioId
    )
      .order('entregado_en', { ascending: false })
      .range(offset, offset + TAMANO_PAGINA_PEDIDOS_REPORTE - 1);

    if (error) {
      return { data: [], error };
    }

    const lote = data || [];
    acumulado.push(...lote);

    if (lote.length < TAMANO_PAGINA_PEDIDOS_REPORTE) {
      break;
    }

    offset += TAMANO_PAGINA_PEDIDOS_REPORTE;
  }

  return { data: acumulado, error: null };
}

export function rangoFechasInvalido(fechaDesde, fechaHasta) {
  if (!rangoPersonalizadoActivo(fechaDesde, fechaHasta)) {
    return false;
  }

  const desde = parsearFechaLocal(fechaDesde);
  const hasta = parsearFechaLocal(fechaHasta);

  return Boolean(desde && hasta && desde > hasta);
}

const ZONA_FECHA_NEGOCIO = 'America/Merida';
const FECHA_ISO_REPORTE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function normalizarFechaIsoReporte(valor) {
  if (typeof valor !== 'string') return null;

  const fecha = valor.trim();
  if (!FECHA_ISO_REPORTE_REGEX.test(fecha)) return null;

  const [anio, mes, dia] = fecha.split('-').map(Number);
  const calendario = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    calendario.getUTCFullYear() !== anio ||
    calendario.getUTCMonth() + 1 !== mes ||
    calendario.getUTCDate() !== dia
  ) {
    return null;
  }

  return fecha;
}

function fechaCalendarioMerida(instante = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_FECHA_NEGOCIO }).format(instante);
}

function diaSemanaIsoMerida(instante = new Date()) {
  const etiqueta = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_FECHA_NEGOCIO,
    weekday: 'short',
  }).format(instante);
  const indice = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(etiqueta);
  if (indice < 0) return 1;
  return indice === 0 ? 7 : indice;
}

function sumarDiasCalendario(fechaIso, dias) {
  const [anio, mes, dia] = fechaIso.split('-').map(Number);
  const calendario = new Date(Date.UTC(anio, mes - 1, dia + dias));
  const y = calendario.getUTCFullYear();
  const m = calendario.getUTCMonth() + 1;
  const d = calendario.getUTCDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function primerDiaMesMerida(instante = new Date()) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_FECHA_NEGOCIO,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(instante);

  const mapa = {};
  partes.forEach((parte) => {
    if (parte.type !== 'literal') {
      mapa[parte.type] = parte.value;
    }
  });

  return `${mapa.year}-${mapa.month}-01`;
}

function lunesSemanaMerida(instante = new Date()) {
  const hoy = fechaCalendarioMerida(instante);
  const diasDesdeLunes = diaSemanaIsoMerida(instante) - 1;
  return sumarDiasCalendario(hoy, -diasDesdeLunes);
}

export function obtenerRangoFechasNegocioMerida({
  periodo,
  fechaDesde = '',
  fechaHasta = '',
} = {}) {
  if (rangoFechasInvalido(fechaDesde, fechaHasta)) {
    return null;
  }

  if (rangoPersonalizadoActivo(fechaDesde, fechaHasta)) {
    const desde = normalizarFechaIsoReporte(fechaDesde);
    const hasta = normalizarFechaIsoReporte(fechaHasta);
    if (!desde || !hasta || desde > hasta) {
      return null;
    }

    return { fechaDesde: desde, fechaHasta: hasta };
  }

  const ahora = new Date();
  const hoy = fechaCalendarioMerida(ahora);

  if (periodo === PERIODOS_REPORTE.MES) {
    return {
      fechaDesde: primerDiaMesMerida(ahora),
      fechaHasta: hoy,
    };
  }

  return {
    fechaDesde: lunesSemanaMerida(ahora),
    fechaHasta: hoy,
  };
}

export function obtenerRangoReporte({ periodo, fechaDesde = '', fechaHasta = '' }) {
  if (rangoPersonalizadoActivo(fechaDesde, fechaHasta)) {
    const desde = parsearFechaLocal(fechaDesde);
    const hasta = parsearFechaLocal(fechaHasta);

    if (desde && hasta) {
      if (desde > hasta) {
        return { inicio: null, fin: null, tipo: 'personalizado', invalido: true };
      }

      const inicio = inicioDelDia(desde);
      const fin = finDelDia(hasta);
      return { inicio, fin, tipo: 'personalizado' };
    }
  }

  const hoy = new Date();
  const fin = finDelDia(hoy);

  if (periodo === PERIODOS_REPORTE.MES) {
    const inicio = inicioDelDia(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
    return { inicio, fin, tipo: PERIODOS_REPORTE.MES };
  }

  const inicio = obtenerLunesSemanaActual(hoy);
  return { inicio, fin, tipo: PERIODOS_REPORTE.SEMANA };
}

export function obtenerRangoPeriodoReporte(periodo) {
  return obtenerRangoReporte({ periodo });
}

const MESES_CORTOS_ES = [
  'ene', 'feb', 'mar', 'abr', 'may', 'jun',
  'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
];

export function formatoFechaTarjetaPeriodo(fecha) {
  const dia = String(fecha.getDate()).padStart(2, '0');
  const mes = MESES_CORTOS_ES[fecha.getMonth()];
  const anio = fecha.getFullYear();
  return `${dia} ${mes} ${anio}`;
}

function obtenerFechasRangoPeriodo({ periodo, fechaDesde = '', fechaHasta = '' }) {
  if (rangoFechasInvalido(fechaDesde, fechaHasta)) {
    const desde = parsearFechaLocal(fechaDesde);
    const hasta = parsearFechaLocal(fechaHasta);
    return { inicio: desde, fin: hasta };
  }

  const { inicio, fin } = obtenerRangoReporte({ periodo, fechaDesde, fechaHasta });
  return { inicio, fin };
}

export function descripcionPeriodoTarjeta({ periodo, fechaDesde = '', fechaHasta = '' }) {
  if (rangoPersonalizadoActivo(fechaDesde, fechaHasta)) {
    return 'Rango personalizado';
  }

  if (periodo === PERIODOS_REPORTE.MES) {
    const hoy = new Date();
    const inicio = inicioDelDia(new Date(hoy.getFullYear(), hoy.getMonth(), 1));
    const mesNombre = inicio.toLocaleDateString('es-MX', { month: 'long' });
    return `Mes actual (${mesNombre} ${inicio.getFullYear()})`;
  }

  return 'Semana actual (lunes - hoy)';
}

export function fechasPeriodoTarjeta(configPeriodo) {
  const { inicio, fin } = obtenerFechasRangoPeriodo(configPeriodo);

  if (!inicio || !fin) {
    return '—';
  }

  if (inicio.toDateString() === fin.toDateString()) {
    return formatoFechaTarjetaPeriodo(inicio);
  }

  return `${formatoFechaTarjetaPeriodo(inicio)} - ${formatoFechaTarjetaPeriodo(fin)}`;
}

export function etiquetaPeriodoReporte(configPeriodo) {
  return `${descripcionPeriodoTarjeta(configPeriodo)} ${fechasPeriodoTarjeta(configPeriodo)}`;
}

export function etiquetaFiltroVentaReporte(filtro) {
  return FILTROS_VENTA_REPORTE.find((item) => item.value === filtro)?.label || 'Todos';
}

export function pedidoDentroDePeriodo(pedido, configPeriodo) {
  if (!pedido?.created_at) return false;
  if (rangoFechasInvalido(configPeriodo.fechaDesde, configPeriodo.fechaHasta)) {
    return false;
  }

  const fecha = new Date(pedido.created_at);
  const { inicio, fin } = obtenerRangoReporte(configPeriodo);
  if (!inicio || !fin) return false;

  return fecha >= inicio && fecha <= fin;
}

export function pedidoCoincideFiltroVenta(pedido, filtro) {
  const esCaja = pedido.tipo === 'presencial';
  const esMostrador = pedido.tipo === 'mostrador';
  const esMesa = pedido.tipo === 'mesa';
  const esWhatsapp = !pedido.tipo || pedido.tipo === 'whatsapp';
  const tipoEntrega = normalizarTipoEntrega(pedido.tipo_entrega);

  switch (filtro) {
    case 'caja':
      return esCaja;
    case 'mostrador':
      return esMostrador;
    case 'mesas':
      return esMesa;
    case 'whatsapp':
      return esWhatsapp;
    case 'whatsapp_domicilio':
      return esWhatsapp && tipoEntrega === TIPOS_ENTREGA.DOMICILIO;
    case 'whatsapp_sucursal':
      return esWhatsapp && tipoEntrega === TIPOS_ENTREGA.SUCURSAL;
    case 'todos':
    default:
      return true;
  }
}

export function filtrarPedidosReporte(pedidos, configPeriodo, filtroVenta) {
  return pedidos.filter(
    (pedido) =>
      pedidoDentroDePeriodo(pedido, configPeriodo) &&
      pedidoCoincideFiltroVenta(pedido, filtroVenta)
  );
}

export function filtrarPedidosReporteVentasJornada(pedidos, filtroVenta) {
  return (pedidos || []).filter((pedido) => pedidoCoincideFiltroVenta(pedido, filtroVenta));
}

export function calcularResumenReporte(pedidos) {
  const totalPedidos = pedidos.length;
  const montoAcumulado = pedidos.reduce(
    (suma, pedido) => suma + Number(pedido.total || 0),
    0
  );

  return { totalPedidos, montoAcumulado };
}

function obtenerNombreBaseProductoReporte(linea) {
  const nombre = String(linea?.nombre ?? '').trim();
  if (nombre) {
    return nombre;
  }

  const texto = String(linea?.descripcion ?? '').trim();
  const indiceVariantes = texto.indexOf(' (');
  return indiceVariantes >= 0 ? texto.slice(0, indiceVariantes).trim() : texto || 'Producto';
}

function obtenerClaveAgrupacionProductoReporte(linea) {
  const productoId = linea?.productoId;
  if (productoId != null && String(productoId).trim() !== '') {
    return `id:${String(productoId)}`;
  }

  const nombre = obtenerNombreBaseProductoReporte(linea);
  return `nombre:${nombre.toLocaleLowerCase('es')}`;
}

function obtenerCantidadLineaReporte(linea) {
  if (esProductoPorPeso(linea)) {
    return parseGramosLinea(linea?.cantidad);
  }

  const cantidad = parseInt(linea?.cantidad, 10);
  return Number.isFinite(cantidad) && cantidad > 0 ? cantidad : 1;
}

function obtenerSubtotalLineaReporte(linea) {
  const subtotal = Number(linea?.subtotal);
  if (Number.isFinite(subtotal)) {
    return subtotal;
  }

  const precioUnitario = Number(linea?.precio_unitario ?? linea?.precioUnitario);
  if (!Number.isFinite(precioUnitario)) {
    return 0;
  }

  return calcularSubtotalPorUnidadVenta({
    unidadVenta: linea?.unidad_venta,
    cantidad: linea?.cantidad,
    precioUnitario,
  });
}

export function calcularReportePorCategoria(pedidos, productos) {
  const indices = crearIndicesProductosCatalogo(productos);
  const mapa = new Map();

  const agregar = (categoria, cantidad, subtotal) => {
    const previo = mapa.get(categoria);
    if (previo) {
      mapa.set(categoria, {
        nombre: previo.nombre,
        cantidadVendida: previo.cantidadVendida + cantidad,
        totalFacturado: previo.totalFacturado + subtotal,
      });
      return;
    }

    mapa.set(categoria, {
      nombre: categoria,
      cantidadVendida: cantidad,
      totalFacturado: subtotal,
    });
  };

  (pedidos || []).forEach((pedido) => {
    const lineas = Array.isArray(pedido.lineas_detalle) ? pedido.lineas_detalle : [];
    if (lineas.length === 0) {
      return;
    }

    lineas.forEach((linea) => {
      const producto = resolverProductoDeLinea(linea, indices.porId, indices.porNombre);
      const categoria = normalizarNombreCategoria(producto?.categoria);
      agregar(
        categoria,
        obtenerCantidadLineaReporte(linea),
        obtenerSubtotalLineaReporte(linea)
      );
    });
  });

  return Array.from(mapa.values())
    .map(({ nombre, cantidadVendida, totalFacturado }) => ({
      nombre,
      cantidadVendida,
      totalFacturado:
        Math.round((totalFacturado + Number.EPSILON) * 100) / 100,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
}

export function calcularReportePorProducto(pedidos) {
  const mapa = new Map();

  const agregar = (clave, nombre, cantidad, subtotal) => {
    const previo = mapa.get(clave);
    if (previo) {
      mapa.set(clave, {
        nombre: previo.nombre,
        cantidadVendida: previo.cantidadVendida + cantidad,
        totalFacturado: previo.totalFacturado + subtotal,
      });
      return;
    }

    mapa.set(clave, {
      nombre,
      cantidadVendida: cantidad,
      totalFacturado: subtotal,
    });
  };

  (pedidos || []).forEach((pedido) => {
    const lineas = Array.isArray(pedido.lineas_detalle) ? pedido.lineas_detalle : [];

    if (lineas.length > 0) {
      lineas.forEach((linea) => {
        agregar(
          obtenerClaveAgrupacionProductoReporte(linea),
          obtenerNombreBaseProductoReporte(linea),
          obtenerCantidadLineaReporte(linea),
          obtenerSubtotalLineaReporte(linea)
        );
      });
      return;
    }

    const resumen = pedido.producto?.trim();
    if (!resumen) return;

    agregar(`resumen:${resumen}`, resumen, 1, Number(pedido.total) || 0);
  });

  return Array.from(mapa.values())
    .map(({ nombre, cantidadVendida, totalFacturado }) => ({
      nombre,
      cantidadVendida,
      totalFacturado:
        Math.round((totalFacturado + Number.EPSILON) * 100) / 100,
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }));
}

export function formatearClienteReporte(pedido) {
  const cliente = pedido.cliente?.trim() || CLIENTE_PUBLICO;
  const referencia = pedido.referencia?.trim();

  if (referencia) {
    return `${cliente} — ${referencia}`;
  }

  return cliente;
}

export function etiquetaTipoEntregaReporte(pedido) {
  if (pedido.tipo === 'presencial') {
    return 'Caja';
  }

  if (pedido.tipo === 'mesa' || pedido.tipo === 'mesa_folio_cobrado' || pedido.es_folio_mesa_cobrado) {
    return 'Mesas';
  }

  if (pedido.tipo === 'mostrador') {
    return 'Mostrador';
  }

  const tipoEntrega = normalizarTipoEntrega(pedido.tipo_entrega);
  return tipoEntrega === TIPOS_ENTREGA.SUCURSAL
    ? 'Para recoger en sucursal'
    : 'A domicilio';
}

const FORMAS_PAGO_REPORTE = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'link_pago', label: 'Link de pago' },
];

export function formatearFormaPagoReporte(pedido) {
  const valor = String(pedido.forma_pago ?? '').trim();
  if (!valor) return '—';

  return FORMAS_PAGO_REPORTE.find((forma) => forma.value === valor)?.label || '—';
}

export function formatearProductosReporte(pedido) {
  const lineas = Array.isArray(pedido.lineas_detalle) ? pedido.lineas_detalle : [];

  if (lineas.length > 0) {
    return lineas
      .map((linea) => {
        if (linea.es_flete === true) {
          const descripcion = (linea.descripcion || '').trim();
          if (descripcion) {
            return descripcion;
          }

          return formatearDescripcionLineaFlete({
            zonaNombre: linea.zona_nombre,
            monto: linea.monto ?? linea.subtotal ?? linea.precio_unitario,
            manual: linea.flete_manual === true || !linea.zona_id,
          });
        }

        const textoPeso = formatearLineaDetalleGuardada(linea);
        if (textoPeso) {
          return textoPeso;
        }

        const descripcion = (linea.descripcion || linea.nombre || 'Producto').trim();
        const cantidad = parseCantidadPieza(linea.cantidad);
        const precioUnitario = linea.precio_unitario;

        if (
          precioUnitario != null &&
          precioUnitario !== '' &&
          Number.isFinite(Number(precioUnitario))
        ) {
          return `${descripcion} x${cantidad} — ${formatearMoneda(precioUnitario)} c/u`;
        }

        return `${descripcion} x${cantidad}`;
      })
      .join(', ');
  }

  const resumen = pedido.producto?.trim();
  if (resumen) return resumen;

  return '—';
}

export function formatearFechaPedidoReporte(createdAt) {
  if (!createdAt) return '—';

  return new Date(createdAt).toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function claveFechaDesdeDate(fecha) {
  const year = fecha.getFullYear();
  const month = String(fecha.getMonth() + 1).padStart(2, '0');
  const day = String(fecha.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatearEncabezadoGrupoFecha(fecha) {
  const diaSemana = fecha.toLocaleDateString('es-MX', { weekday: 'long' });
  const diaCapitalizado = diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1);
  const dia = fecha.getDate();
  const mes = MESES_CORTOS_ES[fecha.getMonth()];
  const anio = fecha.getFullYear();

  return `${diaCapitalizado}, ${dia} ${mes} ${anio}`;
}

export function formatearHoraPedidoLista(createdAt) {
  if (!createdAt) return '—';

  return normalizarMeridianoHoraEs(formatearHoraZonaNegocio(createdAt));
}

export function agruparPedidosPorDia(pedidos) {
  const grupos = new Map();

  pedidos.forEach((pedido) => {
    const fecha = pedido.created_at ? new Date(pedido.created_at) : new Date(0);
    const clave = claveFechaDesdeDate(fecha);

    if (!grupos.has(clave)) {
      grupos.set(clave, { clave, fecha, pedidos: [] });
    }

    grupos.get(clave).pedidos.push(pedido);
  });

  return Array.from(grupos.values())
    .sort((a, b) => b.fecha - a.fecha)
    .map((grupo) => ({
      ...grupo,
      jornadaId: null,
      esGrupoJornada: false,
      etiqueta: formatearEncabezadoGrupoFecha(grupo.fecha),
      etiquetaTotal: 'Total del día',
      totalDelDia: grupo.pedidos.reduce(
        (suma, pedido) => suma + Number(pedido.total || 0),
        0
      ),
      pedidos: grupo.pedidos.sort(
        (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
      ),
    }));
}

function capitalizarMesEnFechaJornada(texto) {
  return String(texto ?? '').replace(
    /(\d{1,2})\s+([a-záéíóúñ]+)\s+(\d{4})/i,
    (_, dia, mes, anio) => `${dia} ${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${anio}`
  );
}

function formatearFechaHoraJornadaReporte(iso) {
  if (!iso) return '—';

  return capitalizarMesEnFechaJornada(
    normalizarMeridianoHoraEs(formatearFechaHoraEncabezadoJornadaNegocio(iso))
  );
}

export const ORIGEN_JORNADA_FOCO_ABIERTA = 'abierta';
export const ORIGEN_JORNADA_FOCO_ULTIMA_CERRADA = 'ultima_cerrada';

export function jornadaEstaCerrada(jornada) {
  if (!jornada) return false;
  if (jornada.estado === JORNADA_ESTADO_CERRADA) return true;
  return Boolean(jornada.cerrada_en);
}

export function formatearEncabezadoGrupoJornada(jornada) {
  if (!jornada?.abierta_en) {
    return 'Jornada';
  }

  const apertura = formatearFechaHoraJornadaReporte(jornada.abierta_en);

  if (jornadaEstaCerrada(jornada)) {
    if (jornada.cerrada_en) {
      const cierre = formatearFechaHoraJornadaReporte(jornada.cerrada_en);
      return `Jornada: ${apertura} — ${cierre}`;
    }

    return `Jornada: ${apertura} — Cerrada`;
  }

  return `Jornada: ${apertura} — Abierta`;
}

export function formatearEtiquetaJornadaFocoReporte(jornada, origen) {
  if (!jornada?.abierta_en) {
    return 'Jornada';
  }

  const apertura = formatearFechaHoraJornadaReporte(jornada.abierta_en);

  if (origen === ORIGEN_JORNADA_FOCO_ULTIMA_CERRADA || jornadaEstaCerrada(jornada)) {
    if (jornada.cerrada_en) {
      const cierre = formatearFechaHoraJornadaReporte(jornada.cerrada_en);
      return `Última jornada cerrada: ${apertura} — ${cierre}`;
    }

    return `Última jornada cerrada: ${apertura} — Cerrada`;
  }

  return `Jornada en curso: ${apertura} — Abierta`;
}

function construirGrupoPedidosReporte({ clave, jornadaId, fecha, pedidos, jornadasPorId }) {
  const esGrupoJornada = Boolean(jornadaId);
  const totalDelDia = pedidos.reduce(
    (suma, pedido) => suma + Number(pedido.total || 0),
    0
  );
  const pedidosOrdenados = [...pedidos].sort(
    (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
  );

  if (esGrupoJornada) {
    return {
      clave,
      jornadaId,
      esGrupoJornada: true,
      fecha,
      pedidos: pedidosOrdenados,
      etiqueta: formatearEncabezadoGrupoJornada(jornadasPorId[jornadaId]),
      etiquetaTotal: 'Total de la jornada',
      totalDelDia,
    };
  }

  return {
    clave,
    jornadaId: null,
    esGrupoJornada: false,
    fecha,
    pedidos: pedidosOrdenados,
    etiqueta: formatearEncabezadoGrupoFecha(fecha),
    etiquetaTotal: 'Total del día',
    totalDelDia,
  };
}

export function agruparPedidosPorJornada(pedidos, jornadasPorId = {}) {
  const grupos = new Map();

  (pedidos || []).forEach((pedido) => {
    if (pedido?.jornada_id) {
      const clave = `jornada:${pedido.jornada_id}`;
      const jornada = jornadasPorId[pedido.jornada_id];
      const fechaOrden = jornada?.abierta_en
        ? new Date(jornada.abierta_en)
        : new Date(pedido.created_at || 0);

      if (!grupos.has(clave)) {
        grupos.set(clave, {
          clave,
          jornadaId: pedido.jornada_id,
          fecha: fechaOrden,
          pedidos: [],
        });
      }

      grupos.get(clave).pedidos.push(pedido);
      return;
    }

    const fecha = pedido.created_at ? new Date(pedido.created_at) : new Date(0);
    const clave = `dia:${claveFechaDesdeDate(fecha)}`;

    if (!grupos.has(clave)) {
      grupos.set(clave, {
        clave,
        jornadaId: null,
        fecha,
        pedidos: [],
      });
    }

    grupos.get(clave).pedidos.push(pedido);
  });

  return Array.from(grupos.values())
    .sort((a, b) => b.fecha - a.fecha)
    .map((grupo) =>
      construirGrupoPedidosReporte({
        ...grupo,
        pedidos: grupo.pedidos,
        jornadasPorId,
      })
    );
}

export const CLAVE_REPARTIDOR_SIN_ASIGNAR = '__sin_asignar__';
export const CLAVE_REPARTIDOR_EXTERNO = '__externo__';

function claveRepartidorPedidoEntrega(pedido) {
  if (pedidoRepartidorExterno(pedido)) return CLAVE_REPARTIDOR_EXTERNO;
  if (pedido?.repartidor_usuario_id) return pedido.repartidor_usuario_id;
  return CLAVE_REPARTIDOR_SIN_ASIGNAR;
}

export function etiquetaRepartidorEntrega(claveRepartidor, repartidoresPorId = {}) {
  if (claveRepartidor === CLAVE_REPARTIDOR_EXTERNO) return 'Repartidor externo';
  if (claveRepartidor === CLAVE_REPARTIDOR_SIN_ASIGNAR) return 'Sin asignar';
  return repartidoresPorId[claveRepartidor]?.nombre || 'Repartidor desconocido';
}

export function pedidoEntregadoElegibleReporte(pedido) {
  return pedidoEsDomicilioRepartidor(pedido) && pedido?.status === 'entregado';
}

export function filtrarPedidosEntregadosReporte(
  pedidos,
  configPeriodo,
  jornadaId = null,
  jornadasPorId = {}
) {
  const elegibles = (pedidos || []).filter(pedidoEntregadoElegibleReporte);

  if (jornadaId && jornadasPorId[jornadaId]) {
    const jornada = jornadasPorId[jornadaId];
    return elegibles
      .filter((pedido) => pedidoEntregadoEnJornadaRepartidor(pedido, jornada))
      .sort(
        (a, b) =>
          new Date(b.entregado_en || 0) - new Date(a.entregado_en || 0)
      );
  }

  if (!rangoPersonalizadoActivo(configPeriodo.fechaDesde, configPeriodo.fechaHasta)) {
    return [];
  }

  if (rangoFechasInvalido(configPeriodo.fechaDesde, configPeriodo.fechaHasta)) {
    return [];
  }

  const { inicio, fin } = obtenerRangoReporte(configPeriodo);
  if (!inicio || !fin) return [];

  return elegibles
    .filter((pedido) => pedidoEntregadoEnVentanaReporte(pedido, inicio, fin))
    .sort(
      (a, b) =>
        new Date(b.entregado_en || 0) - new Date(a.entregado_en || 0)
    );
}

export function filtrarPedidosEntregadosPorRepartidor(pedidos, claveRepartidor = '') {
  if (!claveRepartidor) {
    return pedidos || [];
  }

  return (pedidos || []).filter(
    (pedido) => claveRepartidorPedidoEntrega(pedido) === claveRepartidor
  );
}

export function repartidoresDetalleEntregasJornada(grupo, repartidorEtiquetaFallback = null) {
  if (grupo?.entregasPorRepartidor?.length) {
    return grupo.entregasPorRepartidor;
  }

  if (!grupo?.pedidos?.length) {
    return [];
  }

  return [
    {
      claveRepartidor: '__todos__',
      etiqueta: repartidorEtiquetaFallback || 'Entregas',
      pedidos: grupo.pedidos,
      resumen: calcularResumenReporte(grupo.pedidos),
    },
  ];
}

export function construirFilasDetalleEntregasPorJornadaPdf(
  porJornada = [],
  repartidorEtiquetaFallback = null
) {
  const filas = [];

  (porJornada || []).forEach((grupo) => {
    filas.push([
      {
        content: `${grupo.etiqueta} — ${grupo.etiquetaTotal}: ${formatearMoneda(grupo.totalDelDia)}`,
        colSpan: 6,
        styles: {
          fillColor: [236, 253, 245],
          textColor: [20, 83, 45],
          fontStyle: 'bold',
        },
      },
    ]);

    repartidoresDetalleEntregasJornada(grupo, repartidorEtiquetaFallback).forEach((fila) => {
      filas.push([
        {
          content: `${fila.etiqueta} — ${fila.resumen.totalPedidos} pedido${
            fila.resumen.totalPedidos === 1 ? '' : 's'
          } — ${formatearMoneda(fila.resumen.montoAcumulado)}`,
          colSpan: 6,
          styles: {
            fillColor: [241, 245, 249],
            textColor: [51, 65, 85],
            fontStyle: 'bold',
          },
        },
      ]);

      (fila.pedidos || []).forEach((pedido) => {
        filas.push([
          formatearHoraPedidoLista(pedido.entregado_en),
          pedido.folio != null ? String(pedido.folio) : '—',
          formatearClienteReporte(pedido),
          formatearFormaPagoReporte(pedido),
          formatearProductosReporte(pedido),
          formatearMoneda(pedido.total),
        ]);
      });
    });
  });

  return filas;
}

export function agruparEntregasPorRepartidor(pedidos, repartidoresPorId = {}) {
  const grupos = new Map();

  (pedidos || []).forEach((pedido) => {
    const clave = claveRepartidorPedidoEntrega(pedido);

    if (!grupos.has(clave)) {
      grupos.set(clave, {
        claveRepartidor: clave,
        etiqueta: etiquetaRepartidorEntrega(clave, repartidoresPorId),
        pedidos: [],
      });
    }

    grupos.get(clave).pedidos.push(pedido);
  });

  return Array.from(grupos.values())
    .map((grupo) => ({
      ...grupo,
      resumen: calcularResumenReporte(grupo.pedidos),
    }))
    .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'));
}

export function agruparEntregasPorJornada(pedidos, jornadasPorId = {}) {
  return agruparPedidosPorJornada(pedidos, jornadasPorId);
}

export function enriquecerEntregasPorJornada(
  grupos = [],
  repartidoresPorId = {},
  { incluirRepartidor = true } = {}
) {
  return (grupos || []).map((grupo) => ({
    ...grupo,
    cobrosPorFormaPago: concentradoCobrosPorFormaPago(grupo.pedidos),
    entregasPorRepartidor: incluirRepartidor
      ? agruparEntregasPorRepartidor(grupo.pedidos, repartidoresPorId)
      : [],
  }));
}

export function enriquecerEntregasPorJornadaConCobros(grupos = []) {
  return enriquecerEntregasPorJornada(grupos, {}, { incluirRepartidor: false });
}

export function sufijoRepartidorInlineEntregasJornada(entregasPorRepartidor) {
  if (!Array.isArray(entregasPorRepartidor) || entregasPorRepartidor.length !== 1) {
    return '';
  }

  return ` · ${entregasPorRepartidor[0].etiqueta}`;
}

export function sufijoFormaPagoInlineEntregasJornada(cobrosPorFormaPago) {
  if (!Array.isArray(cobrosPorFormaPago) || cobrosPorFormaPago.length !== 1) {
    return '';
  }

  return ` · ${cobrosPorFormaPago[0].etiqueta}`;
}

export function etiquetaPedidosEntregasJornadaPdf(grupo) {
  const cantidad = grupo.pedidos?.length ?? 0;
  const partes = [String(cantidad)];

  const repartidores = grupo.entregasPorRepartidor;
  if (Array.isArray(repartidores) && repartidores.length === 1) {
    partes.push(repartidores[0].etiqueta);
  }

  const cobros = grupo.cobrosPorFormaPago;
  if (Array.isArray(cobros) && cobros.length === 1) {
    partes.push(cobros[0].etiqueta);
  }

  return partes.length === 1 ? partes[0] : partes.join(' · ');
}

export function construirFilasEntregasPorJornadaPdf(grupos = []) {
  return (grupos || []).flatMap((grupo) => {
    const filas = [
      [
        grupo.etiqueta,
        etiquetaPedidosEntregasJornadaPdf(grupo),
        formatearMoneda(grupo.totalDelDia),
      ],
    ];

    const repartidores = grupo.entregasPorRepartidor;
    if (Array.isArray(repartidores) && repartidores.length > 1) {
      repartidores.forEach((fila) => {
        filas.push([
          `  ${fila.etiqueta}`,
          String(fila.resumen.totalPedidos),
          formatearMoneda(fila.resumen.montoAcumulado),
        ]);
      });
    }

    const cobros = grupo.cobrosPorFormaPago;
    if (Array.isArray(cobros) && cobros.length > 1) {
      cobros.forEach((cobro) => {
        filas.push([`  ${cobro.etiqueta}`, String(cobro.cantidad), formatearMoneda(cobro.total)]);
      });
    }

    return filas;
  });
}

export async function resolverJornadaActualParaReporte(supabase, negocioId) {
  if (!negocioId) {
    return { jornada: null, origen: null, error: null };
  }

  const { data: abierta, error: errorAbierta } = await cargarJornadaAbierta(
    supabase,
    negocioId
  );

  if (errorAbierta) {
    return { jornada: null, origen: null, error: errorAbierta };
  }

  if (abierta) {
    return {
      jornada: abierta,
      origen: ORIGEN_JORNADA_FOCO_ABIERTA,
      error: null,
    };
  }

  const { data, error } = await queryConNegocio(
    supabase
      .from('jornadas')
      .select('id, negocio_id, estado, abierta_en, cerrada_en')
      .order('abierta_en', { ascending: false })
      .limit(1)
      .maybeSingle(),
    negocioId
  );

  return {
    jornada: data ?? null,
    origen: data ? ORIGEN_JORNADA_FOCO_ULTIMA_CERRADA : null,
    error: error ?? null,
  };
}

export function normalizarRetirosDetalleArqueo(retirosDetalle) {
  const lista = Array.isArray(retirosDetalle) ? retirosDetalle : [];

  return lista
    .map((retiro, indice) => ({
      retiro_id: retiro?.retiro_id ?? null,
      monto: Number(retiro?.monto) || 0,
      motivo: retiro?.motivo?.trim() || 'Sin motivo',
      usuario: retiro?.usuario ?? null,
      created_at: retiro?.created_at ?? null,
      _key: retiro?.retiro_id ?? `snapshot-${indice}`,
    }))
    .sort(
      (a, b) => new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime()
    );
}

export function sumaRetirosDetalleArqueo(retirosDetalle) {
  return redondearMoneda(
    normalizarRetirosDetalleArqueo(retirosDetalle).reduce(
      (suma, retiro) => suma + (Number(retiro.monto) || 0),
      0
    )
  );
}

export const MENSAJE_ARQUEO_SIN_DESGLOSE_RETIROS =
  'Sin desglose guardado (arqueo anterior al cierre con detalle).';

export function periodoMultiplesDias(configPeriodo) {
  const { inicio, fin } = obtenerRangoReporte(configPeriodo);
  if (!inicio || !fin) return false;

  return inicio.toDateString() !== fin.toDateString();
}

/** Línea de encabezado PDF (misma convención que Monto acumulado). Solo ASCII en el prefijo. */
export function formatearLineaEncabezadoReporteVentasPdf(etiqueta, monto) {
  return `${etiqueta}: ${formatearMoneda(monto)}`;
}

export function lineasEncabezadoAjustesReporteVentasPdf({
  promociones = 0,
  descuentosManuales = 0,
} = {}) {
  const lineas = [];
  const promos = Number(promociones) || 0;
  const manuales = Number(descuentosManuales) || 0;

  if (promos > 0) {
    lineas.push(formatearLineaEncabezadoReporteVentasPdf('Promociones', promos));
  }
  if (manuales > 0) {
    lineas.push(formatearLineaEncabezadoReporteVentasPdf('Descuentos manuales', manuales));
  }

  return lineas;
}

export function exportarReportePdf({
  configPeriodo,
  filtroVenta,
  resumen,
  categorias = [],
  productos,
  pedidos,
  jornadasPorId = {},
  habilitarMesas = true,
  conciliacionBruto = null,
  notaMesasNeto = '',
}) {
  const doc = new jsPDF();
  const tituloPeriodo = etiquetaPeriodoReporte(configPeriodo);
  const tituloFiltro = etiquetaFiltroVentaReporte(filtroVenta);

  doc.setFontSize(16);
  doc.setTextColor(20, 83, 45);
  doc.text('Reporte de ventas', 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Período: ${tituloPeriodo}`, 14, 26);
  doc.text(`Tipo de venta: ${tituloFiltro}`, 14, 32);
  doc.text(`Total de pedidos: ${resumen.totalPedidos}`, 14, 40);
  doc.text(`Monto acumulado: ${formatearMoneda(resumen.montoAcumulado)}`, 14, 46);

  const aplicarEstiloEncabezadoCuerpoReporteVentasPdf = () => {
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
  };

  let yEncabezado = 52;
  const muestraNotaMesas =
    habilitarMesas === true &&
    (filtroVenta === 'todos' || filtroVenta === 'mesas') &&
    notaMesasNeto;

  if (muestraNotaMesas) {
    aplicarEstiloEncabezadoCuerpoReporteVentasPdf();
    doc.text(notaMesasNeto, 14, yEncabezado, { maxWidth: 180 });
    yEncabezado += 6;
  }

  const promosPdf =
    conciliacionBruto?.promociones > 0
      ? conciliacionBruto.promociones
      : Number(resumen.promocionesDelPeriodo) || 0;
  const manualesPdf = Number(conciliacionBruto?.descuentosManuales) || 0;

  lineasEncabezadoAjustesReporteVentasPdf({
    promociones: promosPdf,
    descuentosManuales: manualesPdf,
  }).forEach((linea) => {
    aplicarEstiloEncabezadoCuerpoReporteVentasPdf();
    doc.text(linea, 14, yEncabezado);
    yEncabezado += 6;
  });

  let startYSeccion = yEncabezado + 2;

  doc.setFontSize(11);
  doc.setTextColor(20, 83, 45);
  doc.text('Reporte por categoría', 14, startYSeccion);

  autoTable(doc, {
    startY: startYSeccion + 4,
    head: [['Categoría', 'Cantidad vendida', 'Total facturado']],
    body: categorias.length
      ? categorias.map((fila) => [
          fila.nombre,
          String(fila.cantidadVendida),
          formatearMoneda(fila.totalFacturado),
        ])
      : [['—', '0', '—']],
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [20, 83, 45], textColor: 255 },
    alternateRowStyles: { fillColor: [236, 253, 245] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
    },
  });

  startYSeccion = (doc.lastAutoTable?.finalY ?? startYSeccion) + 8;

  const reportePorProducto = Array.isArray(productos)
    ? productos
    : calcularReportePorProducto(pedidos);

  doc.setFontSize(11);
  doc.setTextColor(20, 83, 45);
  doc.text('Reporte por producto', 14, startYSeccion);

  autoTable(doc, {
    startY: startYSeccion + 4,
    head: [['Producto', 'Cantidad vendida', 'Total facturado']],
    body: reportePorProducto.length
      ? reportePorProducto.map((fila) => [
          fila.nombre,
          String(fila.cantidadVendida),
          formatearMoneda(fila.totalFacturado),
        ])
      : [['—', '0', '—']],
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [20, 83, 45], textColor: 255 },
    alternateRowStyles: { fillColor: [236, 253, 245] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
    },
  });

  const inicioTablaPedidos = (doc.lastAutoTable?.finalY ?? startYSeccion) + 8;

  const multiplesDias = periodoMultiplesDias(configPeriodo);
  let filas = [];

  if (multiplesDias) {
    agruparPedidosPorJornada(pedidos, jornadasPorId).forEach((grupo) => {
      filas.push([
        {
          content: `${grupo.etiqueta} — ${grupo.etiquetaTotal}: ${formatearMoneda(grupo.totalDelDia)}`,
          colSpan: 7,
          styles: {
            fillColor: [236, 253, 245],
            textColor: [20, 83, 45],
            fontStyle: 'bold',
          },
        },
      ]);

      grupo.pedidos.forEach((pedido) => {
        filas.push([
          formatearHoraPedidoLista(pedido.created_at),
          pedido.folio !== null ? String(pedido.folio) : '',
          formatearClienteReporte(pedido),
          formatearFormaPagoReporte(pedido),
          formatearProductosReporte(pedido),
          etiquetaTipoEntregaReporte(pedido),
          formatearMoneda(pedido.total),
        ]);
      });
    });
  } else {
    filas = pedidos.map((pedido) => [
      formatearFechaPedidoReporte(pedido.created_at),
      pedido.folio !== null ? String(pedido.folio) : '',
      formatearClienteReporte(pedido),
      formatearFormaPagoReporte(pedido),
      formatearProductosReporte(pedido),
      etiquetaTipoEntregaReporte(pedido),
      formatearMoneda(pedido.total),
    ]);
  }

  autoTable(doc, {
    startY: inicioTablaPedidos,
    head: [
      [
        multiplesDias ? 'Hora' : 'Fecha',
        'Folio',
        'Cliente',
        'Forma de pago',
        'Productos',
        'Tipo de entrega',
        'Total',
      ],
    ],
    body: filas.length > 0 ? filas : [['—', '—', '—', 'Sin pedidos en el período', '—', '—', '—']],
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [20, 83, 45], textColor: 255 },
    alternateRowStyles: { fillColor: [236, 253, 245] },
    columnStyles: {
      4: { cellWidth: 60 },
      6: { halign: 'right' },
    },
  });

  const { tipo } = obtenerRangoReporte(configPeriodo);
  const sufijos = {
    [PERIODOS_REPORTE.MES]: 'mes',
    [PERIODOS_REPORTE.SEMANA]: 'semana',
    personalizado: 'personalizado',
  };
  doc.save(`reporte-ventas-${sufijos[tipo] || 'reporte'}.pdf`);
}

const FORMAS_PAGO_ARQUEO_PDF = [
  { label: 'Efectivo', sistema: 'efectivo_sistema', contado: 'efectivo_contado' },
  { label: 'Tarjeta', sistema: 'tarjeta_sistema', contado: 'tarjeta_contado' },
  {
    label: 'Transferencia',
    sistema: 'transferencia_sistema',
    contado: 'transferencia_contado',
  },
  { label: 'Link de pago', sistema: 'link_sistema', contado: 'link_contado' },
];

export function filtrarPorPeriodoCreatedAt(registros, configPeriodo) {
  if (rangoFechasInvalido(configPeriodo.fechaDesde, configPeriodo.fechaHasta)) {
    return [];
  }

  const { inicio, fin } = obtenerRangoReporte(configPeriodo);
  if (!inicio || !fin) return [];

  return (registros || [])
    .filter((registro) => {
      const fecha = new Date(registro.created_at || 0);
      return fecha >= inicio && fecha <= fin;
    })
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
}

export function filtrarArqueosReporte(arqueos, configPeriodo) {
  return filtrarPorPeriodoCreatedAt(arqueos, configPeriodo);
}

function formatearDesgloseArqueoPdf(arqueo) {
  return FORMAS_PAGO_ARQUEO_PDF.map(
    ({ label, sistema, contado }) =>
      `${label}: sistema ${formatearMoneda(arqueo[sistema])}, contado ${formatearMoneda(arqueo[contado])}`
  ).join('\n');
}

function formatearRetirosArqueoPdf(arqueo) {
  const ventasTotalesDelDia =
    (Number(arqueo.total_sistema) || 0) -
    (Number(arqueo.fondo_fijo_del_dia) || 0) +
    (Number(arqueo.retiros_del_dia) || 0);

  const lineas = [`Ventas totales del día: ${formatearMoneda(ventasTotalesDelDia)}`];

  if (Number(arqueo.fondo_fijo_del_dia) > 0) {
    lineas.push(`Fondo fijo del día: ${formatearMoneda(arqueo.fondo_fijo_del_dia)}`);
  }

  lineas.push(`Retiros del día: ${formatearMoneda(arqueo.retiros_del_dia)}`);

  const retirosDelArqueo = normalizarRetirosDetalleArqueo(arqueo.retiros_detalle);

  if (retirosDelArqueo.length > 0) {
    retirosDelArqueo.forEach((retiro) => {
      lineas.push(
        `${formatearHoraPedidoLista(retiro.created_at)} — ${retiro.motivo} — ${formatearMoneda(retiro.monto)}`
      );
    });
    return lineas.join('\n');
  }

  if (Number(arqueo.retiros_del_dia) > 0) {
    lineas.push(MENSAJE_ARQUEO_SIN_DESGLOSE_RETIROS);
    return lineas.join('\n');
  }

  lineas.push('Sin retiros registrados ese día.');
  return lineas.join('\n');
}

function formatearDiferenciaArqueoPdf(valor) {
  const diferencia = Number(valor) || 0;
  const prefijo = diferencia > 0 ? '+' : '';
  return `${prefijo}${formatearMoneda(diferencia)}`;
}

export function exportarArqueosPdf({ configPeriodo, arqueos }) {
  const doc = new jsPDF();
  const arqueosFiltrados = filtrarArqueosReporte(arqueos, configPeriodo);
  const tituloPeriodo = etiquetaPeriodoReporte(configPeriodo);

  doc.setFontSize(16);
  doc.setTextColor(20, 83, 45);
  doc.text('Reporte de arqueos', 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Período: ${tituloPeriodo}`, 14, 26);
  doc.text(`Total de arqueos: ${arqueosFiltrados.length}`, 14, 32);

  const filas = arqueosFiltrados.map((arqueo) => [
    formatearFechaPedidoReporte(arqueo.created_at),
    arqueo.usuario?.trim() || '—',
    formatearDesgloseArqueoPdf(arqueo),
    formatearRetirosArqueoPdf(arqueo),
    formatearDiferenciaArqueoPdf(arqueo.diferencia),
  ]);

  autoTable(doc, {
    startY: 40,
    head: [
      [
        'Fecha y hora',
        'Usuario',
        'Desglose (sistema / contado)',
        'Retiros del día',
        'Diferencia',
      ],
    ],
    body:
      filas.length > 0 ? filas : [['—', '—', 'Sin arqueos en el período', '—', '—']],
    styles: { fontSize: 7, cellPadding: 2, valign: 'top' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255 },
    alternateRowStyles: { fillColor: [236, 253, 245] },
    columnStyles: {
      0: { cellWidth: 28 },
      2: { cellWidth: 52 },
      3: { cellWidth: 48 },
      4: { halign: 'right', cellWidth: 22 },
    },
  });

  const { tipo } = obtenerRangoReporte(configPeriodo);
  const sufijos = {
    [PERIODOS_REPORTE.MES]: 'mes',
    [PERIODOS_REPORTE.SEMANA]: 'semana',
    personalizado: 'personalizado',
  };
  doc.save(`reporte-arqueos-${sufijos[tipo] || 'reporte'}.pdf`);
}

function formatearFechaSoloRetiroPdf(createdAt) {
  if (!createdAt) return '—';

  return new Date(createdAt).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function exportarRetirosPdf({ configPeriodo, retiros }) {
  const doc = new jsPDF();
  const retirosFiltrados = filtrarArqueosReporte(retiros, configPeriodo);
  const tituloPeriodo = etiquetaPeriodoReporte(configPeriodo);

  doc.setFontSize(16);
  doc.setTextColor(20, 83, 45);
  doc.text('Reporte de retiros de efectivo', 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Período: ${tituloPeriodo}`, 14, 26);
  doc.text(`Total de retiros: ${retirosFiltrados.length}`, 14, 32);

  const filas = retirosFiltrados.map((retiro) => [
    formatearFechaSoloRetiroPdf(retiro.created_at),
    formatearHoraPedidoLista(retiro.created_at),
    retiro.usuario?.trim() || '—',
    retiro.motivo?.trim() || 'Sin motivo',
    formatearMoneda(retiro.monto),
  ]);

  autoTable(doc, {
    startY: 40,
    head: [['Fecha', 'Hora', 'Usuario', 'Motivo', 'Monto']],
    body:
      filas.length > 0 ? filas : [['—', '—', 'Sin retiros en el período', '—', '—']],
    styles: { fontSize: 8, cellPadding: 2, valign: 'top' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255 },
    alternateRowStyles: { fillColor: [236, 253, 245] },
    columnStyles: {
      3: { cellWidth: 60 },
      4: { halign: 'right', cellWidth: 24 },
    },
  });

  const { tipo } = obtenerRangoReporte(configPeriodo);
  const sufijos = {
    [PERIODOS_REPORTE.MES]: 'mes',
    [PERIODOS_REPORTE.SEMANA]: 'semana',
    personalizado: 'personalizado',
  };
  doc.save(`reporte-retiros-${sufijos[tipo] || 'reporte'}.pdf`);
}

export function exportarFondosFijosPdf({ configPeriodo, fondosFijos }) {
  const doc = new jsPDF();
  const fondosFiltrados = filtrarPorPeriodoCreatedAt(fondosFijos, configPeriodo);
  const tituloPeriodo = etiquetaPeriodoReporte(configPeriodo);

  doc.setFontSize(16);
  doc.setTextColor(20, 83, 45);
  doc.text('Reporte de fondos fijos', 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Período: ${tituloPeriodo}`, 14, 26);
  doc.text(`Total de registros: ${fondosFiltrados.length}`, 14, 32);

  const filas = fondosFiltrados.map((fondo) => [
    formatearFechaSoloRetiroPdf(fondo.created_at),
    formatearHoraPedidoLista(fondo.created_at),
    fondo.usuario?.trim() || '—',
    formatearMoneda(fondo.monto),
  ]);

  autoTable(doc, {
    startY: 40,
    head: [['Fecha', 'Hora', 'Usuario', 'Fondo fijo']],
    body:
      filas.length > 0 ? filas : [['—', '—', 'Sin fondos fijos en el período', '—']],
    styles: { fontSize: 8, cellPadding: 2, valign: 'top' },
    headStyles: { fillColor: [20, 83, 45], textColor: 255 },
    alternateRowStyles: { fillColor: [236, 253, 245] },
    columnStyles: {
      3: { halign: 'right', cellWidth: 28 },
    },
  });

  const { tipo } = obtenerRangoReporte(configPeriodo);
  const sufijos = {
    [PERIODOS_REPORTE.MES]: 'mes',
    [PERIODOS_REPORTE.SEMANA]: 'semana',
    personalizado: 'personalizado',
  };
  doc.save(`reporte-fondos-fijos-${sufijos[tipo] || 'reporte'}.pdf`);
}

export function exportarEntregasPdf({
  configPeriodo,
  resumen,
  porRepartidor = [],
  porFormaPago = [],
  porJornada = [],
  jornadaFoco = null,
  jornadaFocoOrigen = null,
  repartidorEtiqueta = null,
}) {
  const doc = new jsPDF();
  const tituloPeriodo = etiquetaPeriodoEntregasPdf({
    jornadaFoco,
    jornadaFocoOrigen,
    configPeriodo,
  });

  doc.setFontSize(16);
  doc.setTextColor(20, 83, 45);
  doc.text('Reporte de entregas', 14, 18);

  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text(`Período: ${tituloPeriodo}`, 14, 26);
  if (repartidorEtiqueta) {
    doc.text(`Repartidor: ${repartidorEtiqueta}`, 14, 32);
  }
  doc.text(`Pedidos entregados: ${resumen.totalPedidos}`, 14, repartidorEtiqueta ? 38 : 34);
  doc.text(
    `Total cobrado: ${formatearMoneda(resumen.montoAcumulado)}`,
    14,
    repartidorEtiqueta ? 44 : 40
  );

  const inicioTablaRepartidor = repartidorEtiqueta ? 52 : 48;

  if (!repartidorEtiqueta) {
    doc.setFontSize(11);
    doc.setTextColor(20, 83, 45);
    doc.text('Entregas por repartidor', 14, inicioTablaRepartidor);

    autoTable(doc, {
      startY: inicioTablaRepartidor + 4,
      head: [['Repartidor', 'Pedidos', 'Total cobrado']],
      body: porRepartidor.length
        ? porRepartidor.map((fila) => [
            fila.etiqueta,
            String(fila.resumen.totalPedidos),
            formatearMoneda(fila.resumen.montoAcumulado),
          ])
        : [['—', '0', '—']],
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [20, 83, 45], textColor: 255 },
      alternateRowStyles: { fillColor: [236, 253, 245] },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
      },
    });
  }

  let startYCobros = (doc.lastAutoTable?.finalY ?? inicioTablaRepartidor) + 8;

  if (porFormaPago.length > 0) {
    doc.setFontSize(11);
    doc.setTextColor(20, 83, 45);
    doc.text('Cobros por forma de pago', 14, startYCobros);

    autoTable(doc, {
      startY: startYCobros + 4,
      head: [['Forma de pago', 'Pedidos', 'Total cobrado']],
      body: porFormaPago.map((fila) => [
        fila.etiqueta,
        String(fila.cantidad),
        formatearMoneda(fila.total),
      ]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [20, 83, 45], textColor: 255 },
      alternateRowStyles: { fillColor: [236, 253, 245] },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
      },
    });
  }

  if (porJornada.length > 0) {
    let startYJornadas = (doc.lastAutoTable?.finalY ?? startYCobros) + 8;
    const filasDetalle = construirFilasDetalleEntregasPorJornadaPdf(
      porJornada,
      repartidorEtiqueta
    );

    doc.setFontSize(11);
    doc.setTextColor(20, 83, 45);
    doc.text('Entregas por jornada', 14, startYJornadas);

    autoTable(doc, {
      startY: startYJornadas + 4,
      head: [['Hora', 'Folio', 'Cliente', 'Forma de pago', 'Productos', 'Total']],
      body: filasDetalle.length
        ? filasDetalle
        : [['—', '—', '—', 'Sin entregas en el período', '—', '—']],
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [20, 83, 45], textColor: 255 },
      alternateRowStyles: { fillColor: [236, 253, 245] },
      columnStyles: {
        4: { cellWidth: 60 },
        5: { halign: 'right' },
      },
    });
  }

  const sufijoPdf = jornadaFoco
    ? 'jornada'
    : rangoPersonalizadoActivo(configPeriodo?.fechaDesde, configPeriodo?.fechaHasta)
      ? 'rango'
      : 'reporte';
  doc.save(`reporte-entregas-${sufijoPdf}.pdf`);
}

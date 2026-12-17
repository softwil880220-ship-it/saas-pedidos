import { useCallback, useEffect, useMemo, useState } from 'react';
import './App.css';
import './VistaInventario.css';
import DashboardNav from './DashboardNav';
import DashboardHeaderReservaMovil from './DashboardHeaderReservaMovil';
import { InventarioCorteHistorialLista } from './InventarioCorteHistorial';
import SelectorEmpleadoReporte from './SelectorEmpleadoReporte';
import SelectorRepartidorPedido, {
  MODO_SELECTOR_REPARTIDOR_REPORTE,
} from './SelectorRepartidorPedido';
import {
  agruparConsumoPersonalPorProducto,
  calcularResumenConsumoPersonal,
  calcularResumenCortesInventario,
  consultarConsumoInternoPorJornadaReporte,
  consultarConsumoInternoReporte,
  consultarSnapshotsInventarioPorJornadaReporte,
  consultarSnapshotsInventarioReporte,
  etiquetaEmpleadoConsumoPersonal,
  enriquecerConsumosInternosReporte,
  fechasRangoDesdeJornadaAbierta,
  inventarioReportePeriodoActivo,
  filtrarConsumoInternoPorEmpleado,
  filtrarSnapshotsInventarioReporte,
  listarConsumoPersonalDetallado,
  periodoTarjetaConsumoPersonal as construirPeriodoTarjetaConsumoPersonal,
} from './reportesInventarioHelpers';
import {
  exportarConsumoPersonalPdf,
  exportarCortesInventarioPdf,
} from './reportesInventarioPdf';
import {
  agruparEntregasPorJornada,
  agruparEntregasPorRepartidor,
  agruparPedidosPorJornada,
  consultarPedidosReporteVentanaJornada,
  consultarRegistrosReportePaginados,
  enriquecerEntregasPorJornada,
  enriquecerEntregasPorJornadaConCobros,
  calcularResumenReporte,
  repartidoresDetalleEntregasJornada,
  sufijoRepartidorInlineEntregasJornada,
  sufijoFormaPagoInlineEntregasJornada,
  consultarPedidosEntregadosEnVentana,
  descripcionPeriodoTarjeta,
  deriveModoFiltroEntregas,
  entregasReportePeriodoActivo,
  etiquetaFiltroVentaReporte,
  ESTADOS_VISTA_ENTREGAS_REPORTE,
  resolverEstadoVistaEntregasReporte,
  etiquetaRepartidorEntrega,
  etiquetaTipoEntregaReporte,
  exportarArqueosPdf,
  exportarEntregasPdf,
  exportarFondosFijosPdf,
  exportarReportePdf,
  exportarRetirosPdf,
  fechasPeriodoTarjeta,
  filtrarPedidosEntregadosPorRepartidor,
  filtrarPedidosEntregadosReporte,
  formatearEtiquetaJornadaFocoReporte,
  FILTROS_VENTA_REPORTE,
  filtrarArqueosReporte,
  filtrarPorPeriodoCreatedAt,
  filtrarPedidosReporteVentasJornada,
  formatearClienteReporte,
  formatearFechaPedidoReporte,
  formatearFormaPagoReporte,
  formatearHoraPedidoLista,
  formatearProductosReporte,
  MENSAJE_ARQUEO_SIN_DESGLOSE_RETIROS,
  normalizarRetirosDetalleArqueo,
  obtenerRangoFechasNegocioMerida,
  obtenerRangoReporte,
  ORIGEN_JORNADA_FOCO_ABIERTA,
  ORIGEN_JORNADA_FOCO_ULTIMA_CERRADA,
  PERIODOS_REPORTE,
  periodoMultiplesDias,
  rangoFechasInvalido,
  rangoPersonalizadoActivo,
  resolverJornadaActualParaReporte,
} from './reportesHelpers';
import {
  calcularConciliacionBrutoReporteVentas,
  calcularResumenVentasReporte,
  consultarFoliosCerradosReporteVentanaJornada,
  construirListaVentasReporte,
  ETIQUETA_TOTAL_FACTURADO_BRUTO_REPORTE,
  NOTA_MESAS_NETO_REPORTE,
} from './reportesVentasMesasHelpers';
import { formatearMoneda } from './pedidosShared';
import { concentradoCobrosPorFormaPago } from './repartidorHelpers';
import useRepartidoresNegocio from './useRepartidoresNegocio';
import { useProductosRealtime } from './usePedidosRealtime';
import useVariantesCtx from './useVariantesCtx';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';
import { queryConNegocio } from './tenantHelpers';
import { cargarJornadaAbierta, JORNADA_ESTADO_CERRADA } from './jornadaHelpers';
import {
  cargarFiltrosReportes,
  persistirFiltrosReportes,
} from './reportesFiltrosStorage';

const REPORTES_TABS = [
  { value: 'ventas', label: 'Ventas' },
  { value: 'entregas', label: 'Entregas' },
  { value: 'arqueos', label: 'Arqueos de caja' },
  { value: 'retiros', label: 'Retiros de efectivo' },
  { value: 'fondos-fijos', label: 'Fondos fijos' },
  { value: 'consumo-personal', label: 'Consumo de personal' },
  { value: 'cortes-inventario', label: 'Cortes de inventario' },
];

const STORAGE_KEY_TAB_REPORTES = 'pos_tab_reportes';

function valoresTabReportesValidos() {
  return new Set(REPORTES_TABS.map(({ value }) => value));
}

function persistirTabReportes(tab) {
  if (typeof window === 'undefined' || !valoresTabReportesValidos().has(tab)) return;

  try {
    window.localStorage.setItem(STORAGE_KEY_TAB_REPORTES, tab);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

function cargarTabReportes() {
  const validos = valoresTabReportesValidos();
  if (typeof window === 'undefined') return 'ventas';

  try {
    const tab = window.localStorage.getItem(STORAGE_KEY_TAB_REPORTES);
    return validos.has(tab) ? tab : 'ventas';
  } catch {
    return 'ventas';
  }
}

const MENSAJE_RETIRO_JORNADA_CERRADA =
  'No puedes eliminar este retiro de efectivo porque la jornada a la que pertenece ya está cerrada.';

function TablaPedidosEntregaReporte({ pedidos }) {
  if (!pedidos?.length) {
    return null;
  }

  return (
    <div className="reportes-tabla pedidos-reporte pedidos-reporte-entregas">
      <div className="reportes-tabla-header pedidos-reporte-header">
        <span>Hora</span>
        <span>Folio</span>
        <span>Cliente</span>
        <span>Forma de pago</span>
        <span>Productos</span>
        <span>Total</span>
      </div>
      {pedidos.map((pedido) => (
        <div key={pedido.id} className="reportes-tabla-fila pedidos-reporte-fila">
          <span className="reporte-hora">{formatearHoraPedidoLista(pedido.entregado_en)}</span>
          <span className="reporte-folio">{pedido.folio ?? '—'}</span>
          <span className="reporte-cliente">{formatearClienteReporte(pedido)}</span>
          <span className="reporte-forma-pago">{formatearFormaPagoReporte(pedido)}</span>
          <span className="reporte-productos">{formatearProductosReporte(pedido)}</span>
          <span className="reporte-total">{formatearMoneda(pedido.total)}</span>
        </div>
      ))}
    </div>
  );
}

const FORMAS_PAGO_ARQUEO = [
  { label: 'Efectivo', sistema: 'efectivo_sistema', contado: 'efectivo_contado' },
  { label: 'Tarjeta', sistema: 'tarjeta_sistema', contado: 'tarjeta_contado' },
  {
    label: 'Transferencia',
    sistema: 'transferencia_sistema',
    contado: 'transferencia_contado',
  },
  { label: 'Link de pago', sistema: 'link_sistema', contado: 'link_contado' },
];

function claseDiferenciaArqueoReporte(valor) {
  const diferencia = Number(valor) || 0;
  if (diferencia < 0) {
    return 'reportes-arqueo-diferencia reportes-arqueo-diferencia-negativa';
  }
  if (diferencia > 0) {
    return 'reportes-arqueo-diferencia reportes-arqueo-diferencia-positiva';
  }
  return 'reportes-arqueo-diferencia';
}

function formatearDiferenciaArqueoReporte(valor) {
  const diferencia = Number(valor) || 0;
  const prefijo = diferencia > 0 ? '+' : '';
  return `${prefijo}${formatearMoneda(diferencia)}`;
}

function formatearFechaSoloReporte(createdAt) {
  if (!createdAt) return '—';

  return new Date(createdAt).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

const RESUMEN_VENTAS_RPC_VACIO = {
  totalPedidos: 0,
  montoAcumulado: 0,
};

const AJUSTES_BRUTO_REPORTE_RPC_VACIO = {
  promociones: null,
  descuentosManuales: null,
  totalBrutoLineas: null,
};

function esErrorAccesoDenegadoReporteVentas(error) {
  if (!error) return false;

  const codigo = String(error.code ?? '').trim();
  if (codigo === '42501') return true;

  const mensaje = String(error.message ?? '').toLowerCase();
  return mensaje.includes('acceso denegado al negocio solicitado');
}

function normalizarReporteVentasRpc(data) {
  if (!data || typeof data !== 'object') {
    return {
      resumen: RESUMEN_VENTAS_RPC_VACIO,
      ajustesBruto: AJUSTES_BRUTO_REPORTE_RPC_VACIO,
      categorias: [],
      productos: [],
    };
  }

  const categorias = Array.isArray(data.categorias)
    ? data.categorias.map((fila) => ({
        nombre: fila?.nombre ?? 'Sin categoría',
        cantidadVendida: Number(fila?.cantidad_vendida) || 0,
        totalFacturado: Number(fila?.total_facturado) || 0,
      }))
    : [];

  const productos = Array.isArray(data.productos)
    ? data.productos.map((fila) => ({
        nombre: fila?.nombre ?? 'Producto',
        cantidadVendida: Number(fila?.cantidad_vendida) || 0,
        totalFacturado: Number(fila?.total_facturado) || 0,
      }))
    : [];

  const tienePromociones = Object.prototype.hasOwnProperty.call(data, 'promociones');
  const tieneDescuentosManuales = Object.prototype.hasOwnProperty.call(
    data,
    'descuentos_manuales'
  );
  const tieneTotalBruto = Object.prototype.hasOwnProperty.call(data, 'total_bruto_lineas');

  return {
    resumen: {
      totalPedidos: Number(data.total_pedidos) || 0,
      montoAcumulado: Number(data.monto_acumulado) || 0,
    },
    ajustesBruto: {
      promociones: tienePromociones ? Number(data.promociones) || 0 : null,
      descuentosManuales: tieneDescuentosManuales
        ? Number(data.descuentos_manuales) || 0
        : null,
      totalBrutoLineas: tieneTotalBruto ? Number(data.total_bruto_lineas) || 0 : null,
    },
    categorias,
    productos,
  };
}

export default function VistaReportes() {
  const { negocioId, rol, modulosNegocio } = useAuth();
  const [tabReportes, setTabReportes] = useState(() => cargarTabReportes());
  const [periodo, setPeriodo] = useState(
    () => cargarFiltrosReportes(negocioId).periodo
  );
  const [fechaDesde, setFechaDesde] = useState(
    () => cargarFiltrosReportes(negocioId).fechaDesde
  );
  const [fechaHasta, setFechaHasta] = useState(
    () => cargarFiltrosReportes(negocioId).fechaHasta
  );
  const [filtroVenta, setFiltroVenta] = useState(
    () => cargarFiltrosReportes(negocioId).filtroVenta
  );
  const [pedidos, setPedidos] = useState([]);
  const [foliosCerradosReporte, setFoliosCerradosReporte] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [cargandoFoliosReporte, setCargandoFoliosReporte] = useState(false);
  const [error, setError] = useState(null);
  const [resumenVentasRpc, setResumenVentasRpc] = useState(RESUMEN_VENTAS_RPC_VACIO);
  const [reportePorCategoriaRpc, setReportePorCategoriaRpc] = useState([]);
  const [reportePorProductoRpc, setReportePorProductoRpc] = useState([]);
  const [ajustesBrutoReporteRpc, setAjustesBrutoReporteRpc] = useState(
    AJUSTES_BRUTO_REPORTE_RPC_VACIO
  );
  const [cargandoResumenVentas, setCargandoResumenVentas] = useState(true);
  const [errorResumenVentas, setErrorResumenVentas] = useState(null);
  const [arqueos, setArqueos] = useState([]);
  const [cargandoArqueos, setCargandoArqueos] = useState(false);
  const [errorArqueos, setErrorArqueos] = useState(null);
  const [arqueoConfirmarEliminar, setArqueoConfirmarEliminar] = useState(null);
  const [eliminandoArqueoId, setEliminandoArqueoId] = useState(null);
  const [retirosHistorial, setRetirosHistorial] = useState([]);
  const [cargandoRetiros, setCargandoRetiros] = useState(false);
  const [errorRetiros, setErrorRetiros] = useState(null);
  const [retiroConfirmarEliminar, setRetiroConfirmarEliminar] = useState(null);
  const [eliminandoRetiroId, setEliminandoRetiroId] = useState(null);
  const [jornadaEstadoPorId, setJornadaEstadoPorId] = useState({});
  const [jornadasPorId, setJornadasPorId] = useState({});
  const [retiroMensajeBloqueo, setRetiroMensajeBloqueo] = useState(null);
  const [fondosFijosHistorial, setFondosFijosHistorial] = useState([]);
  const [cargandoFondosFijos, setCargandoFondosFijos] = useState(false);
  const [errorFondosFijos, setErrorFondosFijos] = useState(null);
  const [pedidosEntregados, setPedidosEntregados] = useState([]);
  const [cargandoEntregas, setCargandoEntregas] = useState(false);
  const [errorEntregas, setErrorEntregas] = useState(null);
  const [jornadaFocoId, setJornadaFocoId] = useState(null);
  const [jornadaFocoOrigen, setJornadaFocoOrigen] = useState(null);
  const [filtroRepartidorEntregas, setFiltroRepartidorEntregas] = useState('');
  const [activandoJornadaActual, setActivandoJornadaActual] = useState(false);
  const [jornadaFocoInventarioId, setJornadaFocoInventarioId] = useState(null);
  const [jornadaFocoInventarioOrigen, setJornadaFocoInventarioOrigen] = useState(null);
  const [activandoJornadaInventarioActual, setActivandoJornadaInventarioActual] = useState(false);
  const [empleadosReporte, setEmpleadosReporte] = useState([]);
  const [cargandoEmpleadosReporte, setCargandoEmpleadosReporte] = useState(false);
  const [filtroEmpleadoConsumoPersonal, setFiltroEmpleadoConsumoPersonal] = useState('');
  const [consumosPersonal, setConsumosPersonal] = useState([]);
  const [cargandoConsumosPersonal, setCargandoConsumosPersonal] = useState(false);
  const [errorConsumosPersonal, setErrorConsumosPersonal] = useState(null);
  const [snapshotsInventario, setSnapshotsInventario] = useState([]);
  const [cargandoSnapshotsInventario, setCargandoSnapshotsInventario] = useState(false);
  const [errorSnapshotsInventario, setErrorSnapshotsInventario] = useState(null);
  const [insumosInventarioReporte, setInsumosInventarioReporte] = useState([]);
  const [nombresUsuariosInventarioReporte, setNombresUsuariosInventarioReporte] = useState({});

  const { repartidores } = useRepartidoresNegocio(
    tabReportes === 'entregas' ? negocioId : null
  );

  const tabConsumoPersonalActivo = tabReportes === 'consumo-personal';
  const { productos: productosConsumoReporte } = useProductosRealtime({
    channelName: 'reportes-consumo-productos',
    negocioId: tabConsumoPersonalActivo ? negocioId : null,
  });
  const { variantesCtx: variantesCtxConsumoReporte } = useVariantesCtx(
    tabConsumoPersonalActivo ? negocioId : null,
    productosConsumoReporte
  );

  const configPeriodo = useMemo(
    () => ({ periodo, fechaDesde, fechaHasta }),
    [periodo, fechaDesde, fechaHasta]
  );

  const usaRangoPersonalizado = rangoPersonalizadoActivo(fechaDesde, fechaHasta);
  const rangoInvalido = rangoFechasInvalido(fechaDesde, fechaHasta);
  const reporteDeshabilitado = rangoInvalido;

  useEffect(() => {
    persistirTabReportes(tabReportes);
  }, [tabReportes]);

  useEffect(() => {
    if (!negocioId) return;

    persistirFiltrosReportes(negocioId, {
      periodo,
      fechaDesde,
      fechaHasta,
      filtroVenta,
    });
  }, [negocioId, periodo, fechaDesde, fechaHasta, filtroVenta]);

  useEffect(() => {
    let activo = true;

    if (
      !negocioId ||
      (tabReportes !== 'ventas' &&
        tabReportes !== 'entregas' &&
        tabReportes !== 'arqueos' &&
        tabReportes !== 'retiros' &&
        tabReportes !== 'consumo-personal' &&
        tabReportes !== 'cortes-inventario')
    ) {
      return undefined;
    }

    const cargarJornadasReporte = async () => {
      const { data, error } = await queryConNegocio(
        supabase
          .from('jornadas')
          .select('id, estado, abierta_en, cerrada_en')
          .order('abierta_en', { ascending: false }),
        negocioId
      );

      if (!activo) return;

      if (error) {
        setJornadasPorId({});
        if (tabReportes === 'retiros') {
          setJornadaEstadoPorId({});
        }
        return;
      }

      const mapaJornadas = {};
      const mapaEstados = {};

      (data || []).forEach((jornada) => {
        mapaJornadas[jornada.id] = jornada;
        mapaEstados[jornada.id] = jornada.estado;
      });

      setJornadasPorId(mapaJornadas);

      if (tabReportes === 'retiros') {
        setJornadaEstadoPorId(mapaEstados);
      }
    };

    void cargarJornadasReporte();

    return () => {
      activo = false;
    };
  }, [tabReportes, negocioId]);

  useEffect(() => {
    let activo = true;

    if (!negocioId) {
      setPedidos([]);
      setCargando(false);
      return undefined;
    }

    if (rangoInvalido) {
      setCargando(false);
      setError(null);
      setPedidos([]);
      setFoliosCerradosReporte([]);
      return undefined;
    }

    const cargarPedidos = async () => {
      setCargando(true);
      setError(null);

      const rangoMerida = obtenerRangoFechasNegocioMerida(configPeriodo);

      if (!rangoMerida) {
        if (activo) {
          setError(null);
          setPedidos([]);
          setCargando(false);
        }
        return;
      }

      const { data, error: errorConsulta } = await consultarPedidosReporteVentanaJornada({
        supabase,
        negocioId,
        fechaDesde: rangoMerida.fechaDesde,
        fechaHasta: rangoMerida.fechaHasta,
      });

      if (!activo) return;

      if (errorConsulta) {
        console.error('[Reportes > Ventas] listar pedidos', errorConsulta);
        setError('No se pudieron cargar los pedidos.');
        setPedidos([]);
      } else {
        setPedidos(data || []);
      }

      setCargando(false);
    };

    cargarPedidos();

    return () => {
      activo = false;
    };
  }, [configPeriodo, rangoInvalido, negocioId]);

  useEffect(() => {
    let activo = true;

    if (!negocioId || rangoInvalido || modulosNegocio.habilitar_mesas !== true) {
      setFoliosCerradosReporte([]);
      setCargandoFoliosReporte(false);
      return undefined;
    }

    const cargarFolios = async () => {
      setCargandoFoliosReporte(true);

      const rangoMerida = obtenerRangoFechasNegocioMerida(configPeriodo);
      if (!rangoMerida) {
        if (activo) {
          setFoliosCerradosReporte([]);
          setCargandoFoliosReporte(false);
        }
        return;
      }

      const { data, error: errorFolios } = await consultarFoliosCerradosReporteVentanaJornada({
        supabase,
        negocioId,
        fechaDesde: rangoMerida.fechaDesde,
        fechaHasta: rangoMerida.fechaHasta,
        jornadasPorId,
      });

      if (!activo) return;

      if (errorFolios) {
        console.error('[Reportes > Ventas] folios cerrados', errorFolios);
        setFoliosCerradosReporte([]);
      } else {
        setFoliosCerradosReporte(data || []);
      }

      setCargandoFoliosReporte(false);
    };

    void cargarFolios();

    return () => {
      activo = false;
    };
  }, [configPeriodo, rangoInvalido, negocioId, jornadasPorId, modulosNegocio.habilitar_mesas]);

  useEffect(() => {
    let activo = true;

    if (tabReportes !== 'ventas' || !negocioId) {
      setResumenVentasRpc(RESUMEN_VENTAS_RPC_VACIO);
      setReportePorCategoriaRpc([]);
      setReportePorProductoRpc([]);
      setAjustesBrutoReporteRpc(AJUSTES_BRUTO_REPORTE_RPC_VACIO);
      setCargandoResumenVentas(false);
      setErrorResumenVentas(null);
      return undefined;
    }

    if (rangoInvalido) {
      setResumenVentasRpc(RESUMEN_VENTAS_RPC_VACIO);
      setReportePorCategoriaRpc([]);
      setReportePorProductoRpc([]);
      setAjustesBrutoReporteRpc(AJUSTES_BRUTO_REPORTE_RPC_VACIO);
      setCargandoResumenVentas(false);
      setErrorResumenVentas(null);
      return undefined;
    }

    const cargarResumenVentas = async () => {
      setCargandoResumenVentas(true);
      setErrorResumenVentas(null);

      const rangoMerida = obtenerRangoFechasNegocioMerida(configPeriodo);

      if (!rangoMerida) {
        if (activo) {
          setResumenVentasRpc(RESUMEN_VENTAS_RPC_VACIO);
          setReportePorCategoriaRpc([]);
          setReportePorProductoRpc([]);
          setAjustesBrutoReporteRpc(AJUSTES_BRUTO_REPORTE_RPC_VACIO);
          setCargandoResumenVentas(false);
        }
        return;
      }

      const { data, error: errorRpc } = await supabase.rpc('obtener_reporte_ventas_jornada', {
        p_negocio_id: negocioId,
        p_fecha_desde: rangoMerida.fechaDesde,
        p_fecha_hasta: rangoMerida.fechaHasta,
        p_filtro_venta: filtroVenta,
      });

      if (!activo) return;

      if (errorRpc) {
        if (esErrorAccesoDenegadoReporteVentas(errorRpc)) {
          console.error(
            '[Reportes > Ventas] Acceso denegado al negocio solicitado (42501). ' +
              'Verifica que negocioId de la sesión coincide con usuario_negocio_id() en Supabase.',
            { negocioId, error: errorRpc }
          );
        }

        setErrorResumenVentas('No se pudo cargar el resumen de ventas.');
        setResumenVentasRpc(RESUMEN_VENTAS_RPC_VACIO);
        setReportePorCategoriaRpc([]);
        setReportePorProductoRpc([]);
        setAjustesBrutoReporteRpc(AJUSTES_BRUTO_REPORTE_RPC_VACIO);
      } else {
        const normalizado = normalizarReporteVentasRpc(data);
        setResumenVentasRpc(normalizado.resumen);
        setReportePorCategoriaRpc(normalizado.categorias);
        setReportePorProductoRpc(normalizado.productos);
        setAjustesBrutoReporteRpc(normalizado.ajustesBruto);
      }

      setCargandoResumenVentas(false);
    };

    void cargarResumenVentas();

    return () => {
      activo = false;
    };
  }, [tabReportes, negocioId, configPeriodo, filtroVenta, rangoInvalido]);

  useEffect(() => {
    let activo = true;

    if (tabReportes !== 'arqueos' || !negocioId) {
      return undefined;
    }

    if (rangoInvalido) {
      setArqueos([]);
      setCargandoArqueos(false);
      setErrorArqueos(null);
      return undefined;
    }

    const cargarArqueos = async () => {
      setCargandoArqueos(true);
      setErrorArqueos(null);

      const { inicio, fin } = obtenerRangoReporte(configPeriodo);
      const { data, error: errorConsulta } = await consultarRegistrosReportePaginados(
        supabase,
        negocioId,
        {
          tabla: 'arqueos',
          select: '*',
          columnaFecha: 'created_at',
          inicio,
          fin,
        }
      );

      if (!activo) return;

      if (errorConsulta) {
        setErrorArqueos('No se pudo cargar el historial de arqueos.');
        setArqueos([]);
      } else {
        setArqueos(data || []);
      }

      setCargandoArqueos(false);
    };

    void cargarArqueos();

    return () => {
      activo = false;
    };
  }, [tabReportes, negocioId, configPeriodo, rangoInvalido]);

  useEffect(() => {
    let activo = true;

    if (tabReportes !== 'retiros' || !negocioId) {
      return undefined;
    }

    if (rangoInvalido) {
      setRetirosHistorial([]);
      setCargandoRetiros(false);
      setErrorRetiros(null);
      setRetiroMensajeBloqueo(null);
      setRetiroConfirmarEliminar(null);
      return undefined;
    }

    const cargarRetiros = async () => {
      setCargandoRetiros(true);
      setErrorRetiros(null);
      setRetiroMensajeBloqueo(null);
      setRetiroConfirmarEliminar(null);

      const { inicio, fin } = obtenerRangoReporte(configPeriodo);
      const { data, error: errorConsulta } = await consultarRegistrosReportePaginados(
        supabase,
        negocioId,
        {
          tabla: 'retiros',
          select: '*',
          columnaFecha: 'created_at',
          inicio,
          fin,
        }
      );

      if (!activo) return;

      if (errorConsulta) {
        setErrorRetiros('No se pudo cargar el historial de retiros.');
        setRetirosHistorial([]);
      } else {
        setRetirosHistorial(data || []);
      }

      setCargandoRetiros(false);
    };

    void cargarRetiros();

    return () => {
      activo = false;
    };
  }, [tabReportes, negocioId, configPeriodo, rangoInvalido]);

  useEffect(() => {
    let activo = true;

    if (tabReportes !== 'fondos-fijos' || !negocioId) {
      return undefined;
    }

    if (rangoInvalido) {
      setFondosFijosHistorial([]);
      setCargandoFondosFijos(false);
      setErrorFondosFijos(null);
      return undefined;
    }

    const cargarFondosFijos = async () => {
      setCargandoFondosFijos(true);
      setErrorFondosFijos(null);

      const { inicio, fin } = obtenerRangoReporte(configPeriodo);
      const { data, error: errorConsulta } = await consultarRegistrosReportePaginados(
        supabase,
        negocioId,
        {
          tabla: 'fondos_fijos',
          select: 'id, monto, usuario, created_at, jornada_id',
          columnaFecha: 'created_at',
          inicio,
          fin,
        }
      );

      if (!activo) return;

      if (errorConsulta) {
        setErrorFondosFijos('No se pudo cargar el historial de fondos fijos.');
        setFondosFijosHistorial([]);
      } else {
        setFondosFijosHistorial(data || []);
      }

      setCargandoFondosFijos(false);
    };

    void cargarFondosFijos();

    return () => {
      activo = false;
    };
  }, [tabReportes, negocioId, configPeriodo, rangoInvalido]);

  useEffect(() => {
    let activo = true;

    if (tabReportes !== 'consumo-personal' || !negocioId) {
      return undefined;
    }

    const cargarEmpleados = async () => {
      setCargandoEmpleadosReporte(true);

      const { data, error } = await queryConNegocio(
        supabase.from('empleados').select('id, nombre').eq('activo', true).order('nombre'),
        negocioId
      );

      if (!activo) return;

      if (error) {
        setEmpleadosReporte([]);
      } else {
        setEmpleadosReporte(data || []);
      }

      setCargandoEmpleadosReporte(false);
    };

    void cargarEmpleados();

    return () => {
      activo = false;
    };
  }, [tabReportes, negocioId]);

  useEffect(() => {
    let activo = true;

    if (
      tabReportes !== 'consumo-personal' ||
      !negocioId ||
      !inventarioReportePeriodoActivo({
        jornadaFocoId: jornadaFocoInventarioId,
        rangoInvalido: reporteDeshabilitado,
      })
    ) {
      if (tabReportes === 'consumo-personal') {
        setConsumosPersonal([]);
        setCargandoConsumosPersonal(false);
        setErrorConsumosPersonal(null);
      }
      return undefined;
    }

    const cargarConsumos = async () => {
      setCargandoConsumosPersonal(true);
      setErrorConsumosPersonal(null);

      const { data, error } = jornadaFocoInventarioId
        ? await consultarConsumoInternoPorJornadaReporte(
            supabase,
            negocioId,
            jornadaFocoInventarioId
          )
        : await (async () => {
            const { inicio, fin } = obtenerRangoReporte(configPeriodo);
            return consultarConsumoInternoReporte(supabase, negocioId, inicio, fin);
          })();

      if (!activo) return;

      if (error) {
        setErrorConsumosPersonal('No se pudo cargar el consumo de personal.');
        setConsumosPersonal([]);
      } else {
        setConsumosPersonal(data || []);
      }

      setCargandoConsumosPersonal(false);
    };

    void cargarConsumos();

    return () => {
      activo = false;
    };
  }, [
    tabReportes,
    negocioId,
    configPeriodo,
    reporteDeshabilitado,
    jornadaFocoInventarioId,
  ]);

  useEffect(() => {
    let activo = true;

    if (tabReportes !== 'cortes-inventario' || !negocioId) {
      return undefined;
    }

    const cargarCatalogosInventario = async () => {
      const [insumosResult, usuariosResult] = await Promise.all([
        queryConNegocio(
          supabase.from('insumos').select('id, nombre, unidad_medida').order('nombre'),
          negocioId
        ),
        queryConNegocio(supabase.from('usuarios_negocio').select('id, nombre'), negocioId),
      ]);

      if (!activo) return;

      setInsumosInventarioReporte(insumosResult.error ? [] : insumosResult.data || []);
      setNombresUsuariosInventarioReporte(
        usuariosResult.error
          ? {}
          : Object.fromEntries((usuariosResult.data || []).map((entry) => [String(entry.id), entry.nombre]))
      );
    };

    void cargarCatalogosInventario();

    return () => {
      activo = false;
    };
  }, [tabReportes, negocioId]);

  useEffect(() => {
    let activo = true;

    if (
      tabReportes !== 'cortes-inventario' ||
      !negocioId ||
      !inventarioReportePeriodoActivo({
        jornadaFocoId: jornadaFocoInventarioId,
        rangoInvalido: reporteDeshabilitado,
      })
    ) {
      if (tabReportes === 'cortes-inventario') {
        setSnapshotsInventario([]);
        setCargandoSnapshotsInventario(false);
        setErrorSnapshotsInventario(null);
      }
      return undefined;
    }

    const cargarSnapshots = async () => {
      setCargandoSnapshotsInventario(true);
      setErrorSnapshotsInventario(null);

      const { data, error } = jornadaFocoInventarioId
        ? await consultarSnapshotsInventarioPorJornadaReporte(
            supabase,
            negocioId,
            jornadaFocoInventarioId
          )
        : await (async () => {
            const { inicio, fin } = obtenerRangoReporte(configPeriodo);
            return consultarSnapshotsInventarioReporte(supabase, negocioId, inicio, fin);
          })();

      if (!activo) return;

      if (error) {
        setErrorSnapshotsInventario('No se pudieron cargar los cortes de inventario.');
        setSnapshotsInventario([]);
      } else {
        setSnapshotsInventario(data || []);
      }

      setCargandoSnapshotsInventario(false);
    };

    void cargarSnapshots();

    return () => {
      activo = false;
    };
  }, [
    tabReportes,
    negocioId,
    configPeriodo,
    reporteDeshabilitado,
    jornadaFocoInventarioId,
  ]);

  useEffect(() => {
    let activo = true;

    if (tabReportes !== 'entregas' || !negocioId) {
      return undefined;
    }

    if (!entregasReportePeriodoActivo({ jornadaFocoId, usaRangoPersonalizado })) {
      setCargandoEntregas(false);
      setErrorEntregas(null);
      setPedidosEntregados([]);
      return undefined;
    }

    if (rangoInvalido && !jornadaFocoId) {
      setCargandoEntregas(false);
      setErrorEntregas(null);
      setPedidosEntregados([]);
      return undefined;
    }

    const jornadaFoco = jornadaFocoId ? jornadasPorId[jornadaFocoId] : null;

    if (jornadaFocoId && !jornadaFoco) {
      return undefined;
    }

    const cargarPedidosEntregados = async () => {
      setCargandoEntregas(true);
      setErrorEntregas(null);

      let inicio;
      let fin;

      if (jornadaFoco?.abierta_en) {
        inicio = new Date(jornadaFoco.abierta_en);
        fin = jornadaFoco.cerrada_en ? new Date(jornadaFoco.cerrada_en) : new Date();
      } else if (usaRangoPersonalizado) {
        const rango = obtenerRangoReporte(configPeriodo);
        inicio = rango.inicio;
        fin = rango.fin;
      } else {
        inicio = null;
        fin = null;
      }

      if (!inicio || !fin) {
        if (activo) {
          setPedidosEntregados([]);
          setCargandoEntregas(false);
        }
        return;
      }

      const { data, error: errorConsulta } = await consultarPedidosEntregadosEnVentana(
        supabase,
        negocioId,
        inicio,
        fin
      );

      if (!activo) return;

      if (errorConsulta) {
        setErrorEntregas('No se pudieron cargar las entregas.');
        setPedidosEntregados([]);
      } else {
        setPedidosEntregados(data || []);
      }

      setCargandoEntregas(false);
    };

    void cargarPedidosEntregados();

    return () => {
      activo = false;
    };
  }, [
    tabReportes,
    negocioId,
    configPeriodo,
    rangoInvalido,
    jornadaFocoId,
    jornadasPorId,
    usaRangoPersonalizado,
  ]);

  const arqueosFiltrados = useMemo(
    () => filtrarArqueosReporte(arqueos, configPeriodo),
    [arqueos, configPeriodo]
  );

  const retirosFiltrados = useMemo(
    () => filtrarArqueosReporte(retirosHistorial, configPeriodo),
    [retirosHistorial, configPeriodo]
  );

  const fondosFijosFiltrados = useMemo(
    () => filtrarPorPeriodoCreatedAt(fondosFijosHistorial, configPeriodo),
    [fondosFijosHistorial, configPeriodo]
  );

  const empleadosReportePorId = useMemo(
    () =>
      Object.fromEntries((empleadosReporte || []).map((empleado) => [String(empleado.id), empleado])),
    [empleadosReporte]
  );

  const productosConsumoReportePorId = useMemo(
    () =>
      Object.fromEntries(
        (productosConsumoReporte || []).map((producto) => [String(producto.id), producto])
      ),
    [productosConsumoReporte]
  );

  const consumosPersonalEnriquecidos = useMemo(
    () =>
      enriquecerConsumosInternosReporte(
        consumosPersonal,
        productosConsumoReportePorId,
        empleadosReportePorId
      ),
    [consumosPersonal, productosConsumoReportePorId, empleadosReportePorId]
  );

  const consumosPersonalVisibles = useMemo(
    () =>
      filtrarConsumoInternoPorEmpleado(
        consumosPersonalEnriquecidos,
        filtroEmpleadoConsumoPersonal
      ),
    [consumosPersonalEnriquecidos, filtroEmpleadoConsumoPersonal]
  );

  const consumoPersonalPorProducto = useMemo(
    () =>
      agruparConsumoPersonalPorProducto(consumosPersonalVisibles, variantesCtxConsumoReporte),
    [consumosPersonalVisibles, variantesCtxConsumoReporte]
  );

  const consumoPersonalDetallado = useMemo(
    () => listarConsumoPersonalDetallado(consumosPersonalVisibles, variantesCtxConsumoReporte),
    [consumosPersonalVisibles, variantesCtxConsumoReporte]
  );

  const resumenConsumoPersonal = useMemo(
    () => calcularResumenConsumoPersonal(consumosPersonalVisibles, consumoPersonalPorProducto),
    [consumosPersonalVisibles, consumoPersonalPorProducto]
  );

  const empleadoConsumoPersonalEtiqueta = useMemo(
    () => etiquetaEmpleadoConsumoPersonal(filtroEmpleadoConsumoPersonal, empleadosReportePorId),
    [filtroEmpleadoConsumoPersonal, empleadosReportePorId]
  );

  const jornadaFocoInventario = jornadaFocoInventarioId
    ? jornadasPorId[jornadaFocoInventarioId]
    : null;

  const inventarioReporteActivo = inventarioReportePeriodoActivo({
    jornadaFocoId: jornadaFocoInventarioId,
    rangoInvalido: reporteDeshabilitado,
  });

  const periodoTarjetaConsumoPersonal = useMemo(
    () =>
      construirPeriodoTarjetaConsumoPersonal(
        configPeriodo,
        jornadaFocoInventario,
        jornadaFocoInventarioOrigen
      ),
    [configPeriodo, jornadaFocoInventario, jornadaFocoInventarioOrigen]
  );

  const etiquetaJornadaFocoInventario = jornadaFocoInventario
    ? formatearEtiquetaJornadaFocoReporte(jornadaFocoInventario, jornadaFocoInventarioOrigen)
    : null;

  const etiquetaBannerJornadaInventario = jornadaFocoInventario ? 'Jornada en curso:' : null;

  const insumosInventarioReportePorId = useMemo(
    () =>
      Object.fromEntries(
        (insumosInventarioReporte || []).map((insumo) => [String(insumo.id), insumo])
      ),
    [insumosInventarioReporte]
  );

  const snapshotsInventarioFiltrados = useMemo(
    () =>
      jornadaFocoInventarioId
        ? snapshotsInventario
        : filtrarSnapshotsInventarioReporte(snapshotsInventario, configPeriodo),
    [snapshotsInventario, configPeriodo, jornadaFocoInventarioId]
  );

  const resumenCortesInventario = useMemo(
    () => calcularResumenCortesInventario(snapshotsInventarioFiltrados),
    [snapshotsInventarioFiltrados]
  );

  const resolverNombreUsuarioInventarioReporte = useCallback(
    (usuarioId) => {
      if (!usuarioId) return '—';
      return nombresUsuariosInventarioReporte[String(usuarioId)] || 'Usuario desconocido';
    },
    [nombresUsuariosInventarioReporte]
  );

  const habilitarMesasReporte = modulosNegocio.habilitar_mesas === true;

  const resumenVentas = useMemo(
    () =>
      calcularResumenVentasReporte({
        pedidos,
        foliosCerrados: foliosCerradosReporte,
        filtroVenta,
        habilitarMesas: habilitarMesasReporte,
      }),
    [pedidos, foliosCerradosReporte, filtroVenta, habilitarMesasReporte]
  );

  const pedidosFiltrados = useMemo(
    () =>
      construirListaVentasReporte({
        pedidos,
        foliosCerrados: foliosCerradosReporte,
        filtroVenta,
        habilitarMesas: habilitarMesasReporte,
      }),
    [pedidos, foliosCerradosReporte, filtroVenta, habilitarMesasReporte]
  );

  const conciliacionBrutoReporte = useMemo(
    () =>
      calcularConciliacionBrutoReporteVentas({
        categorias: reportePorCategoriaRpc,
        totalBrutoLineas: ajustesBrutoReporteRpc.totalBrutoLineas,
        promociones: ajustesBrutoReporteRpc.promociones,
        descuentosManuales: ajustesBrutoReporteRpc.descuentosManuales,
        montoAcumulado: resumenVentas.montoAcumulado,
        filtroVenta,
        foliosCerrados: foliosCerradosReporte,
        resumenPromocionesDelPeriodo: resumenVentas.promocionesDelPeriodo,
        habilitarMesas: habilitarMesasReporte,
      }),
    [
      reportePorCategoriaRpc,
      ajustesBrutoReporteRpc,
      resumenVentas.montoAcumulado,
      resumenVentas.promocionesDelPeriodo,
      filtroVenta,
      foliosCerradosReporte,
      habilitarMesasReporte,
    ]
  );

  const multiplesDias = periodoMultiplesDias(configPeriodo);
  const pedidosAgrupados = useMemo(
    () =>
      multiplesDias
        ? agruparPedidosPorJornada(pedidosFiltrados, jornadasPorId)
        : [],
    [multiplesDias, pedidosFiltrados, jornadasPorId]
  );

  const repartidoresPorId = useMemo(() => {
    const mapa = {};
    (repartidores || []).forEach((repartidor) => {
      mapa[repartidor.id] = repartidor;
    });
    return mapa;
  }, [repartidores]);

  const jornadaFoco = jornadaFocoId ? jornadasPorId[jornadaFocoId] : null;

  const pedidosEntregadosFiltrados = useMemo(
    () =>
      filtrarPedidosEntregadosReporte(
        pedidosEntregados,
        configPeriodo,
        jornadaFocoId,
        jornadasPorId
      ),
    [pedidosEntregados, configPeriodo, jornadaFocoId, jornadasPorId]
  );

  const pedidosEntregasVisibles = useMemo(
    () =>
      filtrarPedidosEntregadosPorRepartidor(
        pedidosEntregadosFiltrados,
        filtroRepartidorEntregas
      ),
    [pedidosEntregadosFiltrados, filtroRepartidorEntregas]
  );

  const repartidorEntregasEtiqueta = useMemo(() => {
    if (!filtroRepartidorEntregas) return null;
    return etiquetaRepartidorEntrega(filtroRepartidorEntregas, repartidoresPorId);
  }, [filtroRepartidorEntregas, repartidoresPorId]);

  const resumenEntregas = useMemo(
    () => calcularResumenReporte(pedidosEntregasVisibles),
    [pedidosEntregasVisibles]
  );

  const entregasPorRepartidor = useMemo(
    () => agruparEntregasPorRepartidor(pedidosEntregadosFiltrados, repartidoresPorId),
    [pedidosEntregadosFiltrados, repartidoresPorId]
  );

  const cobrosEntregasPorFormaPago = useMemo(
    () => concentradoCobrosPorFormaPago(pedidosEntregasVisibles),
    [pedidosEntregasVisibles]
  );

  const entregasPeriodoActivo = entregasReportePeriodoActivo({
    jornadaFocoId,
    usaRangoPersonalizado,
  });

  const estadoVistaEntregas = resolverEstadoVistaEntregasReporte({
    entregasPeriodoActivo,
    rangoInvalido,
    cargandoEntregas,
    errorEntregas,
    cantidadPedidosVisibles: pedidosEntregasVisibles.length,
  });

  const modoFiltroEntregas = useMemo(
    () =>
      deriveModoFiltroEntregas({
        jornadaFocoId,
        usaRangoPersonalizado,
      }),
    [jornadaFocoId, usaRangoPersonalizado]
  );

  const entregasAgrupadasPorJornada = useMemo(
    () =>
      enriquecerEntregasPorJornada(
        agruparEntregasPorJornada(pedidosEntregasVisibles, jornadasPorId),
        repartidoresPorId,
        { incluirRepartidor: !filtroRepartidorEntregas }
      ),
    [pedidosEntregasVisibles, jornadasPorId, repartidoresPorId, filtroRepartidorEntregas]
  );

  const etiquetaJornadaFocoEntregas = jornadaFoco
    ? formatearEtiquetaJornadaFocoReporte(jornadaFoco, jornadaFocoOrigen)
    : null;

  const etiquetaBotonJornadaEntregas =
    jornadaFocoOrigen === ORIGEN_JORNADA_FOCO_ULTIMA_CERRADA
      ? 'Última jornada'
      : 'Jornada actual';

  const etiquetaBannerJornadaEntregas =
    jornadaFocoOrigen === ORIGEN_JORNADA_FOCO_ULTIMA_CERRADA
      ? 'Última jornada cerrada:'
      : 'Jornada en curso:';

  const seleccionarSemana = () => {
    setPeriodo(PERIODOS_REPORTE.SEMANA);
    setFechaDesde('');
    setFechaHasta('');
    setJornadaFocoId(null);
    setJornadaFocoOrigen(null);
    setJornadaFocoInventarioId(null);
    setJornadaFocoInventarioOrigen(null);
  };

  const seleccionarMes = () => {
    setPeriodo(PERIODOS_REPORTE.MES);
    setFechaDesde('');
    setFechaHasta('');
    setJornadaFocoId(null);
    setJornadaFocoOrigen(null);
    setJornadaFocoInventarioId(null);
    setJornadaFocoInventarioOrigen(null);
  };

  const exportarPdf = () => {
    exportarReportePdf({
      configPeriodo,
      filtroVenta,
      resumen: resumenVentas,
      categorias: reportePorCategoriaRpc,
      productos: reportePorProductoRpc,
      pedidos: pedidosFiltrados,
      jornadasPorId,
      habilitarMesas: habilitarMesasReporte,
      conciliacionBruto: conciliacionBrutoReporte,
      notaMesasNeto: NOTA_MESAS_NETO_REPORTE,
    });
  };

  const exportarPdfArqueos = () => {
    exportarArqueosPdf({
      configPeriodo,
      arqueos,
    });
  };

  const exportarPdfRetiros = () => {
    exportarRetirosPdf({
      configPeriodo,
      retiros: retirosHistorial,
    });
  };

  const exportarPdfFondosFijos = () => {
    exportarFondosFijosPdf({
      configPeriodo,
      fondosFijos: fondosFijosHistorial,
    });
  };

  const exportarPdfEntregas = () => {
    exportarEntregasPdf({
      configPeriodo,
      resumen: resumenEntregas,
      porRepartidor: entregasPorRepartidor,
      porFormaPago: cobrosEntregasPorFormaPago,
      porJornada: entregasAgrupadasPorJornada,
      jornadaFoco,
      jornadaFocoOrigen,
      repartidorEtiqueta: repartidorEntregasEtiqueta,
    });
  };

  const activarJornadaActualReportesInventario = async () => {
    if (!negocioId || activandoJornadaInventarioActual) return;

    setActivandoJornadaInventarioActual(true);

    const { data: jornada, error: errorJornada } = await cargarJornadaAbierta(
      supabase,
      negocioId
    );

    setActivandoJornadaInventarioActual(false);

    if (errorJornada) {
      setJornadaFocoInventarioId(null);
      setJornadaFocoInventarioOrigen(null);
      setErrorConsumosPersonal('No se pudo cargar la jornada abierta.');
      setErrorSnapshotsInventario('No se pudo cargar la jornada abierta.');
      return;
    }

    if (!jornada?.id) {
      setJornadaFocoInventarioId(null);
      setJornadaFocoInventarioOrigen(null);
      setErrorConsumosPersonal('No hay jornada abierta.');
      setErrorSnapshotsInventario('No hay jornada abierta.');
      return;
    }

    setJornadasPorId((prev) => ({
      ...prev,
      [jornada.id]: {
        ...(prev[jornada.id] || {}),
        ...jornada,
      },
    }));

    const { fechaDesde: desde, fechaHasta: hasta } = fechasRangoDesdeJornadaAbierta(jornada);
    setFechaDesde(desde);
    setFechaHasta(hasta);
    setJornadaFocoInventarioId(jornada.id);
    setJornadaFocoInventarioOrigen(ORIGEN_JORNADA_FOCO_ABIERTA);
    setErrorConsumosPersonal(null);
    setErrorSnapshotsInventario(null);
  };

  const exportarPdfConsumoPersonal = () => {
    exportarConsumoPersonalPdf({
      configPeriodo,
      resumen: resumenConsumoPersonal,
      filasPorProducto: consumoPersonalPorProducto,
      filasDetalladas: consumoPersonalDetallado,
      empleadoEtiqueta: empleadoConsumoPersonalEtiqueta,
    });
  };

  const exportarPdfCortesInventario = () => {
    exportarCortesInventarioPdf({
      configPeriodo,
      resumen: resumenCortesInventario,
      snapshots: snapshotsInventarioFiltrados,
      insumosPorId: insumosInventarioReportePorId,
      resolverNombreUsuario: resolverNombreUsuarioInventarioReporte,
    });
  };

  const activarJornadaActualEntregas = async () => {
    if (!negocioId || activandoJornadaActual) return;

    setActivandoJornadaActual(true);

    const { jornada, origen, error: errorJornada } = await resolverJornadaActualParaReporte(
      supabase,
      negocioId
    );

    setActivandoJornadaActual(false);

    if (errorJornada) {
      setErrorEntregas('No se pudo cargar la jornada actual.');
      return;
    }

    if (jornada?.id) {
      setJornadasPorId((prev) => ({
        ...prev,
        [jornada.id]: {
          ...(prev[jornada.id] || {}),
          ...jornada,
        },
      }));
      setFechaDesde('');
      setFechaHasta('');
      setJornadaFocoId(jornada.id);
      setJornadaFocoOrigen(origen);
    } else {
      setJornadaFocoId(null);
      setJornadaFocoOrigen(null);
      setErrorEntregas('No hay jornadas registradas.');
    }
  };

  const confirmarEliminarArqueo = async (arqueoId) => {
    if (!negocioId || eliminandoArqueoId) return;

    setEliminandoArqueoId(arqueoId);
    setErrorArqueos(null);

    const { error } = await queryConNegocio(
      supabase.from('arqueos').delete().eq('id', arqueoId),
      negocioId
    );

    setEliminandoArqueoId(null);
    setArqueoConfirmarEliminar(null);

    if (error) {
      setErrorArqueos('No se pudo eliminar el arqueo.');
      return;
    }

    setArqueos((prev) => prev.filter((item) => item.id !== arqueoId));
  };

  const jornadaDelRetiroEstaCerrada = (retiro) => {
    if (!retiro?.jornada_id) return false;
    return jornadaEstadoPorId[retiro.jornada_id] === JORNADA_ESTADO_CERRADA;
  };

  const intentarEliminarRetiro = (retiro) => {
    setRetiroConfirmarEliminar(null);

    if (jornadaDelRetiroEstaCerrada(retiro)) {
      setRetiroMensajeBloqueo(retiro.id);
      return;
    }

    setRetiroMensajeBloqueo(null);
    setRetiroConfirmarEliminar(retiro.id);
  };

  const confirmarEliminarRetiro = async (retiroId) => {
    if (!negocioId || eliminandoRetiroId) return;

    const retiro = retirosHistorial.find((item) => item.id === retiroId);

    if (retiro && jornadaDelRetiroEstaCerrada(retiro)) {
      setRetiroConfirmarEliminar(null);
      setRetiroMensajeBloqueo(retiroId);
      return;
    }

    setEliminandoRetiroId(retiroId);
    setErrorRetiros(null);

    const { error } = await queryConNegocio(
      supabase.from('retiros').delete().eq('id', retiroId),
      negocioId
    );

    setEliminandoRetiroId(null);
    setRetiroConfirmarEliminar(null);

    if (error) {
      setErrorRetiros('No se pudo eliminar el retiro.');
      return;
    }

    setRetirosHistorial((prev) => prev.filter((item) => item.id !== retiroId));
  };

  const renderTarjetaArqueo = (arqueo) => {
    const retirosDelArqueo = normalizarRetirosDetalleArqueo(arqueo.retiros_detalle);
    const retirosDelDiaTotal = Number(arqueo.retiros_del_dia) || 0;

    return (
      <article key={arqueo.id} className="reportes-arqueo-card">
        <header className="reportes-arqueo-cabecera">
          <div className="reportes-arqueo-cabecera-info">
            <time className="reportes-arqueo-fecha">
              {formatearFechaPedidoReporte(arqueo.created_at)}
            </time>
            <span className="reportes-arqueo-usuario">
              {arqueo.usuario?.trim() || '—'}
            </span>
          </div>
          <div className="reportes-arqueo-cabecera-acciones">
            {arqueoConfirmarEliminar === arqueo.id ? (
              <div className="reportes-arqueo-confirmar-eliminar">
                <span>¿Eliminar este arqueo?</span>
                <button
                  type="button"
                  className="reportes-arqueo-confirmar-btn reportes-arqueo-confirmar-cancelar"
                  onClick={() => setArqueoConfirmarEliminar(null)}
                  disabled={eliminandoArqueoId === arqueo.id}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="reportes-arqueo-confirmar-btn reportes-arqueo-confirmar-aceptar"
                  onClick={() => confirmarEliminarArqueo(arqueo.id)}
                  disabled={eliminandoArqueoId === arqueo.id}
                >
                  {eliminandoArqueoId === arqueo.id ? 'Eliminando...' : 'Confirmar'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="reportes-arqueo-eliminar-btn"
                onClick={() => setArqueoConfirmarEliminar(arqueo.id)}
                disabled={
                  eliminandoArqueoId !== null ||
                  (arqueoConfirmarEliminar !== null && arqueoConfirmarEliminar !== arqueo.id)
                }
              >
                Eliminar
              </button>
            )}
          </div>
        </header>

        <div className="reportes-arqueo-desglose">
          <div className="reportes-arqueo-desglose-encabezado">
            <span>Forma de pago</span>
            <span>Sistema</span>
            <span>Contado</span>
          </div>
          {FORMAS_PAGO_ARQUEO.map(({ label, sistema, contado }) => (
            <div key={sistema} className="reportes-arqueo-desglose-fila">
              <span>{label}</span>
              <span>{formatearMoneda(arqueo[sistema])}</span>
              <span>{formatearMoneda(arqueo[contado])}</span>
            </div>
          ))}
        </div>

        <div className="reportes-arqueo-retiros">
          <p className="reportes-arqueo-retiros-resumen">
            Ventas totales del día:{' '}
            {formatearMoneda(
              (Number(arqueo.total_sistema) || 0) -
                (Number(arqueo.fondo_fijo_del_dia) || 0) +
                (Number(arqueo.retiros_del_dia) || 0)
            )}
          </p>
          {Number(arqueo.fondo_fijo_del_dia) > 0 ? (
            <p className="reportes-arqueo-retiros-resumen">
              Fondo fijo del día: {formatearMoneda(arqueo.fondo_fijo_del_dia)}
            </p>
          ) : null}
          <p className="reportes-arqueo-retiros-resumen">
            Retiros del día: {formatearMoneda(arqueo.retiros_del_dia)}
          </p>
          {retirosDelArqueo.length > 0 ? (
            <ul className="reportes-arqueo-retiros-lista">
              {retirosDelArqueo.map((retiro) => (
                <li key={retiro._key}>
                  {formatearHoraPedidoLista(retiro.created_at)} —{' '}
                  {retiro.motivo} —{' '}
                  {formatearMoneda(retiro.monto)}
                  {retiro.usuario ? ` (${retiro.usuario})` : ''}
                </li>
              ))}
            </ul>
          ) : retirosDelDiaTotal > 0 ? (
            <p className="reportes-arqueo-retiros-vacio">
              {MENSAJE_ARQUEO_SIN_DESGLOSE_RETIROS}
            </p>
          ) : (
            <p className="reportes-arqueo-retiros-vacio">
              Sin retiros registrados ese día.
            </p>
          )}
        </div>

        <div className="reportes-arqueo-totales">
          <div className="reportes-arqueo-total-fila">
            <span>Total sistema</span>
            <strong>{formatearMoneda(arqueo.total_sistema)}</strong>
          </div>
          <div className="reportes-arqueo-total-fila">
            <span>Total contado</span>
            <strong>{formatearMoneda(arqueo.total_contado)}</strong>
          </div>
          <div className="reportes-arqueo-total-fila">
            <span>Diferencia</span>
            <strong className={claseDiferenciaArqueoReporte(arqueo.diferencia)}>
              {formatearDiferenciaArqueoReporte(arqueo.diferencia)}
            </strong>
          </div>
        </div>
      </article>
    );
  };

  const renderTarjetaRetiro = (retiro) => (
    <article key={retiro.id} className="reportes-arqueo-card">
      <header className="reportes-arqueo-cabecera">
        <div className="reportes-arqueo-cabecera-info">
          <time className="reportes-arqueo-fecha">
            {formatearFechaPedidoReporte(retiro.created_at)}
          </time>
          <span className="reportes-arqueo-usuario">
            {retiro.usuario?.trim() || '—'}
          </span>
        </div>
        <div className="reportes-arqueo-cabecera-acciones">
          {retiroMensajeBloqueo === retiro.id ? (
            <div className="reportes-arqueo-confirmar-eliminar">
              <p
                className="retiro-modal-error"
                role="alert"
                style={{ margin: 0, flexBasis: '100%', textAlign: 'left' }}
              >
                {MENSAJE_RETIRO_JORNADA_CERRADA}
              </p>
              <button
                type="button"
                className="reportes-arqueo-confirmar-btn reportes-arqueo-confirmar-cancelar"
                onClick={() => setRetiroMensajeBloqueo(null)}
              >
                Cancelar
              </button>
            </div>
          ) : retiroConfirmarEliminar === retiro.id ? (
            <div className="reportes-arqueo-confirmar-eliminar">
              <span>¿Eliminar este retiro?</span>
              <button
                type="button"
                className="reportes-arqueo-confirmar-btn reportes-arqueo-confirmar-cancelar"
                onClick={() => setRetiroConfirmarEliminar(null)}
                disabled={eliminandoRetiroId === retiro.id}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="reportes-arqueo-confirmar-btn reportes-arqueo-confirmar-aceptar"
                onClick={() => confirmarEliminarRetiro(retiro.id)}
                disabled={eliminandoRetiroId === retiro.id}
              >
                {eliminandoRetiroId === retiro.id ? 'Eliminando...' : 'Confirmar'}
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="reportes-arqueo-eliminar-btn"
              onClick={() => intentarEliminarRetiro(retiro)}
              disabled={
                eliminandoRetiroId !== null ||
                (retiroConfirmarEliminar !== null && retiroConfirmarEliminar !== retiro.id) ||
                (retiroMensajeBloqueo !== null && retiroMensajeBloqueo !== retiro.id)
              }
            >
              Eliminar
            </button>
          )}
        </div>
      </header>

      <div className="reportes-arqueo-retiros">
        <p className="reportes-arqueo-retiros-resumen">
          Motivo: {retiro.motivo?.trim() || 'Sin motivo'}
        </p>
        <p className="reportes-arqueo-retiros-resumen">
          Monto: {formatearMoneda(retiro.monto)}
        </p>
      </div>
    </article>
  );

  return (
    <div className="dashboard">
      <DashboardHeaderReservaMovil />

      <main className="dashboard-main">
        <DashboardNav activo="reportes" rol={rol} />

        <section className="reportes-vista">
          <nav className="reportes-seccion-nav" aria-label="Secciones de reportes">
            {REPORTES_TABS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                className={`reportes-seccion-tab${tabReportes === value ? ' activo' : ''}`}
                onClick={() => setTabReportes(value)}
              >
                {label}
              </button>
            ))}
          </nav>

          {tabReportes === 'ventas' ? (
            <>
          <div className="reportes-controles">
            <div className="reportes-control-grupo reportes-control-grupo-periodo">
              <span className="reportes-control-etiqueta">Período</span>
              <nav className="reportes-periodo-nav" aria-label="Período del reporte">
                <button
                  type="button"
                  className={`reportes-periodo-btn${
                    !usaRangoPersonalizado && periodo === PERIODOS_REPORTE.SEMANA
                      ? ' activo'
                      : ''
                  }${usaRangoPersonalizado ? ' desactivado' : ''}`}
                  onClick={seleccionarSemana}
                >
                  Semana
                </button>
                <button
                  type="button"
                  className={`reportes-periodo-btn${
                    !usaRangoPersonalizado && periodo === PERIODOS_REPORTE.MES ? ' activo' : ''
                  }${usaRangoPersonalizado ? ' desactivado' : ''}`}
                  onClick={seleccionarMes}
                >
                  Mes
                </button>
              </nav>

              <div className="reportes-rango-personalizado">
                <label className="reportes-fecha-campo" htmlFor="reportes-fecha-desde">
                  <span className="reportes-fecha-etiqueta">De:</span>
                  <input
                    id="reportes-fecha-desde"
                    type="date"
                    className="reportes-fecha-input"
                    value={fechaDesde}
                    onChange={(e) => setFechaDesde(e.target.value)}
                  />
                </label>
                <label className="reportes-fecha-campo" htmlFor="reportes-fecha-hasta">
                  <span className="reportes-fecha-etiqueta">Hasta:</span>
                  <input
                    id="reportes-fecha-hasta"
                    type="date"
                    className="reportes-fecha-input"
                    value={fechaHasta}
                    onChange={(e) => setFechaHasta(e.target.value)}
                  />
                </label>
              </div>
              {rangoInvalido ? (
                <p className="reportes-rango-error" role="alert">
                  La fecha inicial no puede ser mayor a la fecha final
                </p>
              ) : null}
            </div>

            <div className="reportes-control-grupo reportes-control-grupo-filtro">
              <label className="reportes-control-etiqueta" htmlFor="reportes-filtro-venta">
                Tipo de venta
              </label>
              <select
                id="reportes-filtro-venta"
                className="reportes-filtro-select"
                value={filtroVenta}
                onChange={(e) => setFiltroVenta(e.target.value)}
              >
                {FILTROS_VENTA_REPORTE.map((opcion) => (
                  <option key={opcion.value} value={opcion.value}>
                    {opcion.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="reportes-exportar-btn"
              onClick={exportarPdf}
              disabled={cargando || reporteDeshabilitado}
            >
              Exportar PDF
            </button>
          </div>

          <p className="reportes-filtro-activo">
            Filtro activo: <strong>{etiquetaFiltroVentaReporte(filtroVenta)}</strong>
          </p>

          <div className="reportes-resumen">
            <article className="reportes-resumen-card">
              <span className="reportes-resumen-label">Período activo</span>
              <div className="reportes-resumen-valor reportes-resumen-valor-periodo">
                <span className="reportes-periodo-descripcion">
                  {descripcionPeriodoTarjeta(configPeriodo)}
                </span>
                <span className="reportes-periodo-fechas">
                  {fechasPeriodoTarjeta(configPeriodo)}
                </span>
              </div>
            </article>
            <article className="reportes-resumen-card">
              <span className="reportes-resumen-label">Total de pedidos</span>
              <span className="reportes-resumen-valor">
                {cargando || cargandoFoliosReporte
                  ? 'Cargando...'
                  : error
                    ? '—'
                    : resumenVentas.totalPedidos}
              </span>
            </article>
            <article className="reportes-resumen-card">
              <span className="reportes-resumen-label">Monto acumulado</span>
              <span className="reportes-resumen-valor reportes-resumen-valor-monto">
                {cargando || cargandoFoliosReporte
                  ? 'Cargando...'
                  : error
                    ? '—'
                    : formatearMoneda(resumenVentas.montoAcumulado)}
              </span>
            </article>
          </div>

          {habilitarMesasReporte &&
          (filtroVenta === 'todos' || filtroVenta === 'mesas') ? (
            <p className="reportes-nota-mesas-neto">{NOTA_MESAS_NETO_REPORTE}</p>
          ) : null}

          {resumenVentas.promocionesDelPeriodo > 0 ? (
            <p className="reportes-resumen-promociones">
              Promociones: {formatearMoneda(resumenVentas.promocionesDelPeriodo)}
            </p>
          ) : null}

          {!reporteDeshabilitado && errorResumenVentas ? (
            <p className="dashboard-vacio reportes-error" role="alert">
              {errorResumenVentas}
            </p>
          ) : null}

          {!reporteDeshabilitado && !cargandoResumenVentas && !errorResumenVentas ? (
            <section
              className="reportes-por-categoria"
              aria-labelledby="reportes-por-categoria-titulo"
            >
              <h3 id="reportes-por-categoria-titulo" className="reportes-por-categoria-titulo">
                Reporte por categoría
              </h3>
              <p className="reportes-bruto-etiqueta">{ETIQUETA_TOTAL_FACTURADO_BRUTO_REPORTE}</p>
              {reportePorCategoriaRpc.length === 0 ? (
                <p className="dashboard-vacio reportes-por-categoria-vacio">
                  No hay categorías para el período y tipo de venta seleccionados.
                </p>
              ) : (
                <div className="reportes-tabla reportes-por-categoria-tabla">
                  <div className="reportes-tabla-header reportes-por-categoria-header">
                    <span>Categoría</span>
                    <span>Cantidad vendida</span>
                    <span>Total facturado</span>
                  </div>
                  {reportePorCategoriaRpc.map((fila, indice) => (
                    <div
                      key={`${fila.nombre}-${indice}`}
                      className="reportes-tabla-fila reportes-por-categoria-fila"
                    >
                      <span className="reporte-categoria-nombre">{fila.nombre}</span>
                      <span className="reporte-categoria-cantidad">{fila.cantidadVendida}</span>
                      <span className="reporte-categoria-total">
                        {formatearMoneda(fila.totalFacturado)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : !reporteDeshabilitado && cargandoResumenVentas ? (
            <p className="dashboard-vacio">Cargando resumen de ventas...</p>
          ) : null}

          {!reporteDeshabilitado && !cargandoResumenVentas && !errorResumenVentas ? (
            <section
              className="reportes-por-producto"
              aria-labelledby="reportes-por-producto-titulo"
            >
              <h3 id="reportes-por-producto-titulo" className="reportes-por-producto-titulo">
                Reporte por producto
              </h3>
              <p className="reportes-bruto-etiqueta">{ETIQUETA_TOTAL_FACTURADO_BRUTO_REPORTE}</p>
              {reportePorProductoRpc.length === 0 ? (
                <p className="dashboard-vacio reportes-por-producto-vacio">
                  No hay productos para el período y tipo de venta seleccionados.
                </p>
              ) : (
                <div className="reportes-tabla reportes-por-producto-tabla">
                  <div className="reportes-tabla-header reportes-por-producto-header">
                    <span>Producto</span>
                    <span>Cantidad vendida</span>
                    <span>Total facturado</span>
                  </div>
                  {reportePorProductoRpc.map((fila, indice) => (
                    <div
                      key={`${fila.nombre}-${indice}`}
                      className="reportes-tabla-fila reportes-por-producto-fila"
                    >
                      <span className="reporte-producto-nombre">{fila.nombre}</span>
                      <span className="reporte-producto-cantidad">{fila.cantidadVendida}</span>
                      <span className="reporte-producto-total">
                        {formatearMoneda(fila.totalFacturado)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {!reporteDeshabilitado && !cargandoResumenVentas && !errorResumenVentas ? (
            <section
              className="reportes-conciliacion-bruto"
              aria-labelledby="reportes-conciliacion-bruto-titulo"
            >
              <h3
                id="reportes-conciliacion-bruto-titulo"
                className="reportes-conciliacion-bruto-titulo"
              >
                Conciliación con monto acumulado
              </h3>
              <dl className="reportes-conciliacion-bruto-lista">
                <div className="reportes-conciliacion-bruto-fila">
                  <dt>Total facturado (bruto)</dt>
                  <dd>{formatearMoneda(conciliacionBrutoReporte.totalBrutoLineas)}</dd>
                </div>
                {conciliacionBrutoReporte.promociones > 0 ? (
                  <div className="reportes-conciliacion-bruto-fila reportes-conciliacion-bruto-resta">
                    <dt>− Promociones</dt>
                    <dd>−{formatearMoneda(conciliacionBrutoReporte.promociones)}</dd>
                  </div>
                ) : null}
                {conciliacionBrutoReporte.descuentosManuales > 0 ? (
                  <div className="reportes-conciliacion-bruto-fila reportes-conciliacion-bruto-resta">
                    <dt>− Descuentos manuales</dt>
                    <dd>−{formatearMoneda(conciliacionBrutoReporte.descuentosManuales)}</dd>
                  </div>
                ) : null}
                <div className="reportes-conciliacion-bruto-fila reportes-conciliacion-bruto-total">
                  <dt>= Monto</dt>
                  <dd>{formatearMoneda(conciliacionBrutoReporte.montoResumen)}</dd>
                </div>
              </dl>
            </section>
          ) : null}

          {reporteDeshabilitado ? (
            <p className="dashboard-vacio reportes-error">
              Corrige el rango de fechas para ver el reporte.
            </p>
          ) : cargando || cargandoFoliosReporte ? (
            <p className="dashboard-vacio">Cargando pedidos...</p>
          ) : error ? (
            <p className="dashboard-vacio reportes-error">{error}</p>
          ) : pedidosFiltrados.length === 0 ? (
            <p className="dashboard-vacio">
              No hay pedidos para el período y tipo de venta seleccionados.
            </p>
          ) : (
            <>
              {multiplesDias ? (
                pedidosAgrupados.map((grupo) => (
                  <div key={grupo.clave} className="pedidos-grupo pedidos-grupo-separado">
                    <div className="pedidos-grupo-encabezado">
                      <span className="pedidos-grupo-encabezado-linea">
                        <span className="pedidos-grupo-encabezado-separador" aria-hidden="true">
                          ──
                        </span>
                        {grupo.etiqueta}
                        <span className="pedidos-grupo-encabezado-separador" aria-hidden="true">
                          ──
                        </span>
                      </span>
                      <span className="pedidos-grupo-encabezado-total">
                        {grupo.etiquetaTotal}: {formatearMoneda(grupo.totalDelDia)}
                      </span>
                    </div>
                    <div className="reportes-tabla pedidos-reporte">
                      <div className="reportes-tabla-header pedidos-reporte-header">
                        <span>Hora</span>
                        <span>Folio</span>
                        <span>Cliente</span>
                        <span>Forma de pago</span>
                        <span>Productos</span>
                        <span>Tipo de entrega</span>
                        <span>Total</span>
                      </div>
                      {grupo.pedidos.map((pedido) => (
                        <div key={pedido.id} className="reportes-tabla-fila pedidos-reporte-fila">
                          <span className="reporte-hora">
                            {formatearHoraPedidoLista(pedido.created_at)}
                          </span>
                          <span className="reporte-folio">{pedido.folio ?? '—'}</span>
                          <span className="reporte-cliente">
                            {formatearClienteReporte(pedido)}
                          </span>
                          <span className="reporte-forma-pago">
                            {formatearFormaPagoReporte(pedido)}
                          </span>
                          <span className="reporte-productos">
                            {formatearProductosReporte(pedido)}
                          </span>
                          <span className="reporte-tipo-entrega">
                            {etiquetaTipoEntregaReporte(pedido)}
                          </span>
                          <span className="reporte-total">
                            {formatearMoneda(pedido.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="reportes-tabla pedidos-reporte">
                  <div className="reportes-tabla-header pedidos-reporte-header">
                    <span>Fecha</span>
                    <span>Folio</span>
                    <span>Cliente</span>
                    <span>Forma de pago</span>
                    <span>Productos</span>
                    <span>Tipo de entrega</span>
                    <span>Total</span>
                  </div>
                  {pedidosFiltrados.map((pedido) => (
                    <div key={pedido.id} className="reportes-tabla-fila pedidos-reporte-fila">
                      <span className="reporte-fecha">
                        {formatearFechaPedidoReporte(pedido.created_at)}
                      </span>
                      <span className="reporte-folio">{pedido.folio ?? '—'}</span>
                      <span className="reporte-cliente">
                        {formatearClienteReporte(pedido)}
                      </span>
                      <span className="reporte-forma-pago">
                        {formatearFormaPagoReporte(pedido)}
                      </span>
                      <span className="reporte-productos">
                        {formatearProductosReporte(pedido)}
                      </span>
                      <span className="reporte-tipo-entrega">
                        {etiquetaTipoEntregaReporte(pedido)}
                      </span>
                      <span className="reporte-total">
                        {formatearMoneda(pedido.total)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
            </>
          ) : null}

          {tabReportes === 'entregas' ? (
            <>
              <div className="reportes-controles">
                <div className="reportes-control-grupo reportes-control-grupo-periodo">
                  <span className="reportes-control-etiqueta">Período</span>

                  <div
                    className={`reportes-rango-personalizado${
                      modoFiltroEntregas === 'rango' ? ' activo' : ' desactivado'
                    }`}
                  >
                    <label className="reportes-fecha-campo" htmlFor="reportes-entregas-fecha-desde">
                      <span className="reportes-fecha-etiqueta">De:</span>
                      <input
                        id="reportes-entregas-fecha-desde"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaDesde}
                        onChange={(e) => {
                          setFechaDesde(e.target.value);
                          setJornadaFocoId(null);
                          setJornadaFocoOrigen(null);
                        }}
                      />
                    </label>
                    <label className="reportes-fecha-campo" htmlFor="reportes-entregas-fecha-hasta">
                      <span className="reportes-fecha-etiqueta">Hasta:</span>
                      <input
                        id="reportes-entregas-fecha-hasta"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaHasta}
                        onChange={(e) => {
                          setFechaHasta(e.target.value);
                          setJornadaFocoId(null);
                          setJornadaFocoOrigen(null);
                        }}
                      />
                    </label>
                  </div>
                  {rangoInvalido ? (
                    <p className="reportes-rango-error" role="alert">
                      La fecha inicial no puede ser mayor a la fecha final
                    </p>
                  ) : null}
                </div>

                <div className="reportes-control-grupo reportes-control-grupo-filtro">
                  <SelectorRepartidorPedido
                    id="reportes-entregas-repartidor"
                    modo={MODO_SELECTOR_REPARTIDOR_REPORTE}
                    repartidores={repartidores}
                    value={filtroRepartidorEntregas}
                    onChange={setFiltroRepartidorEntregas}
                    disabled={cargandoEntregas}
                  />
                </div>

                <button
                  type="button"
                  className={`reportes-periodo-btn reportes-jornada-actual-btn${
                    modoFiltroEntregas === 'jornada' ? ' activo' : ' desactivado'
                  }`}
                  onClick={activarJornadaActualEntregas}
                  disabled={activandoJornadaActual || cargandoEntregas}
                >
                  {activandoJornadaActual ? 'Cargando jornada...' : etiquetaBotonJornadaEntregas}
                </button>

                <button
                  type="button"
                  className="reportes-exportar-btn"
                  onClick={exportarPdfEntregas}
                  disabled={cargandoEntregas || !entregasPeriodoActivo || rangoInvalido}
                >
                  Exportar PDF
                </button>
              </div>

              {jornadaFoco ? (
                <p className="reportes-filtro-activo">
                  {etiquetaBannerJornadaEntregas}{' '}
                  <strong>{etiquetaJornadaFocoEntregas}</strong>
                </p>
              ) : null}

              {repartidorEntregasEtiqueta ? (
                <p className="reportes-filtro-activo">
                  Repartidor: <strong>{repartidorEntregasEtiqueta}</strong>
                </p>
              ) : null}

              <div className="reportes-resumen">
                <article className="reportes-resumen-card">
                  <span className="reportes-resumen-label">Período activo</span>
                  <div className="reportes-resumen-valor reportes-resumen-valor-periodo">
                    {jornadaFoco ? (
                      <span className="reportes-periodo-descripcion">
                        {etiquetaJornadaFocoEntregas}
                      </span>
                    ) : usaRangoPersonalizado ? (
                      <>
                        <span className="reportes-periodo-descripcion">
                          {descripcionPeriodoTarjeta(configPeriodo)}
                        </span>
                        <span className="reportes-periodo-fechas">
                          {fechasPeriodoTarjeta(configPeriodo)}
                        </span>
                      </>
                    ) : (
                      <span className="reportes-periodo-descripcion">
                        Selecciona Jornada actual o un rango De/Hasta
                      </span>
                    )}
                  </div>
                </article>
                <article className="reportes-resumen-card">
                  <span className="reportes-resumen-label">Pedidos entregados</span>
                  <span className="reportes-resumen-valor">{resumenEntregas.totalPedidos}</span>
                </article>
                <article className="reportes-resumen-card">
                  <span className="reportes-resumen-label">Total cobrado</span>
                  <span className="reportes-resumen-valor reportes-resumen-valor-monto">
                    {formatearMoneda(resumenEntregas.montoAcumulado)}
                  </span>
                </article>
              </div>

              {estadoVistaEntregas === ESTADOS_VISTA_ENTREGAS_REPORTE.PENDIENTE_MODO ? (
                <p className="dashboard-vacio">
                  Selecciona Jornada actual o completa un rango De/Hasta para ver entregas.
                </p>
              ) : estadoVistaEntregas === ESTADOS_VISTA_ENTREGAS_REPORTE.RANGO_INVALIDO ? (
                <p className="dashboard-vacio reportes-error">
                  Corrige el rango de fechas para ver el reporte.
                </p>
              ) : estadoVistaEntregas === ESTADOS_VISTA_ENTREGAS_REPORTE.CARGANDO ? (
                <p className="dashboard-vacio">Cargando entregas...</p>
              ) : estadoVistaEntregas === ESTADOS_VISTA_ENTREGAS_REPORTE.ERROR ? (
                <p className="dashboard-vacio reportes-error">{errorEntregas}</p>
              ) : estadoVistaEntregas === ESTADOS_VISTA_ENTREGAS_REPORTE.SIN_RESULTADOS ? (
                <p className="dashboard-vacio">
                  {filtroRepartidorEntregas
                    ? `No hay entregas para ${repartidorEntregasEtiqueta} en el período seleccionado.`
                    : jornadaFocoId
                      ? 'No hay entregas a domicilio en la jornada seleccionada.'
                      : 'No hay entregas a domicilio para el rango seleccionado.'}
                </p>
              ) : (
                <>
                  {!filtroRepartidorEntregas ? (
                    <section
                      className="reportes-por-repartidor"
                      aria-labelledby="reportes-por-repartidor-titulo"
                    >
                      <h3
                        id="reportes-por-repartidor-titulo"
                        className="reportes-por-producto-titulo"
                      >
                        Entregas por repartidor
                      </h3>
                      {entregasPorRepartidor.length === 0 ? (
                        <p className="dashboard-vacio reportes-por-producto-vacio">
                          No hay entregas por repartidor en el período seleccionado.
                        </p>
                      ) : (
                        <div className="reportes-tabla reportes-por-producto-tabla">
                          <div className="reportes-tabla-header reportes-por-producto-header">
                            <span>Repartidor</span>
                            <span>Pedidos</span>
                            <span>Total cobrado</span>
                          </div>
                          {entregasPorRepartidor.map((fila) => (
                            <div
                              key={fila.claveRepartidor}
                              className="reportes-tabla-fila reportes-por-producto-fila"
                            >
                              <span className="reporte-producto-nombre">{fila.etiqueta}</span>
                              <span className="reporte-producto-cantidad">
                                {fila.resumen.totalPedidos}
                              </span>
                              <span className="reporte-producto-total">
                                {formatearMoneda(fila.resumen.montoAcumulado)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  ) : null}

                  {cobrosEntregasPorFormaPago.length > 0 ? (
                    <section
                      className="reportes-por-producto"
                      aria-labelledby="reportes-entregas-cobros-titulo"
                    >
                      <h3
                        id="reportes-entregas-cobros-titulo"
                        className="reportes-por-producto-titulo"
                      >
                        Cobros por forma de pago
                      </h3>
                      <div className="reportes-tabla reportes-por-producto-tabla">
                        <div className="reportes-tabla-header reportes-por-producto-header">
                          <span>Forma de pago</span>
                          <span>Pedidos</span>
                          <span>Total cobrado</span>
                        </div>
                        {cobrosEntregasPorFormaPago.map((fila) => (
                          <div
                            key={fila.forma}
                            className="reportes-tabla-fila reportes-por-producto-fila"
                          >
                            <span className="reporte-producto-nombre">{fila.etiqueta}</span>
                            <span className="reporte-producto-cantidad">{fila.cantidad}</span>
                            <span className="reporte-producto-total">
                              {formatearMoneda(fila.total)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  ) : null}

                  {entregasAgrupadasPorJornada.length > 0 ? (
                    <section
                      className="reportes-por-jornada"
                      aria-labelledby="reportes-entregas-jornada-titulo"
                    >
                      <h3
                        id="reportes-entregas-jornada-titulo"
                        className="reportes-por-producto-titulo"
                      >
                        Entregas por jornada
                      </h3>
                      {entregasAgrupadasPorJornada.map((grupo) => {
                        const multiplesJornadasEntregas = entregasAgrupadasPorJornada.length > 1;
                        const repartidoresJornada = repartidoresDetalleEntregasJornada(
                          grupo,
                          repartidorEntregasEtiqueta
                        );

                        return (
                          <div key={grupo.clave} className="pedidos-grupo pedidos-grupo-separado">
                            <div className="pedidos-grupo-encabezado">
                              <span className="pedidos-grupo-encabezado-linea">
                                <span
                                  className="pedidos-grupo-encabezado-separador"
                                  aria-hidden="true"
                                >
                                  ──
                                </span>
                                {grupo.etiqueta}
                                <span
                                  className="pedidos-grupo-encabezado-separador"
                                  aria-hidden="true"
                                >
                                  ──
                                </span>
                              </span>
                              <span className="pedidos-grupo-encabezado-total">
                                {grupo.etiquetaTotal}: {formatearMoneda(grupo.totalDelDia)} ·{' '}
                                {grupo.pedidos.length} pedido
                                {grupo.pedidos.length === 1 ? '' : 's'}
                                {sufijoRepartidorInlineEntregasJornada(grupo.entregasPorRepartidor)}
                                {sufijoFormaPagoInlineEntregasJornada(grupo.cobrosPorFormaPago)}
                              </span>
                            </div>
                            {multiplesJornadasEntregas && repartidoresJornada.length > 0 ? (
                              <div className="reportes-tabla reportes-jornada-desglose">
                                <div className="reportes-tabla-header reportes-por-producto-header">
                                  <span>Repartidor</span>
                                  <span>Pedidos</span>
                                  <span>Total cobrado</span>
                                </div>
                                {repartidoresJornada.map((fila) => (
                                  <div
                                    key={fila.claveRepartidor}
                                    className="reportes-tabla-fila reportes-por-producto-fila reportes-jornada-desglose-fila"
                                  >
                                    <span className="reporte-producto-nombre">{fila.etiqueta}</span>
                                    <span className="reporte-producto-cantidad">
                                      {fila.resumen.totalPedidos}
                                    </span>
                                    <span className="reporte-producto-total">
                                      {formatearMoneda(fila.resumen.montoAcumulado)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                            {repartidoresJornada.map((fila) => (
                              <div
                                key={`detalle-${fila.claveRepartidor}`}
                                className="reportes-jornada-repartidor-detalle"
                              >
                                <p className="reportes-jornada-repartidor-titulo">
                                  {fila.etiqueta} — {fila.resumen.totalPedidos} pedido
                                  {fila.resumen.totalPedidos === 1 ? '' : 's'} —{' '}
                                  {formatearMoneda(fila.resumen.montoAcumulado)}
                                </p>
                                <TablaPedidosEntregaReporte pedidos={fila.pedidos} />
                              </div>
                            ))}
                            {multiplesJornadasEntregas && grupo.cobrosPorFormaPago?.length > 1 ? (
                              <div className="reportes-tabla reportes-jornada-desglose">
                                <div className="reportes-tabla-header reportes-por-producto-header">
                                  <span>Forma de pago</span>
                                  <span>Pedidos</span>
                                  <span>Total cobrado</span>
                                </div>
                                {grupo.cobrosPorFormaPago.map((fila) => (
                                  <div
                                    key={fila.forma}
                                    className="reportes-tabla-fila reportes-por-producto-fila reportes-jornada-desglose-fila"
                                  >
                                    <span className="reporte-producto-nombre">{fila.etiqueta}</span>
                                    <span className="reporte-producto-cantidad">{fila.cantidad}</span>
                                    <span className="reporte-producto-total">
                                      {formatearMoneda(fila.total)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </section>
                  ) : null}
                </>
              )}
            </>
          ) : null}

          {tabReportes === 'arqueos' ? (
            <>
              <div className="reportes-controles">
                <div className="reportes-control-grupo reportes-control-grupo-periodo">
                  <span className="reportes-control-etiqueta">Período</span>
                  <nav className="reportes-periodo-nav" aria-label="Período de arqueos">
                    <button
                      type="button"
                      className={`reportes-periodo-btn${
                        !usaRangoPersonalizado && periodo === PERIODOS_REPORTE.SEMANA
                          ? ' activo'
                          : ''
                      }${usaRangoPersonalizado ? ' desactivado' : ''}`}
                      onClick={seleccionarSemana}
                    >
                      Semana
                    </button>
                    <button
                      type="button"
                      className={`reportes-periodo-btn${
                        !usaRangoPersonalizado && periodo === PERIODOS_REPORTE.MES
                          ? ' activo'
                          : ''
                      }${usaRangoPersonalizado ? ' desactivado' : ''}`}
                      onClick={seleccionarMes}
                    >
                      Mes
                    </button>
                  </nav>

                  <div className="reportes-rango-personalizado">
                    <label className="reportes-fecha-campo" htmlFor="reportes-arqueos-fecha-desde">
                      <span className="reportes-fecha-etiqueta">De:</span>
                      <input
                        id="reportes-arqueos-fecha-desde"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaDesde}
                        onChange={(e) => setFechaDesde(e.target.value)}
                      />
                    </label>
                    <label className="reportes-fecha-campo" htmlFor="reportes-arqueos-fecha-hasta">
                      <span className="reportes-fecha-etiqueta">Hasta:</span>
                      <input
                        id="reportes-arqueos-fecha-hasta"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaHasta}
                        onChange={(e) => setFechaHasta(e.target.value)}
                      />
                    </label>
                  </div>
                  {rangoInvalido ? (
                    <p className="reportes-rango-error" role="alert">
                      La fecha inicial no puede ser mayor a la fecha final
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  className="reportes-exportar-btn"
                  onClick={exportarPdfArqueos}
                  disabled={cargandoArqueos || reporteDeshabilitado}
                >
                  Exportar PDF
                </button>
              </div>

              {reporteDeshabilitado ? (
                <p className="dashboard-vacio reportes-error">
                  Corrige el rango de fechas para ver el reporte.
                </p>
              ) : cargandoArqueos ? (
                <p className="dashboard-vacio">Cargando arqueos...</p>
              ) : errorArqueos ? (
                <p className="dashboard-vacio reportes-error">{errorArqueos}</p>
              ) : arqueos.length === 0 ? (
                <p className="dashboard-vacio">No hay arqueos registrados.</p>
              ) : arqueosFiltrados.length === 0 ? (
                <p className="dashboard-vacio">
                  No hay arqueos para el período seleccionado.
                </p>
              ) : (
                <div className="reportes-arqueos-lista">
                  {arqueosFiltrados.map((arqueo) => renderTarjetaArqueo(arqueo))}
                </div>
              )}
            </>
          ) : null}

          {tabReportes === 'retiros' ? (
            <>
              <div className="reportes-controles">
                <div className="reportes-control-grupo reportes-control-grupo-periodo">
                  <span className="reportes-control-etiqueta">Período</span>
                  <nav className="reportes-periodo-nav" aria-label="Período de retiros">
                    <button
                      type="button"
                      className={`reportes-periodo-btn${
                        !usaRangoPersonalizado && periodo === PERIODOS_REPORTE.SEMANA
                          ? ' activo'
                          : ''
                      }${usaRangoPersonalizado ? ' desactivado' : ''}`}
                      onClick={seleccionarSemana}
                    >
                      Semana
                    </button>
                    <button
                      type="button"
                      className={`reportes-periodo-btn${
                        !usaRangoPersonalizado && periodo === PERIODOS_REPORTE.MES
                          ? ' activo'
                          : ''
                      }${usaRangoPersonalizado ? ' desactivado' : ''}`}
                      onClick={seleccionarMes}
                    >
                      Mes
                    </button>
                  </nav>

                  <div className="reportes-rango-personalizado">
                    <label className="reportes-fecha-campo" htmlFor="reportes-retiros-fecha-desde">
                      <span className="reportes-fecha-etiqueta">De:</span>
                      <input
                        id="reportes-retiros-fecha-desde"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaDesde}
                        onChange={(e) => setFechaDesde(e.target.value)}
                      />
                    </label>
                    <label className="reportes-fecha-campo" htmlFor="reportes-retiros-fecha-hasta">
                      <span className="reportes-fecha-etiqueta">Hasta:</span>
                      <input
                        id="reportes-retiros-fecha-hasta"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaHasta}
                        onChange={(e) => setFechaHasta(e.target.value)}
                      />
                    </label>
                  </div>
                  {rangoInvalido ? (
                    <p className="reportes-rango-error" role="alert">
                      La fecha inicial no puede ser mayor a la fecha final
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  className="reportes-exportar-btn"
                  onClick={exportarPdfRetiros}
                  disabled={cargandoRetiros || reporteDeshabilitado}
                >
                  Exportar PDF
                </button>
              </div>

              {reporteDeshabilitado ? (
                <p className="dashboard-vacio reportes-error">
                  Corrige el rango de fechas para ver el reporte.
                </p>
              ) : cargandoRetiros ? (
                <p className="dashboard-vacio">Cargando retiros...</p>
              ) : errorRetiros ? (
                <p className="dashboard-vacio reportes-error">{errorRetiros}</p>
              ) : retirosHistorial.length === 0 ? (
                <p className="dashboard-vacio">No hay retiros registrados.</p>
              ) : retirosFiltrados.length === 0 ? (
                <p className="dashboard-vacio">
                  No hay retiros para el período seleccionado.
                </p>
              ) : (
                <div className="reportes-arqueos-lista">
                  {retirosFiltrados.map((retiro) => renderTarjetaRetiro(retiro))}
                </div>
              )}
            </>
          ) : null}

          {tabReportes === 'fondos-fijos' ? (
            <>
              <div className="reportes-controles">
                <div className="reportes-control-grupo reportes-control-grupo-periodo">
                  <span className="reportes-control-etiqueta">Período</span>
                  <nav className="reportes-periodo-nav" aria-label="Período de fondos fijos">
                    <button
                      type="button"
                      className={`reportes-periodo-btn${
                        !usaRangoPersonalizado && periodo === PERIODOS_REPORTE.SEMANA
                          ? ' activo'
                          : ''
                      }${usaRangoPersonalizado ? ' desactivado' : ''}`}
                      onClick={seleccionarSemana}
                    >
                      Semana
                    </button>
                    <button
                      type="button"
                      className={`reportes-periodo-btn${
                        !usaRangoPersonalizado && periodo === PERIODOS_REPORTE.MES
                          ? ' activo'
                          : ''
                      }${usaRangoPersonalizado ? ' desactivado' : ''}`}
                      onClick={seleccionarMes}
                    >
                      Mes
                    </button>
                  </nav>

                  <div className="reportes-rango-personalizado">
                    <label
                      className="reportes-fecha-campo"
                      htmlFor="reportes-fondos-fijos-fecha-desde"
                    >
                      <span className="reportes-fecha-etiqueta">De:</span>
                      <input
                        id="reportes-fondos-fijos-fecha-desde"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaDesde}
                        onChange={(e) => setFechaDesde(e.target.value)}
                      />
                    </label>
                    <label
                      className="reportes-fecha-campo"
                      htmlFor="reportes-fondos-fijos-fecha-hasta"
                    >
                      <span className="reportes-fecha-etiqueta">Hasta:</span>
                      <input
                        id="reportes-fondos-fijos-fecha-hasta"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaHasta}
                        onChange={(e) => setFechaHasta(e.target.value)}
                      />
                    </label>
                  </div>
                  {rangoInvalido ? (
                    <p className="reportes-rango-error" role="alert">
                      La fecha inicial no puede ser mayor a la fecha final
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  className="reportes-exportar-btn"
                  onClick={exportarPdfFondosFijos}
                  disabled={cargandoFondosFijos || reporteDeshabilitado}
                >
                  Exportar PDF
                </button>
              </div>

              {reporteDeshabilitado ? (
                <p className="dashboard-vacio reportes-error">
                  Corrige el rango de fechas para ver el reporte.
                </p>
              ) : cargandoFondosFijos ? (
                <p className="dashboard-vacio">Cargando fondos fijos...</p>
              ) : errorFondosFijos ? (
                <p className="dashboard-vacio reportes-error">{errorFondosFijos}</p>
              ) : fondosFijosHistorial.length === 0 ? (
                <p className="dashboard-vacio">No hay fondos registrados.</p>
              ) : fondosFijosFiltrados.length === 0 ? (
                <p className="dashboard-vacio">
                  No hay fondos fijos para el período seleccionado.
                </p>
              ) : (
                <div className="fondos-fijos-reporte">
                  <div className="fondos-fijos-reporte-header">
                    <span>Fecha</span>
                    <span>Hora</span>
                    <span>Usuario</span>
                    <span>Fondo fijo</span>
                  </div>
                  {fondosFijosFiltrados.map((fondo) => (
                    <div key={fondo.id} className="fondos-fijos-reporte-fila">
                      <span className="reporte-fecha">
                        {formatearFechaSoloReporte(fondo.created_at)}
                      </span>
                      <span className="reporte-hora">
                        {formatearHoraPedidoLista(fondo.created_at)}
                      </span>
                      <span className="reporte-cliente">
                        {fondo.usuario?.trim() || '—'}
                      </span>
                      <span className="reporte-total">
                        {formatearMoneda(fondo.monto)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}

          {tabReportes === 'consumo-personal' ? (
            <>
              <div className="reportes-controles">
                <div className="reportes-control-grupo reportes-control-grupo-periodo">
                  <span className="reportes-control-etiqueta">Período</span>

                  <div
                    className={`reportes-rango-personalizado${
                      usaRangoPersonalizado ? ' activo' : ' desactivado'
                    }`}
                  >
                    <label
                      className="reportes-fecha-campo"
                      htmlFor="reportes-consumo-personal-fecha-desde"
                    >
                      <span className="reportes-fecha-etiqueta">De:</span>
                      <input
                        id="reportes-consumo-personal-fecha-desde"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaDesde}
                        onChange={(evento) => {
                          setFechaDesde(evento.target.value);
                          setJornadaFocoInventarioId(null);
                          setJornadaFocoInventarioOrigen(null);
                        }}
                      />
                    </label>
                    <label
                      className="reportes-fecha-campo"
                      htmlFor="reportes-consumo-personal-fecha-hasta"
                    >
                      <span className="reportes-fecha-etiqueta">Hasta:</span>
                      <input
                        id="reportes-consumo-personal-fecha-hasta"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaHasta}
                        onChange={(evento) => {
                          setFechaHasta(evento.target.value);
                          setJornadaFocoInventarioId(null);
                          setJornadaFocoInventarioOrigen(null);
                        }}
                      />
                    </label>
                  </div>
                  {rangoInvalido ? (
                    <p className="reportes-rango-error" role="alert">
                      La fecha inicial no puede ser mayor a la fecha final
                    </p>
                  ) : null}
                </div>

                <div className="reportes-control-grupo reportes-control-grupo-filtro">
                  <SelectorEmpleadoReporte
                    id="reportes-consumo-personal-empleado"
                    empleados={empleadosReporte}
                    value={filtroEmpleadoConsumoPersonal}
                    onChange={setFiltroEmpleadoConsumoPersonal}
                    cargando={cargandoEmpleadosReporte}
                    disabled={cargandoConsumosPersonal}
                  />
                </div>

                <button
                  type="button"
                  className={`reportes-periodo-btn reportes-jornada-actual-btn${
                    jornadaFocoInventarioId ? ' activo' : ' desactivado'
                  }`}
                  onClick={activarJornadaActualReportesInventario}
                  disabled={activandoJornadaInventarioActual || cargandoConsumosPersonal}
                >
                  {activandoJornadaInventarioActual
                    ? 'Cargando jornada...'
                    : 'Jornada actual'}
                </button>

                <button
                  type="button"
                  className="reportes-exportar-btn"
                  onClick={exportarPdfConsumoPersonal}
                  disabled={cargandoConsumosPersonal || !inventarioReporteActivo}
                >
                  Exportar PDF
                </button>
              </div>

              {jornadaFocoInventario ? (
                <p className="reportes-filtro-activo">
                  {etiquetaBannerJornadaInventario}{' '}
                  <strong>{etiquetaJornadaFocoInventario}</strong>
                </p>
              ) : null}

              {empleadoConsumoPersonalEtiqueta ? (
                <p className="reportes-filtro-activo">
                  Empleado: <strong>{empleadoConsumoPersonalEtiqueta}</strong>
                </p>
              ) : null}

              <div className="reportes-resumen">
                <article className="reportes-resumen-card">
                  <span className="reportes-resumen-label">Período activo</span>
                  <div className="reportes-resumen-valor reportes-resumen-valor-periodo">
                    <span className="reportes-periodo-descripcion">
                      {periodoTarjetaConsumoPersonal.descripcion}
                    </span>
                    <span className="reportes-periodo-fechas">
                      {periodoTarjetaConsumoPersonal.fechas}
                    </span>
                  </div>
                </article>
                <article className="reportes-resumen-card">
                  <span className="reportes-resumen-label">Registros de consumo</span>
                  <span className="reportes-resumen-valor">
                    {resumenConsumoPersonal.totalRegistros}
                  </span>
                </article>
                <article className="reportes-resumen-card">
                  <span className="reportes-resumen-label">Productos distintos</span>
                  <span className="reportes-resumen-valor">
                    {resumenConsumoPersonal.totalProductos}
                  </span>
                </article>
              </div>

              {!inventarioReporteActivo ? (
                <p className="dashboard-vacio reportes-error">
                  Corrige el rango de fechas para ver el reporte.
                </p>
              ) : cargandoConsumosPersonal ? (
                <p className="dashboard-vacio">Cargando consumo de personal…</p>
              ) : errorConsumosPersonal ? (
                <p className="dashboard-vacio reportes-error">{errorConsumosPersonal}</p>
              ) : consumoPersonalPorProducto.length === 0 ? (
                <p className="dashboard-vacio">
                  {empleadoConsumoPersonalEtiqueta
                    ? `No hay consumo de personal para ${empleadoConsumoPersonalEtiqueta} en el período seleccionado.`
                    : jornadaFocoInventarioId
                      ? 'No hay consumo de personal en la jornada seleccionada.'
                      : 'No hay consumo de personal en el período seleccionado.'}
                </p>
              ) : (
                <>
                  <section
                    className="reportes-por-producto"
                    aria-labelledby="reportes-consumo-personal-productos-titulo"
                  >
                    <h3
                      id="reportes-consumo-personal-productos-titulo"
                      className="reportes-por-producto-titulo"
                    >
                      Consumo por producto
                    </h3>
                    <div className="reportes-tabla reportes-por-producto-tabla reportes-consumo-producto-tabla">
                      <div className="reportes-tabla-header reportes-por-producto-header">
                        <span>Producto</span>
                        <span>Cantidad total</span>
                        <span>Detalle</span>
                      </div>
                      {consumoPersonalPorProducto.map((fila) => (
                        <div
                          key={fila.clave}
                          className="reportes-tabla-fila reportes-por-producto-fila"
                        >
                          <span className="reporte-producto-nombre">{fila.nombreProducto}</span>
                          <span className="reporte-producto-total">{fila.cantidadEtiqueta}</span>
                          <span className="reporte-producto-cantidad">
                            {fila.resumenVariantes || '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>

                  {consumoPersonalDetallado.length > 0 ? (
                    <section
                      className="reportes-por-repartidor"
                      aria-labelledby="reportes-consumo-personal-empleados-titulo"
                    >
                      <h3
                        id="reportes-consumo-personal-empleados-titulo"
                        className="reportes-por-producto-titulo"
                      >
                        {filtroEmpleadoConsumoPersonal
                          ? 'Registros de consumo'
                          : 'Desglose por empleado'}
                      </h3>
                      <div
                        className={`reportes-tabla reportes-por-producto-tabla reportes-consumo-empleado-tabla${
                          filtroEmpleadoConsumoPersonal
                            ? ''
                            : ' reportes-consumo-empleado-tabla-con-empleado'
                        }`}
                      >
                        <div
                          className={`reportes-tabla-header reportes-por-producto-header reportes-consumo-empleado-header${
                            filtroEmpleadoConsumoPersonal
                              ? ' reportes-consumo-empleado-header-filtrado'
                              : ''
                          }`}
                        >
                          {filtroEmpleadoConsumoPersonal ? null : <span>Empleado</span>}
                          <span>Cantidad</span>
                          <span>Producto</span>
                          <span>Detalle</span>
                          <span>Fecha y hora</span>
                        </div>
                        {consumoPersonalDetallado.map((fila) => (
                          <div
                            key={fila.id}
                            className={`reportes-tabla-fila reportes-por-producto-fila reportes-consumo-empleado-fila${
                              filtroEmpleadoConsumoPersonal
                                ? ' reportes-consumo-empleado-fila-filtrado'
                                : ''
                            }`}
                          >
                            {filtroEmpleadoConsumoPersonal ? null : (
                              <span className="reporte-producto-nombre">{fila.nombreEmpleado}</span>
                            )}
                            <span className="reporte-producto-total">{fila.cantidadEtiqueta}</span>
                            <span className="reporte-producto-cantidad">{fila.nombreProducto}</span>
                            <span className="reporte-producto-cantidad">
                              {fila.resumenVariantes || '—'}
                            </span>
                            <span className="reporte-producto-cantidad">{fila.fechaHoraEtiqueta}</span>
                          </div>
                        ))}
                      </div>
                    </section>
                  ) : null}
                </>
              )}
            </>
          ) : null}

          {tabReportes === 'cortes-inventario' ? (
            <>
              <div className="reportes-controles">
                <div className="reportes-control-grupo reportes-control-grupo-periodo">
                  <span className="reportes-control-etiqueta">Período</span>

                  <div
                    className={`reportes-rango-personalizado${
                      usaRangoPersonalizado ? ' activo' : ' desactivado'
                    }`}
                  >
                    <label
                      className="reportes-fecha-campo"
                      htmlFor="reportes-cortes-inventario-fecha-desde"
                    >
                      <span className="reportes-fecha-etiqueta">De:</span>
                      <input
                        id="reportes-cortes-inventario-fecha-desde"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaDesde}
                        onChange={(evento) => {
                          setFechaDesde(evento.target.value);
                          setJornadaFocoInventarioId(null);
                          setJornadaFocoInventarioOrigen(null);
                        }}
                      />
                    </label>
                    <label
                      className="reportes-fecha-campo"
                      htmlFor="reportes-cortes-inventario-fecha-hasta"
                    >
                      <span className="reportes-fecha-etiqueta">Hasta:</span>
                      <input
                        id="reportes-cortes-inventario-fecha-hasta"
                        type="date"
                        className="reportes-fecha-input"
                        value={fechaHasta}
                        onChange={(evento) => {
                          setFechaHasta(evento.target.value);
                          setJornadaFocoInventarioId(null);
                          setJornadaFocoInventarioOrigen(null);
                        }}
                      />
                    </label>
                  </div>
                  {rangoInvalido ? (
                    <p className="reportes-rango-error" role="alert">
                      La fecha inicial no puede ser mayor a la fecha final
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  className={`reportes-periodo-btn reportes-jornada-actual-btn${
                    jornadaFocoInventarioId ? ' activo' : ' desactivado'
                  }`}
                  onClick={activarJornadaActualReportesInventario}
                  disabled={activandoJornadaInventarioActual || cargandoSnapshotsInventario}
                >
                  {activandoJornadaInventarioActual
                    ? 'Cargando jornada...'
                    : 'Jornada actual'}
                </button>

                <button
                  type="button"
                  className="reportes-exportar-btn"
                  onClick={exportarPdfCortesInventario}
                  disabled={cargandoSnapshotsInventario || !inventarioReporteActivo}
                >
                  Exportar PDF
                </button>
              </div>

              {jornadaFocoInventario ? (
                <p className="reportes-filtro-activo">
                  {etiquetaBannerJornadaInventario}{' '}
                  <strong>{etiquetaJornadaFocoInventario}</strong>
                </p>
              ) : null}

              <div className="reportes-resumen">
                <article className="reportes-resumen-card">
                  <span className="reportes-resumen-label">Período activo</span>
                  <div className="reportes-resumen-valor reportes-resumen-valor-periodo">
                    <span className="reportes-periodo-descripcion">
                      {periodoTarjetaConsumoPersonal.descripcion}
                    </span>
                    <span className="reportes-periodo-fechas">
                      {periodoTarjetaConsumoPersonal.fechas}
                    </span>
                  </div>
                </article>
                <article className="reportes-resumen-card">
                  <span className="reportes-resumen-label">Cortes registrados</span>
                  <span className="reportes-resumen-valor">{resumenCortesInventario.totalCortes}</span>
                </article>
              </div>

              {!inventarioReporteActivo ? (
                <p className="dashboard-vacio reportes-error">
                  Corrige el rango de fechas para ver el reporte.
                </p>
              ) : cargandoSnapshotsInventario ? (
                <p className="dashboard-vacio">Cargando cortes de inventario…</p>
              ) : errorSnapshotsInventario ? (
                <p className="dashboard-vacio reportes-error">{errorSnapshotsInventario}</p>
              ) : snapshotsInventarioFiltrados.length === 0 ? (
                <p className="dashboard-vacio">
                  {jornadaFocoInventarioId
                    ? 'No hay cortes de inventario en la jornada seleccionada.'
                    : 'No hay cortes de inventario en el período seleccionado.'}
                </p>
              ) : (
                <InventarioCorteHistorialLista
                  snapshots={snapshotsInventarioFiltrados}
                  insumosPorId={insumosInventarioReportePorId}
                  resolverNombreUsuario={resolverNombreUsuarioInventarioReporte}
                />
              )}
            </>
          ) : null}
        </section>
      </main>
    </div>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import './App.css';
import './PanelClientes.css';
import { AuthProvider, useAuth } from './AuthContext';
import { ahoraNegocio, claveFechaEnZonaNegocio, formatearHoraZonaNegocio } from './negocioTiempo';
import { ZONA_NEGOCIO } from './zonaNegocio';
import { RelojNegocioProvider, useRelojNegocio } from './RelojNegocioContext';
import AvisoRelojDesincronizado from './AvisoRelojDesincronizado';
import ProtectedRoute from './ProtectedRoute';
import VistaLogin from './VistaLogin';
import RutaInicio from './RutaInicio';
import ScrollArribaRutasPublicas from './ScrollArribaRutasPublicas';
import VistaLandingComida from './VistaLandingComida';
import DashboardNav from './DashboardNav';
import DashboardHeaderReservaMovil from './DashboardHeaderReservaMovil';
import BotonCerrarSesion from './BotonCerrarSesion';
import BotonOjoMontos from './BotonOjoMontos';
import { formatearMontoOcultable } from './formatearMontoOcultable';
import { useMontosOcultos } from './useMontosOcultos';
import useEsMobile from './useEsMobile';
import { supabase } from './supabase';
import { usePedidosRealtime, useProductosRealtime } from './usePedidosRealtime';
import {
  MODULO_POR_MODO,
  aplicarFiltrosQueryDashboardOperativo,
  filtrarPedidosListaCaja,
  pedidoCanalHabilitado,
  pedidoCoincideFiltroDashboardOperativo,
} from './pedidosQueryHelpers';
import {
  COCINAS,
  COCINAS_OPCIONES,
  determinarStatusInicialPresencial,
  DesgloseProductosPedido,
  etiquetaCocinaProducto,
  formatearMoneda,
  normalizarCocinaProducto,
  obtenerFechaHoyClave,
  obtenerRangoFechaClave,
  pedidoEsDelDiaHoy,
  TIPOS_ENTREGA,
} from './pedidosShared';
import VistaRecogerDomicilio from './VistaRecogerDomicilio';
import VistaCocina from './VistaCocina';
import VistaCocina2 from './VistaCocina2';
import VistaRepartidor from './VistaRepartidor';
import VistaReportes from './VistaReportes';
import VistaAnalitica from './VistaAnalitica';
import VistaEquipo from './VistaEquipo';
import VistaClientes from './VistaClientes';
import VistaInventario from './VistaInventario';
import {
  agruparPedidosPorDia,
  formatearEncabezadoGrupoJornada,
  formatearHoraPedidoLista,
} from './reportesHelpers';
import {
  actualizarLineasCarritoWhatsappPersistido,
  cargarCarritoMostradorDisponible,
  cargarCarritoPresencialDisponible,
  cargarCarritoWhatsappDisponible,
  crearFormularioPedidoDefault,
  cargarEstadoInicialCapturaPedidoWeb,
  cargarSeccionActiva,
  persistirCarritoPedido,
  persistirModoCaptura,
  persistirSeccionActiva,
  rutaSeccionActiva,
  seccionDesdeRuta,
} from './pedidoCarritoStorage';
import {
  eliminarPedidoPendienteSync,
  guardarPedidoPendienteSync,
  obtenerPedidosPendientesSync,
} from './pedidoPendingSyncStorage';
import {
  calcularPromocionesDelDia,
  totalCobradoInformativoJornada,
  totalVentasNetasMesasFolios,
} from './dashboardJornadaVentasHelpers';
import { COLUMNAS_MESAS_FOLIOS_COBRO_ARQUEO } from './mesasFoliosStorage';
import { useMesasFoliosRealtime } from './useMesasFoliosRealtime';
import ModalAutorizacionPin from './ModalAutorizacionPin';
import {
  CAMPOS_AUDITORIA_EDICION_CAJA,
  construirPayloadEdicionCaja,
  construirRegistrosAuditoriaEdicionPedido,
  construirSnapshotCarritoDesdePedido,
  normalizarLineasDetallePedido,
  resumenProductosDesdeLineas,
  tituloAutorizacionPinPedido,
} from './pedidoEdicionHelpers';
import SelectorProductosPedidoConModal from './SelectorProductosPedidoConModal.jsx';
import SelectorDisponibilidadProducto from './SelectorDisponibilidadProducto.jsx';
import VistaPromocionesCatalogo from './VistaPromocionesCatalogo';
import { describirDisponibilidad } from './productoDisponibilidad';
import {
  crearDisponibilidadFormVacia,
  disponibilidadFormDesdeProducto,
  payloadDisponibilidadDesdeForm,
} from './productoDisponibilidadCatalogo';
import PedidoLineasCarrito from './PedidoLineasCarrito.jsx';
import CajaPagoEfectivo from './CajaPagoEfectivo.jsx';
import VistaMesas from './VistaMesas.jsx';
import VistaMostrador from './VistaMostrador.jsx';
import { useFrecuenciaCategoriasPedidos } from './useFrecuenciaCategoriasPedidos';
import useVariantesCtx from './useVariantesCtx';
import useCarritoPedido from './useCarritoPedido';
import {
  abrirJornada,
  cargarFondoFijoJornada,
  cargarJornadaAbierta,
  cargarMesasAbiertasJornada,
  cargarRetirosDetalleJornada,
  construirRetirosDetalleSnapshot,
  cerrarJornada,
  esErrorJornadaDuplicada,
  formatearHoraJornada,
  jornadaEstaCerrada,
  MENSAJE_JORNADA_YA_ABIERTA,
  MENSAJE_SOLO_MODIFICAR_VENTAS_JORNADA_ACTUAL,
  normalizarMeridianoHoraEs,
  pedidoPermiteModificacionJornadaActual,
  pedidoPerteneceJornada,
  puedeGestionarJornada,
} from './jornadaHelpers';
import { payloadConNegocio, perteneceANegocio, queryConNegocio } from './tenantHelpers';
import {
  buscarProductoPorId,
  calcularDetalleLineaPedido,
  calcularDetalleLineasPedido,
  calcularSubtotal,
  formatearDescripcionLinea,
  redondearMoneda,
} from './pedidoCarritoCalculos';
import {
  OPCIONES_UNIDAD_VENTA,
  esProductoPorPeso,
  etiquetaCampoPrecioCatalogo,
  etiquetaPrecioProducto,
  formatearLineaDetalleGuardada,
  normalizarUnidadVenta,
  parseCantidadPieza,
} from './productoUnidadVenta';
import {
  cargarRecetaProductoForm,
  recetaInsumoVacio,
  sincronizarProductoRecetas,
  validarRecetaInsumos,
} from './productoRecetaHelpers';
import {
  cargarRecetaVarianteForm,
  recetaInsumoVacio as recetaInsumoVarianteVacio,
  sincronizarRecetaVariante,
  validarRecetaInsumos as validarRecetaInsumosVariante,
} from './varianteRecetaHelpers';
import {
  mensajeFalloEliminacion,
  prepararEliminacionCatalogo,
} from './catalogoEliminar';
import { agruparProductosCatalogo } from './catalogoAgrupar';
import { mensajeFalloCambioActivo, productoEstaActivo } from './productoActivo';
import {
  TAB_CATEGORIAS_VARIANTES,
  categoriasOfrecidasEnProducto,
  categoriasVariantesActivas,
  combinarVariantesLinea,
  crearCatalogosVariantesVacios,
  crearVariantesActivasFormVacias,
  crearVariantesLineaVacias,
  esTabCategoriaVariante,
  filtrarItemsVariantesProducto,
  formatearLineaResumen,
  itemIdsDesdeFormActivas,
  itemsActivosCategoria,
  itemsOfrecidosEnProducto,
  obtenerCategoriaVariante,
  ordenarItemsVariantes,
  parsearDetalleVariantes,
  parsearVariantesActivasProducto,
  variantesActivasFormDesdeProducto,
} from './variantesDinamicas';

const MODOS = [
  { value: 'presencial', label: 'Caja' },
  { value: 'mostrador', label: 'Mostrador' },
  { value: 'whatsapp', label: 'Para recoger/domicilio' },
  { value: 'mesas', label: 'Mesas' },
];

const MODOS_DESGLOSE_HEADER_PRESENCIAL = ['presencial', 'mostrador'];
const MODOS_DESGLOSE_HEADER_ENTREGA = ['whatsapp', 'mesas'];

function renderDesgloseVentasHeader(modos, totalesPorModo, className, visibles) {
  if (modos.length === 0) {
    return null;
  }

  return (
    <p className={className}>
      {modos.map(({ value, label }, index) => (
        <span key={value}>
          {index > 0 ? ' | ' : null}
          {label}:{' '}
          {visibles ? (
            formatearMontoOcultable(true, totalesPorModo[value])
          ) : (
            <span aria-hidden="true">
              {formatearMontoOcultable(false, totalesPorModo[value])}
            </span>
          )}
        </span>
      ))}
    </p>
  );
}

function crearCatalogoTabs(categorias) {
  const tabs = [
    { value: 'productos', label: 'Productos' },
    { value: 'promociones', label: 'Promociones' },
    { value: TAB_CATEGORIAS_VARIANTES, label: 'Categorías' },
  ];

  categoriasVariantesActivas(categorias).forEach((categoria) => {
    tabs.push({ value: String(categoria.id), label: categoria.nombre });
  });

  return tabs;
}

const STORAGE_KEY_MODO_PEDIDOS = 'pos_modo_pedidos';
const STORAGE_KEY_TAB_CATALOGO = 'pos_tab_catalogo';

function normalizarModoPedidos(modo) {
  if (modo === 'whatsapp') return 'whatsapp';
  if (modo === 'mesas') return 'mesas';
  if (modo === 'mostrador') return 'mostrador';
  return 'presencial';
}

function persistirModoPedidos(modo) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(STORAGE_KEY_MODO_PEDIDOS, normalizarModoPedidos(modo));
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

function cargarModoPedidos() {
  if (typeof window === 'undefined') return 'presencial';

  try {
    const modo = window.localStorage.getItem(STORAGE_KEY_MODO_PEDIDOS);
    if (modo === 'whatsapp') return 'whatsapp';
    if (modo === 'mesas') return 'mesas';
    if (modo === 'mostrador') return 'mostrador';
    return 'presencial';
  } catch {
    return 'presencial';
  }
}

function valoresCatalogoTabValidos(tabs) {
  return new Set((tabs || []).map(({ value }) => value));
}

function persistirTabCatalogo(tab, tabs) {
  if (typeof window === 'undefined' || !valoresCatalogoTabValidos(tabs).has(tab)) return;

  try {
    window.localStorage.setItem(STORAGE_KEY_TAB_CATALOGO, tab);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

function cargarTabCatalogo(tabs) {
  const validos = valoresCatalogoTabValidos(tabs);
  if (typeof window === 'undefined') return 'productos';

  try {
    const tab = window.localStorage.getItem(STORAGE_KEY_TAB_CATALOGO);
    return validos.has(tab) ? tab : 'productos';
  } catch {
    return 'productos';
  }
}

function cargarEstadoInicialDashboardPedidos() {
  const modo = cargarModoPedidos();

  if (modo === 'mesas') {
    return {
      modo: 'mesas',
      form: crearFormularioPedidoDefault('whatsapp'),
      pagoRecibido: '',
      nextLineaId: 2,
    };
  }

  if (modo === 'mostrador') {
    const restauradoMostrador = cargarCarritoMostradorDisponible();
    if (restauradoMostrador) {
      return { ...restauradoMostrador, modo: 'mostrador' };
    }
    return {
      form: crearFormularioPedidoDefault('mostrador'),
      pagoRecibido: '',
      nextLineaId: 2,
      modo: 'mostrador',
    };
  }

  const restaurado =
    modo === 'whatsapp'
      ? cargarCarritoWhatsappDisponible()
      : cargarCarritoPresencialDisponible();

  if (restaurado) {
    return { ...restaurado, modo };
  }

  return {
    form: crearFormularioPedidoDefault(modo),
    pagoRecibido: '',
    nextLineaId: 2,
    modo,
  };
}

const CLIENTE_PUBLICO = 'Público general';

const FORMAS_PAGO = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'link_pago', label: 'Link de pago' },
];

const FORMA_PAGO_DEFAULT_CAJA = 'efectivo';

function etiquetaFormaPago(valor) {
  return FORMAS_PAGO.find((forma) => forma.value === valor)?.label || null;
}

function normalizarFormaPagoPayload(valor) {
  const forma = String(valor ?? '').trim();
  if (!forma) return null;
  return FORMAS_PAGO.some((item) => item.value === forma) ? forma : null;
}

function calcularVentasPorFormaPago(pedidosLista) {
  const totales = {
    efectivo: 0,
    tarjeta: 0,
    transferencia: 0,
    link_pago: 0,
  };

  (pedidosLista || []).forEach((pedido) => {
    const forma = normalizarFormaPagoPayload(pedido.forma_pago);
    if (!forma) return;
    totales[forma] = redondearMoneda(totales[forma] + (Number(pedido.total) || 0));
  });

  return totales;
}

function calcularVentasMesasFoliosPorFormaPago(foliosLista) {
  const totales = {
    efectivo: 0,
    tarjeta: 0,
    transferencia: 0,
    link_pago: 0,
  };

  (foliosLista || []).forEach((folio) => {
    const forma = normalizarFormaPagoPayload(folio.forma_pago);
    if (!forma) return;
    totales[forma] = redondearMoneda(
      totales[forma] + (Number(folio.total_cobrado) || 0)
    );
  });

  return totales;
}

function combinarVentasPorFormaPago(totalesA, totalesB) {
  return {
    efectivo: redondearMoneda((totalesA?.efectivo || 0) + (totalesB?.efectivo || 0)),
    tarjeta: redondearMoneda((totalesA?.tarjeta || 0) + (totalesB?.tarjeta || 0)),
    transferencia: redondearMoneda(
      (totalesA?.transferencia || 0) + (totalesB?.transferencia || 0)
    ),
    link_pago: redondearMoneda((totalesA?.link_pago || 0) + (totalesB?.link_pago || 0)),
  };
}

function sumarCampoFoliosMesas(foliosLista, campo) {
  return redondearMoneda(
    (foliosLista || []).reduce((suma, folio) => suma + (Number(folio[campo]) || 0), 0)
  );
}

function crearArqueoContadoVacio() {
  return {
    efectivo: '0',
    tarjeta: '0',
    transferencia: '0',
    link_pago: '0',
  };
}

const MENSAJE_ARQUEO_SIN_JORNADA_ABIERTA =
  'Debes abrir una jornada antes de hacer un arqueo de caja.';

const MENSAJE_FONDO_FIJO_SIN_JORNADA_ABIERTA =
  'Debes abrir una jornada antes de registrar un fondo fijo.';

const MENSAJE_FONDO_FIJO_JORNADA_CERRADA =
  'No puedes eliminar este fondo fijo porque la jornada a la que pertenece ya está cerrada.';

const MENSAJE_RETIRO_SIN_JORNADA_ABIERTA =
  'Debes abrir una jornada antes de agregar retiros de efectivo.';

const MENSAJE_REGISTRAR_VENTA_SIN_JORNADA =
  'Debes abrir una jornada antes de registrar ventas en caja.';

const MENSAJE_EDITAR_VENTA_SIN_JORNADA =
  'Debes abrir una jornada antes de editar ventas en caja.';

const MENSAJE_ELIMINAR_VENTA_SIN_JORNADA =
  'Debes abrir una jornada antes de eliminar ventas en caja.';

const MENSAJE_JORNADA_CERRADA_REGISTRAR_VENTAS = 'Abre una jornada para registrar ventas';

const TITULO_MODAL_PEDIDO_BLOQUEADO_ARQUEO = 'Arqueo de caja';
const TITULO_MODAL_VENTA_SIN_JORNADA = 'Ventas en caja';

const MENSAJE_GUARDAR_PEDIDO_SIN_JORNADA =
  'Debes abrir una jornada antes de guardar pedidos para recoger o domicilio.';

const MENSAJE_EDITAR_PEDIDO_SIN_JORNADA =
  'Debes abrir una jornada antes de editar pedidos para recoger o domicilio.';

const MENSAJE_ELIMINAR_PEDIDO_SIN_JORNADA =
  'Debes abrir una jornada antes de eliminar pedidos para recoger o domicilio.';

const MENSAJE_AVANZAR_PEDIDO_SIN_JORNADA =
  'Debes abrir una jornada antes de avanzar el estado de este pedido.';

const MENSAJE_RETROCEDER_PEDIDO_SIN_JORNADA =
  'Debes abrir una jornada antes de retroceder el estado de este pedido.';

const TITULO_MODAL_PEDIDO_WHATSAPP_SIN_JORNADA = 'Pedidos para recoger/domicilio';

const MENSAJE_ELIMINAR_VENTA_BLOQUEADA_ARQUEO =
  'No puedes eliminar esta venta porque existe un arqueo de caja registrado para este día.';

const MENSAJE_EDITAR_VENTA_BLOQUEADA_ARQUEO =
  'No puedes editar esta venta porque existe un arqueo de caja registrado para este día.';

const MENSAJE_ELIMINAR_PEDIDO_BLOQUEADO_ARQUEO =
  'No puedes eliminar este pedido porque existe un arqueo de caja registrado para este día.';

const MENSAJE_EDITAR_PEDIDO_BLOQUEADO_ARQUEO =
  'No puedes editar este pedido porque existe un arqueo de caja registrado para este día.';

const MENSAJE_RETROCEDER_PEDIDO_BLOQUEADO_ARQUEO =
  'No puedes retroceder el estado de este pedido porque existe un arqueo de caja registrado para este día.';

const MENSAJE_AVANZAR_PEDIDO_BLOQUEADO_ARQUEO =
  'No puedes avanzar el estado de este pedido porque existe un arqueo de caja registrado para este día.';

const MENSAJE_REGISTRAR_VENTA_BLOQUEADA_ARQUEO =
  'No se puede registrar la venta porque existe un arqueo de caja registrado para este día.';

const MENSAJE_GUARDAR_PEDIDO_BLOQUEADO_ARQUEO =
  'No se puede guardar el pedido porque existe un arqueo de caja registrado para este día.';

function obtenerCampoSistemaArqueo(formaPago) {
  if (formaPago === 'link_pago') return 'link_sistema';
  return `${formaPago}_sistema`;
}

function obtenerCampoContadoArqueo(formaPago) {
  if (formaPago === 'link_pago') return 'link_contado';
  return `${formaPago}_contado`;
}

function normalizarMontoContadoArqueo(valor) {
  if (valor === '' || valor === null || valor === undefined) return 0;

  const limpio = String(valor).replace(/[^0-9.-]/g, '');
  const monto = Number.parseFloat(limpio);

  return Number.isFinite(monto) && monto >= 0 ? redondearMoneda(monto) : 0;
}

function formatearContadoArqueoInput(valor) {
  return formatearMoneda(normalizarMontoContadoArqueo(valor));
}

function sanitizarEntradaContadoArqueo(value) {
  const sanitized = String(value).replace(/[^0-9.]/g, '');
  const partes = sanitized.split('.');

  if (partes.length <= 2) return sanitized;

  return `${partes[0]}.${partes.slice(1).join('')}`;
}

function usuarioSesionActual(session) {
  return (
    session?.user?.email ||
    session?.user?.user_metadata?.full_name ||
    session?.user?.id ||
    null
  );
}

function formatearDiferenciaArqueo(valor) {
  const diferencia = redondearMoneda(valor);
  const clase =
    diferencia < 0
      ? 'arqueo-modal-diferencia arqueo-modal-diferencia-negativa'
      : diferencia > 0
        ? 'arqueo-modal-diferencia arqueo-modal-diferencia-positiva'
        : 'arqueo-modal-diferencia';
  const prefijo = diferencia > 0 ? '+' : '';
  return { texto: `${prefijo}${formatearMoneda(diferencia)}`, clase };
}

function formatearNombreClientePedido(pedido) {
  const cliente = pedido.cliente?.trim() || CLIENTE_PUBLICO;
  const referencia = pedido.referencia?.trim();

  if (referencia) {
    return `${cliente} — ${referencia}`;
  }

  return cliente;
}

function crearLineaPedido(id, ctx) {
  return {
    id,
    productoId: '',
    cantidad: '1',
    variantes: ctx ? crearVariantesLineaVacias(ctx.categorias) : {},
  };
}

function formatearEtiquetaProducto(producto) {
  return `${producto.nombre} — ${formatearMoneda(producto.precio)}`;
}

function precioVarianteExtra(item) {
  const precio = Number(item?.precio);
  return Number.isFinite(precio) && precio > 0 ? precio : 0;
}

function toggleIdEnLinea(ids, id) {
  const lista = ids || [];
  const idStr = String(id);
  if (lista.some((item) => String(item) === idStr)) {
    return lista.filter((item) => String(item) !== idStr);
  }
  return [...lista, idStr];
}

function VariantesPedido({ linea, producto, variantesCtx, onToggleVariante }) {
  if (!producto) return null;

  const mapa = parsearVariantesActivasProducto(producto, variantesCtx);
  const categorias = categoriasVariantesActivas(variantesCtx.categorias).filter(
    (categoria) => (mapa[String(categoria.id)] || []).length > 0
  );
  if (categorias.length === 0) return null;

  const grupos = categorias
    .map((categoria) => {
      const categoriaId = String(categoria.id);
      const items = filtrarItemsVariantesProducto(producto, categoriaId, variantesCtx);
      if (items.length === 0) return null;

      return { categoriaId, label: categoria.nombre, items };
    })
    .filter(Boolean);

  if (grupos.length === 0) return null;

  return (
    <div className="linea-variantes">
      {grupos.map(({ categoriaId, label, items }) => (
        <div key={categoriaId} className="linea-variantes-grupo">
          <span className="linea-variantes-titulo">{label} (múltiple)</span>
          <div className="linea-variantes-opciones">
            {items.map((item) => (
              <label key={item.id} className="variante-opcion">
                <input
                  type="checkbox"
                  checked={(linea.variantes?.[categoriaId] || []).some(
                    (id) => String(id) === String(item.id)
                  )}
                  onChange={() => onToggleVariante(linea.id, categoriaId, item.id)}
                />
                <span>
                  {item.nombre}
                  {Number(item.precio) > 0
                    ? ` (+${formatearMoneda(item.precio)})`
                    : ''}
                </span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function empiezaConNumero(texto) {
  return /^\d/.test(texto.trim());
}

function ordenarPorNombre(lista) {
  return [...lista].sort((a, b) => {
    const nombreA = a.nombre.trim();
    const nombreB = b.nombre.trim();
    const numA = empiezaConNumero(nombreA);
    const numB = empiezaConNumero(nombreB);

    if (numA !== numB) {
      return numA ? 1 : -1;
    }

    return nombreA.localeCompare(nombreB, 'es', {
      sensitivity: 'base',
      numeric: true,
    });
  });
}

function ordenarProductos(lista) {
  return ordenarPorNombre(lista);
}

function calcularPrecioUnitarioLinea(linea, listaProductos, variantesCtx) {
  return (
    calcularDetalleLineaPedido(linea, listaProductos, variantesCtx)?.precioUnitario ?? 0
  );
}

function construirLineaDesglosePedido(linea, listaProductos, variantesCtx) {
  const producto = buscarProductoPorId(listaProductos, linea.productoId);
  if (!producto) return null;

  const cantidad = parseInt(linea.cantidad, 10) || 1;
  const descripcion = formatearDescripcionLinea(linea, producto, variantesCtx);
  const precioUnitario = calcularPrecioUnitarioLinea(linea, listaProductos, variantesCtx);

  return { cantidad, descripcion, precioUnitario };
}

function extraerCantidadDesdeTexto(texto) {
  const matchPrecio = texto.match(/\sx(\d+)\s*—/);
  if (matchPrecio) return parseInt(matchPrecio[1], 10) || 1;

  const matchFinal = texto.match(/\sx(\d+)$/);
  if (matchFinal) return parseInt(matchFinal[1], 10) || 1;

  const matchResumen = texto.match(/^(.+?)\sx(\d+)(?:\s|$)/);
  if (matchResumen) return parseInt(matchResumen[2], 10) || 1;

  return 1;
}

function limpiarTextoDesgloseFallback(texto) {
  return texto
    .replace(/\sx\d+\s*—\s*\$[\d.]+$/, '')
    .replace(/\sx\d+$/, '')
    .trim();
}

function obtenerDesglosePedidoLegacy(pedido, listaProductos, variantesCtx) {
  const total = redondearMoneda(Number(pedido.total) || 0);

  if (!pedido?.producto?.trim()) {
    return { lineas: [], total };
  }

  const lineas = parsearLineasDesdeResumen(
    pedido.producto,
    listaProductos,
    variantesCtx
  );
  const partesRaw = pedido.producto.split(', ').map((s) => s.trim()).filter(Boolean);

  const filas = lineas
    .map((linea, index) => {
      const formateada = construirLineaDesglosePedido(linea, listaProductos, variantesCtx);
      if (formateada) return formateada;

      const raw = partesRaw[index];
      if (!raw) return null;

      return {
        cantidad: extraerCantidadDesdeTexto(raw),
        descripcion: limpiarTextoDesgloseFallback(raw),
        precioUnitario: null,
      };
    })
    .filter(Boolean);

  if (filas.length === 0) {
    return {
      lineas: [{ cantidad: 1, descripcion: pedido.producto, precioUnitario: null }],
      total,
    };
  }

  return { lineas: filas, total };
}

function DesglosePedido({ pedido, productos, variantesCtx }) {
  if (pedido?.lineas_detalle?.length) {
    return (
      <DesgloseProductosPedido
        pedido={pedido}
        mostrarTotal
        variantesCtx={variantesCtx}
      />
    );
  }

  const desglose = obtenerDesglosePedidoLegacy(pedido, productos, variantesCtx);

  if (desglose.lineas.length === 0) return null;

  return (
    <div className="pedido-desglose">
      {desglose.lineas.map((linea, index) => (
        <div key={index} className="pedido-desglose-linea">
          <span
            className="pedido-desglose-cantidad"
            aria-label={`Cantidad: ${linea.cantidad}`}
            title={`${linea.cantidad} unidad${linea.cantidad === 1 ? '' : 'es'}`}
          >
            {linea.cantidad}
          </span>
          <div className="pedido-desglose-detalle">
            <span className="pedido-desglose-nombre">{linea.descripcion}</span>
            {linea.precioUnitario != null && (
              <span className="pedido-desglose-precio">
                {' '}
                — {formatearMoneda(linea.precioUnitario)}
              </span>
            )}
          </div>
        </div>
      ))}
      <p className="pedido-desglose-total">Total: {formatearMoneda(desglose.total)}</p>
    </div>
  );
}

function resumenProductos(lineas, listaProductos, variantesCtx) {
  return lineas
    .map((linea) => {
      const producto = buscarProductoPorId(listaProductos, linea.productoId);
      if (!producto) return null;
      return formatearLineaResumen(linea, producto, variantesCtx);
    })
    .filter(Boolean)
    .join(', ');
}

function formatearLineaDetalleReporteHistorico(linea) {
  const textoPeso = formatearLineaDetalleGuardada(linea);
  if (textoPeso) {
    return textoPeso;
  }

  const descripcion = (linea.descripcion || linea.nombre || 'Producto').trim();
  const cantidad = Math.max(1, parseInt(linea.cantidad, 10) || 1);
  const precioUnitario = linea.precio_unitario;

  if (
    precioUnitario != null &&
    precioUnitario !== '' &&
    Number.isFinite(Number(precioUnitario))
  ) {
    return `${descripcion} x${cantidad} — ${formatearMoneda(precioUnitario)} c/u`;
  }

  return `${descripcion} x${cantidad}`;
}

function formatearProductosPedidoReporteHistorico(pedido) {
  const lineas = normalizarLineasDetallePedido(pedido);

  if (lineas.length === 0) {
    return pedido.producto || '—';
  }

  return lineas.map(formatearLineaDetalleReporteHistorico).join(', ');
}

function parsearLineaPedidoDesdeTexto(parte, listaProductos, variantesCtx, id = 1) {
  let textoBase = parte;
  let variantes = crearVariantesLineaVacias(variantesCtx.categorias);

  const matchVariantes = parte.match(/^(.+?)\s*\((.+)\)$/);
  if (matchVariantes) {
    textoBase = matchVariantes[1].trim();
    const detalles = matchVariantes[2].split('; ').map((d) => d.trim());
    const variantesParseadas = detalles.map((detalle) =>
      parsearDetalleVariantes(detalle, variantesCtx)
    );
    variantes = combinarVariantesLinea(variantesCtx, ...variantesParseadas);
  }

  const match = textoBase.match(/^(.+?) x(\d+)$/);
  let nombre;
  let cantidad;

  if (match) {
    nombre = match[1];
    cantidad = match[2];
  } else {
    nombre = textoBase;
    cantidad = '1';
  }

  const producto = listaProductos.find((p) => p.nombre === nombre);

  return {
    id,
    productoId: producto ? String(producto.id) : '',
    cantidad,
    variantes,
  };
}

function parsearLineasDesdeResumen(textoProducto, listaProductos, variantesCtx) {
  if (!textoProducto?.trim()) {
    return [crearLineaPedido(1, variantesCtx)];
  }

  const partes = textoProducto.split(', ').map((s) => s.trim()).filter(Boolean);
  let id = 1;

  return partes.map((parte) => parsearLineaPedidoDesdeTexto(
    parte,
    listaProductos,
    variantesCtx,
    id++
  ));
}

function esPedidoWhatsapp(pedido) {
  return !pedido.tipo || pedido.tipo === 'whatsapp';
}

const obtenerFechaHoy = obtenerFechaHoyClave;

function pedidoPerteneceJornadaDashboard(pedido, jornadaId, hoyClave, abiertaEn) {
  return pedidoPerteneceJornada(pedido, { id: jornadaId, abierta_en: abiertaEn }, hoyClave);
}

function formatearHoraRelojDashboard(fecha = ahoraNegocio()) {
  return normalizarMeridianoHoraEs(
    formatearHoraZonaNegocio(fecha, { hour: 'numeric', minute: '2-digit' })
  );
}

function formatearFechaCompleta(fecha = ahoraNegocio()) {
  const diaSemana = fecha.toLocaleDateString('es-MX', {
    weekday: 'long',
    timeZone: ZONA_NEGOCIO,
  });
  const dia = new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    timeZone: ZONA_NEGOCIO,
  }).format(fecha);
  const mes = fecha.toLocaleDateString('es-MX', { month: 'long', timeZone: ZONA_NEGOCIO });
  const anio = new Intl.DateTimeFormat('es-MX', {
    year: 'numeric',
    timeZone: ZONA_NEGOCIO,
  }).format(fecha);
  const diaCapitalizado = diaSemana.charAt(0).toUpperCase() + diaSemana.slice(1);
  const hora = formatearHoraRelojDashboard(fecha);

  return `${diaCapitalizado} ${dia} de ${mes} de ${anio} • ${hora}`;
}

function esMismoDia(fechaA, fechaB) {
  return claveFechaEnZonaNegocio(fechaA) === claveFechaEnZonaNegocio(fechaB);
}

function formatearHoraPedido(createdAt) {
  if (!createdAt) return '';

  const fecha = new Date(createdAt);
  const ahora = ahoraNegocio();
  const ayer = new Date(ahora.getTime() - 86_400_000);
  const hora = normalizarMeridianoHoraEs(formatearHoraZonaNegocio(createdAt));

  if (esMismoDia(fecha, ahora)) return `hoy ${hora}`;
  if (esMismoDia(fecha, ayer)) return `ayer ${hora}`;

  const fechaCorta = fecha.toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'short',
    timeZone: ZONA_NEGOCIO,
  });

  return `${fechaCorta} ${hora}`;
}

function agruparPedidosPorFecha(listaPedidos) {
  return agruparPedidosPorDia(listaPedidos);
}

function totalVentasPedidos(pedidos) {
  return pedidos.reduce((suma, pedido) => suma + Number(pedido.total), 0);
}

function crearIdOptimisticoPedido() {
  return `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function ordenarPedidosDesc(pedidos) {
  return [...pedidos].sort(
    (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
  );
}

function clonarFormPedido(form) {
  return JSON.parse(JSON.stringify(form));
}

const PADDING_HEADER_CERRAR_SESION = '7.75rem';

function estiloContenedorNombreNegocioHeader() {
  return {
    flex: 1,
    minWidth: 0,
    paddingRight: PADDING_HEADER_CERRAR_SESION,
  };
}

function estiloNombreNegocioTituloPrincipal(esMobile) {
  return {
    overflow: 'hidden',
    display: '-webkit-box',
    WebkitLineClamp: esMobile ? 2 : 1,
    WebkitBoxOrient: 'vertical',
    lineHeight: 1.25,
    wordBreak: 'break-word',
  };
}

function esMobileDashboardInicial() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 720px)').matches;
}

const ROLES_VENTAS_TOTALES_DASHBOARD = ['dueno', 'administrador'];

function Dashboard() {
  const { tick } = useRelojNegocio();
  const hoyClaveReloj = useMemo(() => obtenerFechaHoy(), [tick]);
  const location = useLocation();
  const { negocioId, session, rol, usuario, modulosNegocio, numeroMesasNegocio } =
    useAuth();
  const puedeVerVentasTotalesDashboard = ROLES_VENTAS_TOTALES_DASHBOARD.includes(rol);
  const { visibles, alternar } = useMontosOcultos();
  const puedeGestionarJornadaDashboard = puedeGestionarJornada(rol);
  const esMobileDashboard = useEsMobile(720);
  const seccion = location.pathname === '/catalogo' ? 'catalogo' : 'pedidos';
  const estadoInicialCaptura = esMobileDashboardInicial()
    ? cargarEstadoInicialDashboardPedidos()
    : cargarEstadoInicialCapturaPedidoWeb();
  const modoInicialGuardado = cargarModoPedidos();
  const [modo, setModo] = useState(() => {
    if (modoInicialGuardado === 'mesas' || modoInicialGuardado === 'mostrador') {
      return modoInicialGuardado;
    }
    return estadoInicialCaptura.modo ?? 'presencial';
  });
  const [filtroFecha, setFiltroFecha] = useState(obtenerFechaHoy);
  const { productos, setProductos } = useProductosRealtime({
    channelName: 'dashboard-productos',
    negocioId,
  });
  const {
    variantesCtx,
    categoriasVariantes,
    catalogosVariantes,
    productoItemsVariantes,
    setCategoriasVariantes,
    setCatalogosVariantes,
    setProductoItemsVariantes,
    recargarCatalogos,
  } = useVariantesCtx(negocioId, productos);
  const [catalogoTab, setCatalogoTab] = useState('productos');
  const [dialogoEliminarCatalogo, setDialogoEliminarCatalogo] = useState(null);
  const [eliminandoCatalogo, setEliminandoCatalogo] = useState(false);
  const [verProductosDesactivados, setVerProductosDesactivados] = useState(false);
  const [errorProductoActivo, setErrorProductoActivo] = useState(null);
  const cambioProductoActivoEnCursoRef = useRef(false);
  const productosOrdenados = useMemo(
    () => ordenarProductos(productos),
    [productos]
  );
  const cantidadProductosDesactivados = useMemo(
    () => productos.filter((producto) => producto.activo === false).length,
    [productos]
  );
  const productosCatalogoVisibles = useMemo(
    () =>
      verProductosDesactivados
        ? productosOrdenados
        : productosOrdenados.filter(productoEstaActivo),
    [productosOrdenados, verProductosDesactivados]
  );
  const productosCatalogoPorCategoria = useMemo(
    () => agruparProductosCatalogo(productosCatalogoVisibles),
    [productosCatalogoVisibles]
  );
  const { frecuenciaCategorias: frecuenciaCategoriasPedidos, frecuenciaLista } =
    useFrecuenciaCategoriasPedidos(negocioId, productos);
  const catalogoTabs = useMemo(
    () => crearCatalogoTabs(categoriasVariantes),
    [categoriasVariantes]
  );
  const snapshotInicialCajaRef = useRef(cargarCarritoPresencialDisponible() ?? undefined);
  const carrito = useCarritoPedido({
    variantesCtx,
    productos,
    modoCaptura: 'presencial',
    persistir: true,
    snapshotInicial: snapshotInicialCajaRef.current,
  });
  const [resumenVenta, setResumenVenta] = useState(null);
  const [nombreNegocio, setNombreNegocio] = useState('');
  const [jornadaAbierta, setJornadaAbierta] = useState(null);
  const [cargandoJornada, setCargandoJornada] = useState(false);
  const [accionJornadaEnProgreso, setAccionJornadaEnProgreso] = useState(false);
  const [errorJornada, setErrorJornada] = useState(null);

  const filtrarPedidosDashboard = useCallback(
    (pedido) =>
      pedidoCoincideFiltroDashboardOperativo(pedido, {
        jornadaId: jornadaAbierta?.id ?? null,
        jornadaAbiertaEn: jornadaAbierta?.abierta_en ?? null,
        filtroFechaClave: filtroFecha,
        hoyClave: hoyClaveReloj,
      }),
    [jornadaAbierta?.id, jornadaAbierta?.abierta_en, filtroFecha, hoyClaveReloj]
  );

  const aplicarFiltrosQueryPedidosDashboard = useCallback(
    (query) =>
      aplicarFiltrosQueryDashboardOperativo(query, {
        jornadaId: jornadaAbierta?.id ?? null,
        jornadaAbiertaEn: jornadaAbierta?.abierta_en ?? null,
        filtroFechaClave: filtroFecha,
        hoyClave: hoyClaveReloj,
      }),
    [jornadaAbierta?.id, jornadaAbierta?.abierta_en, filtroFecha, hoyClaveReloj]
  );

  const {
    pedidos,
    setPedidos,
    error: errorPedidos,
    cargando: cargandoPedidos,
  } = usePedidosRealtime({
    channelName: 'dashboard-pedidos',
    negocioId,
    filtrar: filtrarPedidosDashboard,
    aplicarFiltrosQuery: aplicarFiltrosQueryPedidosDashboard,
  });

  const [modalConfirmarCerrarJornadaAbierto, setModalConfirmarCerrarJornadaAbierto] =
    useState(false);
  const [modalMesasAbiertasJornadaAbierto, setModalMesasAbiertasJornadaAbierto] =
    useState(false);
  const [mesasAbiertasBloqueoJornada, setMesasAbiertasBloqueoJornada] = useState([]);
  const pedidoFormularioRef = useRef(null);
  const [productoForm, setProductoForm] = useState({
    nombre: '',
    precio: '',
    categoria: '',
    cocina: COCINAS.COCINA1,
    unidadVenta: 'pieza',
    variantesActivas: crearVariantesActivasFormVacias(categoriasVariantes),
    recetaInsumos: [],
    ...crearDisponibilidadFormVacia(),
  });
  const [insumosActivosCatalogo, setInsumosActivosCatalogo] = useState([]);
  const [insumosRecetaReferenciados, setInsumosRecetaReferenciados] = useState([]);
  const [productoRecetaError, setProductoRecetaError] = useState(null);
  const [productoDisponibilidadError, setProductoDisponibilidadError] = useState(null);
  const insumosDisponiblesReceta = useMemo(() => {
    const porId = new Map();

    insumosActivosCatalogo.forEach((insumo) => {
      porId.set(String(insumo.id), insumo);
    });

    insumosRecetaReferenciados.forEach((insumo) => {
      if (insumo?.id) {
        porId.set(String(insumo.id), insumo);
      }
    });

    return [...porId.values()].sort((a, b) =>
      String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
    );
  }, [insumosActivosCatalogo, insumosRecetaReferenciados]);
  const [varianteForm, setVarianteForm] = useState({
    nombre: '',
    precio: '0',
    recetaInsumos: [],
  });
  const [insumosRecetaVarianteReferenciados, setInsumosRecetaVarianteReferenciados] =
    useState([]);
  const [varianteRecetaError, setVarianteRecetaError] = useState(null);
  const [cargandoEdicionVariante, setCargandoEdicionVariante] = useState(false);
  const edicionVarianteEnCursoRef = useRef(null);
  const insumosDisponiblesVarianteReceta = useMemo(() => {
    const porId = new Map();

    insumosActivosCatalogo.forEach((insumo) => {
      porId.set(String(insumo.id), insumo);
    });

    insumosRecetaVarianteReferenciados.forEach((insumo) => {
      if (insumo?.id) {
        porId.set(String(insumo.id), insumo);
      }
    });

    return [...porId.values()].sort((a, b) =>
      String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
    );
  }, [insumosActivosCatalogo, insumosRecetaVarianteReferenciados]);
  const [categoriaVarianteForm, setCategoriaVarianteForm] = useState({ nombre: '', orden: '0' });
  const [editandoCategoriaVarianteId, setEditandoCategoriaVarianteId] = useState(null);
  const [guardandoCategoriaVariante, setGuardandoCategoriaVariante] = useState(false);
  const [editandoVariante, setEditandoVariante] = useState(null);
  const [editandoProductoId, setEditandoProductoId] = useState(null);
  const asignacionVariantesProducto = useMemo(() => {
    const mapa = editandoProductoId
      ? productoItemsVariantes[String(editandoProductoId)] || {}
      : {};
    const idsCategorias = Object.entries(mapa)
      .filter(([, ids]) => Array.isArray(ids) && ids.length > 0)
      .map(([categoriaId]) => categoriaId);

    return {
      mapa,
      categorias: categoriasOfrecidasEnProducto(categoriasVariantes, idsCategorias),
    };
  }, [editandoProductoId, productoItemsVariantes, categoriasVariantes]);
  const [cargandoEdicionProducto, setCargandoEdicionProducto] = useState(false);
  const edicionProductoEnCursoRef = useRef(null);
  const eliminacionCatalogoEnCursoRef = useRef(false);
  const [editandoPedidoId, setEditandoPedidoId] = useState(null);
  const [guardandoProducto, setGuardandoProducto] = useState(false);
  const [guardandoVariante, setGuardandoVariante] = useState(false);
  const [guardandoEdicionPedido, setGuardandoEdicionPedido] = useState(false);
  const [errorGuardarPedido, setErrorGuardarPedido] = useState(null);
  const [fechaActual, setFechaActual] = useState(() => Date.now());
  const [modalRetiroAbierto, setModalRetiroAbierto] = useState(false);
  const [modalRetiroBloqueadoAbierto, setModalRetiroBloqueadoAbierto] = useState(false);
  const [mensajeRetiroBloqueado, setMensajeRetiroBloqueado] = useState(null);
  const [modalArqueoBloqueadoAbierto, setModalArqueoBloqueadoAbierto] = useState(false);
  const [mensajeArqueoBloqueado, setMensajeArqueoBloqueado] = useState(null);
  const [modalPedidoBloqueadoArqueoAbierto, setModalPedidoBloqueadoArqueoAbierto] =
    useState(false);
  const [mensajePedidoBloqueadoArqueo, setMensajePedidoBloqueadoArqueo] = useState(null);
  const [tituloPedidoBloqueadoArqueo, setTituloPedidoBloqueadoArqueo] = useState(
    TITULO_MODAL_PEDIDO_BLOQUEADO_ARQUEO
  );
  const [retiroForm, setRetiroForm] = useState({ monto: '', motivo: '' });
  const [guardandoRetiro, setGuardandoRetiro] = useState(false);
  const [errorRetiro, setErrorRetiro] = useState(null);
  const [modalAutorizacionPinRetiroAbierto, setModalAutorizacionPinRetiroAbierto] =
    useState(false);
  const [modalArqueoAbierto, setModalArqueoAbierto] = useState(false);
  const [arqueoContado, setArqueoContado] = useState(crearArqueoContadoVacio);
  const [arqueoContadoCampoEnfocado, setArqueoContadoCampoEnfocado] = useState(null);
  const [retirosDetalleJornada, setRetirosDetalleJornada] = useState([]);
  const [fondoFijoDelDia, setFondoFijoDelDia] = useState(0);
  const [fondoFijoHoyId, setFondoFijoHoyId] = useState(null);
  const [fondoFijoJornadaId, setFondoFijoJornadaId] = useState(null);
  const [modalFondoFijoAbierto, setModalFondoFijoAbierto] = useState(false);
  const [fondoFijoForm, setFondoFijoForm] = useState({ monto: '' });
  const [cargandoFondoFijoDatos, setCargandoFondoFijoDatos] = useState(false);
  const [guardandoFondoFijo, setGuardandoFondoFijo] = useState(false);
  const [errorFondoFijo, setErrorFondoFijo] = useState(null);
  const [confirmarEliminarFondoFijo, setConfirmarEliminarFondoFijo] = useState(false);
  const [modalAutorizacionPinFondoFijoAbierto, setModalAutorizacionPinFondoFijoAbierto] =
    useState(false);
  const [accionPendienteAutorizacionFondoFijo, setAccionPendienteAutorizacionFondoFijo] =
    useState(null);
  const [cargandoArqueoDatos, setCargandoArqueoDatos] = useState(false);
  const [guardandoArqueo, setGuardandoArqueo] = useState(false);
  const [errorArqueo, setErrorArqueo] = useState(null);
  const [modalAutorizacionPinArqueoAbierto, setModalAutorizacionPinArqueoAbierto] =
    useState(false);
  const [modalAutorizacionPinPedidoAbierto, setModalAutorizacionPinPedidoAbierto] =
    useState(false);
  const [pedidoPendienteAutorizacion, setPedidoPendienteAutorizacion] = useState(null);
  const [accionPendienteAutorizacionPedido, setAccionPendienteAutorizacionPedido] =
    useState(null);
  const [foliosMesasCerradosHoy, setFoliosMesasCerradosHoy] = useState([]);

  const sincronizarProductoCategoriasVariantes = async (productoId, formActivas) => {
    const ctx = {
      categorias: categoriasVariantes,
      catalogos: catalogosVariantes,
      productoItems: productoItemsVariantes,
    };
    const itemIds = itemIdsDesdeFormActivas(formActivas, ctx);

    await supabase
      .from('producto_categorias_variantes')
      .delete()
      .eq('producto_id', productoId);

    if (itemIds.length > 0) {
      const { error } = await supabase.from('producto_categorias_variantes').insert(
        itemIds.map((itemVarianteId) => ({
          producto_id: productoId,
          item_variante_id: itemVarianteId,
        }))
      );

      if (error) {
        throw new Error(error.message);
      }
    }

    const mapa = itemIds.reduce((acc, itemId) => {
      for (const [categoriaId, items] of Object.entries(catalogosVariantes)) {
        if ((items || []).some((item) => String(item.id) === String(itemId))) {
          if (!acc[categoriaId]) acc[categoriaId] = [];
          acc[categoriaId].push(String(itemId));
          break;
        }
      }
      return acc;
    }, {});

    setProductoItemsVariantes((prev) => ({
      ...prev,
      [String(productoId)]: mapa,
    }));
  };

  const sincronizarPedidosPendientes = useCallback(async () => {
    if (!negocioId) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const pendientes = obtenerPedidosPendientesSync(negocioId);

    for (const item of pendientes) {
      const { data, error } = await supabase
        .from('pedidos')
        .insert(item.payload)
        .select()
        .single();

      if (error || !data) continue;

      eliminarPedidoPendienteSync(item.localId);
      setPedidos((prev) => {
        const sinOptimistico = prev.filter((pedido) => pedido.id !== item.localId);
        const existe = sinOptimistico.some((pedido) => pedido.id === data.id);

        if (existe) {
          return ordenarPedidosDesc(sinOptimistico);
        }

        return ordenarPedidosDesc([...sinOptimistico, data]);
      });
    }
  }, [negocioId, setPedidos]);

  const resetFormulariosCatalogo = () => {
    edicionProductoEnCursoRef.current = null;
    setCargandoEdicionProducto(false);
    setEditandoProductoId(null);
    setEditandoVariante(null);
    setEditandoCategoriaVarianteId(null);
    setProductoForm({
      nombre: '',
      precio: '',
      categoria: '',
      cocina: COCINAS.COCINA1,
      variantesActivas: crearVariantesActivasFormVacias(categoriasVariantes),
      recetaInsumos: [],
    });
    setProductoRecetaError(null);
    setInsumosRecetaReferenciados([]);
    edicionVarianteEnCursoRef.current = null;
    setCargandoEdicionVariante(false);
    setVarianteRecetaError(null);
    setInsumosRecetaVarianteReferenciados([]);
    setVarianteForm({ nombre: '', precio: '0', recetaInsumos: [] });
    setCategoriaVarianteForm({ nombre: '', orden: '0' });
  };

  useEffect(() => {
    let activo = true;

    if (!negocioId) {
      setNombreNegocio('');
      return undefined;
    }

    const cargarNombreNegocio = async () => {
      const { data, error } = await supabase
        .from('negocios')
        .select('nombre')
        .eq('id', negocioId)
        .maybeSingle();

      if (!activo) return;

      setNombreNegocio(!error && data?.nombre?.trim() ? data.nombre.trim() : '');
    };

    cargarNombreNegocio();

    return () => {
      activo = false;
    };
  }, [negocioId]);

  const cargarRetirosJornadaAbierta = async (jornadaId) => {
    const { retirosDetalle, total, error } = await cargarRetirosDetalleJornada(
      supabase,
      negocioId,
      jornadaId
    );

    if (error) {
      throw new Error(error.message);
    }

    return { retirosDetalle, total };
  };

  const cargarFondoFijoJornadaAbierta = async (jornadaId) => {
    const resultado = await cargarFondoFijoJornada(supabase, negocioId, jornadaId);

    if (resultado.error) {
      throw new Error(resultado.error.message);
    }

    return resultado;
  };

  const sincronizarTotalesJornadaAbierta = useCallback(async (jornadaId) => {
    if (!jornadaId) {
      setRetirosDetalleJornada([]);
      setFondoFijoDelDia(0);
      setFondoFijoHoyId(null);
      setFondoFijoJornadaId(null);
      return;
    }

    const [retirosResult, fondoResult] = await Promise.allSettled([
      cargarRetirosJornadaAbierta(jornadaId),
      cargarFondoFijoJornadaAbierta(jornadaId),
    ]);

    if (retirosResult.status === 'fulfilled') {
      setRetirosDetalleJornada(retirosResult.value.retirosDetalle);
    } else {
      setRetirosDetalleJornada([]);
    }

    if (fondoResult.status === 'fulfilled') {
      setFondoFijoDelDia(fondoResult.value.monto);
      setFondoFijoHoyId(fondoResult.value.id);
      setFondoFijoJornadaId(fondoResult.value.jornada_id);
    } else {
      setFondoFijoDelDia(0);
      setFondoFijoHoyId(null);
      setFondoFijoJornadaId(null);
    }
  }, [negocioId]);

  const recargarJornadaAbierta = useCallback(
    async (opciones = {}) => {
      const { mostrarCarga = true, sincronizarTotales = true } = opciones;

      if (!negocioId) {
        if (mostrarCarga) {
          setCargandoJornada(true);
        }
        return;
      }

      if (mostrarCarga) {
        setCargandoJornada(true);
      }
      setErrorJornada(null);

      const { data, error } = await cargarJornadaAbierta(supabase, negocioId);

      if (error) {
        setErrorJornada(error.message || 'No se pudo cargar el estado de la jornada.');
        setJornadaAbierta(null);
        if (sincronizarTotales) {
          await sincronizarTotalesJornadaAbierta(null);
        }
      } else {
        setJornadaAbierta(data);
        if (sincronizarTotales) {
          await sincronizarTotalesJornadaAbierta(data?.id ?? null);
        }
      }

      if (mostrarCarga) {
        setCargandoJornada(false);
      }
    },
    [negocioId, sincronizarTotalesJornadaAbierta]
  );

  useEffect(() => {
    void recargarJornadaAbierta();
  }, [recargarJornadaAbierta]);

  const handleAbrirJornada = async () => {
    if (!negocioId || !usuario?.id || accionJornadaEnProgreso) return;

    setAccionJornadaEnProgreso(true);
    setErrorJornada(null);

    const { data, error } = await abrirJornada(supabase, negocioId, usuario.id);

    if (error) {
      if (esErrorJornadaDuplicada(error)) {
        setErrorJornada(MENSAJE_JORNADA_YA_ABIERTA);
        await recargarJornadaAbierta();
      } else {
        setErrorJornada(error.message || 'No se pudo abrir la jornada.');
      }
    } else {
      setJornadaAbierta(data);
      await sincronizarTotalesJornadaAbierta(data.id);
    }

    setAccionJornadaEnProgreso(false);
  };

  const solicitarCerrarJornada = () => {
    if (!jornadaAbierta || accionJornadaEnProgreso) return;
    setErrorJornada(null);
    setModalConfirmarCerrarJornadaAbierto(true);
  };

  const cerrarModalConfirmarCerrarJornada = () => {
    if (accionJornadaEnProgreso) return;
    setModalConfirmarCerrarJornadaAbierto(false);
  };

  const cerrarModalMesasAbiertasJornada = () => {
    setModalMesasAbiertasJornadaAbierto(false);
    setMesasAbiertasBloqueoJornada([]);
  };

  const confirmarCerrarJornada = async () => {
    if (!negocioId || !usuario?.id || !jornadaAbierta?.id || accionJornadaEnProgreso) return;

    setAccionJornadaEnProgreso(true);
    setErrorJornada(null);

    const { data: mesasAbiertas, error: errorMesas } = await cargarMesasAbiertasJornada(
      supabase,
      negocioId
    );

    if (errorMesas) {
      setErrorJornada(errorMesas.message || 'No se pudieron verificar las mesas abiertas.');
      setAccionJornadaEnProgreso(false);
      return;
    }

    if (mesasAbiertas.length > 0) {
      setModalConfirmarCerrarJornadaAbierto(false);
      setMesasAbiertasBloqueoJornada(mesasAbiertas);
      setModalMesasAbiertasJornadaAbierto(true);
      setAccionJornadaEnProgreso(false);
      return;
    }

    const { data, error } = await cerrarJornada(
      supabase,
      negocioId,
      jornadaAbierta.id,
      usuario.id
    );

    if (error) {
      setErrorJornada(error.message || 'No se pudo cerrar la jornada.');
      setAccionJornadaEnProgreso(false);
      return;
    }

    if (!data) {
      setErrorJornada('La jornada ya no está abierta.');
      await recargarJornadaAbierta();
      setModalConfirmarCerrarJornadaAbierto(false);
      setAccionJornadaEnProgreso(false);
      return;
    }

    setJornadaAbierta(null);
    await sincronizarTotalesJornadaAbierta(null);
    setModalConfirmarCerrarJornadaAbierto(false);
    setAccionJornadaEnProgreso(false);
  };

  useEffect(() => {
    if (seccion === 'pedidos' || seccion === 'catalogo') {
      void recargarCatalogos();
    }
  }, [seccion, negocioId, recargarCatalogos]);

  useEffect(() => {
    if (!negocioId || modulosNegocio.habilitar_inventario !== true) {
      setInsumosActivosCatalogo([]);
      return;
    }

    let activo = true;

    const cargarInsumosActivos = async () => {
      const { data, error } = await queryConNegocio(
        supabase
          .from('insumos')
          .select('id, nombre, unidad_medida')
          .eq('activo', true)
          .order('nombre'),
        negocioId
      );

      if (!activo) return;

      if (error) {
        console.error('[producto_receta] error al cargar insumos activos', error);
        setInsumosActivosCatalogo([]);
        return;
      }

      setInsumosActivosCatalogo(data || []);
    };

    void cargarInsumosActivos();

    return () => {
      activo = false;
    };
  }, [negocioId, modulosNegocio.habilitar_inventario]);

  useEffect(() => {
    if (seccion !== 'catalogo') {
      resetFormulariosCatalogo();
    }
  }, [seccion]);

  useEffect(() => {
    if (seccion === 'catalogo') {
      setCatalogoTab(cargarTabCatalogo(catalogoTabs));
    }
  }, [seccion, catalogoTabs]);

  useEffect(() => {
    if (seccion === 'catalogo') {
      persistirTabCatalogo(catalogoTab, catalogoTabs);
    }
  }, [seccion, catalogoTab, catalogoTabs]);

  useEffect(() => {
    if (seccion !== 'catalogo') return;
    if (!valoresCatalogoTabValidos(catalogoTabs).has(catalogoTab)) {
      setCatalogoTab('productos');
    }
  }, [seccion, catalogoTab, catalogoTabs]);

  useEffect(() => {
    if (!categoriasVariantes.length) return;

    setProductoForm((prev) => {
      const idsAsignadas = Object.entries(prev.variantesActivas || {})
        .filter(([, val]) => Boolean(val?.categoria) || (val?.items || []).length > 0)
        .map(([key]) => key);
      const categorias = categoriasOfrecidasEnProducto(categoriasVariantes, idsAsignadas);
      const merged = {};

      categorias.forEach((categoria) => {
        merged[String(categoria.id)] = { categoria: false, items: [] };
      });

      Object.entries(prev.variantesActivas || {}).forEach(([key, val]) => {
        if (merged[key]) merged[key] = val;
      });

      return { ...prev, variantesActivas: merged };
    });
  }, [categoriasVariantes]);

  useEffect(() => {
    if (seccion === 'pedidos') {
      persistirModoPedidos(modo);
    }
  }, [seccion, modo]);

  useEffect(() => {
    if (!negocioId) return;

    const pendientes = obtenerPedidosPendientesSync(negocioId);
    if (pendientes.length === 0) return;

    setPedidos((prev) => {
      let next = [...prev];

      pendientes.forEach((item) => {
        if (!next.some((pedido) => pedido.id === item.localId)) {
          next = [...next, item.pedidoOptimista];
        }
      });

      return ordenarPedidosDesc(next);
    });

    void sincronizarPedidosPendientes();
  }, [negocioId, setPedidos, sincronizarPedidosPendientes]);

  useEffect(() => {
    if (!negocioId) return undefined;

    const handleOnline = () => {
      void sincronizarPedidosPendientes();
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [negocioId, sincronizarPedidosPendientes]);

  useEffect(() => {
    if (!resumenVenta || modo !== 'presencial') return;

    const timer = setTimeout(() => {
      setResumenVenta(null);
      resetFormPedido('presencial');
    }, 2000);

    return () => clearTimeout(timer);
  }, [resumenVenta, modo]);

  useEffect(() => {
    const actualizarReloj = () => {
      setFechaActual(Date.now());
    };

    actualizarReloj();

    const intervalId = setInterval(actualizarReloj, 60000);

    return () => {
      clearInterval(intervalId);
    };
  }, []);

  const handleFormChange = (e) => {
    setErrorGuardarPedido(null);
    const { name, value } = e.target;
    carrito.setCampoCaptura(name, value);
  };

  const resetFormPedido = (modoActual = modo, { limpiarStorage = true } = {}) => {
    if (modoActual === 'presencial') {
      carrito.resetCarrito({ limpiarStorage });
    }
  };

  const limpiarPedidoCaptura = () => {
    setErrorGuardarPedido(null);
    if (editandoPedidoId) {
      cancelarEdicionPedido();
      return;
    }
    resetFormPedido(modo);
  };

  const cambiarModo = (nuevoModo) => {
    if (modo === 'presencial') {
      persistirCarritoPedido({
        modo: 'presencial',
        form: carrito.form,
        pagoRecibido: carrito.pagoRecibido,
        nextLineaId: carrito.snapshot.nextLineaId,
      });
    }
    persistirModoCaptura(
      nuevoModo === 'mesas' ? 'presencial' : nuevoModo
    );
    persistirModoPedidos(nuevoModo);
    setModo(nuevoModo);
    setErrorGuardarPedido(null);
    setFiltroFecha(obtenerFechaHoy());
    setResumenVenta(null);
    if (editandoPedidoId) {
      cancelarEdicionPedido();
    }

    if (nuevoModo === 'mesas' || nuevoModo === 'mostrador' || nuevoModo === 'whatsapp') {
      return;
    }

    const restaurado = cargarCarritoPresencialDisponible();
    if (restaurado) {
      carrito.aplicarSnapshot(restaurado);
      return;
    }

    resetFormPedido('presencial', { limpiarStorage: false });
  };

  const enModoEdicion = Boolean(editandoPedidoId);
  const formCaptura = carrito.form;
  const pagoValido = carrito.pagoValido;
  const cambio = carrito.cambio;
  const pagoInsuficiente = carrito.pagoInsuficiente;

  const handleProductoFormChange = (e) => {
    const { name, value } = e.target;
    setProductoForm((prev) => ({ ...prev, [name]: value }));
  };

  const toggleCategoriaVarianteProducto = (key) => {
    setProductoForm((prev) => {
      const actual = prev.variantesActivas[key] || { categoria: false, items: [] };
      const categoria = !actual.categoria;
      return {
        ...prev,
        variantesActivas: {
          ...prev.variantesActivas,
          [key]: { categoria, items: categoria ? actual.items : [] },
        },
      };
    });
  };

  const toggleItemVarianteProducto = (key, itemId) => {
    setProductoForm((prev) => {
      const actual = prev.variantesActivas[key] || { categoria: false, items: [] };
      const items = toggleIdEnLinea(actual.items, itemId);
      return {
        ...prev,
        variantesActivas: {
          ...prev.variantesActivas,
          [key]: {
            categoria: items.length > 0 || actual.categoria,
            items,
          },
        },
      };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorGuardarPedido(null);

    if (editandoPedidoId) {
      void guardarEdicionPedidoCarrito();
      return;
    }

    const detallePedido = carrito.obtenerDetallePedido();

    if (detallePedido.lineas.length === 0 || detallePedido.total <= 0) {
      return;
    }

    void ejecutarGuardadoPedido(detallePedido);
  };

  const resetProductoForm = () => {
    edicionProductoEnCursoRef.current = null;
    setCargandoEdicionProducto(false);
    setEditandoProductoId(null);
    setProductoRecetaError(null);
    setProductoDisponibilidadError(null);
    setInsumosRecetaReferenciados([]);
    setProductoForm({
      nombre: '',
      precio: '',
      categoria: '',
      cocina: COCINAS.COCINA1,
      unidadVenta: 'pieza',
      variantesActivas: crearVariantesActivasFormVacias(categoriasVariantes),
      recetaInsumos: [],
      ...crearDisponibilidadFormVacia(),
    });
  };

  const agregarRecetaInsumoFila = () => {
    setProductoRecetaError(null);
    setProductoForm((prev) => ({
      ...prev,
      recetaInsumos: [...(prev.recetaInsumos || []), recetaInsumoVacio()],
    }));
  };

  const quitarRecetaInsumoFila = (indice) => {
    setProductoRecetaError(null);
    setProductoForm((prev) => ({
      ...prev,
      recetaInsumos: (prev.recetaInsumos || []).filter((_, i) => i !== indice),
    }));
  };

  const actualizarRecetaInsumoFila = (indice, campo, valor) => {
    setProductoRecetaError(null);
    setProductoForm((prev) => ({
      ...prev,
      recetaInsumos: (prev.recetaInsumos || []).map((fila, i) =>
        i === indice ? { ...fila, [campo]: valor } : fila
      ),
    }));
  };

  const resetVarianteForm = () => {
    edicionVarianteEnCursoRef.current = null;
    setCargandoEdicionVariante(false);
    setEditandoVariante(null);
    setVarianteRecetaError(null);
    setInsumosRecetaVarianteReferenciados([]);
    setVarianteForm({ nombre: '', precio: '0', recetaInsumos: [] });
  };

  const agregarVarianteRecetaInsumoFila = () => {
    setVarianteRecetaError(null);
    setVarianteForm((prev) => ({
      ...prev,
      recetaInsumos: [...(prev.recetaInsumos || []), recetaInsumoVarianteVacio()],
    }));
  };

  const quitarVarianteRecetaInsumoFila = (indice) => {
    setVarianteRecetaError(null);
    setVarianteForm((prev) => ({
      ...prev,
      recetaInsumos: (prev.recetaInsumos || []).filter((_, i) => i !== indice),
    }));
  };

  const actualizarVarianteRecetaInsumoFila = (indice, campo, valor) => {
    setVarianteRecetaError(null);
    setVarianteForm((prev) => ({
      ...prev,
      recetaInsumos: (prev.recetaInsumos || []).map((fila, i) =>
        i === indice ? { ...fila, [campo]: valor } : fila
      ),
    }));
  };

  const iniciarEdicionProducto = async (producto) => {
    const productoId = producto.id;
    const requiereCargaReceta = modulosNegocio.habilitar_inventario === true;

    edicionProductoEnCursoRef.current = productoId;
    if (requiereCargaReceta) {
      setCargandoEdicionProducto(true);
    }

    setEditandoProductoId(productoId);
    setProductoRecetaError(null);

    try {
      let recetaInsumos = [];
      let insumosReferenciados = [];

      if (requiereCargaReceta) {
        const recetaCargada = await cargarRecetaProductoForm(supabase, productoId, negocioId);

        if (edicionProductoEnCursoRef.current !== productoId) {
          return;
        }

        recetaInsumos = recetaCargada.filas;
        insumosReferenciados = recetaCargada.insumosReferenciados;
      }

      if (edicionProductoEnCursoRef.current !== productoId) {
        return;
      }

      setInsumosRecetaReferenciados(insumosReferenciados);
      setProductoForm({
        nombre: producto.nombre,
        precio: String(producto.precio),
        categoria: producto.categoria || '',
        cocina: normalizarCocinaProducto(producto.cocina),
        unidadVenta: normalizarUnidadVenta(producto.unidad_venta),
        variantesActivas: variantesActivasFormDesdeProducto(producto, variantesCtx),
        recetaInsumos,
        ...disponibilidadFormDesdeProducto(producto),
      });
    } finally {
      if (requiereCargaReceta && edicionProductoEnCursoRef.current === productoId) {
        setCargandoEdicionProducto(false);
      }
    }
  };

  const iniciarEdicionVariante = async (categoriaId, item) => {
    const itemId = item.id;
    const categoriaIdStr = String(categoriaId);
    const requiereCargaReceta = modulosNegocio.habilitar_inventario === true;

    edicionVarianteEnCursoRef.current = itemId;
    if (requiereCargaReceta) {
      setCargandoEdicionVariante(true);
    }

    setEditandoVariante({ categoria: categoriaIdStr, id: itemId });
    setVarianteRecetaError(null);

    try {
      let recetaInsumos = [];
      let insumosReferenciados = [];

      if (requiereCargaReceta) {
        const recetaCargada = await cargarRecetaVarianteForm(supabase, itemId, negocioId);

        if (edicionVarianteEnCursoRef.current !== itemId) {
          return;
        }

        recetaInsumos = recetaCargada.filas;
        insumosReferenciados = recetaCargada.insumosReferenciados;
      }

      if (edicionVarianteEnCursoRef.current !== itemId) {
        return;
      }

      setInsumosRecetaVarianteReferenciados(insumosReferenciados);
      setVarianteForm({
        nombre: item.nombre,
        precio: String(item.precio),
        recetaInsumos,
      });
    } finally {
      if (requiereCargaReceta && edicionVarianteEnCursoRef.current === itemId) {
        setCargandoEdicionVariante(false);
      }
    }
  };

  const handleVarianteFormChange = (e) => {
    const { name, value } = e.target;
    setVarianteForm((prev) => ({ ...prev, [name]: value }));
  };

  const quitarVarianteDeLineas = (categoria, id, lineas) =>
    lineas.map((linea) => ({
      ...linea,
      variantes: {
        ...linea.variantes,
        [categoria]: (linea.variantes?.[categoria] || []).filter(
          (varianteId) => String(varianteId) !== String(id)
        ),
      },
    }));

  const resetCategoriaVarianteForm = () => {
    setEditandoCategoriaVarianteId(null);
    setCategoriaVarianteForm({ nombre: '', orden: '0' });
  };

  const iniciarEdicionCategoriaVariante = (categoria) => {
    setEditandoCategoriaVarianteId(categoria.id);
    setCategoriaVarianteForm({
      nombre: categoria.nombre,
      orden: String(categoria.orden ?? 0),
    });
  };

  const handleCategoriaVarianteFormChange = (e) => {
    const { name, value } = e.target;
    setCategoriaVarianteForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleCategoriaVarianteSubmit = async (e) => {
    e.preventDefault();
    setGuardandoCategoriaVariante(true);

    const payload = {
      nombre: categoriaVarianteForm.nombre.trim(),
      orden: parseInt(categoriaVarianteForm.orden, 10) || 0,
    };

    if (editandoCategoriaVarianteId) {
      const { data, error } = await queryConNegocio(
        supabase.from('categorias_variantes').update(payload).eq('id', editandoCategoriaVarianteId),
        negocioId
      )
        .select()
        .single();

      setGuardandoCategoriaVariante(false);

      if (!error && data) {
        setCategoriasVariantes((prev) =>
          [...prev.map((c) => (String(c.id) === String(data.id) ? data : c))].sort(
            (a, b) =>
              (a.orden ?? 0) - (b.orden ?? 0) ||
              String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
          )
        );
        resetCategoriaVarianteForm();
      }
      return;
    }

    const { data, error } = await supabase
      .from('categorias_variantes')
      .insert(payloadConNegocio({ ...payload, activo: true }, negocioId))
      .select()
      .single();

    setGuardandoCategoriaVariante(false);

    if (!error && data) {
      setCategoriasVariantes((prev) =>
        [...prev, data].sort(
          (a, b) =>
            (a.orden ?? 0) - (b.orden ?? 0) ||
            String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
        )
      );
      setCatalogosVariantes((prev) => ({
        ...prev,
        [String(data.id)]: prev[String(data.id)] || [],
      }));
      resetCategoriaVarianteForm();
    }
  };

  const toggleCategoriaVarianteActiva = async (categoria) => {
    const nuevoActivo = categoria.activo === false;
    const { data, error } = await queryConNegocio(
      supabase
        .from('categorias_variantes')
        .update({ activo: nuevoActivo })
        .eq('id', categoria.id),
      negocioId
    )
      .select()
      .single();

    if (!error && data) {
      setCategoriasVariantes((prev) =>
        prev.map((c) => (String(c.id) === String(data.id) ? data : c))
      );

      if (catalogoTab === String(categoria.id) && !nuevoActivo) {
        setCatalogoTab(TAB_CATEGORIAS_VARIANTES);
      }
    }
  };

  const toggleProductoActivo = async (producto) => {
    if (!producto || cambioProductoActivoEnCursoRef.current) return false;

    cambioProductoActivoEnCursoRef.current = true;
    setErrorProductoActivo(null);
    const nuevoActivo = producto.activo === false;

    try {
      const { data, error } = await queryConNegocio(
        supabase.from('productos').update({ activo: nuevoActivo }).eq('id', producto.id),
        negocioId
      ).select();

      const mensaje = mensajeFalloCambioActivo(error, data, producto.nombre);

      if (mensaje) {
        setErrorProductoActivo(mensaje);
        return false;
      }

      const actualizado = data[0];
      setProductos((prev) =>
        prev.map((item) => (String(item.id) === String(actualizado.id) ? actualizado : item))
      );
      return true;
    } finally {
      cambioProductoActivoEnCursoRef.current = false;
    }
  };

  const handleProductoSubmit = async (e) => {
    e.preventDefault();
    setProductoRecetaError(null);
    setProductoDisponibilidadError(null);
    setGuardandoProducto(true);

    let recetaFilasValidas = [];

    if (modulosNegocio.habilitar_inventario === true) {
      const validacionReceta = validarRecetaInsumos(productoForm.recetaInsumos);
      if (!validacionReceta.valido) {
        setProductoRecetaError(validacionReceta.mensaje);
        setGuardandoProducto(false);
        return;
      }
      recetaFilasValidas = validacionReceta.filas;
    }

    const disponibilidadPayload = payloadDisponibilidadDesdeForm(productoForm);
    if (!disponibilidadPayload.ok) {
      setProductoDisponibilidadError(disponibilidadPayload.mensaje);
      setGuardandoProducto(false);
      return;
    }

    const payload = {
      nombre: productoForm.nombre.trim(),
      precio: parseFloat(productoForm.precio),
      categoria: productoForm.categoria.trim() || null,
      cocina: normalizarCocinaProducto(productoForm.cocina),
      unidad_venta: normalizarUnidadVenta(productoForm.unidadVenta),
      variantes_configuradas: true,
      ...disponibilidadPayload.payload,
    };

    try {
      if (editandoProductoId) {
        const { data, error } = await queryConNegocio(
          supabase.from('productos').update(payload).eq('id', editandoProductoId),
          negocioId
        )
          .select()
          .single();

        if (error || !data) return;

        await sincronizarProductoCategoriasVariantes(
          data.id,
          productoForm.variantesActivas
        );

        if (modulosNegocio.habilitar_inventario === true) {
          await sincronizarProductoRecetas(
            supabase,
            data.id,
            recetaFilasValidas,
            negocioId,
            insumosDisponiblesReceta
          );
        }

        setProductos((prev) =>
          prev
            .map((p) => (String(p.id) === String(data.id) ? data : p))
            .sort((a, b) => a.id - b.id)
        );
        resetProductoForm();
        return;
      }

      const { data, error } = await supabase
        .from('productos')
        .insert(payloadConNegocio({ ...payload, activo: true }, negocioId))
        .select()
        .single();

      if (error || !data) return;

      await sincronizarProductoCategoriasVariantes(
        data.id,
        productoForm.variantesActivas
      );

      if (modulosNegocio.habilitar_inventario === true) {
        await sincronizarProductoRecetas(
          supabase,
          data.id,
          recetaFilasValidas,
          negocioId,
          insumosDisponiblesReceta
        );
      }

      setProductos((prev) => {
        const idStr = String(data.id);
        const yaExiste = prev.some((producto) => String(producto.id) === idStr);
        const next = yaExiste
          ? prev.map((producto) =>
              String(producto.id) === idStr ? data : producto
            )
          : [...prev, data];

        return next.sort((a, b) => a.id - b.id);
      });
      resetProductoForm();
    } catch (errorReceta) {
      console.error('[producto_receta] error al sincronizar receta', errorReceta);
      setProductoRecetaError(
        errorReceta?.message || 'No se pudo guardar la receta del producto.'
      );
    } finally {
      setGuardandoProducto(false);
    }
  };

  const handleVarianteSubmit = async (e, categoriaId) => {
    e.preventDefault();
    setVarianteRecetaError(null);
    const categoriaIdStr = String(categoriaId);

    let recetaFilasValidas = [];

    if (modulosNegocio.habilitar_inventario === true) {
      const validacionReceta = validarRecetaInsumosVariante(varianteForm.recetaInsumos);
      if (!validacionReceta.valido) {
        setVarianteRecetaError(validacionReceta.mensaje);
        return;
      }
      recetaFilasValidas = validacionReceta.filas;
    }

    setGuardandoVariante(true);

    const payload = {
      nombre: varianteForm.nombre.trim(),
      precio: parseFloat(varianteForm.precio) || 0,
    };

    const editandoId =
      editandoVariante?.categoria === categoriaIdStr ? editandoVariante.id : null;

    try {
      let data;

      if (editandoId) {
        const { data: dataUpdate, error } = await supabase
          .from('items_variantes')
          .update(payload)
          .eq('id', editandoId)
          .select()
          .single();

        if (error || !dataUpdate) {
          return;
        }

        data = dataUpdate;
      } else {
        const { data: dataInsert, error } = await supabase
          .from('items_variantes')
          .insert({ ...payload, categoria_id: categoriaId, activo: true })
          .select()
          .single();

        if (error || !dataInsert) {
          return;
        }

        data = dataInsert;
      }

      if (modulosNegocio.habilitar_inventario === true) {
        await sincronizarRecetaVariante(
          supabase,
          data.id,
          recetaFilasValidas,
          negocioId,
          insumosDisponiblesVarianteReceta
        );
      }

      setCatalogosVariantes((prev) => {
        const itemsActuales = prev[categoriaIdStr] || [];

        if (editandoId) {
          return {
            ...prev,
            [categoriaIdStr]: ordenarItemsVariantes(
              itemsActuales.map((item) =>
                String(item.id) === String(data.id) ? data : item
              )
            ),
          };
        }

        return {
          ...prev,
          [categoriaIdStr]: ordenarItemsVariantes([...itemsActuales, data]),
        };
      });
      resetVarianteForm();
    } catch (errorReceta) {
      console.error('[variante_receta] error al sincronizar receta', errorReceta);
      setVarianteRecetaError(
        errorReceta?.message || 'No se pudo guardar la receta del extra.'
      );
    } finally {
      setGuardandoVariante(false);
    }
  };

  const toggleItemVarianteActivo = async (categoriaId, item) => {
    const categoriaIdStr = String(categoriaId);
    const nuevoActivo = item.activo === false;

    const { data, error } = await supabase
      .from('items_variantes')
      .update({ activo: nuevoActivo })
      .eq('id', item.id)
      .select()
      .single();

    if (!error && data) {
      setCatalogosVariantes((prev) => ({
        ...prev,
        [categoriaIdStr]: ordenarItemsVariantes(
          (prev[categoriaIdStr] || []).map((entry) =>
            String(entry.id) === String(data.id) ? data : entry
          )
        ),
      }));

      if (
        editandoVariante?.categoria === categoriaIdStr &&
        editandoVariante.id === item.id &&
        !nuevoActivo
      ) {
        resetVarianteForm();
      }

      if (!nuevoActivo) {
        actualizarLineasCarritoWhatsappPersistido((lineas) =>
          quitarVarianteDeLineas(categoriaIdStr, item.id, lineas)
        );
      }
    }
  };

  const cerrarDialogoEliminarCatalogo = () => {
    if (eliminandoCatalogo) return;
    setDialogoEliminarCatalogo(null);
  };

  const desactivarProductoDesdeAviso = async () => {
    const dialogo = dialogoEliminarCatalogo;
    if (!dialogo || dialogo.modo !== 'aviso' || dialogo.tipo !== 'producto') return;

    const producto = productos.find((item) => String(item.id) === String(dialogo.id));
    if (!producto || !productoEstaActivo(producto)) return;

    const actualizado = await toggleProductoActivo(producto);
    if (actualizado) {
      setDialogoEliminarCatalogo(null);
    }
  };

  const productoAvisoEliminar =
    dialogoEliminarCatalogo?.modo === 'aviso' && dialogoEliminarCatalogo.tipo === 'producto'
      ? productos.find((item) => String(item.id) === String(dialogoEliminarCatalogo.id))
      : null;
  const puedeDesactivarProductoDesdeAviso =
    Boolean(productoAvisoEliminar) &&
    ['ventas', 'receta', 'consumo_interno'].includes(dialogoEliminarCatalogo?.razon) &&
    productoEstaActivo(productoAvisoEliminar);

  const pedirEliminarCatalogo = async (tipo, id, nombre) => {
    if (eliminacionCatalogoEnCursoRef.current || dialogoEliminarCatalogo) return;

    eliminacionCatalogoEnCursoRef.current = true;
    setErrorProductoActivo(null);

    try {
      const preparacion = await prepararEliminacionCatalogo(tipo, id, nombre);

      if (preparacion.accion === 'confirmar') {
        setDialogoEliminarCatalogo({
          modo: 'confirmar',
          mensaje: preparacion.mensaje,
          tipo,
          id,
          nombre,
        });
        return;
      }

      setDialogoEliminarCatalogo({
        modo: 'aviso',
        mensaje: preparacion.mensaje,
        tipo,
        id,
        nombre,
        razon: preparacion.razon ?? null,
      });
    } finally {
      eliminacionCatalogoEnCursoRef.current = false;
    }
  };

  const aplicarCatalogoEliminado = ({ tipo, id }) => {
    if (tipo === 'producto') {
      setProductos((prev) => prev.filter((producto) => String(producto.id) !== String(id)));
      setProductoItemsVariantes((prev) => {
        const next = { ...prev };
        delete next[String(id)];
        return next;
      });

      if (String(editandoProductoId) === String(id)) {
        resetProductoForm();
      }

      actualizarLineasCarritoWhatsappPersistido((lineas) =>
        lineas.map((linea) =>
          String(linea.productoId) === String(id) ? { ...linea, productoId: '' } : linea
        )
      );
      return;
    }

    if (tipo === 'item') {
      setCatalogosVariantes((prev) => {
        const next = {};
        Object.entries(prev || {}).forEach(([categoriaId, items]) => {
          next[categoriaId] = (items || []).filter((item) => String(item.id) !== String(id));
        });
        return next;
      });
      setProductoItemsVariantes((prev) => {
        const next = {};
        Object.entries(prev || {}).forEach(([productoId, mapa]) => {
          const mapaNuevo = {};
          Object.entries(mapa || {}).forEach(([categoriaId, ids]) => {
            const filtrados = (ids || []).filter((itemId) => String(itemId) !== String(id));
            if (filtrados.length > 0) mapaNuevo[categoriaId] = filtrados;
          });
          next[productoId] = mapaNuevo;
        });
        return next;
      });

      if (editandoVariante && String(editandoVariante.id) === String(id)) {
        resetVarianteForm();
      }

      actualizarLineasCarritoWhatsappPersistido((lineas) =>
        lineas.map((linea) => {
          const variantes = {};
          Object.entries(linea.variantes || {}).forEach(([categoriaId, ids]) => {
            variantes[categoriaId] = (ids || []).filter(
              (varianteId) => String(varianteId) !== String(id)
            );
          });
          return { ...linea, variantes };
        })
      );
      return;
    }

    setCategoriasVariantes((prev) =>
      prev.filter((categoria) => String(categoria.id) !== String(id))
    );
    setCatalogosVariantes((prev) => {
      const next = { ...prev };
      delete next[String(id)];
      return next;
    });
    setProductoItemsVariantes((prev) => {
      const next = {};
      Object.entries(prev || {}).forEach(([productoId, mapa]) => {
        const mapaNuevo = { ...(mapa || {}) };
        delete mapaNuevo[String(id)];
        next[productoId] = mapaNuevo;
      });
      return next;
    });

    if (String(editandoCategoriaVarianteId) === String(id)) {
      resetCategoriaVarianteForm();
    }

    if (editandoVariante && String(editandoVariante.categoria) === String(id)) {
      resetVarianteForm();
    }

    if (catalogoTab === String(id)) {
      setCatalogoTab(TAB_CATEGORIAS_VARIANTES);
    }

    actualizarLineasCarritoWhatsappPersistido((lineas) =>
      lineas.map((linea) => {
        const variantes = { ...(linea.variantes || {}) };
        delete variantes[String(id)];
        return { ...linea, variantes };
      })
    );
  };

  const confirmarEliminarCatalogo = async () => {
    const pendiente = dialogoEliminarCatalogo;

    if (!pendiente || pendiente.modo !== 'confirmar' || eliminacionCatalogoEnCursoRef.current) {
      return;
    }

    eliminacionCatalogoEnCursoRef.current = true;
    setEliminandoCatalogo(true);

    try {
      let respuesta;

      if (pendiente.tipo === 'producto') {
        respuesta = await queryConNegocio(
          supabase.from('productos').delete().eq('id', pendiente.id).select('id'),
          negocioId
        );
      } else if (pendiente.tipo === 'item') {
        respuesta = await supabase
          .from('items_variantes')
          .delete()
          .eq('id', pendiente.id)
          .select('id');
      } else {
        respuesta = await queryConNegocio(
          supabase.from('categorias_variantes').delete().eq('id', pendiente.id).select('id'),
          negocioId
        );
      }

      const mensajeFallo = mensajeFalloEliminacion(
        respuesta?.error,
        respuesta?.data,
        pendiente.nombre
      );

      if (mensajeFallo) {
        setDialogoEliminarCatalogo({ modo: 'aviso', mensaje: mensajeFallo });
        return;
      }

      aplicarCatalogoEliminado(pendiente);
      setDialogoEliminarCatalogo(null);
    } catch (error) {
      setDialogoEliminarCatalogo({
        modo: 'aviso',
        mensaje: error?.message || 'No se pudo eliminar.',
      });
    } finally {
      eliminacionCatalogoEnCursoRef.current = false;
      setEliminandoCatalogo(false);
    }
  };

  const eliminarProducto = (producto) =>
    pedirEliminarCatalogo('producto', producto.id, producto.nombre);

  const eliminarItemVariante = (item) =>
    pedirEliminarCatalogo('item', item.id, item.nombre);

  const eliminarCategoriaVariante = (categoria) =>
    pedirEliminarCatalogo('categoria', categoria.id, categoria.nombre);

  const pedidosModoActual = pedidos.filter((pedido) => pedido.tipo === 'presencial');

  const hoyClave = hoyClaveReloj;
  const pedidosHoyTodos = jornadaAbierta?.id
    ? pedidos.filter((pedido) =>
        pedidoPerteneceJornadaDashboard(
          pedido,
          jornadaAbierta.id,
          hoyClave,
          jornadaAbierta.abierta_en
        )
      )
    : [];
  const pedidosHoyCanalesHabilitados = useMemo(
    () => pedidosHoyTodos.filter((pedido) => pedidoCanalHabilitado(pedido, modulosNegocio)),
    [pedidosHoyTodos, modulosNegocio]
  );
  const pedidosHoyCaja = pedidosHoyCanalesHabilitados.filter(
    (pedido) => pedido.tipo === 'presencial'
  );
  const pedidosHoyMostrador = pedidosHoyCanalesHabilitados.filter(
    (pedido) => pedido.tipo === 'mostrador'
  );
  const pedidosHoyRecogerDomicilio = pedidosHoyCanalesHabilitados.filter((pedido) =>
    esPedidoWhatsapp(pedido)
  );
  const totalVentasHoyCaja = totalVentasPedidos(pedidosHoyCaja);
  const totalVentasHoyMostrador = totalVentasPedidos(pedidosHoyMostrador);
  const totalVentasHoyRecogerDomicilio = totalVentasPedidos(pedidosHoyRecogerDomicilio);
  const foliosMesasParaArqueo = modulosNegocio.habilitar_mesas === true ? foliosMesasCerradosHoy : [];
  const totalVentasHoyMesas = totalVentasNetasMesasFolios(foliosMesasParaArqueo);
  const pedidosHoyMostradorYRecoger = useMemo(
    () => [...pedidosHoyMostrador, ...pedidosHoyRecogerDomicilio],
    [pedidosHoyMostrador, pedidosHoyRecogerDomicilio]
  );
  const totalVentasHoyPorModo = useMemo(
    () => ({
      presencial: totalVentasHoyCaja,
      mostrador: totalVentasHoyMostrador,
      whatsapp: totalVentasHoyRecogerDomicilio,
      mesas: totalVentasHoyMesas,
    }),
    [totalVentasHoyCaja, totalVentasHoyMostrador, totalVentasHoyRecogerDomicilio, totalVentasHoyMesas]
  );
  const totalVentasHoyTotal =
    totalVentasHoyCaja +
    totalVentasHoyMostrador +
    totalVentasHoyRecogerDomicilio +
    totalVentasHoyMesas;
  const ventasPedidosPorFormaPago = useMemo(
    () => calcularVentasPorFormaPago(pedidosHoyCanalesHabilitados),
    [pedidosHoyCanalesHabilitados]
  );
  const ventasMesasFoliosPorFormaPago = useMemo(
    () => calcularVentasMesasFoliosPorFormaPago(foliosMesasParaArqueo),
    [foliosMesasParaArqueo]
  );
  const ventasBrutasPorFormaPago = useMemo(
    () => combinarVentasPorFormaPago(ventasPedidosPorFormaPago, ventasMesasFoliosPorFormaPago),
    [ventasPedidosPorFormaPago, ventasMesasFoliosPorFormaPago]
  );
  const propinasDelDiaMesas = useMemo(
    () => sumarCampoFoliosMesas(foliosMesasParaArqueo, 'propina_monto_aplicado'),
    [foliosMesasParaArqueo]
  );
  const descuentosDelDiaMesas = useMemo(
    () => sumarCampoFoliosMesas(foliosMesasParaArqueo, 'descuento_monto_aplicado'),
    [foliosMesasParaArqueo]
  );
  const promocionesDelDia = useMemo(
    () =>
      calcularPromocionesDelDia({
        pedidosMostradorYRecoger: pedidosHoyMostradorYRecoger,
        foliosMesas: foliosMesasParaArqueo,
      }),
    [pedidosHoyMostradorYRecoger, foliosMesasParaArqueo]
  );
  const totalCobradoInformativoDelDia = useMemo(
    () => totalCobradoInformativoJornada(totalVentasHoyTotal, propinasDelDiaMesas),
    [totalVentasHoyTotal, propinasDelDiaMesas]
  );
  const retirosDelDia = useMemo(
    () =>
      redondearMoneda(
        retirosDetalleJornada.reduce((suma, retiro) => suma + (Number(retiro.monto) || 0), 0)
      ),
    [retirosDetalleJornada]
  );
  const arqueoSistema = useMemo(() => {
    const ventasEfectivo = ventasBrutasPorFormaPago.efectivo;
    const efectivo = redondearMoneda(ventasEfectivo - retirosDelDia + fondoFijoDelDia);
    const tarjeta = ventasBrutasPorFormaPago.tarjeta;
    const transferencia = ventasBrutasPorFormaPago.transferencia;
    const linkPago = ventasBrutasPorFormaPago.link_pago;

    return {
      efectivo,
      tarjeta,
      transferencia,
      link_pago: linkPago,
      total: redondearMoneda(efectivo + tarjeta + transferencia + linkPago),
    };
  }, [ventasBrutasPorFormaPago, retirosDelDia, fondoFijoDelDia]);

  const pedidosPorFecha = filtrarPedidosListaCaja(pedidosModoActual, {
    filtroFechaClave: hoyClave,
    hoyClave,
    jornada: jornadaAbierta,
  });

  const pedidosFiltradosPresencial = pedidosPorFecha;
  const pedidosAgrupadosPresencial = agruparPedidosPorFecha(pedidosFiltradosPresencial);

  const esModoPresencial = modo === 'presencial';
  const esModoWhatsapp = modo === 'whatsapp';
  const esModoMesas = modo === 'mesas';
  const esModoMostrador = modo === 'mostrador';
  const esMesero = rol === 'mesero';
  const modosVisibles = useMemo(() => {
    const base = esMesero
      ? MODOS.filter(({ value }) => value === 'mesas')
      : MODOS;
    return base.filter(
      ({ value }) => modulosNegocio[MODULO_POR_MODO[value]] === true
    );
  }, [esMesero, modulosNegocio]);

  useEffect(() => {
    if (!esMesero || modo === 'mesas') {
      return;
    }

    persistirModoPedidos('mesas');
    setModo('mesas');
  }, [esMesero, modo]);

  useEffect(() => {
    if (esModoPresencial && filtroFecha !== hoyClave) {
      setFiltroFecha(hoyClave);
    }
  }, [esModoPresencial, filtroFecha, hoyClave]);

  useEffect(() => {
    if (modosVisibles.length === 0) {
      return;
    }

    if (!modosVisibles.some(({ value }) => value === modo)) {
      const fallback = modosVisibles[0].value;
      persistirModoPedidos(fallback);
      setModo(fallback);
    }
  }, [modosVisibles, modo]);

  const eliminarPedido = async (id, autorizadoPor = null) => {
    const { error } = await queryConNegocio(
      supabase
        .from('pedidos')
        .update({
          deleted_at: ahoraNegocio().toISOString(),
          deleted_by: usuario?.id ?? null,
          autorizado_por: autorizadoPor,
        })
        .eq('id', id),
      negocioId
    );

    if (!error) {
      setPedidos((prev) => prev.filter((p) => p.id !== id));
      if (editandoPedidoId === id) {
        cancelarEdicionPedido();
      }
    }
  };

  const cancelarEdicionPedido = () => {
    if (!editandoPedidoId) return;

    setEditandoPedidoId(null);
    setErrorGuardarPedido(null);
    carrito.resetCarrito({ limpiarStorage: false });
    carrito.reanudarPersistencia();
  };

  const iniciarEdicionPedido = async (pedido) => {
    let pedidoFuente = pedido;

    const { data, error } = await queryConNegocio(
      supabase.from('pedidos').select('*').eq('id', pedido.id).is('deleted_at', null),
      negocioId
    ).single();

    if (!error && data) {
      pedidoFuente = data;
      setPedidos((prev) =>
        prev.map((item) => (item.id === data.id ? { ...item, ...data } : item))
      );
    }

    const snapshot = construirSnapshotCarritoDesdePedido(
      pedidoFuente,
      productos,
      variantesCtx
    );

    carrito.pausarPersistencia();
    carrito.aplicarSnapshot(snapshot);

    setEditandoPedidoId(pedido.id);
    setErrorGuardarPedido(null);

    requestAnimationFrame(() => {
      pedidoFormularioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const guardarEdicionPedidoCarrito = async () => {
    if (!editandoPedidoId || guardandoEdicionPedido) return;

    const pedidoOriginal = pedidos.find((item) => item.id === editandoPedidoId);
    if (!pedidoOriginal || pedidoOriginal.tipo !== 'presencial') return;

    const detallePedido = carrito.obtenerDetallePedido();

    if (detallePedido.lineas.length === 0 || detallePedido.total <= 0) return;

    setGuardandoEdicionPedido(true);

    const resumen = resumenProductosDesdeLineas(
      carrito.lineasPedidoActivas,
      productos,
      variantesCtx
    );

    const payload = construirPayloadEdicionCaja({
      detallePedido,
      resumen,
      form: carrito.form,
    });

    const { data, error } = await queryConNegocio(
      supabase.from('pedidos').update(payload).eq('id', pedidoOriginal.id),
      negocioId
    )
      .select()
      .single();

    if (!error && data) {
      const registrosEdicion = construirRegistrosAuditoriaEdicionPedido({
        pedidoOriginal,
        payload,
        negocioId,
        editadoPor: session?.user?.id ?? null,
        campos: CAMPOS_AUDITORIA_EDICION_CAJA,
        normalizarValorAnterior: (campo, pedido) => {
          if (campo === 'forma_pago') {
            return normalizarFormaPagoPayload(pedido.forma_pago);
          }
          return pedido[campo];
        },
      });

      if (registrosEdicion.length > 0) {
        await supabase.from('pedidos_ediciones').insert(registrosEdicion);
      }

      setPedidos((prev) => prev.map((item) => (item.id === data.id ? data : item)));
      setEditandoPedidoId(null);
      carrito.resetCarrito({ limpiarStorage: true });
      carrito.reanudarPersistencia();
    }

    setGuardandoEdicionPedido(false);
  };

  const retiroFormValido =
    Number.parseFloat(retiroForm.monto) > 0 && retiroForm.motivo.trim().length > 0;

  const cerrarModalRetiro = () => {
    setModalRetiroAbierto(false);
    setRetiroForm({ monto: '', motivo: '' });
    setErrorRetiro(null);
  };

  const cerrarModalRetiroBloqueado = () => {
    setModalRetiroBloqueadoAbierto(false);
    setMensajeRetiroBloqueado(null);
  };

  const cerrarModalArqueoBloqueado = () => {
    setModalArqueoBloqueadoAbierto(false);
    setMensajeArqueoBloqueado(null);
  };

  const handleRetiroFormChange = (e) => {
    const { name, value } = e.target;
    setRetiroForm((prev) => ({ ...prev, [name]: value }));
  };

  const cerrarAutorizacionPinRetiro = () => {
    setModalAutorizacionPinRetiroAbierto(false);
  };

  const solicitarAutorizacionGuardarRetiro = (e) => {
    e.preventDefault();
    if (!retiroFormValido || !negocioId || guardandoRetiro) return;
    setModalAutorizacionPinRetiroAbierto(true);
  };

  const onAutorizadoRetiro = () => {
    void handleGuardarRetiro({ preventDefault: () => {} });
  };

  const handleGuardarRetiro = async (e) => {
    e.preventDefault();
    if (!retiroFormValido || !negocioId || guardandoRetiro) return;

    setGuardandoRetiro(true);
    setErrorRetiro(null);

    try {
      const { data: jornada, error: errorJornadaConsulta } = await cargarJornadaAbierta(
        supabase,
        negocioId
      );

      if (errorJornadaConsulta) {
        setErrorRetiro(errorJornadaConsulta.message);
        return;
      }

      if (!jornada) {
        setErrorRetiro(MENSAJE_RETIRO_SIN_JORNADA_ABIERTA);
        return;
      }

      const { error } = await supabase.from('retiros').insert(
        payloadConNegocio(
          {
            monto: Number.parseFloat(retiroForm.monto),
            motivo: retiroForm.motivo.trim(),
            usuario:
              session?.user?.email ||
              session?.user?.user_metadata?.full_name ||
              session?.user?.id ||
              null,
            jornada_id: jornada.id,
          },
          negocioId
        )
      );

      if (error) {
        setErrorRetiro(error.message);
        return;
      }

      if (jornadaAbierta?.id === jornada.id) {
        await sincronizarTotalesJornadaAbierta(jornada.id);
      }

      cerrarModalRetiro();
    } finally {
      setGuardandoRetiro(false);
    }
  };

  const arqueoContadoValido = FORMAS_PAGO.every(({ value }) => {
    const raw = arqueoContado[value];
    if (raw === '') return false;
    const monto = Number.parseFloat(raw);
    return Number.isFinite(monto) && monto >= 0;
  });

  const totalArqueoContado = useMemo(
    () =>
      redondearMoneda(
        FORMAS_PAGO.reduce(
          (suma, { value }) => suma + (Number.parseFloat(arqueoContado[value]) || 0),
          0
        )
      ),
    [arqueoContado]
  );

  const diferenciaArqueoTotal = useMemo(
    () => redondearMoneda(totalArqueoContado - arqueoSistema.total),
    [totalArqueoContado, arqueoSistema.total]
  );

  const cargarFoliosMesasCerradosDelDia = async (jornadaId, abiertaEn) => {
    if (!negocioId || !jornadaId) return [];

    const { fin } = obtenerRangoFechaClave(hoyClave);
    const camposFolio = COLUMNAS_MESAS_FOLIOS_COBRO_ARQUEO;

    const [jornadaResult, legacyResult] = await Promise.all([
      queryConNegocio(
        supabase
          .from('mesas_folios')
          .select(camposFolio)
          .eq('estado', 'cerrada')
          .eq('jornada_id', jornadaId),
        negocioId
      ),
      queryConNegocio(
        supabase
          .from('mesas_folios')
          .select(camposFolio)
          .eq('estado', 'cerrada')
          .is('jornada_id', null)
          .gte('cerrada_en', abiertaEn)
          .lte('cerrada_en', fin.toISOString()),
        negocioId
      ),
    ]);

    if (jornadaResult.error) {
      throw new Error(jornadaResult.error.message);
    }

    if (legacyResult.error) {
      throw new Error(legacyResult.error.message);
    }

    return [...(jornadaResult.data || []), ...(legacyResult.data || [])];
  };

  const recargarFoliosMesasCerradosJornada = useCallback(async () => {
    if (!negocioId || !jornadaAbierta?.id || modulosNegocio.habilitar_mesas !== true) {
      setFoliosMesasCerradosHoy([]);
      return [];
    }

    try {
      const folios = await cargarFoliosMesasCerradosDelDia(
        jornadaAbierta.id,
        jornadaAbierta.abierta_en
      );
      setFoliosMesasCerradosHoy(folios);
      return folios;
    } catch {
      setFoliosMesasCerradosHoy([]);
      return [];
    }
  }, [
    negocioId,
    jornadaAbierta?.id,
    jornadaAbierta?.abierta_en,
    hoyClave,
    modulosNegocio.habilitar_mesas,
  ]);

  useEffect(() => {
    void recargarFoliosMesasCerradosJornada();
  }, [recargarFoliosMesasCerradosJornada]);

  const manejarCambioFoliosMesasRealtime = useCallback(() => {
    void recargarFoliosMesasCerradosJornada();
  }, [recargarFoliosMesasCerradosJornada]);

  useMesasFoliosRealtime({
    negocioId: modulosNegocio.habilitar_mesas === true ? negocioId : null,
    onCambio: manejarCambioFoliosMesasRealtime,
  });

  const cargarArqueoDelDia = async () => {
    if (!negocioId) return null;

    const { inicio, fin } = obtenerRangoFechaClave(hoyClave);
    const { data, error } = await queryConNegocio(
      supabase
        .from('arqueos')
        .select('*')
        .gte('created_at', inicio.toISOString())
        .lte('created_at', fin.toISOString())
        .order('created_at', { ascending: false })
        .limit(1),
      negocioId
    );

    if (error) {
      throw new Error(error.message);
    }

    return (data || [])[0] ?? null;
  };

  const abrirModalPedidoBloqueadoArqueo = (
    mensaje,
    titulo = TITULO_MODAL_PEDIDO_BLOQUEADO_ARQUEO
  ) => {
    setMensajePedidoBloqueadoArqueo(mensaje);
    setTituloPedidoBloqueadoArqueo(titulo);
    setModalPedidoBloqueadoArqueoAbierto(true);
  };

  const cerrarModalPedidoBloqueadoArqueo = () => {
    setModalPedidoBloqueadoArqueoAbierto(false);
    setMensajePedidoBloqueadoArqueo(null);
    setTituloPedidoBloqueadoArqueo(TITULO_MODAL_PEDIDO_BLOQUEADO_ARQUEO);
  };

  const verificarArqueoDelDiaBloqueaPedido = async (pedido, mensajeBloqueo) => {
    const debeVerificar =
      pedido.tipo === 'presencial' ? filtroFecha === hoyClave : pedidoEsDelDiaHoy(pedido, hoyClave);

    if (!debeVerificar) {
      return false;
    }

    if (pedido.tipo === 'presencial') {
      if (!jornadaAbierta?.id) {
        abrirModalPedidoBloqueadoArqueo(mensajeBloqueo, TITULO_MODAL_VENTA_SIN_JORNADA);
        return true;
      }
      return false;
    }

    if (!jornadaAbierta?.id) {
      abrirModalPedidoBloqueadoArqueo(
        mensajeBloqueo,
        TITULO_MODAL_PEDIDO_WHATSAPP_SIN_JORNADA
      );
      return true;
    }

    return false;
  };

  const intentarEliminarPedido = async (pedido) => {
    try {
      const bloqueado = await verificarArqueoDelDiaBloqueaPedido(
        pedido,
        pedido.tipo === 'presencial'
          ? MENSAJE_ELIMINAR_VENTA_SIN_JORNADA
          : MENSAJE_ELIMINAR_PEDIDO_SIN_JORNADA
      );
      if (bloqueado) return;
    } catch (err) {
      abrirModalPedidoBloqueadoArqueo(
        err.message || 'No se pudo verificar el arqueo del día.'
      );
      return;
    }

    setPedidoPendienteAutorizacion(pedido);
    setAccionPendienteAutorizacionPedido('eliminar');
    setModalAutorizacionPinPedidoAbierto(true);
  };

  const cerrarAutorizacionPinPedido = () => {
    setModalAutorizacionPinPedidoAbierto(false);
    setPedidoPendienteAutorizacion(null);
    setAccionPendienteAutorizacionPedido(null);
  };

  const onAutorizadoPedido = ({ autorizado_por }) => {
    const pedido = pedidoPendienteAutorizacion;
    const accion = accionPendienteAutorizacionPedido;

    if (!pedido?.id || !accion) return;

    if (accion === 'eliminar') {
      void eliminarPedido(pedido.id, autorizado_por ?? null);
      return;
    }

    if (accion === 'editar') {
      void iniciarEdicionPedido(pedido);
    }
  };

  const tituloModalAutorizacionPinPedido = tituloAutorizacionPinPedido(
    accionPendienteAutorizacionPedido,
    pedidoPendienteAutorizacion
  );

  const intentarEditarPedido = async (pedido) => {
    try {
      const bloqueado = await verificarArqueoDelDiaBloqueaPedido(
        pedido,
        pedido.tipo === 'presencial'
          ? MENSAJE_EDITAR_VENTA_SIN_JORNADA
          : MENSAJE_EDITAR_PEDIDO_SIN_JORNADA
      );
      if (bloqueado) return;
    } catch (err) {
      abrirModalPedidoBloqueadoArqueo(
        err.message || 'No se pudo verificar el arqueo del día.'
      );
      return;
    }

    setPedidoPendienteAutorizacion(pedido);
    setAccionPendienteAutorizacionPedido('editar');
    setModalAutorizacionPinPedidoAbierto(true);
  };

  const ventaCajaBloqueadaPorJornadaCerrada = esModoPresencial && !jornadaAbierta;

  const claseBotonVentaJornadaCerrada = ventaCajaBloqueadaPorJornadaCerrada
    ? ' btn-accion-jornada-cerrada'
    : '';

  const intentarEditarVentaCaja = (pedido) => {
    if (ventaCajaBloqueadaPorJornadaCerrada) {
      abrirModalPedidoBloqueadoArqueo(
        MENSAJE_EDITAR_VENTA_SIN_JORNADA,
        TITULO_MODAL_VENTA_SIN_JORNADA
      );
      return;
    }

    if (!pedidoPermiteModificacionJornadaActual(pedido, jornadaAbierta)) {
      abrirModalPedidoBloqueadoArqueo(
        MENSAJE_SOLO_MODIFICAR_VENTAS_JORNADA_ACTUAL,
        TITULO_MODAL_VENTA_SIN_JORNADA
      );
      return;
    }

    void intentarEditarPedido(pedido);
  };

  const intentarEliminarVentaCaja = (pedido) => {
    if (ventaCajaBloqueadaPorJornadaCerrada) {
      abrirModalPedidoBloqueadoArqueo(
        MENSAJE_ELIMINAR_VENTA_SIN_JORNADA,
        TITULO_MODAL_VENTA_SIN_JORNADA
      );
      return;
    }

    if (!pedidoPermiteModificacionJornadaActual(pedido, jornadaAbierta)) {
      abrirModalPedidoBloqueadoArqueo(
        MENSAJE_SOLO_MODIFICAR_VENTAS_JORNADA_ACTUAL,
        TITULO_MODAL_VENTA_SIN_JORNADA
      );
      return;
    }

    void intentarEliminarPedido(pedido);
  };

  const ejecutarGuardadoPedido = async (detallePedido) => {
    if (!jornadaAbierta?.id) {
      abrirModalPedidoBloqueadoArqueo(
        MENSAJE_REGISTRAR_VENTA_SIN_JORNADA,
        TITULO_MODAL_VENTA_SIN_JORNADA
      );
      return;
    }

    const resumen = carrito.obtenerResumenProductos();
    const statusPresencial = determinarStatusInicialPresencial();

    const payload = {
      cliente: CLIENTE_PUBLICO,
      telefono: null,
      producto: resumen,
      lineas_detalle: Array.isArray(detallePedido.lineas) ? detallePedido.lineas : [],
      total: detallePedido.total,
      status: statusPresencial.status,
      tipo: 'presencial',
      tipo_entrega: TIPOS_ENTREGA.CAJA,
      direccion: null,
      forma_pago: normalizarFormaPagoPayload(carrito.form.formaPago),
      referencia: carrito.form.referencia.trim() || null,
      created_by: usuario?.id ?? null,
      jornada_id: jornadaAbierta?.id ?? null,
      status_cocina1: statusPresencial.status_cocina1,
      status_cocina2: statusPresencial.status_cocina2,
    };

    const optimisticId = crearIdOptimisticoPedido();
    const payloadInsert = payloadConNegocio(payload, negocioId);
    const pedidoOptimista = {
      id: optimisticId,
      ...payloadInsert,
      updated_at: ahoraNegocio().toISOString(),
    };

    guardarPedidoPendienteSync({
      localId: optimisticId,
      payload: payloadInsert,
      pedidoOptimista,
      negocioId,
    });

    setPedidos((prev) => ordenarPedidosDesc([...prev, pedidoOptimista]));

    setResumenVenta({
      producto: resumen,
      total: detallePedido.total,
      referencia: carrito.form.referencia.trim(),
      formaPago: carrito.form.formaPago,
    });

    carrito.pausarPersistencia();
    resetFormPedido('presencial');

    const { data, error } = await supabase
      .from('pedidos')
      .insert(payloadInsert)
      .select()
      .single();

    if (error || !data) {
      setErrorGuardarPedido(
        'Pedido guardado localmente. Se sincronizará cuando haya conexión.'
      );
      carrito.reanudarPersistencia();
      return;
    }

    eliminarPedidoPendienteSync(optimisticId);
    setErrorGuardarPedido(null);
    carrito.reanudarPersistencia();

    setPedidos((prev) => {
      const sinOptimistico = prev.filter((pedido) => pedido.id !== optimisticId);
      const existe = sinOptimistico.some((pedido) => pedido.id === data.id);

      if (existe) {
        return ordenarPedidosDesc(sinOptimistico);
      }

      return ordenarPedidosDesc([...sinOptimistico, data]);
    });
  };

  const abrirModalRetiro = async () => {
    if (!negocioId) return;

    setErrorRetiro(null);
    setMensajeRetiroBloqueado(null);

    try {
      const { data: jornada, error } = await cargarJornadaAbierta(supabase, negocioId);

      if (error) {
        setMensajeRetiroBloqueado(error.message || 'No se pudo verificar la jornada.');
        setModalRetiroBloqueadoAbierto(true);
        return;
      }

      if (!jornada) {
        setMensajeRetiroBloqueado(MENSAJE_RETIRO_SIN_JORNADA_ABIERTA);
        setModalRetiroBloqueadoAbierto(true);
        return;
      }

      setRetiroForm({ monto: '', motivo: '' });
      setModalRetiroAbierto(true);
    } catch (err) {
      setMensajeRetiroBloqueado(err.message || 'No se pudo verificar la jornada.');
      setModalRetiroBloqueadoAbierto(true);
    }
  };

  const abrirModalFondoFijo = async () => {
    setModalFondoFijoAbierto(true);
    setFondoFijoForm({ monto: '' });
    setErrorFondoFijo(null);
    setConfirmarEliminarFondoFijo(false);
    setCargandoFondoFijoDatos(true);

    try {
      if (!jornadaAbierta?.id) {
        setFondoFijoDelDia(0);
        setFondoFijoHoyId(null);
        setFondoFijoJornadaId(null);
        setErrorFondoFijo(MENSAJE_FONDO_FIJO_SIN_JORNADA_ABIERTA);
        return;
      }

      const fondoFijo = await cargarFondoFijoJornadaAbierta(jornadaAbierta.id);
      setFondoFijoDelDia(fondoFijo.monto);
      setFondoFijoHoyId(fondoFijo.id);
      setFondoFijoJornadaId(fondoFijo.jornada_id);
    } catch (err) {
      setErrorFondoFijo(err.message || 'No se pudo cargar el fondo fijo de la jornada.');
      setFondoFijoDelDia(0);
      setFondoFijoHoyId(null);
      setFondoFijoJornadaId(null);
    } finally {
      setCargandoFondoFijoDatos(false);
    }
  };

  const cerrarModalFondoFijo = () => {
    setModalFondoFijoAbierto(false);
    setFondoFijoForm({ monto: '' });
    setErrorFondoFijo(null);
    setConfirmarEliminarFondoFijo(false);
  };

  const handleFondoFijoFormChange = (e) => {
    setFondoFijoForm({ monto: e.target.value });
  };

  const fondoFijoFormValido = Number.parseFloat(fondoFijoForm.monto) > 0;

  const tituloAutorizacionPinFondoFijo =
    accionPendienteAutorizacionFondoFijo === 'eliminar'
      ? 'Autoriza la eliminación del fondo fijo'
      : 'Autoriza el fondo fijo';

  const cerrarAutorizacionPinFondoFijo = () => {
    setModalAutorizacionPinFondoFijoAbierto(false);
    setAccionPendienteAutorizacionFondoFijo(null);
  };

  const solicitarAutorizacionGuardarFondoFijo = (e) => {
    e.preventDefault();
    if (!fondoFijoFormValido || !negocioId || guardandoFondoFijo || fondoFijoHoyId) return;
    setAccionPendienteAutorizacionFondoFijo('guardar');
    setModalAutorizacionPinFondoFijoAbierto(true);
  };

  const solicitarAutorizacionEliminarFondoFijo = () => {
    if (!negocioId || !fondoFijoHoyId || guardandoFondoFijo) return;
    setAccionPendienteAutorizacionFondoFijo('eliminar');
    setModalAutorizacionPinFondoFijoAbierto(true);
  };

  const onAutorizadoFondoFijo = () => {
    const accion = accionPendienteAutorizacionFondoFijo;
    setAccionPendienteAutorizacionFondoFijo(null);

    if (accion === 'guardar') {
      void handleGuardarFondoFijo({ preventDefault: () => {} });
    } else if (accion === 'eliminar') {
      void intentarEliminarFondoFijo();
    }
  };

  const handleGuardarFondoFijo = async (e) => {
    e.preventDefault();
    if (!fondoFijoFormValido || !negocioId || guardandoFondoFijo || fondoFijoHoyId) return;

    setGuardandoFondoFijo(true);
    setErrorFondoFijo(null);

    try {
      const { data: jornada, error: errorJornadaConsulta } = await cargarJornadaAbierta(
        supabase,
        negocioId
      );

      if (errorJornadaConsulta) {
        setErrorFondoFijo(errorJornadaConsulta.message);
        return;
      }

      if (!jornada) {
        setErrorFondoFijo(MENSAJE_FONDO_FIJO_SIN_JORNADA_ABIERTA);
        return;
      }

      const { error } = await supabase
        .from('fondos_fijos')
        .insert(
          payloadConNegocio(
            {
              monto: Number.parseFloat(fondoFijoForm.monto),
              usuario: usuarioSesionActual(session),
              jornada_id: jornada.id,
            },
            negocioId
          )
        )
        .select('id')
        .single();

      if (error) {
        setErrorFondoFijo(error.message);
        return;
      }

      await sincronizarTotalesJornadaAbierta(jornada.id);
      setFondoFijoForm({ monto: '' });
    } finally {
      setGuardandoFondoFijo(false);
    }
  };

  const fondoFijoBloqueadoPorJornadaCerrada = async () => {
    if (!fondoFijoJornadaId) return false;
    return jornadaEstaCerrada(supabase, fondoFijoJornadaId);
  };

  const handleEliminarFondoFijo = async () => {
    if (!negocioId || !fondoFijoHoyId || guardandoFondoFijo) return;

    setGuardandoFondoFijo(true);
    setErrorFondoFijo(null);

    try {
      if (await fondoFijoBloqueadoPorJornadaCerrada()) {
        setErrorFondoFijo(MENSAJE_FONDO_FIJO_JORNADA_CERRADA);
        setConfirmarEliminarFondoFijo(false);
        return;
      }

      const { error } = await queryConNegocio(
        supabase.from('fondos_fijos').delete().eq('id', fondoFijoHoyId),
        negocioId
      );

      if (error) {
        setErrorFondoFijo(error.message);
        return;
      }

      setFondoFijoDelDia(0);
      setFondoFijoHoyId(null);
      setFondoFijoJornadaId(null);
      setConfirmarEliminarFondoFijo(false);
    } catch (err) {
      setErrorFondoFijo(err.message || 'No se pudo verificar la jornada del fondo fijo.');
      setConfirmarEliminarFondoFijo(false);
    } finally {
      setGuardandoFondoFijo(false);
    }
  };

  const intentarEliminarFondoFijo = async () => {
    if (!negocioId || !fondoFijoHoyId || guardandoFondoFijo) return;

    setErrorFondoFijo(null);
    setConfirmarEliminarFondoFijo(false);
    setGuardandoFondoFijo(true);

    try {
      if (await fondoFijoBloqueadoPorJornadaCerrada()) {
        setErrorFondoFijo(MENSAJE_FONDO_FIJO_JORNADA_CERRADA);
        return;
      }

      setConfirmarEliminarFondoFijo(true);
    } catch (err) {
      setErrorFondoFijo(err.message || 'No se pudo verificar la jornada del fondo fijo.');
    } finally {
      setGuardandoFondoFijo(false);
    }
  };

  const abrirModalArqueo = async () => {
    setMensajeArqueoBloqueado(null);

    if (!jornadaAbierta?.id) {
      setMensajeArqueoBloqueado(MENSAJE_ARQUEO_SIN_JORNADA_ABIERTA);
      setModalArqueoBloqueadoAbierto(true);
      return;
    }

    setModalArqueoAbierto(true);
    setArqueoContado(crearArqueoContadoVacio());
    setArqueoContadoCampoEnfocado(null);
    setErrorArqueo(null);
    setCargandoArqueoDatos(true);

    try {
      const errores = [];
      const [retirosResult, fondoResult, foliosMesasResult] = await Promise.allSettled([
        cargarRetirosJornadaAbierta(jornadaAbierta.id),
        cargarFondoFijoJornadaAbierta(jornadaAbierta.id),
        recargarFoliosMesasCerradosJornada(),
      ]);

      if (retirosResult.status === 'fulfilled') {
        setRetirosDetalleJornada(retirosResult.value.retirosDetalle);
      } else {
        setRetirosDetalleJornada([]);
        errores.push(
          retirosResult.reason?.message || 'No se pudieron cargar los retiros de la jornada.'
        );
      }

      if (fondoResult.status === 'fulfilled') {
        setFondoFijoDelDia(fondoResult.value.monto);
        setFondoFijoHoyId(fondoResult.value.id);
        setFondoFijoJornadaId(fondoResult.value.jornada_id);
      } else {
        setFondoFijoDelDia(0);
        setFondoFijoHoyId(null);
        setFondoFijoJornadaId(null);
        errores.push(
          fondoResult.reason?.message || 'No se pudo cargar el fondo fijo de la jornada.'
        );
      }

      if (foliosMesasResult.status === 'fulfilled') {
        setFoliosMesasCerradosHoy(foliosMesasResult.value || []);
      } else {
        setFoliosMesasCerradosHoy([]);
        errores.push(
          foliosMesasResult.reason?.message ||
            'No se pudieron cargar los cobros de mesas de la jornada.'
        );
      }

      if (errores.length > 0) {
        setErrorArqueo(errores.join(' '));
      }
    } catch (err) {
      setErrorArqueo(err.message || 'No se pudieron cargar los datos del arqueo.');
    } finally {
      setCargandoArqueoDatos(false);
    }
  };

  const cerrarModalArqueo = () => {
    setModalArqueoAbierto(false);
    setArqueoContado(crearArqueoContadoVacio());
    setArqueoContadoCampoEnfocado(null);
    setErrorArqueo(null);
  };

  const handleArqueoContadoChange = (formaPago, value) => {
    setArqueoContado((prev) => ({
      ...prev,
      [formaPago]: sanitizarEntradaContadoArqueo(value),
    }));
  };

  const handleArqueoContadoFocus = (formaPago) => {
    setArqueoContadoCampoEnfocado(formaPago);
    setArqueoContado((prev) => ({ ...prev, [formaPago]: '' }));
  };

  const handleArqueoContadoBlur = (formaPago) => {
    setArqueoContadoCampoEnfocado((prev) => (prev === formaPago ? null : prev));
    setArqueoContado((prev) => {
      const raw = prev[formaPago];

      if (raw === '' || raw === null || raw === undefined) {
        return { ...prev, [formaPago]: '0' };
      }

      return { ...prev, [formaPago]: String(normalizarMontoContadoArqueo(raw)) };
    });
  };

  const cerrarAutorizacionPinArqueo = () => {
    setModalAutorizacionPinArqueoAbierto(false);
  };

  const solicitarAutorizacionGuardarArqueo = (e) => {
    e.preventDefault();
    if (
      !arqueoContadoValido ||
      !negocioId ||
      !jornadaAbierta?.id ||
      guardandoArqueo ||
      cargandoArqueoDatos
    ) {
      return;
    }
    setModalAutorizacionPinArqueoAbierto(true);
  };

  const onAutorizadoArqueo = () => {
    void handleGuardarArqueo({ preventDefault: () => {} });
  };

  const handleGuardarArqueo = async (e) => {
    e.preventDefault();
    if (!arqueoContadoValido || !negocioId || guardandoArqueo || cargandoArqueoDatos) return;

    setGuardandoArqueo(true);
    setErrorArqueo(null);

    try {
      const { data: jornada, error: errorJornadaConsulta } = await cargarJornadaAbierta(
        supabase,
        negocioId
      );

      if (errorJornadaConsulta) {
        setErrorArqueo(errorJornadaConsulta.message);
        return;
      }

      if (!jornada) {
        setErrorArqueo(MENSAJE_ARQUEO_SIN_JORNADA_ABIERTA);
        return;
      }

      const efectivoContado = Number.parseFloat(arqueoContado.efectivo);
      const tarjetaContado = Number.parseFloat(arqueoContado.tarjeta);
      const transferenciaContado = Number.parseFloat(arqueoContado.transferencia);
      const linkContado = Number.parseFloat(arqueoContado.link_pago);

      const {
        retirosDetalle: retirosDetalleSnapshot,
        total: retirosDelDiaSnapshot,
        error: errorRetirosSnapshot,
      } = await cargarRetirosDetalleJornada(supabase, negocioId, jornada.id);

      if (errorRetirosSnapshot) {
        setErrorArqueo(errorRetirosSnapshot.message);
        return;
      }

      const { error } = await supabase.from('arqueos').insert(
        payloadConNegocio(
          {
            usuario: usuarioSesionActual(session),
            efectivo_sistema: arqueoSistema.efectivo,
            efectivo_contado: efectivoContado,
            tarjeta_sistema: arqueoSistema.tarjeta,
            tarjeta_contado: tarjetaContado,
            transferencia_sistema: arqueoSistema.transferencia,
            transferencia_contado: transferenciaContado,
            link_sistema: arqueoSistema.link_pago,
            link_contado: linkContado,
            total_sistema: arqueoSistema.total,
            total_contado: totalArqueoContado,
            diferencia: diferenciaArqueoTotal,
            retiros_del_dia: retirosDelDiaSnapshot,
            retiros_detalle: retirosDetalleSnapshot,
            fondo_fijo_del_dia: fondoFijoDelDia,
            jornada_id: jornada.id,
          },
          negocioId
        )
      );

      if (error) {
        setErrorArqueo(error.message);
        return;
      }

      cerrarModalArqueo();
    } finally {
      setGuardandoArqueo(false);
    }
  };

  const renderPedidosLista = (pedidosAgrupados, filtroActivo, totalPedidosTipo) => {
    if (totalPedidosTipo === 0) {
      return (
        <p className="dashboard-vacio seccion-entrega-vacio">
          No hay pedidos en la fecha seleccionada.
        </p>
      );
    }

    const totalVisible = pedidosAgrupados.reduce(
      (suma, grupo) => suma + grupo.pedidos.length,
      0
    );

    if (totalVisible === 0) {
      return (
        <p className="dashboard-vacio seccion-entrega-vacio">
          {filtroActivo !== 'todos'
            ? 'No hay pedidos con este status en la fecha seleccionada.'
            : 'No hay pedidos en la fecha seleccionada.'}
        </p>
      );
    }

    const mostrarAgrupacionPorFecha = pedidosAgrupados.length > 1;

    return pedidosAgrupados.map(({ clave, etiqueta, pedidos: pedidosGrupo, totalDelDia }) => {
      const esGrupoHistorico = clave !== hoyClave;
      const usarVistaReporte = esGrupoHistorico || mostrarAgrupacionPorFecha;

      return (
        <div
          key={clave}
          className={`pedidos-grupo${
            mostrarAgrupacionPorFecha ? ' pedidos-grupo-separado' : ''
          }`}
        >
          {usarVistaReporte ? (
            <>
              <div
                className="pedidos-grupo-encabezado dashboard-grupo-encabezado"
                style={
                  esMobileDashboard
                    ? {
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.45rem',
                        textAlign: 'center',
                      }
                    : undefined
                }
              >
                <span
                  className="pedidos-grupo-encabezado-linea dashboard-grupo-encabezado-fecha"
                  style={
                    esMobileDashboard
                      ? {
                          display: 'block',
                          textAlign: 'center',
                        }
                      : undefined
                  }
                >
                  <span className="pedidos-grupo-encabezado-separador" aria-hidden="true">
                    ──
                  </span>
                  {etiqueta}
                  <span className="pedidos-grupo-encabezado-separador" aria-hidden="true">
                    ──
                  </span>
                </span>
                <span
                  className="pedidos-grupo-encabezado-total dashboard-grupo-encabezado-total"
                  style={
                    esMobileDashboard
                      ? {
                          display: 'block',
                          alignSelf: 'stretch',
                          width: '100%',
                          textAlign: 'right',
                        }
                      : undefined
                  }
                >
                  Total del día: {formatearMoneda(totalDelDia)}
                </span>
              </div>
              <div className="pedidos-reporte">
                <div className="pedidos-reporte-header">
                  <span>Hora</span>
                  <span>Cliente</span>
                  <span>Productos</span>
                  <span>Total</span>
                  <span>Acciones</span>
                </div>
                {pedidosGrupo.map((pedido) => {
                  const otroEditando =
                    editandoPedidoId !== null && editandoPedidoId !== pedido.id;
                  const estaEditando = editandoPedidoId === pedido.id;

                  return (
                    <div
                      key={pedido.id}
                      className={`pedidos-reporte-fila${estaEditando ? ' pedidos-reporte-fila-editando' : ''}`}
                    >
                      <span className="reporte-hora">
                        {formatearHoraPedidoLista(pedido.created_at)}
                      </span>
                      <span className="reporte-cliente">
                        {formatearNombreClientePedido(pedido)}
                      </span>
                      <span className="reporte-productos">
                        {formatearProductosPedidoReporteHistorico(pedido)}
                      </span>
                      <span className="reporte-total">
                        {formatearMoneda(pedido.total)}
                      </span>
                      <span className="reporte-acciones">
                        <button
                          type="button"
                          className={`editar-btn${claseBotonVentaJornadaCerrada}`}
                          disabled={otroEditando}
                          onClick={() => intentarEditarVentaCaja(pedido)}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className={`eliminar-btn${claseBotonVentaJornadaCerrada}`}
                          disabled={otroEditando}
                          onClick={() => intentarEliminarVentaCaja(pedido)}
                        >
                          Eliminar
                        </button>
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="pedidos-grid">
                      {pedidosGrupo.map((pedido) => {
                        const estaEditando = editandoPedidoId === pedido.id;
                        const otroEditando =
                          editandoPedidoId !== null && !estaEditando;

                        return (
                          <article
                            key={pedido.id}
                            className={`pedido-tarjeta${estaEditando ? ' pedido-tarjeta-editando-remoto' : ''}`}
                          >
                            <div className="pedido-tarjeta-cabecera">
                              <h2 className="pedido-cliente">
                                {formatearNombreClientePedido(pedido)}
                              </h2>
                              <div
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: 'flex-end',
                                  flexShrink: 0,
                                  gap: '0.15rem',
                                }}
                              >
                                {pedido.folio !== null && (
                                  <span
                                    style={{
                                      fontSize: '0.75rem',
                                      fontWeight: 500,
                                      color: '#64748b',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {pedido.folio}
                                  </span>
                                )}
                                <time
                                  className="pedido-hora"
                                  dateTime={pedido.created_at}
                                >
                                  {formatearHoraPedido(pedido.created_at)}
                                </time>
                              </div>
                            </div>
                            <DesglosePedido
                              pedido={pedido}
                              productos={productos}
                              variantesCtx={variantesCtx}
                            />
                            {etiquetaFormaPago(pedido.forma_pago) && (
                              <p className="pedido-forma-pago">
                                Forma de pago: {etiquetaFormaPago(pedido.forma_pago)}
                              </p>
                            )}
                            <span className="status-badge status-entregado">
                              Venta completada
                            </span>
                            <div className="tarjeta-acciones">
                              <button
                                type="button"
                                className={`editar-btn${claseBotonVentaJornadaCerrada}`}
                                disabled={otroEditando}
                                onClick={() => intentarEditarVentaCaja(pedido)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className={`eliminar-btn${claseBotonVentaJornadaCerrada}`}
                                disabled={otroEditando}
                                onClick={() => intentarEliminarVentaCaja(pedido)}
                              >
                                Eliminar
                              </button>
                            </div>
                          </article>
                        );
                      })}
            </div>
          )}
        </div>
      );
    });
  };

  return (
    <div className="dashboard">
      {seccion === 'catalogo' ? (
        <DashboardHeaderReservaMovil nombreNegocio={nombreNegocio} />
      ) : (
      <header className="dashboard-header">
        <div className="dashboard-header-inner">
          <div className="header-top" style={{ marginBottom: '0.5rem' }}>
            <div style={estiloContenedorNombreNegocioHeader()}>
              <h1 style={estiloNombreNegocioTituloPrincipal(esMobileDashboard)}>
                {nombreNegocio || '—'}
              </h1>
            </div>
          </div>
          <div className="header-jornada-estado" aria-live="polite">
            {cargandoJornada ? (
              <p className="header-jornada-texto">Cargando estado de jornada...</p>
            ) : (
              <>
                <div className="header-jornada-info">
                  <span
                    className={`header-jornada-indicador${
                      jornadaAbierta ? ' header-jornada-indicador-abierta' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <p className="header-jornada-texto">
                    {jornadaAbierta
                      ? 'Jornada abierta'
                      : errorJornada
                        ? 'No se pudo verificar la jornada'
                        : 'Jornada cerrada'}
                  </p>
                </div>
                {puedeGestionarJornadaDashboard ? (
                  jornadaAbierta ? (
                    <button
                      type="button"
                      className="header-jornada-btn"
                      onClick={solicitarCerrarJornada}
                      disabled={accionJornadaEnProgreso}
                    >
                      {accionJornadaEnProgreso ? 'Cerrando...' : 'Cerrar jornada'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="header-jornada-btn"
                      onClick={handleAbrirJornada}
                      disabled={accionJornadaEnProgreso}
                    >
                      {accionJornadaEnProgreso ? 'Abriendo...' : 'Abrir jornada'}
                    </button>
                  )
                ) : null}
              </>
            )}
            {errorJornada ? (
              <p className="header-jornada-error" role="alert">
                {errorJornada}
              </p>
            ) : null}
          </div>
          {errorPedidos ? (
            <p className="header-jornada-error" role="alert">
              {errorPedidos}
            </p>
          ) : null}
          {puedeVerVentasTotalesDashboard ? (
            errorJornada ? (
              <p className="header-jornada-error" role="alert">
                {errorJornada}
              </p>
            ) : jornadaAbierta ? (
              cargandoPedidos ? (
                <p className="header-jornada-cerrada-mensaje" role="status">
                  Cargando ventas...
                </p>
              ) : errorPedidos ? null : (
          <div className="header-stats">
            <div className="header-stat header-stat-principal">
              <span className="header-stat-label">Ventas de la jornada</span>
              <span className="header-stat-fecha">
                {formatearEncabezadoGrupoJornada(jornadaAbierta)}
              </span>
              <div className="header-stat-total-con-ojo">
                <span className="header-stat-value header-stat-value-total">
                  {visibles ? (
                    formatearMontoOcultable(true, totalVentasHoyTotal)
                  ) : (
                    <>
                      <span aria-hidden="true">
                        {formatearMontoOcultable(false, totalVentasHoyTotal)}
                      </span>
                      <span className="boton-ojo-montos-sr-only">Montos ocultos</span>
                    </>
                  )}
                </span>
                <BotonOjoMontos visibles={visibles} onAlternar={alternar} />
              </div>
              {renderDesgloseVentasHeader(
                modosVisibles.filter(({ value }) =>
                  MODOS_DESGLOSE_HEADER_PRESENCIAL.includes(value)
                ),
                totalVentasHoyPorModo,
                'header-stat-desglose',
                visibles
              )}
              {renderDesgloseVentasHeader(
                modosVisibles.filter(({ value }) =>
                  MODOS_DESGLOSE_HEADER_ENTREGA.includes(value)
                ),
                totalVentasHoyPorModo,
                'header-stat-desglose header-stat-desglose-whatsapp',
                visibles
              )}
              <div className="header-acciones-caja">
                <button
                  type="button"
                  className="header-retiro-btn"
                  onClick={abrirModalFondoFijo}
                >
                  Fondo fijo
                </button>
                <button
                  type="button"
                  className="header-retiro-btn"
                  onClick={abrirModalRetiro}
                >
                  Retiro de efectivo
                </button>
                <button
                  type="button"
                  className="header-retiro-btn"
                  onClick={abrirModalArqueo}
                >
                  Arqueo de caja
                </button>
              </div>
            </div>
          </div>
              )
            ) : (
              <p className="header-jornada-cerrada-mensaje" role="status">
                Abre una jornada para empezar a vender
              </p>
            )
          ) : null}
        </div>
        <BotonCerrarSesion />
      </header>
      )}

      {modalConfirmarCerrarJornadaAbierto ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarModalConfirmarCerrarJornada}
          role="presentation"
        >
          <div
            className="retiro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cerrar-jornada-modal-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="cerrar-jornada-modal-titulo" className="retiro-modal-titulo">
              ¿Cerrar la jornada?
            </h2>
            <p className="arqueo-modal-descripcion">
              Esto bloqueará nuevas ventas hasta que se abra una jornada nueva. No se puede
              deshacer.
            </p>
            <div className="retiro-modal-acciones">
              <button
                type="button"
                className="retiro-modal-cancelar"
                onClick={cerrarModalConfirmarCerrarJornada}
                disabled={accionJornadaEnProgreso}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="retiro-modal-guardar"
                onClick={confirmarCerrarJornada}
                disabled={accionJornadaEnProgreso}
              >
                {accionJornadaEnProgreso ? 'Cerrando...' : 'Sí, cerrar jornada'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {dialogoEliminarCatalogo ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarDialogoEliminarCatalogo}
          role="presentation"
        >
          <div
            className="retiro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="eliminar-catalogo-modal-titulo"
            aria-describedby="eliminar-catalogo-modal-mensaje"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="eliminar-catalogo-modal-titulo" className="retiro-modal-titulo">
              {dialogoEliminarCatalogo.modo === 'confirmar' ? 'Eliminar' : 'No se puede eliminar'}
            </h2>
            {dialogoEliminarCatalogo.modo === 'confirmar' ? (
              <p id="eliminar-catalogo-modal-mensaje" className="arqueo-modal-descripcion">
                {dialogoEliminarCatalogo.mensaje}
              </p>
            ) : (
              <>
                <p
                  id="eliminar-catalogo-modal-mensaje"
                  className="retiro-modal-error"
                  role="alert"
                >
                  {dialogoEliminarCatalogo.mensaje}
                </p>
                {dialogoEliminarCatalogo.tipo === 'producto' && errorProductoActivo ? (
                  <p className="retiro-modal-error" role="alert">
                    {errorProductoActivo}
                  </p>
                ) : null}
              </>
            )}
            <div className="retiro-modal-acciones">
              {dialogoEliminarCatalogo.modo === 'confirmar' ? (
                <>
                  <button
                    type="button"
                    className="retiro-modal-cancelar"
                    onClick={cerrarDialogoEliminarCatalogo}
                    disabled={eliminandoCatalogo}
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    className="retiro-modal-guardar"
                    onClick={() => {
                      void confirmarEliminarCatalogo();
                    }}
                    disabled={eliminandoCatalogo}
                  >
                    {eliminandoCatalogo ? 'Eliminando...' : 'Eliminar'}
                  </button>
                </>
              ) : (
                <>
                  {puedeDesactivarProductoDesdeAviso ? (
                    <button
                      type="button"
                      className="boton-toggle-activo"
                      onClick={() => {
                        void desactivarProductoDesdeAviso();
                      }}
                    >
                      Desactivar
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="retiro-modal-cancelar"
                    onClick={cerrarDialogoEliminarCatalogo}
                  >
                    Cerrar
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {modalMesasAbiertasJornadaAbierto ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarModalMesasAbiertasJornada}
          role="presentation"
        >
          <div
            className="retiro-modal jornada-mesas-abiertas-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mesas-abiertas-jornada-modal-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="mesas-abiertas-jornada-modal-titulo" className="retiro-modal-titulo">
              No se puede cerrar la jornada
            </h2>
            <p className="arqueo-modal-descripcion">
              {mesasAbiertasBloqueoJornada.length === 1
                ? 'Hay 1 mesa abierta que debe cobrarse o cerrarse primero:'
                : `Hay ${mesasAbiertasBloqueoJornada.length} mesas abiertas que deben cobrarse o cerrarse primero:`}
            </p>
            <ul className="jornada-mesas-abiertas-lista">
              {mesasAbiertasBloqueoJornada.map((mesa) => (
                <li key={mesa.id}>
                  Mesa {mesa.numero_mesa} (abierta desde{' '}
                  {formatearHoraJornada(mesa.abierta_en)})
                </li>
              ))}
            </ul>
            <div className="retiro-modal-acciones">
              <button
                type="button"
                className="retiro-modal-guardar"
                onClick={cerrarModalMesasAbiertasJornada}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {modalArqueoBloqueadoAbierto ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarModalArqueoBloqueado}
          role="presentation"
        >
          <div
            className="retiro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="arqueo-bloqueado-modal-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="arqueo-bloqueado-modal-titulo" className="retiro-modal-titulo">
              Arqueo de caja
            </h2>
            <p className="retiro-modal-error" role="alert">
              {mensajeArqueoBloqueado}
            </p>
            <div className="retiro-modal-acciones">
              <button
                type="button"
                className="retiro-modal-cancelar"
                onClick={cerrarModalArqueoBloqueado}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {modalRetiroBloqueadoAbierto ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarModalRetiroBloqueado}
          role="presentation"
        >
          <div
            className="retiro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="retiro-bloqueado-modal-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="retiro-bloqueado-modal-titulo" className="retiro-modal-titulo">
              Retiro de efectivo
            </h2>
            <p className="retiro-modal-error" role="alert">
              {mensajeRetiroBloqueado}
            </p>
            <div className="retiro-modal-acciones">
              <button
                type="button"
                className="retiro-modal-cancelar"
                onClick={cerrarModalRetiroBloqueado}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {modalPedidoBloqueadoArqueoAbierto ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarModalPedidoBloqueadoArqueo}
          role="presentation"
        >
          <div
            className="retiro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pedido-bloqueado-arqueo-modal-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="pedido-bloqueado-arqueo-modal-titulo" className="retiro-modal-titulo">
              {tituloPedidoBloqueadoArqueo}
            </h2>
            <p className="retiro-modal-error" role="alert">
              {mensajePedidoBloqueadoArqueo}
            </p>
            <div className="retiro-modal-acciones">
              <button
                type="button"
                className="retiro-modal-cancelar"
                onClick={cerrarModalPedidoBloqueadoArqueo}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {modalRetiroAbierto ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarModalRetiro}
          role="presentation"
        >
          <div
            className="retiro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="retiro-modal-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="retiro-modal-titulo" className="retiro-modal-titulo">
              Retiro de efectivo
            </h2>
            <form onSubmit={solicitarAutorizacionGuardarRetiro}>
              <div className="retiro-modal-campo">
                <label htmlFor="retiro-monto">Monto</label>
                <input
                  id="retiro-monto"
                  name="monto"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={retiroForm.monto}
                  onChange={handleRetiroFormChange}
                  required
                />
              </div>
              <div className="retiro-modal-campo">
                <label htmlFor="retiro-motivo">Motivo</label>
                <input
                  id="retiro-motivo"
                  name="motivo"
                  type="text"
                  value={retiroForm.motivo}
                  onChange={handleRetiroFormChange}
                  required
                />
              </div>
              {errorRetiro ? (
                <p className="retiro-modal-error" role="alert">
                  {errorRetiro}
                </p>
              ) : null}
              <div className="retiro-modal-acciones">
                <button
                  type="button"
                  className="retiro-modal-cancelar"
                  onClick={cerrarModalRetiro}
                  disabled={guardandoRetiro}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="retiro-modal-guardar"
                  disabled={!retiroFormValido || guardandoRetiro || !negocioId}
                >
                  {guardandoRetiro ? 'Guardando...' : 'Guardar retiro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ModalAutorizacionPin
        visible={modalAutorizacionPinRetiroAbierto}
        titulo="Autoriza el retiro de efectivo"
        onClose={cerrarAutorizacionPinRetiro}
        onAutorizado={onAutorizadoRetiro}
      />

      {modalFondoFijoAbierto ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarModalFondoFijo}
          role="presentation"
        >
          <div
            className="retiro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fondo-fijo-modal-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="fondo-fijo-modal-titulo" className="retiro-modal-titulo">
              Fondo fijo
            </h2>
            {cargandoFondoFijoDatos ? (
              <p className="arqueo-modal-cargando">Cargando fondo fijo del día...</p>
            ) : fondoFijoHoyId ? (
              <>
                <p className="arqueo-modal-descripcion">
                  Fondo fijo registrado hoy: {formatearMoneda(fondoFijoDelDia)}
                </p>
                {errorFondoFijo ? (
                  <p className="retiro-modal-error" role="alert">
                    {errorFondoFijo}
                  </p>
                ) : null}
                {confirmarEliminarFondoFijo ? (
                  <div className="retiro-modal-acciones">
                    <p className="arqueo-modal-descripcion">¿Eliminar el fondo fijo de hoy?</p>
                    <button
                      type="button"
                      className="retiro-modal-cancelar"
                      onClick={() => setConfirmarEliminarFondoFijo(false)}
                      disabled={guardandoFondoFijo}
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      className="retiro-modal-guardar"
                      onClick={handleEliminarFondoFijo}
                      disabled={guardandoFondoFijo || !negocioId}
                    >
                      {guardandoFondoFijo ? 'Eliminando...' : 'Confirmar'}
                    </button>
                  </div>
                ) : (
                  <div className="retiro-modal-acciones">
                    <button
                      type="button"
                      className="retiro-modal-cancelar"
                      onClick={cerrarModalFondoFijo}
                      disabled={guardandoFondoFijo}
                    >
                      Cerrar
                    </button>
                    <button
                      type="button"
                      className="retiro-modal-guardar"
                      onClick={solicitarAutorizacionEliminarFondoFijo}
                      disabled={guardandoFondoFijo || !negocioId}
                    >
                      Eliminar
                    </button>
                  </div>
                )}
              </>
            ) : (
              <form onSubmit={solicitarAutorizacionGuardarFondoFijo}>
                <div className="retiro-modal-campo">
                  <label htmlFor="fondo-fijo-monto">Monto</label>
                  <input
                    id="fondo-fijo-monto"
                    name="monto"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={fondoFijoForm.monto}
                    onChange={handleFondoFijoFormChange}
                    required
                  />
                </div>
                {errorFondoFijo ? (
                  <p className="retiro-modal-error" role="alert">
                    {errorFondoFijo}
                  </p>
                ) : null}
                <div className="retiro-modal-acciones">
                  <button
                    type="button"
                    className="retiro-modal-cancelar"
                    onClick={cerrarModalFondoFijo}
                    disabled={guardandoFondoFijo}
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="retiro-modal-guardar"
                    disabled={!fondoFijoFormValido || guardandoFondoFijo || !negocioId}
                  >
                    {guardandoFondoFijo ? 'Guardando...' : 'Guardar'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      ) : null}

      <ModalAutorizacionPin
        visible={modalAutorizacionPinFondoFijoAbierto}
        titulo={tituloAutorizacionPinFondoFijo}
        onClose={cerrarAutorizacionPinFondoFijo}
        onAutorizado={onAutorizadoFondoFijo}
      />

      {modalArqueoAbierto ? (
        <div
          className="retiro-modal-overlay"
          onClick={cerrarModalArqueo}
          role="presentation"
        >
          <div
            className="retiro-modal arqueo-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="arqueo-modal-titulo"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="arqueo-modal-titulo" className="retiro-modal-titulo">
              Arqueo de caja
            </h2>
            <p className="arqueo-modal-descripcion">
              Ventas totales de la jornada (neto, sin propina):{' '}
              {formatearMoneda(totalVentasHoyTotal)}
            </p>
            <p className="arqueo-modal-descripcion">
              Total cobrado (venta neta + propinas):{' '}
              {formatearMoneda(totalCobradoInformativoDelDia)}
            </p>
            <p className="arqueo-modal-descripcion">
              Fondo fijo del día: {formatearMoneda(fondoFijoDelDia)} | Retiros del día:{' '}
              {formatearMoneda(retirosDelDia)}
            </p>
            <p className="arqueo-modal-descripcion">
              Propinas del día: {formatearMoneda(propinasDelDiaMesas)} | Descuentos del día:{' '}
              {formatearMoneda(descuentosDelDiaMesas)}
            </p>
            {promocionesDelDia > 0 ? (
              <p className="arqueo-modal-descripcion">
                Promociones del día: {formatearMoneda(promocionesDelDia)}
              </p>
            ) : null}
            {cargandoArqueoDatos ? (
              <p className="arqueo-modal-cargando">Calculando datos del día...</p>
            ) : (
            <form onSubmit={solicitarAutorizacionGuardarArqueo}>
              <div className="arqueo-modal-tabla">
                <div className="arqueo-modal-tabla-encabezado">
                  <span>Forma</span>
                  <span>Sistema</span>
                  <span>Contado</span>
                  <span>Diferencia</span>
                </div>
                {FORMAS_PAGO.map(({ value, label }) => {
                  const sistema = arqueoSistema[value];
                  const contado = Number.parseFloat(arqueoContado[value]);
                  const diferencia =
                    arqueoContado[value] === '' || !Number.isFinite(contado)
                      ? null
                      : redondearMoneda(contado - sistema);
                  const diferenciaFmt =
                    diferencia == null ? null : formatearDiferenciaArqueo(diferencia);

                  return (
                    <div key={value} className="arqueo-modal-fila">
                      <label htmlFor={`arqueo-contado-${value}`}>{label}</label>
                      <span className="arqueo-modal-sistema">{formatearMoneda(sistema)}</span>
                      <div className="arqueo-modal-contado">
                        <input
                          id={`arqueo-contado-${value}`}
                          type="text"
                          inputMode="decimal"
                          value={
                            arqueoContadoCampoEnfocado === value
                              ? arqueoContado[value]
                              : formatearContadoArqueoInput(arqueoContado[value])
                          }
                          onFocus={() => handleArqueoContadoFocus(value)}
                          onBlur={() => handleArqueoContadoBlur(value)}
                          onChange={(e) => handleArqueoContadoChange(value, e.target.value)}
                          disabled={guardandoArqueo}
                          required
                        />
                      </div>
                      <span className={diferenciaFmt?.clase || 'arqueo-modal-diferencia'}>
                        {diferenciaFmt?.texto || '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="arqueo-modal-totales">
                <div className="arqueo-modal-total-fila">
                  <span>Total sistema</span>
                  <strong>{formatearMoneda(arqueoSistema.total)}</strong>
                </div>
                <div className="arqueo-modal-total-fila">
                  <span>Total contado</span>
                  <strong>
                    {arqueoContadoValido
                      ? formatearMoneda(totalArqueoContado)
                      : '—'}
                  </strong>
                </div>
                <div className="arqueo-modal-total-fila">
                  <span>Diferencia total</span>
                  <strong
                    className={formatearDiferenciaArqueo(diferenciaArqueoTotal).clase}
                  >
                    {arqueoContadoValido
                      ? formatearDiferenciaArqueo(diferenciaArqueoTotal).texto
                      : '—'}
                  </strong>
                </div>
              </div>
              {errorArqueo ? (
                <p className="retiro-modal-error" role="alert">
                  {errorArqueo}
                </p>
              ) : null}
              <div className="retiro-modal-acciones">
                <button
                  type="button"
                  className="retiro-modal-cancelar"
                  onClick={cerrarModalArqueo}
                  disabled={guardandoArqueo}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="retiro-modal-guardar"
                  disabled={
                    !arqueoContadoValido ||
                    guardandoArqueo ||
                    cargandoArqueoDatos ||
                    !negocioId ||
                    !jornadaAbierta?.id ||
                    diferenciaArqueoTotal !== 0 ||
                    totalArqueoContado <= 0
                  }
                >
                  {guardandoArqueo ? 'Guardando...' : 'Guardar arqueo'}
                </button>
              </div>
              {totalArqueoContado <= 0 ? (
                <p
                  className="retiro-modal-error"
                  role="alert"
                  style={{ textAlign: 'center', marginTop: '0.75rem' }}
                >
                  Debes ingresar los montos contados antes de guardar el arqueo.
                </p>
              ) : null}
              {diferenciaArqueoTotal !== 0 ? (
                <p
                  className="retiro-modal-error"
                  role="alert"
                  style={{ textAlign: 'center', marginTop: '0.75rem' }}
                >
                  La diferencia debe ser $0.00 para guardar el arqueo.
                </p>
              ) : null}
            </form>
            )}
          </div>
        </div>
      ) : null}

      <ModalAutorizacionPin
        visible={modalAutorizacionPinArqueoAbierto}
        titulo="Autoriza el arqueo de caja"
        onClose={cerrarAutorizacionPinArqueo}
        onAutorizado={onAutorizadoArqueo}
      />

      <ModalAutorizacionPin
        visible={modalAutorizacionPinPedidoAbierto}
        titulo={tituloModalAutorizacionPinPedido}
        onClose={cerrarAutorizacionPinPedido}
        onAutorizado={onAutorizadoPedido}
      />

      <main className="dashboard-main">
        <DashboardNav activo={seccion} rol={rol} />

        {seccion === 'pedidos' && (
          <>
            <nav className="modo-nav">
              {modosVisibles.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`modo-btn${modo === value ? ' activo' : ''}`}
                  onClick={() => cambiarModo(value)}
                >
                  {label}
                </button>
              ))}
            </nav>

            {resumenVenta && esModoPresencial && !enModoEdicion && (
              <section className="venta-resumen">
                <h3 className="venta-resumen-titulo">Venta registrada</h3>
                <p className="venta-resumen-cliente">
                  Cliente:{' '}
                  {formatearNombreClientePedido({
                    cliente: CLIENTE_PUBLICO,
                    referencia: resumenVenta.referencia,
                  })}
                </p>
                {etiquetaFormaPago(resumenVenta.formaPago) && (
                  <p className="venta-resumen-forma-pago">
                    Forma de pago: {etiquetaFormaPago(resumenVenta.formaPago)}
                  </p>
                )}
                <p className="venta-resumen-productos">{resumenVenta.producto}</p>
                <p className="venta-resumen-total">
                  Total: {formatearMoneda(resumenVenta.total)}
                </p>
                <button
                  type="button"
                  className="guardar-btn"
                  onClick={() => {
                    setResumenVenta(null);
                    resetFormPedido('presencial');
                  }}
                >
                  Nueva venta
                </button>
              </section>
            )}

            <section className="pedido-formulario" ref={pedidoFormularioRef}>
              {esModoMesas ? (
                <VistaMesas
                  productos={productos}
                  productosOrdenados={productosOrdenados}
                  frecuenciaCategorias={frecuenciaCategoriasPedidos}
                  frecuenciaLista={frecuenciaLista}
                  variantesCtx={variantesCtx}
                  negocioId={negocioId}
                  usuarioId={usuario?.id}
                  rol={rol}
                  jornadaAbierta={jornadaAbierta}
                  numeroMesas={numeroMesasNegocio}
                />
              ) : esModoMostrador ? (
                <VistaMostrador
                  productos={productos}
                  productosOrdenados={productosOrdenados}
                  frecuenciaCategorias={frecuenciaCategoriasPedidos}
                  frecuenciaLista={frecuenciaLista}
                  variantesCtx={variantesCtx}
                  negocioId={negocioId}
                  usuarioId={usuario?.id}
                  jornadaAbierta={jornadaAbierta}
                />
              ) : esModoWhatsapp ? (
                <VistaRecogerDomicilio
                  productos={productos}
                  productosOrdenados={productosOrdenados}
                  frecuenciaCategorias={frecuenciaCategoriasPedidos}
                  frecuenciaLista={frecuenciaLista}
                  variantesCtx={variantesCtx}
                  negocioId={negocioId}
                  usuarioId={usuario?.id}
                  jornadaAbierta={jornadaAbierta}
                  pedidos={pedidos}
                  setPedidos={setPedidos}
                />
              ) : (
                <>
              <h2 className="formulario-titulo">
                {enModoEdicion ? 'Editar pedido' : 'Nueva venta'}
              </h2>
              <form className="formulario-pedido" onSubmit={handleSubmit}>
                <div className="formulario formulario-cabecera">
                  <div className="formulario-campo">
                    <label htmlFor="cliente">Cliente</label>
                    <input
                      id="cliente"
                      name="cliente"
                      type="text"
                      value={CLIENTE_PUBLICO}
                      onChange={handleFormChange}
                      readOnly
                      required
                    />
                  </div>
                  <div className="formulario-campo">
                    <label htmlFor="referencia">Referencia / Nombre</label>
                    <input
                      id="referencia"
                      name="referencia"
                      type="text"
                      placeholder="Opcional"
                      value={formCaptura.referencia}
                      onChange={handleFormChange}
                    />
                  </div>
                  <div className="formulario-campo">
                    <label htmlFor="formaPago">Forma de pago</label>
                    <select
                      id="formaPago"
                      name="formaPago"
                      value={formCaptura.formaPago}
                      onChange={handleFormChange}
                    >
                      {FORMAS_PAGO.filter((forma) => forma.value !== 'link_pago').map(
                        (forma) => (
                          <option key={forma.value} value={forma.value}>
                            {forma.label}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </div>

                {carrito.avisoAgregarProducto ? (
                  <p className="formulario-error-guardar" role="alert">
                    {carrito.avisoAgregarProducto}
                  </p>
                ) : null}
                {productos.length > 0 && (
                  <SelectorProductosPedidoConModal
                    productos={productosOrdenados}
                    variantesCtx={variantesCtx}
                    frecuenciaCategorias={frecuenciaCategoriasPedidos}
                    frecuenciaLista={frecuenciaLista}
                    categoriaActiva={carrito.categoriaPedidoActiva}
                    onCategoriaChange={carrito.setCategoriaPedidoActiva}
                    onAgregarDirecto={carrito.agregarProductoAlPedido}
                    onConfirmarLinea={carrito.agregarLineaConVariantes}
                  />
                )}

                <PedidoLineasCarrito
                  lineas={carrito.lineasPedidoConProducto}
                  productos={productos}
                  variantesCtx={variantesCtx}
                  totalPedido={carrito.totalPedido}
                  colapsablePorDefecto={false}
                  onAjustarCantidad={carrito.ajustarCantidadLinea}
                  onActualizarCantidad={carrito.actualizarCantidadLinea}
                  onEliminarLinea={carrito.eliminarLinea}
                  onCambiarVariante={carrito.cambiarVarianteLinea}
                >
                  {!enModoEdicion ? (
                    <CajaPagoEfectivo
                      formaPago={carrito.form.formaPago}
                      pagoRecibido={carrito.pagoRecibido}
                      onPagoRecibidoChange={carrito.setPagoRecibido}
                      pagoValido={pagoValido}
                      pagoInsuficiente={pagoInsuficiente}
                      cambio={cambio}
                    />
                  ) : null}
                  <div className="pedido-acciones-principales">
                    {enModoEdicion ? (
                      <button
                        type="button"
                        className="limpiar-pedido-btn"
                        onClick={cancelarEdicionPedido}
                        disabled={guardandoEdicionPedido}
                      >
                        Cancelar
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="limpiar-pedido-btn"
                        onClick={limpiarPedidoCaptura}
                      >
                        Limpiar pedido
                      </button>
                    )}
                    <button
                      type="submit"
                      className="guardar-btn"
                      disabled={
                        productos.length === 0 ||
                        carrito.totalPedido <= 0 ||
                        guardandoEdicionPedido ||
                        !jornadaAbierta
                      }
                    >
                      {enModoEdicion
                        ? guardandoEdicionPedido
                          ? 'Guardando...'
                          : 'Guardar cambios'
                        : 'Registrar venta'}
                    </button>
                  </div>
                  {!jornadaAbierta ? (
                    <p className="header-jornada-cerrada-mensaje" role="status">
                      {MENSAJE_JORNADA_CERRADA_REGISTRAR_VENTAS}
                    </p>
                  ) : null}
                  {errorGuardarPedido ? (
                    <p className="formulario-error-guardar" role="alert">
                      {errorGuardarPedido}
                    </p>
                  ) : null}
                </PedidoLineasCarrito>
              </form>
              {productos.length === 0 && (
                <p className="formulario-aviso">
                  Agrega productos en la sección Catálogo de productos para crear pedidos.
                </p>
              )}
                </>
              )}
            </section>

            {esModoPresencial && (
            <>
            {jornadaAbierta?.id ? (
              <p className="filtro-fecha-total dashboard-filtros-jornada-actual" role="status">
                Mostrando ventas de la jornada actual
              </p>
            ) : null}

            <section className="dashboard-lista">
              {pedidosModoActual.length === 0 && pedidosFiltradosPresencial.length === 0 ? (
                <p className="dashboard-vacio">No hay ventas registradas aún</p>
              ) : (
                renderPedidosLista(
                  pedidosAgrupadosPresencial,
                  'todos',
                  pedidosPorFecha.length
                )
              )}
            </section>
            </>
            )}
          </>
        )}

        {seccion === 'catalogo' && (
          <>
            <nav className="catalogo-nav">
              {catalogoTabs.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={`catalogo-tab${catalogoTab === value ? ' activo' : ''}`}
                  onClick={() => {
                    setCatalogoTab(value);
                    resetProductoForm();
                    resetVarianteForm();
                    resetCategoriaVarianteForm();
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>

            {catalogoTab === 'promociones' && (
              <VistaPromocionesCatalogo negocioId={negocioId} productos={productos} />
            )}

            {catalogoTab === 'productos' && (
              <>
                <section className="pedido-formulario">
                  <>
                    <h2 className="formulario-titulo">
                      {editandoProductoId ? 'Editar producto' : 'Agregar producto'}
                    </h2>
                    <form
                      className="formulario"
                      onSubmit={handleProductoSubmit}
                      aria-busy={cargandoEdicionProducto}
                    >
                        {cargandoEdicionProducto ? (
                          <p className="producto-formulario-cargando" role="status">
                            Cargando datos del producto...
                          </p>
                        ) : null}
                        <fieldset
                          disabled={cargandoEdicionProducto}
                          className="producto-formulario-campos"
                        >
                        <div className="formulario-campo">
                          <label htmlFor="nombre">Nombre</label>
                          <input
                            id="nombre"
                            name="nombre"
                            type="text"
                            value={productoForm.nombre}
                            onChange={handleProductoFormChange}
                            required
                          />
                        </div>
                        <div className="formulario-campo">
                          <label htmlFor="precio">
                            {etiquetaCampoPrecioCatalogo(productoForm.unidadVenta)}
                          </label>
                          <input
                            id="precio"
                            name="precio"
                            type="number"
                            min="0"
                            step="0.01"
                            value={productoForm.precio}
                            onChange={handleProductoFormChange}
                            required
                          />
                        </div>
                        <fieldset className="producto-unidad-venta">
                          <legend className="producto-unidad-venta-titulo">Unidad de venta</legend>
                          <div className="producto-unidad-venta-opciones">
                            {OPCIONES_UNIDAD_VENTA.map((opcion) => (
                              <label key={opcion.value} className="producto-unidad-venta-opcion">
                                <input
                                  type="radio"
                                  name="unidadVenta"
                                  value={opcion.value}
                                  checked={productoForm.unidadVenta === opcion.value}
                                  onChange={handleProductoFormChange}
                                />
                                <span>{opcion.label}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                        <div className="formulario-campo">
                          <label htmlFor="categoria">Categoría</label>
                          <input
                            id="categoria"
                            name="categoria"
                            type="text"
                            value={productoForm.categoria}
                            onChange={handleProductoFormChange}
                          />
                        </div>
                        <div className="formulario-campo">
                          <label htmlFor="cocina">Cocina</label>
                          <select
                            id="cocina"
                            name="cocina"
                            value={productoForm.cocina}
                            onChange={handleProductoFormChange}
                          >
                            {COCINAS_OPCIONES.map((opcion) => (
                              <option key={opcion.value} value={opcion.value}>
                                {opcion.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <SelectorDisponibilidadProducto
                          value={productoForm}
                          disabled={cargandoEdicionProducto}
                          onChange={(parcial) => {
                            setProductoDisponibilidadError(null);
                            setProductoForm((prev) => ({ ...prev, ...parcial }));
                          }}
                        />
                        {productoDisponibilidadError ? (
                          <p className="formulario-error-guardar" role="alert">
                            {productoDisponibilidadError}
                          </p>
                        ) : null}
                        {asignacionVariantesProducto.categorias.length > 0 && (
                        <fieldset className="producto-variantes-activas">
                          <legend className="producto-variantes-activas-titulo">
                            Variantes disponibles para este producto
                          </legend>
                          <p className="producto-variantes-activas-descripcion">
                            Activa las categorías de variantes y elige qué opciones puede escoger el
                            cliente.
                          </p>
                          <div className="producto-variantes-activas-categorias">
                            {asignacionVariantesProducto.categorias.map((categoria) => {
                              const categoriaId = String(categoria.id);
                              const itemsCatalogo = ordenarItemsVariantes(
                                (catalogosVariantes[categoriaId] || []).filter(
                                  (item) =>
                                    !negocioId ||
                                    item?.negocio_id == null ||
                                    item.negocio_id === negocioId
                                )
                              );
                              const itemsOfrecidos = itemsOfrecidosEnProducto(
                                itemsCatalogo,
                                asignacionVariantesProducto.mapa[categoriaId] || []
                              );
                              const entry = productoForm.variantesActivas[categoriaId] || {
                                categoria: false,
                                items: [],
                              };

                              return (
                                <div key={categoriaId} className="producto-variantes-activas-grupo">
                                  <label className="producto-variantes-activas-categoria">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(entry.categoria)}
                                      onChange={() => toggleCategoriaVarianteProducto(categoriaId)}
                                      disabled={itemsOfrecidos.length === 0}
                                    />
                                    <span>
                                      {categoria.nombre}
                                      {categoria.activo === false ? ' — inactivo' : ''}
                                    </span>
                                  </label>
                                  {entry.categoria && itemsOfrecidos.length > 0 && (
                                    <div className="producto-variantes-activas-items">
                                      {itemsOfrecidos.map((item) => (
                                        <label key={item.id} className="variante-opcion">
                                          <input
                                            type="checkbox"
                                            checked={entry.items.some(
                                              (id) => String(id) === String(item.id)
                                            )}
                                            onChange={() =>
                                              toggleItemVarianteProducto(categoriaId, item.id)
                                            }
                                          />
                                          <span>
                                            {item.nombre}
                                            {item.activo === false ? ' — inactivo' : ''}
                                            {Number(item.precio) > 0
                                              ? ` (+${formatearMoneda(item.precio)})`
                                              : ''}
                                          </span>
                                        </label>
                                      ))}
                                    </div>
                                  )}
                                  {entry.categoria && itemsOfrecidos.length === 0 && (
                                    <p className="producto-variantes-activas-vacio">
                                      No hay items en esta categoría todavía.
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </fieldset>
                        )}
                        {modulosNegocio.habilitar_inventario === true ? (
                          <div className="panel-clientes-subseccion producto-receta-inventario">
                            <h4 className="producto-receta-titulo">Receta</h4>
                            <p className="producto-variantes-activas-descripcion">
                              Insumos y cantidades que se descuentan al vender una unidad de
                              este producto.
                            </p>
                            {productoRecetaError ? (
                              <p className="panel-clientes-error">{productoRecetaError}</p>
                            ) : null}
                            {insumosDisponiblesReceta.length === 0 ? (
                              <p className="producto-variantes-activas-vacio">
                                No hay insumos activos. Agrégalos en Inventario → Catálogo de
                                insumos.
                              </p>
                            ) : null}
                            {(productoForm.recetaInsumos || []).map((fila, indice) => {
                              const insumoSeleccionado = insumosDisponiblesReceta.find(
                                (insumo) => String(insumo.id) === String(fila.insumo_id)
                              );

                              return (
                                <div
                                  key={`receta-${indice}`}
                                  className="panel-clientes-fila-extra producto-receta-fila"
                                >
                                  <label>
                                    Insumo
                                    <select
                                      value={fila.insumo_id || ''}
                                      onChange={(event) =>
                                        actualizarRecetaInsumoFila(
                                          indice,
                                          'insumo_id',
                                          event.target.value
                                        )
                                      }
                                    >
                                      <option value="">Seleccionar insumo…</option>
                                      {insumosDisponiblesReceta.map((insumo) => (
                                        <option key={insumo.id} value={insumo.id}>
                                          {insumo.nombre} ({insumo.unidad_medida})
                                          {insumo.activo === false ? ' — inactivo' : ''}
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label>
                                    Cantidad por producto
                                    {insumoSeleccionado
                                      ? ` (${insumoSeleccionado.unidad_medida})`
                                      : ''}
                                    <input
                                      type="number"
                                      min="0"
                                      step="any"
                                      value={fila.cantidad_por_producto}
                                      onChange={(event) =>
                                        actualizarRecetaInsumoFila(
                                          indice,
                                          'cantidad_por_producto',
                                          event.target.value
                                        )
                                      }
                                    />
                                  </label>
                                  <div className="panel-clientes-fila-extra-acciones">
                                    <button
                                      type="button"
                                      className="panel-clientes-eliminar-btn"
                                      onClick={() => quitarRecetaInsumoFila(indice)}
                                    >
                                      Quitar
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                            <button
                              type="button"
                              className="panel-clientes-secundario-btn"
                              onClick={agregarRecetaInsumoFila}
                              disabled={insumosDisponiblesReceta.length === 0}
                            >
                              Agregar insumo
                            </button>
                          </div>
                        ) : null}
                        <button
                          type="submit"
                          className="guardar-btn"
                          disabled={guardandoProducto || cargandoEdicionProducto}
                        >
                          {guardandoProducto
                            ? 'Guardando...'
                            : editandoProductoId
                              ? 'Guardar cambios'
                              : 'Agregar producto'}
                        </button>
                        </fieldset>
                        <button
                          type="button"
                          className="cancelar-btn"
                          onClick={resetProductoForm}
                          disabled={guardandoProducto}
                        >
                          Cancelar
                        </button>
                      </form>
                  </>
                </section>

                <section className="dashboard-lista">
                  <label className="catalogo-filtro-desactivados">
                    <input
                      type="checkbox"
                      checked={verProductosDesactivados}
                      onChange={(event) => setVerProductosDesactivados(event.target.checked)}
                    />
                    Ver desactivados ({cantidadProductosDesactivados})
                  </label>
                  {errorProductoActivo ? (
                    <p className="formulario-error-guardar" role="alert">
                      {errorProductoActivo}
                    </p>
                  ) : null}
                  {productosCatalogoVisibles.length === 0 ? (
                    <p className="dashboard-vacio">
                      {productos.length === 0
                        ? 'No hay productos en el catálogo'
                        : 'No hay productos activos en el catálogo'}
                    </p>
                  ) : (
                    <div className="catalogo-productos-agrupados">
                      {productosCatalogoPorCategoria.map((grupo) => (
                        <section
                          key={grupo.titulo}
                          className="catalogo-productos-grupo"
                          aria-labelledby={`catalogo-grupo-${grupo.titulo.replace(/\s+/g, '-')}`}
                        >
                          <h3
                            id={`catalogo-grupo-${grupo.titulo.replace(/\s+/g, '-')}`}
                            className="catalogo-productos-grupo-titulo"
                          >
                            {grupo.titulo}
                          </h3>
                          <div className="pedidos-grid">
                            {grupo.productos.map((producto) => (
                              <article
                                key={producto.id}
                                className={`pedido-tarjeta${
                                  producto.activo === false ? ' pedido-tarjeta-inactiva' : ''
                                }`}
                              >
                                <h2 className="pedido-cliente">{producto.nombre}</h2>
                                {describirDisponibilidad(producto) ? (
                                  <p className="catalogo-producto-disponibilidad-badge">
                                    Solo {describirDisponibilidad(producto)}
                                  </p>
                                ) : null}
                                {producto.categoria && (
                                  <p className="pedido-producto">{producto.categoria}</p>
                                )}
                                <p className="pedido-producto pedido-cocina">
                                  {etiquetaCocinaProducto(producto.cocina)}
                                </p>
                                {producto.activo === false && (
                                  <p className="pedido-producto">Inactivo</p>
                                )}
                                <p className="pedido-total">
                                  {formatearMoneda(producto.precio)}
                                  {etiquetaPrecioProducto(producto) === 'c/kg' ? ' /kg' : ''}
                                </p>
                                <div className="tarjeta-acciones">
                                  <button
                                    type="button"
                                    className="editar-btn"
                                    onClick={() => {
                                      void iniciarEdicionProducto(producto);
                                    }}
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="boton-toggle-activo"
                                    onClick={() => {
                                      void toggleProductoActivo(producto);
                                    }}
                                  >
                                    {producto.activo === false ? 'Activar' : 'Desactivar'}
                                  </button>
                                  <button
                                    type="button"
                                    className="eliminar-btn"
                                    onClick={() => {
                                      void eliminarProducto(producto);
                                    }}
                                    disabled={eliminandoCatalogo}
                                  >
                                    Eliminar
                                  </button>
                                </div>
                              </article>
                            ))}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {catalogoTab === TAB_CATEGORIAS_VARIANTES && (
              <>
                <section className="pedido-formulario">
                  <>
                    <h2 className="formulario-titulo">
                      {editandoCategoriaVarianteId
                        ? 'Editar categoría de variante'
                        : 'Agregar categoría de variante'}
                    </h2>
                    <form className="formulario" onSubmit={handleCategoriaVarianteSubmit}>
                      <div className="formulario-campo">
                        <label htmlFor="categoria-variante-nombre">Nombre</label>
                        <input
                          id="categoria-variante-nombre"
                          name="nombre"
                          type="text"
                          value={categoriaVarianteForm.nombre}
                          onChange={handleCategoriaVarianteFormChange}
                          required
                        />
                      </div>
                      <div className="formulario-campo">
                        <label htmlFor="categoria-variante-orden">Orden</label>
                        <input
                          id="categoria-variante-orden"
                          name="orden"
                          type="number"
                          min="0"
                          step="1"
                          value={categoriaVarianteForm.orden}
                          onChange={handleCategoriaVarianteFormChange}
                          required
                        />
                      </div>
                      <button
                        type="submit"
                        className="guardar-btn"
                        disabled={guardandoCategoriaVariante}
                      >
                        {guardandoCategoriaVariante
                          ? 'Guardando...'
                          : editandoCategoriaVarianteId
                            ? 'Guardar cambios'
                            : 'Agregar categoría'}
                      </button>
                      <button
                        type="button"
                        className="cancelar-btn"
                        onClick={resetCategoriaVarianteForm}
                      >
                        Cancelar
                      </button>
                    </form>
                  </>
                </section>

                <section className="dashboard-lista">
                  {categoriasVariantes.length === 0 ? (
                    <p className="dashboard-vacio">
                      No hay categorías de variantes configuradas
                    </p>
                  ) : (
                    <div className="pedidos-grid">
                      {[...categoriasVariantes]
                        .sort(
                          (a, b) =>
                            (a.orden ?? 0) - (b.orden ?? 0) ||
                            String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
                        )
                        .map((categoria) => (
                          <article key={categoria.id} className="pedido-tarjeta">
                            <h2 className="pedido-cliente">{categoria.nombre}</h2>
                            <p className="pedido-producto">Orden: {categoria.orden ?? 0}</p>
                            {categoria.activo === false && (
                              <p className="pedido-producto">Inactiva</p>
                            )}
                            <div className="tarjeta-acciones">
                              <button
                                type="button"
                                className="editar-btn"
                                onClick={() => iniciarEdicionCategoriaVariante(categoria)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="boton-toggle-activo"
                                onClick={() => toggleCategoriaVarianteActiva(categoria)}
                              >
                                {categoria.activo === false ? 'Activar' : 'Desactivar'}
                              </button>
                              <button
                                type="button"
                                className="eliminar-btn"
                                onClick={() => {
                                  void eliminarCategoriaVariante(categoria);
                                }}
                                disabled={eliminandoCatalogo}
                              >
                                Eliminar
                              </button>
                            </div>
                          </article>
                        ))}
                    </div>
                  )}
                </section>
              </>
            )}

            {categoriasVariantesActivas(categoriasVariantes).map((categoria) => {
              const categoriaId = String(categoria.id);
              if (catalogoTab !== categoriaId) return null;

              const items = ordenarItemsVariantes(catalogosVariantes[categoriaId] || []);
              const editandoActual =
                editandoVariante?.categoria === categoriaId ? editandoVariante.id : null;
              const nombreSingular = categoria.nombre.toLowerCase();

              return (
                <div key={categoriaId}>
                  <section className="pedido-formulario">
                    <>
                      <h2 className="formulario-titulo">
                        {editandoActual ? `Editar ${nombreSingular}` : `Agregar ${nombreSingular}`}
                      </h2>
                      <form
                        className="formulario"
                        onSubmit={(e) => handleVarianteSubmit(e, categoria.id)}
                        aria-busy={cargandoEdicionVariante}
                      >
                          {cargandoEdicionVariante ? (
                            <p className="producto-formulario-cargando" role="status">
                              Cargando datos del extra...
                            </p>
                          ) : null}
                          <fieldset
                            disabled={cargandoEdicionVariante}
                            className="producto-formulario-campos"
                          >
                          <div className="formulario-campo">
                            <label htmlFor={`${categoriaId}-nombre`}>Nombre</label>
                            <input
                              id={`${categoriaId}-nombre`}
                              name="nombre"
                              type="text"
                              value={varianteForm.nombre}
                              onChange={handleVarianteFormChange}
                              required
                            />
                          </div>
                          <div className="formulario-campo">
                            <label htmlFor={`${categoriaId}-precio`}>Precio adicional</label>
                            <input
                              id={`${categoriaId}-precio`}
                              name="precio"
                              type="number"
                              min="0"
                              step="0.01"
                              value={varianteForm.precio}
                              onChange={handleVarianteFormChange}
                              required
                            />
                          </div>
                          {modulosNegocio.habilitar_inventario === true ? (
                            <div className="panel-clientes-subseccion producto-receta-inventario">
                              <h4 className="producto-receta-titulo">Receta</h4>
                              <p className="producto-variantes-activas-descripcion">
                                Insumos y cantidades que se descuentan cada vez que un cliente
                                selecciona este extra.
                              </p>
                              {varianteRecetaError ? (
                                <p className="panel-clientes-error">{varianteRecetaError}</p>
                              ) : null}
                              {insumosDisponiblesVarianteReceta.length === 0 ? (
                                <p className="producto-variantes-activas-vacio">
                                  No hay insumos activos. Agrégalos en Inventario → Catálogo de
                                  insumos.
                                </p>
                              ) : null}
                              {(varianteForm.recetaInsumos || []).map((fila, indice) => {
                                const insumoSeleccionado = insumosDisponiblesVarianteReceta.find(
                                  (insumo) => String(insumo.id) === String(fila.insumo_id)
                                );

                                return (
                                  <div
                                    key={`variante-receta-${indice}`}
                                    className="panel-clientes-fila-extra producto-receta-fila"
                                  >
                                    <label>
                                      Insumo
                                      <select
                                        value={fila.insumo_id || ''}
                                        onChange={(event) =>
                                          actualizarVarianteRecetaInsumoFila(
                                            indice,
                                            'insumo_id',
                                            event.target.value
                                          )
                                        }
                                      >
                                        <option value="">Seleccionar insumo…</option>
                                        {insumosDisponiblesVarianteReceta.map((insumo) => (
                                          <option key={insumo.id} value={insumo.id}>
                                            {insumo.nombre} ({insumo.unidad_medida})
                                            {insumo.activo === false ? ' — inactivo' : ''}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <label>
                                      Cantidad por extra
                                      {insumoSeleccionado
                                        ? ` (${insumoSeleccionado.unidad_medida})`
                                        : ''}
                                      <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={fila.cantidad_por_extra}
                                        onChange={(event) =>
                                          actualizarVarianteRecetaInsumoFila(
                                            indice,
                                            'cantidad_por_extra',
                                            event.target.value
                                          )
                                        }
                                      />
                                    </label>
                                    <div className="panel-clientes-fila-extra-acciones">
                                      <button
                                        type="button"
                                        className="panel-clientes-eliminar-btn"
                                        onClick={() => quitarVarianteRecetaInsumoFila(indice)}
                                      >
                                        Quitar
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                              <button
                                type="button"
                                className="panel-clientes-secundario-btn"
                                onClick={agregarVarianteRecetaInsumoFila}
                                disabled={insumosDisponiblesVarianteReceta.length === 0}
                              >
                                Agregar insumo
                              </button>
                            </div>
                          ) : null}
                          <button
                            type="submit"
                            className="guardar-btn"
                            disabled={guardandoVariante || cargandoEdicionVariante}
                          >
                            {guardandoVariante
                              ? 'Guardando...'
                              : editandoActual
                                ? 'Guardar cambios'
                                : `Agregar ${nombreSingular}`}
                          </button>
                          </fieldset>
                          <button
                            type="button"
                            className="cancelar-btn"
                            onClick={resetVarianteForm}
                            disabled={guardandoVariante}
                          >
                            Cancelar
                          </button>
                        </form>
                    </>
                  </section>

                  <section className="dashboard-lista">
                    {items.length === 0 ? (
                      <p className="dashboard-vacio">
                        No hay items en {categoria.nombre.toLowerCase()}
                      </p>
                    ) : (
                      <div className="pedidos-grid">
                        {items.map((item) => (
                          <article key={item.id} className="pedido-tarjeta">
                            <h2 className="pedido-cliente">{item.nombre}</h2>
                            <p className="pedido-producto">Precio adicional</p>
                            {item.activo === false && (
                              <p className="pedido-producto">Inactivo</p>
                            )}
                            <p className="pedido-total">
                              {formatearMoneda(item.precio)}
                            </p>
                            <div className="tarjeta-acciones">
                              <button
                                type="button"
                                className="editar-btn"
                                onClick={() => {
                                  setCatalogoTab(categoriaId);
                                  void iniciarEdicionVariante(categoriaId, item);
                                }}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="boton-toggle-activo"
                                onClick={() => toggleItemVarianteActivo(categoriaId, item)}
                              >
                                {item.activo === false ? 'Activar' : 'Desactivar'}
                              </button>
                              <button
                                type="button"
                                className="eliminar-btn"
                                onClick={() => {
                                  void eliminarItemVariante(item);
                                }}
                                disabled={eliminandoCatalogo}
                              >
                                Eliminar
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              );
            })}
          </>
        )}
      </main>
    </div>
  );
}

function PersistirSeccionActiva() {
  const location = useLocation();

  useEffect(() => {
    const seccion = seccionDesdeRuta(location.pathname);
    if (seccion) {
      persistirSeccionActiva(seccion);
    }
  }, [location.pathname]);

  return null;
}

function RestaurarSeccionActiva() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, cargando } = useAuth();
  const seccionRestauradaRef = useRef(false);

  useEffect(() => {
    if (cargando || !session || seccionRestauradaRef.current) return;
    if (location.pathname !== '/') return;

    seccionRestauradaRef.current = true;

    const seccionGuardada = cargarSeccionActiva();
    const destino = rutaSeccionActiva(seccionGuardada);

    if (destino !== '/') {
      navigate(destino, { replace: true });
    }
  }, [cargando, session, location.pathname, navigate]);

  return null;
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RelojNegocioProvider>
          <ScrollArribaRutasPublicas />
          <PersistirSeccionActiva />
          <RestaurarSeccionActiva />
          <Routes>
          <Route path="/login" element={<VistaLogin />} />
          <Route path="/plataforma-comida" element={<VistaLandingComida />} />
          <Route
            path="/"
            element={
              <RutaInicio>
                <Dashboard />
              </RutaInicio>
            }
          />
          <Route
            path="/catalogo"
            element={
              <ProtectedRoute rolesPermitidos={['dueno', 'administrador']}>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/clientes"
            element={
              <ProtectedRoute
                rolesPermitidos={['dueno', 'administrador']}
                requiereHabilitarClientes
              >
                <VistaClientes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventario"
            element={
              <ProtectedRoute
                rolesPermitidos={['dueno', 'administrador', 'cajero']}
                requiereHabilitarInventario
              >
                <VistaInventario />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reportes"
            element={
              <ProtectedRoute rolesPermitidos={['dueno', 'administrador']}>
                <VistaReportes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/analitica"
            element={
              <ProtectedRoute rolesPermitidos={['dueno', 'administrador']}>
                <VistaAnalitica />
              </ProtectedRoute>
            }
          />
          <Route
            path="/equipo"
            element={
              <ProtectedRoute rolesPermitidos={['dueno', 'administrador']}>
                <VistaEquipo />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cocina"
            element={
              <ProtectedRoute rolesPermitidos={['dueno', 'administrador', 'cocina']}>
                <VistaCocina />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cocina2"
            element={
              <ProtectedRoute rolesPermitidos={['dueno', 'administrador', 'cocina2']}>
                <VistaCocina2 />
              </ProtectedRoute>
            }
          />
          <Route
            path="/repartidor"
            element={
              <ProtectedRoute rolesPermitidos={['dueno', 'administrador', 'repartidor']}>
                <VistaRepartidor />
              </ProtectedRoute>
            }
          />
          </Routes>
          <AvisoRelojDesincronizado />
        {process.env.REACT_APP_ENV === 'development' && (
          <span
            style={{
              position: 'fixed',
              bottom: '0.5rem',
              left: '0.5rem',
              zIndex: 9999,
              padding: '0.15rem 0.4rem',
              background: '#dc2626',
              color: '#fff',
              fontSize: '0.65rem',
              fontWeight: 700,
              letterSpacing: '0.04em',
              borderRadius: '3px',
              pointerEvents: 'none',
              lineHeight: 1,
            }}
          >
            DEV
          </span>
        )}
        </RelojNegocioProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;

import { TIPOS_ENTREGA } from './pedidosShared';

export const STORAGE_KEYS = {
  CAJA: 'pos_carrito_caja',
  MOSTRADOR: 'pos_carrito_mostrador',
  WHATSAPP_BORRADOR: 'pos_carrito_whatsapp_borrador',
  WHATSAPP_DOMICILIO: 'pos_carrito_whatsapp_domicilio',
  WHATSAPP_SUCURSAL: 'pos_carrito_whatsapp_sucursal',
  MODO_CAPTURA: 'pos_modo_captura',
  SECCION_ACTIVA: 'pos_seccion_activa',
  TAB_MOSTRADOR: 'pos_tab_mostrador',
  TAB_MESAS: 'pos_tab_mesas',
  TAB_RECOGER_DOMICILIO: 'pos_tab_recoger_domicilio',
  FILTRO_TIPO_ENTREGA_RECOGER_DOMICILIO: 'pos_filtro_tipo_entrega_recoger_domicilio',
  TAB_REPARTIDOR: 'pos_tab_repartidor',
  RANGO_MESAS_DESDE: 'pos_rango_mesas_desde',
};

const TABS_MOSTRADOR_VALIDOS = new Set(['nuevo', 'pendientes', 'entregados']);
const TABS_MESAS_VALIDOS = new Set(['activas', 'cobradas']);
const TABS_RECOGER_DOMICILIO_VALIDOS = new Set([
  'nuevo',
  'cocina',
  'pendientes',
  'entregados',
]);

const FILTROS_TIPO_ENTREGA_RECOGER_DOMICILIO_VALIDOS = new Set([
  TIPOS_ENTREGA.DOMICILIO,
  TIPOS_ENTREGA.SUCURSAL,
]);

const FILTRO_TIPO_ENTREGA_RECOGER_DOMICILIO_DEFAULT = TIPOS_ENTREGA.SUCURSAL;

function normalizarFiltroTipoEntregaRecogerDomicilio(valor) {
  return FILTROS_TIPO_ENTREGA_RECOGER_DOMICILIO_VALIDOS.has(valor)
    ? valor
    : FILTRO_TIPO_ENTREGA_RECOGER_DOMICILIO_DEFAULT;
}

const TABS_REPARTIDOR_VALIDOS = new Set(['por-entregar', 'entregados']);

export const CLIENTE_MOSTRADOR = 'Mostrador';

const SECCIONES_DASHBOARD = new Set(['pedidos', 'catalogo', 'clientes', 'inventario', 'reportes', 'equipo']);

const CLIENTE_PUBLICO = 'Público general';
const FORMA_PAGO_DEFAULT_CAJA = 'efectivo';
const STATUS_DEFAULT_WHATSAPP = 'en-cocina';
const TIPO_ENTREGA_SIN_SELECCION = '';

function crearVariantesLineaVacias() {
  return {};
}

export function crearLineaPedidoVacia(id) {
  return {
    id,
    productoId: '',
    cantidad: '1',
    variantes: crearVariantesLineaVacias(),
  };
}

export function crearFormularioPedidoDefault(modoActual, tipoEntrega = TIPO_ENTREGA_SIN_SELECCION) {
  const esPresencial = modoActual === 'presencial';
  const esMostrador = modoActual === 'mostrador';

  return {
    cliente: esPresencial ? CLIENTE_PUBLICO : esMostrador ? CLIENTE_MOSTRADOR : '',
    telefono: '',
    tipoEntrega: esPresencial || esMostrador ? TIPOS_ENTREGA.DOMICILIO : tipoEntrega,
    direccion: '',
    etiqueta: '',
    calle: '',
    numero: '',
    entre_calles: '',
    direccion_referencia: '',
    colonia: '',
    municipio: '',
    zona_id: '',
    formaPago: esPresencial || esMostrador ? FORMA_PAGO_DEFAULT_CAJA : '',
    programarPedido: false,
    programadoPara: '',
    referencia: '',
    lineas: [crearLineaPedidoVacia(1)],
    status: esPresencial ? 'por-aceptar' : STATUS_DEFAULT_WHATSAPP,
  };
}

export function obtenerClaveCarritoPedido(modo, tipoEntrega) {
  if (modo === 'presencial') {
    return STORAGE_KEYS.CAJA;
  }

  if (modo === 'mostrador') {
    return STORAGE_KEYS.MOSTRADOR;
  }

  if (tipoEntrega === TIPOS_ENTREGA.DOMICILIO) {
    return STORAGE_KEYS.WHATSAPP_DOMICILIO;
  }

  if (tipoEntrega === TIPOS_ENTREGA.SUCURSAL) {
    return STORAGE_KEYS.WHATSAPP_SUCURSAL;
  }

  return STORAGE_KEYS.WHATSAPP_BORRADOR;
}

function normalizarVariantesLinea(variantes) {
  if (!variantes || typeof variantes !== 'object') {
    return crearVariantesLineaVacias();
  }

  return Object.entries(variantes).reduce((acc, [key, ids]) => {
    acc[key] = Array.isArray(ids) ? ids.map(String) : [];
    return acc;
  }, {});
}

function normalizarLineaGuardada(linea, index) {
  return {
    id: linea?.id ?? index + 1,
    productoId: linea?.productoId != null ? String(linea.productoId) : '',
    cantidad: linea?.cantidad != null ? String(linea.cantidad) : '1',
    variantes: normalizarVariantesLinea(linea?.variantes),
  };
}

function calcularNextLineaId(lineas, nextLineaIdFallback = 2) {
  let max = 1;
  let tieneIdNumerico = false;

  for (const linea of lineas || []) {
    const n = Number(linea?.id);
    if (Number.isFinite(n)) {
      tieneIdNumerico = true;
      max = Math.max(max, n);
    }
  }

  if (tieneIdNumerico) {
    return max + 1;
  }

  const fallback = Number(nextLineaIdFallback);
  return Number.isFinite(fallback) && fallback >= 2 ? fallback : 2;
}

function lineaEstaVacia(linea) {
  return !linea?.productoId;
}

function esCarritoVacio({ form, pagoRecibido }, modo, tipoEntrega) {
  const clave = obtenerClaveCarritoPedido(modo, tipoEntrega);
  if (!clave) return true;

  const lineas = Array.isArray(form?.lineas) ? form.lineas : [];
  const sinProductos =
    lineas.length === 0 || lineas.every(lineaEstaVacia);

  if (!sinProductos) {
    return false;
  }

  if (modo === 'presencial' || modo === 'mostrador') {
    return (
      !form?.referencia?.trim() &&
      (form?.formaPago || FORMA_PAGO_DEFAULT_CAJA) === FORMA_PAGO_DEFAULT_CAJA &&
      !String(pagoRecibido ?? '').trim()
    );
  }

  if (tipoEntrega === TIPOS_ENTREGA.DOMICILIO) {
    return (
      !form?.cliente?.trim() &&
      !form?.telefono?.trim() &&
      !form?.calle?.trim() &&
      !form?.numero?.trim() &&
      !form?.entre_calles?.trim() &&
      !form?.direccion_referencia?.trim() &&
      !form?.colonia?.trim() &&
      !form?.municipio?.trim() &&
      !form?.zona_id &&
      !form?.formaPago?.trim() &&
      (form?.status || STATUS_DEFAULT_WHATSAPP) === STATUS_DEFAULT_WHATSAPP
    );
  }

  if (tipoEntrega === TIPOS_ENTREGA.SUCURSAL) {
    return (
      !form?.cliente?.trim() &&
      !form?.telefono?.trim() &&
      !form?.formaPago?.trim() &&
      (form?.status || STATUS_DEFAULT_WHATSAPP) === STATUS_DEFAULT_WHATSAPP
    );
  }

  return (
    !form?.cliente?.trim() &&
    !form?.telefono?.trim() &&
    !form?.direccion?.trim() &&
    !form?.formaPago?.trim() &&
    (form?.status || STATUS_DEFAULT_WHATSAPP) === STATUS_DEFAULT_WHATSAPP
  );
}

function carritoGuardadoTieneContenido(restaurado, modo) {
  if (!restaurado) return false;

  const tipoEntrega =
    modo === 'presencial' ? TIPOS_ENTREGA.DOMICILIO : restaurado.form?.tipoEntrega;

  return !esCarritoVacio(
    { form: restaurado.form, pagoRecibido: restaurado.pagoRecibido },
    modo,
    tipoEntrega
  );
}

export function limpiarCarritoEnStorage(clave) {
  if (!clave || typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(clave);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function limpiarCarritoPedido(modo, tipoEntrega) {
  if (modo === 'whatsapp') {
    limpiarCarritoEnStorage(STORAGE_KEYS.WHATSAPP_BORRADOR);
    limpiarCarritoEnStorage(STORAGE_KEYS.WHATSAPP_DOMICILIO);
    limpiarCarritoEnStorage(STORAGE_KEYS.WHATSAPP_SUCURSAL);
    return;
  }

  const clave = obtenerClaveCarritoPedido(
    modo,
    modo === 'presencial' || modo === 'mostrador'
      ? TIPOS_ENTREGA.DOMICILIO
      : tipoEntrega
  );
  limpiarCarritoEnStorage(clave);
}

function serializarCarrito({ form, pagoRecibido, nextLineaId }) {
  return JSON.stringify({
    form,
    pagoRecibido: pagoRecibido ?? '',
    nextLineaId: nextLineaId ?? 2,
  });
}

export function persistirModoCaptura(modo) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(
      STORAGE_KEYS.MODO_CAPTURA,
      modo === 'whatsapp' ? 'whatsapp' : 'presencial'
    );
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarModoCaptura() {
  if (typeof window === 'undefined') return 'presencial';

  try {
    const modo = window.localStorage.getItem(STORAGE_KEYS.MODO_CAPTURA);
    return modo === 'whatsapp' ? 'whatsapp' : 'presencial';
  } catch {
    return 'presencial';
  }
}

export function persistirCarritoPedido({ modo, form, pagoRecibido, nextLineaId }) {
  if (typeof window === 'undefined') return;

  const tipoEntrega =
    modo === 'presencial' ? TIPOS_ENTREGA.DOMICILIO : form?.tipoEntrega;
  const clave = obtenerClaveCarritoPedido(modo, tipoEntrega);

  if (!clave) return;

  try {
    if (esCarritoVacio({ form, pagoRecibido }, modo, tipoEntrega)) {
      limpiarCarritoEnStorage(clave);
      return;
    }

    window.localStorage.setItem(
      clave,
      serializarCarrito({ form, pagoRecibido, nextLineaId })
    );

    if (
      clave === STORAGE_KEYS.WHATSAPP_DOMICILIO ||
      clave === STORAGE_KEYS.WHATSAPP_SUCURSAL
    ) {
      limpiarCarritoEnStorage(STORAGE_KEYS.WHATSAPP_BORRADOR);
    }
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarCarritoPedido(modo, tipoEntrega) {
  const clave = obtenerClaveCarritoPedido(modo, tipoEntrega);
  if (!clave || typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(clave);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    if (!parsed?.form || typeof parsed.form !== 'object') {
      return null;
    }

    const lineas = Array.isArray(parsed.form.lineas)
      ? parsed.form.lineas.map(normalizarLineaGuardada)
      : [];

    const formDefault = crearFormularioPedidoDefault(modo, tipoEntrega);

    return {
      form: {
        ...formDefault,
        ...parsed.form,
        tipoEntrega:
          modo === 'presencial'
            ? TIPOS_ENTREGA.DOMICILIO
            : tipoEntrega || parsed.form.tipoEntrega || TIPO_ENTREGA_SIN_SELECCION,
        lineas: lineas.length ? lineas : [crearLineaPedidoVacia(1)],
      },
      pagoRecibido: parsed.pagoRecibido ?? '',
      nextLineaId: parsed.nextLineaId ?? calcularNextLineaId(lineas),
    };
  } catch {
    return null;
  }
}

export function cargarCarritoWhatsappDisponible() {
  const opciones = [
    TIPOS_ENTREGA.DOMICILIO,
    TIPOS_ENTREGA.SUCURSAL,
    TIPO_ENTREGA_SIN_SELECCION,
  ];

  for (const tipoEntrega of opciones) {
    const restaurado = cargarCarritoPedido('whatsapp', tipoEntrega);
    if (carritoGuardadoTieneContenido(restaurado, 'whatsapp')) {
      return restaurado;
    }
  }

  return null;
}

export function cargarCarritoPresencialDisponible() {
  const restaurado = cargarCarritoPedido('presencial', TIPOS_ENTREGA.DOMICILIO);

  if (carritoGuardadoTieneContenido(restaurado, 'presencial')) {
    return restaurado;
  }

  return null;
}

export function cargarCarritoMostradorDisponible() {
  const restaurado = cargarCarritoPedido('mostrador', TIPOS_ENTREGA.DOMICILIO);

  if (carritoGuardadoTieneContenido(restaurado, 'mostrador')) {
    return restaurado;
  }

  return null;
}

export function persistirTabMostrador(tab) {
  if (typeof window === 'undefined' || !TABS_MOSTRADOR_VALIDOS.has(tab)) return;

  try {
    window.localStorage.setItem(STORAGE_KEYS.TAB_MOSTRADOR, tab);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarTabMostrador() {
  if (typeof window === 'undefined') return 'nuevo';

  try {
    const tab = window.localStorage.getItem(STORAGE_KEYS.TAB_MOSTRADOR);
    return TABS_MOSTRADOR_VALIDOS.has(tab) ? tab : 'nuevo';
  } catch {
    return 'nuevo';
  }
}

export function persistirTabMesas(tab) {
  if (typeof window === 'undefined' || !TABS_MESAS_VALIDOS.has(tab)) return;

  try {
    window.localStorage.setItem(STORAGE_KEYS.TAB_MESAS, tab);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarTabMesas() {
  if (typeof window === 'undefined') return 'activas';

  try {
    const tab = window.localStorage.getItem(STORAGE_KEYS.TAB_MESAS);
    return TABS_MESAS_VALIDOS.has(tab) ? tab : 'activas';
  } catch {
    return 'activas';
  }
}

export function persistirRangoMesasDesde(desde) {
  if (typeof window === 'undefined') return;

  const numero = Number(desde);

  if (!Number.isFinite(numero) || numero < 1) {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEYS.RANGO_MESAS_DESDE, String(Math.trunc(numero)));
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarRangoMesasDesde() {
  if (typeof window === 'undefined') return null;

  try {
    const guardado = window.localStorage.getItem(STORAGE_KEYS.RANGO_MESAS_DESDE);
    const numero = Number(guardado);

    if (!Number.isFinite(numero) || numero < 1) {
      return null;
    }

    return Math.trunc(numero);
  } catch {
    return null;
  }
}

export function persistirTabRecogerDomicilio(tab) {
  if (typeof window === 'undefined' || !TABS_RECOGER_DOMICILIO_VALIDOS.has(tab)) {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEYS.TAB_RECOGER_DOMICILIO, tab);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarTabRecogerDomicilio() {
  if (typeof window === 'undefined') return 'nuevo';

  try {
    const tab = window.localStorage.getItem(STORAGE_KEYS.TAB_RECOGER_DOMICILIO);
    return TABS_RECOGER_DOMICILIO_VALIDOS.has(tab) ? tab : 'nuevo';
  } catch {
    return 'nuevo';
  }
}

export function cargarFiltroTipoEntregaRecogerDomicilio() {
  const filtrosDefault = {
    pendientes: FILTRO_TIPO_ENTREGA_RECOGER_DOMICILIO_DEFAULT,
    entregados: FILTRO_TIPO_ENTREGA_RECOGER_DOMICILIO_DEFAULT,
  };

  if (typeof window === 'undefined') {
    return filtrosDefault;
  }

  try {
    const serializado = window.localStorage.getItem(
      STORAGE_KEYS.FILTRO_TIPO_ENTREGA_RECOGER_DOMICILIO
    );
    if (!serializado) {
      return filtrosDefault;
    }

    const raw = JSON.parse(serializado);
    return {
      pendientes: normalizarFiltroTipoEntregaRecogerDomicilio(raw?.pendientes),
      entregados: normalizarFiltroTipoEntregaRecogerDomicilio(raw?.entregados),
    };
  } catch {
    return filtrosDefault;
  }
}

export function persistirFiltroTipoEntregaRecogerDomicilio({ pendientes, entregados }) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(
      STORAGE_KEYS.FILTRO_TIPO_ENTREGA_RECOGER_DOMICILIO,
      JSON.stringify({
        pendientes: normalizarFiltroTipoEntregaRecogerDomicilio(pendientes),
        entregados: normalizarFiltroTipoEntregaRecogerDomicilio(entregados),
      })
    );
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function persistirTabRepartidor(tab) {
  if (typeof window === 'undefined' || !TABS_REPARTIDOR_VALIDOS.has(tab)) {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEYS.TAB_REPARTIDOR, tab);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarTabRepartidor() {
  if (typeof window === 'undefined') return 'por-entregar';

  try {
    const tab = window.localStorage.getItem(STORAGE_KEYS.TAB_REPARTIDOR);
    return TABS_REPARTIDOR_VALIDOS.has(tab) ? tab : 'por-entregar';
  } catch {
    return 'por-entregar';
  }
}

export function actualizarLineasCarritoWhatsappPersistido(actualizarLineas) {
  const restaurado = cargarCarritoWhatsappDisponible();
  if (!restaurado?.form) return;

  const lineas = actualizarLineas(restaurado.form.lineas || []);

  persistirCarritoPedido({
    modo: 'whatsapp',
    form: {
      ...restaurado.form,
      lineas,
    },
    pagoRecibido: restaurado.pagoRecibido,
    nextLineaId: restaurado.nextLineaId,
  });
}

export {
  abrirFolioMesa,
  cargarCarritosMesasAbiertos,
  cargarEstadoCobroMesa,
  cargarMesaActiva,
  cerrarFolioMesa,
  configurarContextoMesas,
  crearFormularioCapturaMesaVacio,
  sincronizarNumeroRondaSiguienteFolio,
  eliminarFolioMesa,
  ERROR_CODIGO_FOLIO_SIN_FILAS_AFECTADAS,
  folioCarritoEnmascaradoParaUsuarioActual,
  folioFueCerradoPorCobro,
  folioSigueAbierto,
  limpiarMarcaFolioCerradoPorCobro,
  marcarFolioCerradoPorCobro,
  resolverMotivoCierreFolioDesdeRealtime,
  verificarFolioAbiertoEnServidor,
  hidratarFoliosMesas,
  limpiarCarritoFolio,
  limpiarEstadoCobroMesa,
  limpiarMesaActiva,
  MENSAJE_MESA_YA_COBRADA_POR_OTRO_USUARIO,
  MENSAJE_MESA_PEDIDO_MODIFICADO_SIN_COBRAR,
  MOTIVO_CIERRE_FOLIO_MESA,
  mesaTieneFolioAbierto,
  obtenerFolioAbiertoPorMesa,
  obtenerFolioIdDesdePayloadRealtime,
  obtenerMetadatosMesa,
  obtenerNumeroMesaDeFolio,
  obtenerNumerosMesaOcupados,
  persistirCarritosMesas,
  persistirEstadoCobroMesa,
  persistirMesaActiva,
  reservarNumeroRondaMesa,
  serializarSnapshotParaComparacion,
  setUltimoSnapshotRemotoAplicado,
  sincronizarNumeroRondaSiguienteLocal,
  debeSuprimirPersistEco,
  debeIgnorarActualizacionRemotaCarrito,
  obtenerSnapshotCarritoDesdeCache,
  registrarSnapshotLocalActivo,
  sincronizarFilaDesdeRealtime,
} from './mesasFoliosStorage';

export function persistirSeccionActiva(seccion) {
  if (typeof window === 'undefined' || !SECCIONES_DASHBOARD.has(seccion)) return;

  try {
    window.localStorage.setItem(STORAGE_KEYS.SECCION_ACTIVA, seccion);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarSeccionActiva() {
  if (typeof window === 'undefined') return 'pedidos';

  try {
    const seccion = window.localStorage.getItem(STORAGE_KEYS.SECCION_ACTIVA);
    return SECCIONES_DASHBOARD.has(seccion) ? seccion : 'pedidos';
  } catch {
    return 'pedidos';
  }
}

export function seccionDesdeRuta(pathname) {
  if (pathname === '/catalogo') return 'catalogo';
  if (pathname === '/clientes') return 'clientes';
  if (pathname === '/inventario') return 'inventario';
  if (pathname === '/reportes') return 'reportes';
  if (pathname === '/equipo') return 'equipo';
  if (pathname === '/') return 'pedidos';
  return null;
}

export function rutaSeccionActiva(seccion) {
  if (seccion === 'catalogo') return '/catalogo';
  if (seccion === 'clientes') return '/clientes';
  if (seccion === 'inventario') return '/inventario';
  if (seccion === 'reportes') return '/reportes';
  if (seccion === 'equipo') return '/equipo';
  return '/';
}

const STORAGE_KEY_MODO_PEDIDOS = 'pos_modo_pedidos';

export function cargarModoPedidosInicialWeb() {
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

export function cargarEstadoInicialCapturaPedidoWeb() {
  const modo = cargarModoPedidosInicialWeb();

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

export function cargarEstadoInicialCapturaPedido() {
  const modoGuardado = cargarModoCaptura();
  const restaurado =
    modoGuardado === 'whatsapp'
      ? cargarCarritoWhatsappDisponible()
      : cargarCarritoPresencialDisponible();

  if (restaurado) {
    return { ...restaurado, modo: modoGuardado };
  }

  return {
    form: crearFormularioPedidoDefault(modoGuardado),
    pagoRecibido: '',
    nextLineaId: 2,
    modo: modoGuardado,
  };
}

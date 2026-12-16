import { parseCantidadPieza, parseGramosLinea } from './productoUnidadVenta';
import { ahoraNegocio } from './negocioTiempo';
import { TIPOS_ENTREGA, calcularNumeroRondaSiguienteDesdePedidos } from './pedidosShared';
import { supabase } from './supabase';
import { payloadConNegocio, queryConNegocio } from './tenantHelpers';

export const STORAGE_KEY_MESA_ACTIVA = 'pos_mesa_activa';
export const STORAGE_KEY_MESA_COBRO_MODAL = 'pos_mesa_cobro_modal';
export const ERROR_CODIGO_FOLIO_SIN_FILAS_AFECTADAS = 'FOLIO_SIN_FILAS_AFECTADAS';
export const MENSAJE_MESA_YA_COBRADA_POR_OTRO_USUARIO =
  'Esta mesa ya fue cobrada por otro usuario.';
export const MENSAJE_MESA_PEDIDO_MODIFICADO_SIN_COBRAR =
  'El pedido fue modificado desde otro dispositivo y ya no hay nada que cobrar.';

export const MOTIVO_CIERRE_FOLIO_MESA = {
  COBRADA_REMOTO: 'cobrada',
  MODIFICADA_SIN_COBRAR: 'modificada',
};

export const COLUMNAS_MESAS_FOLIOS_COBRO_ARQUEO =
  'forma_pago, total_cobrado, propina_monto_aplicado, descuento_monto_aplicado, descuento_promocion, promociones_detalle';

export const COLUMNAS_MESAS_FOLIOS_CIERRE_SELECT =
  'id, folio, negocio_id, numero_mesa, estado, creado_por, abierta_en, numero_ronda_siguiente, carrito_snapshot, descuento_promocion, promociones_detalle, subtotal, total_cobrado';

const FORMA_PAGO_DEFAULT_CAJA = 'efectivo';
const foliosCerradosPorCobro = new Set();
const cacheFolios = new Map();
const folioAbiertoPorNumeroMesa = new Map();
let negocioIdCache = null;
let usuarioIdCache = null;
let rolCache = null;
let ultimoSnapshotRemotoAplicadoSerializado = null;

const MAX_ECO_FLUSH_PROPIOS = 5;
const ecosFlushPropioPorFolio = new Map();
const ecosPesoFlushPropioPorFolio = new Map();
const snapshotLocalActivoPorFolio = new Map();

const ROLES_CON_ACCESO_CARRITO_MESA = new Set(['dueno', 'administrador']);

export function configurarContextoMesas({ usuarioId, rol } = {}) {
  usuarioIdCache = usuarioId ?? null;
  rolCache = rol ?? null;
}

function puedeVerCarritoMesa(fila) {
  if (!fila) return false;

  const creadoPor = fila.creado_por != null ? String(fila.creado_por) : null;
  const usuarioActual = usuarioIdCache != null ? String(usuarioIdCache) : null;

  if (creadoPor && usuarioActual && creadoPor === usuarioActual) {
    return true;
  }

  return rolCache != null && ROLES_CON_ACCESO_CARRITO_MESA.has(rolCache);
}

function crearVariantesLineaVacias() {
  return {};
}

function crearLineaPedidoVacia(id) {
  return {
    id,
    productoId: '',
    cantidad: '1',
    variantes: crearVariantesLineaVacias(),
  };
}

function crearFormularioBaseMesa() {
  return {
    cliente: '',
    telefono: '',
    tipoEntrega: TIPOS_ENTREGA.DOMICILIO,
    direccion: '',
    formaPago: FORMA_PAGO_DEFAULT_CAJA,
    referencia: '',
    lineas: [crearLineaPedidoVacia(1)],
    status: 'por-aceptar',
  };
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

function crearCarritoSnapshotVacio() {
  return {
    form: crearFormularioCapturaMesaVacio(),
    pagoRecibido: '',
    nextLineaId: 2,
  };
}

function serializarCarritoSnapshot(snapshot) {
  return {
    form: snapshot.form,
    pagoRecibido: snapshot.pagoRecibido ?? '',
    nextLineaId: snapshot.nextLineaId ?? 2,
  };
}

export function serializarSnapshotParaComparacion(snapshot) {
  return JSON.stringify({
    form: snapshot.form,
    pagoRecibido: snapshot.pagoRecibido ?? '',
    nextLineaId: snapshot.nextLineaId ?? 2,
  });
}

export function setUltimoSnapshotRemotoAplicado(serializado) {
  ultimoSnapshotRemotoAplicadoSerializado = serializado ?? null;
}

export function debeSuprimirPersistEco(snapshot) {
  if (ultimoSnapshotRemotoAplicadoSerializado == null) {
    return false;
  }

  return (
    serializarSnapshotParaComparacion(snapshot) === ultimoSnapshotRemotoAplicadoSerializado
  );
}

function lineasConProductoId(snapshot) {
  return (snapshot?.form?.lineas || []).filter((linea) => linea?.productoId);
}

function huellaVariantesDesdeLinea(linea) {
  const variantes = linea?.variantes;

  if (!variantes || typeof variantes !== 'object') {
    return '';
  }

  return Object.keys(variantes)
    .map(String)
    .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
    .map((categoriaId) => {
      const ids = [...(variantes[categoriaId] || [])]
        .map(String)
        .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));

      return `${categoriaId}:${ids.join(',')}`;
    })
    .join(';');
}

function idEsLineaPesoPorPrefijo(linea) {
  return String(linea?.id ?? '').startsWith('peso:');
}

function lineKeyPeso(linea) {
  return `${String(linea.productoId)}|${huellaVariantesDesdeLinea(linea)}`;
}

function lineKeyPieza(linea) {
  return `${String(linea.productoId)}|${huellaVariantesDesdeLinea(linea)}|${parseCantidadPieza(linea.cantidad)}`;
}

function normalizarGramosPeso(cantidad) {
  const gramos = parseGramosLinea(cantidad);
  return gramos > 0 ? String(gramos) : '';
}

function construirPesoKeysParaPar(snapshotA, snapshotB) {
  const pesoKeys = new Set();

  for (const snapshot of [snapshotA, snapshotB]) {
    for (const linea of lineasConProductoId(snapshot)) {
      if (idEsLineaPesoPorPrefijo(linea)) {
        pesoKeys.add(lineKeyPeso(linea));
      }
    }
  }

  return pesoKeys;
}

function esLineaPesoParaComparacion(linea, pesoKeys) {
  if (idEsLineaPesoPorPrefijo(linea)) {
    return true;
  }

  return pesoKeys.has(lineKeyPeso(linea));
}

function esLineaPesoEnSnapshotFlush(linea) {
  if (idEsLineaPesoPorPrefijo(linea)) {
    return true;
  }

  return normalizarGramosPeso(linea?.cantidad) !== '';
}

function snapshotAObjeto(snapshotOrSer) {
  if (typeof snapshotOrSer === 'string') {
    return JSON.parse(snapshotOrSer);
  }

  return snapshotOrSer;
}

function extraerFirmasSemantica(snapshot, pesoKeys) {
  const peso = new Map();
  const pieza = new Map();

  for (const linea of lineasConProductoId(snapshot)) {
    if (esLineaPesoParaComparacion(linea, pesoKeys)) {
      peso.set(lineKeyPeso(linea), normalizarGramosPeso(linea.cantidad));
      continue;
    }

    pieza.set(lineKeyPieza(linea), parseCantidadPieza(linea.cantidad));
  }

  return {
    pagoRecibido: snapshot?.pagoRecibido ?? '',
    peso,
    pieza,
  };
}

function mapasSemanticaIguales(mapA, mapB) {
  if (mapA.size !== mapB.size) {
    return false;
  }

  for (const [clave, valor] of mapA) {
    if (mapB.get(clave) !== valor) {
      return false;
    }
  }

  return true;
}

function snapshotsSemanticallyEquivalent(snapshotA, snapshotB) {
  const pesoKeys = construirPesoKeysParaPar(snapshotA, snapshotB);
  const firmaA = extraerFirmasSemantica(snapshotA, pesoKeys);
  const firmaB = extraerFirmasSemantica(snapshotB, pesoKeys);

  if (firmaA.pagoRecibido !== firmaB.pagoRecibido) {
    return false;
  }

  if (!mapasSemanticaIguales(firmaA.pieza, firmaB.pieza)) {
    return false;
  }

  return mapasSemanticaIguales(firmaA.peso, firmaB.peso);
}

function esEcoPesoObsoletoPropio(folioId, incoming, local) {
  if (snapshotsSemanticallyEquivalent(incoming, local)) {
    return false;
  }

  const pesoKeys = construirPesoKeysParaPar(incoming, local);
  const firmaIncoming = extraerFirmasSemantica(incoming, pesoKeys);
  const firmaLocal = extraerFirmasSemantica(local, pesoKeys);

  if (firmaIncoming.pagoRecibido !== firmaLocal.pagoRecibido) {
    return false;
  }

  if (!mapasSemanticaIguales(firmaIncoming.pieza, firmaLocal.pieza)) {
    return false;
  }

  const clavesPesoIncoming = [...firmaIncoming.peso.keys()].sort((a, b) =>
    a.localeCompare(b, 'es', { numeric: true })
  );
  const clavesPesoLocal = [...firmaLocal.peso.keys()].sort((a, b) =>
    a.localeCompare(b, 'es', { numeric: true })
  );

  if (clavesPesoIncoming.length !== clavesPesoLocal.length) {
    return false;
  }

  if (clavesPesoIncoming.join('\0') !== clavesPesoLocal.join('\0')) {
    return false;
  }

  const anillos = ecosPesoFlushPropioPorFolio.get(String(folioId));
  if (!anillos) {
    return false;
  }

  let hayDiferenciaPeso = false;

  for (const lineKey of clavesPesoIncoming) {
    const gramoIncoming = firmaIncoming.peso.get(lineKey);
    const gramoLocal = firmaLocal.peso.get(lineKey);

    if (gramoIncoming === gramoLocal) {
      continue;
    }

    hayDiferenciaPeso = true;

    const historial = anillos.get(lineKey);
    if (!historial?.includes(gramoIncoming)) {
      return false;
    }
  }

  return hayDiferenciaPeso;
}

function registrarPesoFlushPropio(folioId, snapshot) {
  const clave = String(folioId);
  const map = ecosPesoFlushPropioPorFolio.get(clave) ?? new Map();

  for (const linea of lineasConProductoId(snapshot)) {
    if (!esLineaPesoEnSnapshotFlush(linea)) {
      continue;
    }

    const lineKey = lineKeyPeso(linea);
    const gramo = normalizarGramosPeso(linea.cantidad);

    if (!gramo) {
      continue;
    }

    const anillo = map.get(lineKey) ?? [];
    const sinDuplicadoReciente = anillo.filter((valor) => valor !== gramo);
    map.set(lineKey, [...sinDuplicadoReciente, gramo].slice(-MAX_ECO_FLUSH_PROPIOS));
  }

  if (map.size > 0) {
    ecosPesoFlushPropioPorFolio.set(clave, map);
  }
}

function encolarEcoFlushPropio(folioId, serializado) {
  const clave = String(folioId);
  const cola = ecosFlushPropioPorFolio.get(clave) ?? [];
  const sinDuplicadoReciente = cola.filter((item) => item !== serializado);
  const actualizada = [...sinDuplicadoReciente, serializado].slice(-MAX_ECO_FLUSH_PROPIOS);
  ecosFlushPropioPorFolio.set(clave, actualizada);
}

export function registrarSnapshotFlushPropio(folioId, snapshot) {
  if (!folioId || !snapshot) return;

  encolarEcoFlushPropio(folioId, serializarSnapshotParaComparacion(snapshot));
  registrarPesoFlushPropio(folioId, snapshot);
}

export function esEcoFlushPropio(folioId, serializadoEntrante) {
  if (!folioId || !serializadoEntrante) return false;

  const cola = ecosFlushPropioPorFolio.get(String(folioId)) ?? [];
  return cola.includes(serializadoEntrante);
}

export function registrarSnapshotLocalActivo(folioId, snapshot) {
  if (!folioId || !snapshot) return;

  snapshotLocalActivoPorFolio.set(
    String(folioId),
    typeof snapshot === 'string' ? snapshot : serializarSnapshotParaComparacion(snapshot)
  );
}

export function obtenerSnapshotLocalActivo(folioId) {
  if (!folioId) return null;

  return snapshotLocalActivoPorFolio.get(String(folioId)) ?? null;
}

export function obtenerSnapshotCarritoDesdeCache(folioId) {
  const entrada = cacheFolios.get(String(folioId));

  if (!entrada?.form) {
    return null;
  }

  return {
    form: entrada.form,
    pagoRecibido: entrada.pagoRecibido ?? '',
    nextLineaId: entrada.nextLineaId ?? 2,
  };
}

export function debeIgnorarActualizacionRemotaCarrito(
  folioId,
  snapshotEntrante,
  localSerOverride = null
) {
  if (!folioId || !snapshotEntrante) return false;

  const incoming = snapshotAObjeto(snapshotEntrante);
  const local =
    localSerOverride != null
      ? snapshotAObjeto(localSerOverride)
      : snapshotAObjeto(obtenerSnapshotLocalActivo(folioId));

  if (!local) return false;

  if (snapshotsSemanticallyEquivalent(incoming, local)) {
    return true;
  }

  const incomingSer = serializarSnapshotParaComparacion(incoming);
  const localSer = serializarSnapshotParaComparacion(local);

  if (esEcoFlushPropio(folioId, incomingSer) && incomingSer !== localSer) {
    return true;
  }

  if (esEcoPesoObsoletoPropio(folioId, incoming, local)) {
    return true;
  }

  return false;
}

export function resetEstadoEcoCarritoMesasParaTests() {
  ecosFlushPropioPorFolio.clear();
  ecosPesoFlushPropioPorFolio.clear();
  snapshotLocalActivoPorFolio.clear();
}

function contadorRondaCambioEnSnapshot(snapshot, anterior) {
  if (snapshot?.numeroRondaSiguiente == null) {
    return false;
  }

  const valorAnterior = anterior?.numeroRondaSiguiente ?? 1;
  return snapshot.numeroRondaSiguiente !== valorAnterior;
}

function debeOmitirFlushPorEcoCompleto(entrada, carritoSnapshot) {
  if (!debeSuprimirPersistEco(carritoSnapshot)) {
    return false;
  }

  const persistidoEnServidor =
    entrada?.numeroRondaSiguientePersistidoEnServidor ?? entrada?.numeroRondaSiguiente ?? 1;
  const valorActual = entrada?.numeroRondaSiguiente ?? 1;

  return valorActual === persistidoEnServidor;
}

function registrarErrorFlushFolio(folioId, detalle) {
  console.error('[mesas_folios] flushFolioToSupabase falló', {
    folioId: String(folioId),
    ...detalle,
  });
}

function registrarErrorSincronizacionContador(folioId, detalle) {
  console.error('[mesas_folios] sincronizarNumeroRondaSiguienteFolio falló', {
    folioId: String(folioId),
    ...detalle,
  });
}

function supabaseAfectoAlMenosUnaFila(data) {
  return Array.isArray(data) && data.length > 0;
}

function crearErrorFolioSinFilasAfectadas(operacion) {
  const mensaje =
    operacion === 'UPDATE cierre'
      ? MENSAJE_MESA_YA_COBRADA_POR_OTRO_USUARIO
      : `La operación ${operacion} en mesas_folios no afectó ninguna fila.`;

  const error = new Error(mensaje);
  error.code = ERROR_CODIGO_FOLIO_SIN_FILAS_AFECTADAS;
  return error;
}

function normalizarSnapshotDesdeJson(carritoSnapshot, numeroRondaSiguiente = 1) {
  const entrada = carritoSnapshot && typeof carritoSnapshot === 'object' ? carritoSnapshot : {};
  const formEntrada = entrada.form && typeof entrada.form === 'object' ? entrada.form : {};
  const lineas = Array.isArray(formEntrada.lineas)
    ? formEntrada.lineas.map(normalizarLineaGuardada)
    : [];
  const formDefault = crearFormularioBaseMesa();

  return {
    form: {
      ...formDefault,
      ...formEntrada,
      tipoEntrega: TIPOS_ENTREGA.DOMICILIO,
      lineas: lineas.length ? lineas : [crearLineaPedidoVacia(1)],
    },
    pagoRecibido: entrada.pagoRecibido ?? '',
    nextLineaId: entrada.nextLineaId ?? calcularNextLineaId(lineas),
    numeroRondaSiguiente: numeroRondaSiguiente ?? 1,
  };
}

function reconstruirIndiceMesasAbiertas() {
  folioAbiertoPorNumeroMesa.clear();

  cacheFolios.forEach((entrada, folioId) => {
    if (entrada.estado === 'abierta') {
      folioAbiertoPorNumeroMesa.set(entrada.numeroMesa, folioId);
    }
  });
}

function filaEstadoCerrada(fila) {
  return !fila || fila.estado === 'cerrada';
}

function removerFolioDeCache(folioId) {
  if (!folioId) return;

  const clave = String(folioId);
  const entrada = cacheFolios.get(clave);
  cacheFolios.delete(clave);

  if (entrada?.numeroMesa != null) {
    const folioMesa = folioAbiertoPorNumeroMesa.get(entrada.numeroMesa);
    if (folioMesa === clave) {
      folioAbiertoPorNumeroMesa.delete(entrada.numeroMesa);
    }
  }
}

export function marcarFolioCerradoPorCobro(folioId) {
  if (folioId != null) {
    foliosCerradosPorCobro.add(String(folioId));
  }
}

export function folioFueCerradoPorCobro(folioId) {
  return folioId != null && foliosCerradosPorCobro.has(String(folioId));
}

export function limpiarMarcaFolioCerradoPorCobro(folioId) {
  if (folioId != null) {
    foliosCerradosPorCobro.delete(String(folioId));
  }
}

export function resolverMotivoCierreFolioDesdeRealtime(detalle, folioIdPanel) {
  if (!detalle?.folioId || !folioIdPanel) {
    return null;
  }

  if (String(detalle.folioId) !== String(folioIdPanel)) {
    return null;
  }

  const eventType = String(detalle.eventType ?? '').toUpperCase();

  if (eventType === 'DELETE') {
    return MOTIVO_CIERRE_FOLIO_MESA.MODIFICADA_SIN_COBRAR;
  }

  if (eventType === 'UPDATE' && detalle.estadoNuevo === 'cerrada') {
    return MOTIVO_CIERRE_FOLIO_MESA.COBRADA_REMOTO;
  }

  return null;
}

function aplicarFilaACache(fila) {
  if (!fila?.id || filaEstadoCerrada(fila)) {
    if (fila?.estado === 'cerrada') {
      marcarFolioCerradoPorCobro(fila.id);
    }
    removerFolioDeCache(fila?.id);
    return;
  }

  const carritoSnapshotEntrada = puedeVerCarritoMesa(fila) ? fila.carrito_snapshot : null;
  const snapshot = normalizarSnapshotDesdeJson(
    carritoSnapshotEntrada,
    fila.numero_ronda_siguiente
  );

  cacheFolios.set(String(fila.id), {
    ...snapshot,
    numeroMesa: fila.numero_mesa,
    estado: fila.estado,
    creadoPor: fila.creado_por ?? null,
    abiertaEn: fila.abierta_en ?? null,
    numeroRondaSiguientePersistidoEnServidor: fila.numero_ronda_siguiente ?? 1,
  });

  if (fila.estado === 'abierta') {
    folioAbiertoPorNumeroMesa.set(fila.numero_mesa, String(fila.id));
  }
}

async function flushFolioToSupabase(folioId) {
  const clave = String(folioId);
  const entrada = cacheFolios.get(clave);

  if (!entrada || !negocioIdCache) {
    registrarErrorFlushFolio(clave, {
      motivo: 'sin_entrada_en_cache_o_negocio',
      tieneEntrada: Boolean(entrada),
      negocioIdCache: negocioIdCache ?? null,
    });
    return { ok: false, folioId: clave, error: 'Sin entrada en cache o negocioId' };
  }

  const carritoSnapshot = serializarCarritoSnapshot(entrada);

  if (debeOmitirFlushPorEcoCompleto(entrada, carritoSnapshot)) {
    return { ok: true, folioId: clave, skipped: true };
  }

  const { data, error } = await queryConNegocio(
    supabase
      .from('mesas_folios')
      .update({
        carrito_snapshot: carritoSnapshot,
        numero_ronda_siguiente: entrada.numeroRondaSiguiente ?? 1,
      })
      .eq('id', folioId)
      .select('id'),
    negocioIdCache
  );

  if (error) {
    registrarErrorFlushFolio(clave, {
      motivo: 'error_supabase',
      supabaseMessage: error.message,
      supabaseCode: error.code ?? null,
      numeroRondaSiguiente: entrada.numeroRondaSiguiente ?? 1,
    });
    return { ok: false, folioId: clave, error: error.message };
  }

  if (!supabaseAfectoAlMenosUnaFila(data)) {
    registrarErrorFlushFolio(clave, {
      motivo: 'update_sin_filas_afectadas',
      numeroRondaSiguiente: entrada.numeroRondaSiguiente ?? 1,
    });
    return { ok: false, folioId: clave, error: 'UPDATE no afectó ninguna fila' };
  }

  cacheFolios.set(clave, {
    ...entrada,
    numeroRondaSiguientePersistidoEnServidor: entrada.numeroRondaSiguiente ?? 1,
  });

  return { ok: true, folioId: clave };
}

export function crearFormularioCapturaMesaVacio() {
  return crearFormularioBaseMesa();
}

export function obtenerMetadatosMesa(folioId) {
  const entrada = cacheFolios.get(String(folioId));
  const numeroRondaSiguiente = entrada?.numeroRondaSiguiente ?? 1;

  return {
    numeroRondaSiguiente,
    rondasEnviadas: Math.max(0, numeroRondaSiguiente - 1),
    abiertaEn: entrada?.abiertaEn ?? null,
  };
}

export function sincronizarNumeroRondaSiguienteLocal(folioId, numeroRondaSiguiente) {
  const clave = String(folioId);
  const entrada = cacheFolios.get(clave);

  if (!entrada || entrada.estado !== 'abierta') {
    return false;
  }

  persistirCarritosMesas({
    [clave]: {
      form: entrada.form,
      pagoRecibido: entrada.pagoRecibido ?? '',
      nextLineaId: entrada.nextLineaId ?? 2,
      numeroRondaSiguiente,
    },
  });

  return true;
}

export async function reservarNumeroRondaMesa(folioId) {
  if (!folioId) {
    return { numeroRonda: null, numeroRondaSiguiente: null, error: new Error('Folio inválido') };
  }

  const { data, error } = await supabase.rpc('reservar_numero_ronda_mesa', {
    p_folio_id: folioId,
  });

  if (error) {
    return { numeroRonda: null, numeroRondaSiguiente: null, error };
  }

  const numeroRonda = Number(data);
  if (!Number.isFinite(numeroRonda) || numeroRonda < 1) {
    return {
      numeroRonda: null,
      numeroRondaSiguiente: null,
      error: new Error('Respuesta inválida al reservar número de ronda'),
    };
  }

  const numeroRondaSiguiente = numeroRonda + 1;
  sincronizarNumeroRondaSiguienteLocal(folioId, numeroRondaSiguiente);

  return { numeroRonda, numeroRondaSiguiente, error: null };
}

export function sincronizarNumeroRondaSiguienteFolio(folioId, pedidosActivos) {
  const clave = String(folioId);
  const entrada = cacheFolios.get(clave);

  if (!entrada) {
    registrarErrorSincronizacionContador(clave, { motivo: 'sin_entrada_en_cache' });
    return false;
  }

  if (entrada.estado !== 'abierta') {
    registrarErrorSincronizacionContador(clave, {
      motivo: 'folio_no_abierta',
      estado: entrada.estado ?? null,
    });
    return false;
  }

  const numeroRondaSiguiente = calcularNumeroRondaSiguienteDesdePedidos(pedidosActivos);

  persistirCarritosMesas({
    [clave]: {
      form: entrada.form,
      pagoRecibido: entrada.pagoRecibido ?? '',
      nextLineaId: entrada.nextLineaId ?? 2,
      numeroRondaSiguiente,
    },
  });

  return true;
}

export function obtenerNumeroMesaDeFolio(folioId) {
  const entrada = cacheFolios.get(String(folioId));
  return entrada?.numeroMesa ?? null;
}

export function mesaTieneFolioAbierto(numeroMesa) {
  const folioId = folioAbiertoPorNumeroMesa.get(Number(numeroMesa));
  if (!folioId) {
    return false;
  }

  return folioSigueAbierto(folioId);
}

export function cargarCarritosMesasAbiertos() {
  const resultado = {};

  cacheFolios.forEach((entrada, folioId) => {
    if (entrada.estado !== 'abierta') return;

    resultado[folioId] = {
      form: entrada.form,
      pagoRecibido: entrada.pagoRecibido,
      nextLineaId: entrada.nextLineaId,
      numeroRondaSiguiente: entrada.numeroRondaSiguiente ?? 1,
      numeroMesa: entrada.numeroMesa,
    };
  });

  return resultado;
}

export function obtenerFolioAbiertoPorMesa(numeroMesa) {
  if (!mesaTieneFolioAbierto(numeroMesa)) {
    return null;
  }

  return folioAbiertoPorNumeroMesa.get(Number(numeroMesa)) ?? null;
}

export function obtenerNumerosMesaOcupados() {
  const ocupados = new Set();

  folioAbiertoPorNumeroMesa.forEach((_folioId, numeroMesa) => {
    if (mesaTieneFolioAbierto(numeroMesa)) {
      ocupados.add(String(numeroMesa));
    }
  });

  return ocupados;
}

export function folioSigueAbierto(folioId) {
  const entrada = cacheFolios.get(String(folioId));
  return entrada?.estado === 'abierta';
}

export async function verificarFolioAbiertoEnServidor(folioId, negocioId = negocioIdCache) {
  if (!folioId) {
    return null;
  }

  const negocio = negocioId ?? negocioIdCache;
  if (!negocio) {
    return null;
  }

  const { data, error } = await queryConNegocio(
    supabase
      .from('mesas_folios_vista')
      .select(
        'id, negocio_id, numero_mesa, estado, creado_por, abierta_en, numero_ronda_siguiente, carrito_snapshot'
      )
      .eq('id', folioId)
      .maybeSingle(),
    negocio
  );

  if (error) {
    return null;
  }

  if (!data) {
    removerFolioDeCache(folioId);
    reconstruirIndiceMesasAbiertas();
    return 'eliminado';
  }

  aplicarFilaACache(data);
  reconstruirIndiceMesasAbiertas();

  if (data.estado === 'abierta') {
    return 'abierta';
  }

  marcarFolioCerradoPorCobro(folioId);
  return 'cerrada';
}

export function folioCarritoEnmascaradoParaUsuarioActual(folioId) {
  if (!folioId) return false;

  const entrada = cacheFolios.get(String(folioId));
  if (!entrada || entrada.estado !== 'abierta') {
    return false;
  }

  return !puedeVerCarritoMesa({ creado_por: entrada.creadoPor });
}

export function persistirCarritosMesas(carritos) {
  Object.entries(carritos || {}).forEach(([folioId, snapshot]) => {
    if (!folioId) return;

    const clave = String(folioId);
    const anterior = cacheFolios.get(clave);
    const suprimirEcoCarrito = debeSuprimirPersistEco(snapshot);
    const contadorCambio = contadorRondaCambioEnSnapshot(snapshot, anterior);

    if (suprimirEcoCarrito && !contadorCambio) {
      return;
    }

    if (suprimirEcoCarrito && contadorCambio && anterior) {
      const entradaFinal = {
        ...anterior,
        numeroRondaSiguiente: snapshot.numeroRondaSiguiente,
      };

      if (entradaFinal.estado !== 'abierta') {
        return;
      }

      cacheFolios.set(clave, entradaFinal);
      if (entradaFinal.numeroMesa != null) {
        folioAbiertoPorNumeroMesa.set(entradaFinal.numeroMesa, clave);
      }

      registrarSnapshotFlushPropio(clave, {
        form: entradaFinal.form,
        pagoRecibido: entradaFinal.pagoRecibido,
        nextLineaId: entradaFinal.nextLineaId,
      });
      void flushFolioToSupabase(folioId);
      return;
    }

    const normalizado = normalizarSnapshotDesdeJson(
      snapshot,
      snapshot?.numeroRondaSiguiente ??
        anterior?.numeroRondaSiguiente ??
        1
    );

    const entradaFinal = {
      ...normalizado,
      numeroRondaSiguiente:
        snapshot?.numeroRondaSiguiente ??
        anterior?.numeroRondaSiguiente ??
        normalizado.numeroRondaSiguiente ??
        1,
      numeroRondaSiguientePersistidoEnServidor:
        anterior?.numeroRondaSiguientePersistidoEnServidor ??
        anterior?.numeroRondaSiguiente ??
        1,
      numeroMesa: anterior?.numeroMesa,
      estado: anterior?.estado ?? 'abierta',
      creadoPor: anterior?.creadoPor ?? null,
      abiertaEn: anterior?.abiertaEn ?? null,
    };

    if (entradaFinal.estado !== 'abierta') {
      return;
    }

    cacheFolios.set(clave, entradaFinal);
    if (entradaFinal.numeroMesa != null) {
      folioAbiertoPorNumeroMesa.set(entradaFinal.numeroMesa, clave);
    }

    registrarSnapshotFlushPropio(clave, {
      form: entradaFinal.form,
      pagoRecibido: entradaFinal.pagoRecibido,
      nextLineaId: entradaFinal.nextLineaId,
    });
    void flushFolioToSupabase(folioId);
  });
}

export function limpiarCarritoFolio() {
  // El folio cerrado se elimina del cache; no se reutiliza para nuevas sesiones de mesa.
}

export async function cerrarFolioMesa(folioId, cobro = {}) {
  if (!folioId || !negocioIdCache) {
    throw new Error('No se pudo cerrar el folio de la mesa.');
  }

  const payload = {
    estado: 'cerrada',
    cerrada_en: ahoraNegocio().toISOString(),
    cerrado_por: cobro.cerradoPor ?? null,
    subtotal: cobro.subtotal ?? 0,
    descuento_tipo: cobro.descuentoTipo ?? null,
    descuento_valor: cobro.descuentoValor ?? null,
    descuento_monto_aplicado: cobro.descuentoMontoAplicado ?? 0,
    descuento_razon: cobro.descuentoRazon ?? null,
    descuento_autorizado_por: cobro.descuentoAutorizadoPor ?? null,
    propina_tipo: cobro.propinaTipo ?? null,
    propina_valor: cobro.propinaValor ?? null,
    propina_monto_aplicado: cobro.propinaMontoAplicado ?? 0,
    total_cobrado: cobro.totalCobrado ?? 0,
    forma_pago: cobro.formaPago ?? null,
    descuento_promocion: cobro.descuentoPromocion ?? 0,
    promociones_detalle: cobro.promocionesDetalle ?? null,
  };

  const { data, error } = await queryConNegocio(
    supabase
      .from('mesas_folios')
      .update(payload)
      .eq('id', folioId)
      .eq('estado', 'abierta')
      .select(COLUMNAS_MESAS_FOLIOS_CIERRE_SELECT),
    negocioIdCache
  );

  if (error) {
    throw error;
  }

  if (!supabaseAfectoAlMenosUnaFila(data)) {
    throw crearErrorFolioSinFilasAfectadas('UPDATE cierre');
  }

  aplicarFilaACache(data[0]);
  reconstruirIndiceMesasAbiertas();
  return data[0];
}

export async function eliminarFolioMesa(folioId) {
  if (!folioId || !negocioIdCache) {
    return false;
  }

  if (folioFueCerradoPorCobro(folioId)) {
    return false;
  }

  const { data, error } = await queryConNegocio(
    supabase.from('mesas_folios').delete().eq('id', folioId).select('id'),
    negocioIdCache
  );

  if (error) {
    throw error;
  }

  if (!supabaseAfectoAlMenosUnaFila(data)) {
    throw crearErrorFolioSinFilasAfectadas('DELETE');
  }

  removerFolioDeCache(folioId);
  reconstruirIndiceMesasAbiertas();
  return true;
}

export async function hidratarFoliosMesas(negocioId) {
  negocioIdCache = negocioId ?? null;
  cacheFolios.clear();
  folioAbiertoPorNumeroMesa.clear();

  if (!negocioId) {
    return cargarCarritosMesasAbiertos();
  }

  const { data, error } = await queryConNegocio(
    supabase
      .from('mesas_folios_vista')
      .select(
        'id, negocio_id, numero_mesa, estado, creado_por, abierta_en, numero_ronda_siguiente, carrito_snapshot'
      )
      .eq('estado', 'abierta')
      .order('abierta_en', { ascending: true }),
    negocioId
  );

  if (!error && data) {
    data.forEach(aplicarFilaACache);
  }

  reconstruirIndiceMesasAbiertas();
  return cargarCarritosMesasAbiertos();
}

export async function abrirFolioMesa({
  negocioId,
  numeroMesa,
  creadoPor,
  carritoSnapshot: carritoSnapshotEntrada = null,
  jornadaId = null,
}) {
  const existente = obtenerFolioAbiertoPorMesa(numeroMesa);
  if (existente) {
    return existente;
  }

  const carritoSnapshot = carritoSnapshotEntrada
    ? serializarCarritoSnapshot(normalizarSnapshotDesdeJson(carritoSnapshotEntrada))
    : crearCarritoSnapshotVacio();
  const payload = payloadConNegocio(
    {
      numero_mesa: numeroMesa,
      estado: 'abierta',
      creado_por: creadoPor ?? null,
      carrito_snapshot: serializarCarritoSnapshot(carritoSnapshot),
      numero_ronda_siguiente: 1,
      jornada_id: jornadaId ?? null,
    },
    negocioId
  );

  const { data, error } = await supabase
    .from('mesas_folios')
    .insert(payload)
    .select(
      'id, negocio_id, numero_mesa, estado, creado_por, abierta_en, numero_ronda_siguiente, carrito_snapshot'
    )
    .single();

  if (error || !data) {
    throw error ?? new Error('No se pudo abrir la mesa.');
  }

  negocioIdCache = negocioId ?? null;
  aplicarFilaACache(data);
  return String(data.id);
}

export function obtenerFolioIdDesdePayloadRealtime(payload) {
  const eventType = String(payload.eventType ?? payload.type ?? '').toUpperCase();
  const registro = payload.new && Object.keys(payload.new).length > 0 ? payload.new : null;
  const anterior = payload.old && Object.keys(payload.old).length > 0 ? payload.old : null;

  if (eventType === 'DELETE') {
    return anterior?.id != null ? String(anterior.id) : null;
  }

  return registro?.id != null ? String(registro.id) : null;
}

export function sincronizarFilaDesdeRealtime(payload) {
  const eventType = String(payload.eventType ?? payload.type ?? '').toUpperCase();
  const registro = payload.new && Object.keys(payload.new).length > 0 ? payload.new : null;
  const anterior = payload.old && Object.keys(payload.old).length > 0 ? payload.old : null;

  if (eventType === 'DELETE') {
    removerFolioDeCache(anterior?.id);
    reconstruirIndiceMesasAbiertas();
    return;
  }

  if (!registro) return;

  if (negocioIdCache && registro.negocio_id && registro.negocio_id !== negocioIdCache) {
    return;
  }

  aplicarFilaACache(registro);
  reconstruirIndiceMesasAbiertas();
}

function normalizarEstadoCobroMesa(entrada) {
  if (!entrada || typeof entrada !== 'object') {
    return null;
  }

  const folioId = entrada.folioId != null ? String(entrada.folioId) : null;
  if (!folioId) {
    return null;
  }

  const propinaPorcentaje = entrada.propinaPorcentajeSeleccionado;
  const propinaPorcentajeNormalizado =
    propinaPorcentaje == null || propinaPorcentaje === ''
      ? null
      : Number(propinaPorcentaje);

  return {
    folioId,
    abierto: Boolean(entrada.abierto),
    descuentoTipo:
      entrada.descuentoTipo === 'monto_fijo' ? 'monto_fijo' : 'porcentaje',
    descuentoValor: entrada.descuentoValor != null ? String(entrada.descuentoValor) : '',
    descuentoRazon: entrada.descuentoRazon != null ? String(entrada.descuentoRazon) : '',
    propinaPorcentajeSeleccionado: Number.isFinite(propinaPorcentajeNormalizado)
      ? propinaPorcentajeNormalizado
      : null,
    propinaMontoExacto:
      entrada.propinaMontoExacto != null ? String(entrada.propinaMontoExacto) : '',
    propinaMontoExactoActivo: Boolean(entrada.propinaMontoExactoActivo),
    formaPago: entrada.formaPago != null ? String(entrada.formaPago) : '',
    pagoRecibido: entrada.pagoRecibido != null ? String(entrada.pagoRecibido) : '',
  };
}

export function persistirEstadoCobroMesa(folioId, estado = {}) {
  if (!folioId || typeof window === 'undefined') {
    return;
  }

  const normalizado = normalizarEstadoCobroMesa({
    folioId: String(folioId),
    ...estado,
  });

  if (!normalizado) {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY_MESA_COBRO_MODAL, JSON.stringify(normalizado));
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarEstadoCobroMesa(folioId) {
  if (!folioId || typeof window === 'undefined') {
    return null;
  }

  try {
    const serializado = window.localStorage.getItem(STORAGE_KEY_MESA_COBRO_MODAL);
    if (!serializado) {
      return null;
    }

    const parsed = JSON.parse(serializado);
    const normalizado = normalizarEstadoCobroMesa(parsed);

    if (!normalizado || normalizado.folioId !== String(folioId)) {
      return null;
    }

    return normalizado;
  } catch {
    return null;
  }
}

export function limpiarEstadoCobroMesa() {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.removeItem(STORAGE_KEY_MESA_COBRO_MODAL);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function cargarMesaActiva() {
  if (typeof window === 'undefined') return null;

  try {
    const folioId = window.localStorage.getItem(STORAGE_KEY_MESA_ACTIVA);
    return folioId && String(folioId).trim() ? String(folioId).trim() : null;
  } catch {
    return null;
  }
}

export function persistirMesaActiva(folioId) {
  if (typeof window === 'undefined' || !folioId) return;

  try {
    window.localStorage.setItem(STORAGE_KEY_MESA_ACTIVA, String(folioId));
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function limpiarMesaActiva() {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(STORAGE_KEY_MESA_ACTIVA);
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

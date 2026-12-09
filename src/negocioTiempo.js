import { ZONA_NEGOCIO, ZONA_NEGOCIO_UTC_OFFSET_HORAS } from './zonaNegocio';

const STORAGE_KEY_SKEW_MS = 'negocio_tiempo_skew_ms';
const CAPTURA_LOCAL_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

let skewMs = 0;
let skewInicializado = false;

export function cargarSkewPersistido() {
  if (skewInicializado) return skewMs;
  skewInicializado = true;
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY_SKEW_MS);
    if (raw != null && raw !== '') {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) {
        skewMs = parsed;
      }
    }
  } catch {
    // localStorage no disponible
  }
  return skewMs;
}

export function persistirSkewMs(valor) {
  skewMs = Number.isFinite(valor) ? valor : 0;
  skewInicializado = true;
  try {
    window.localStorage?.setItem(STORAGE_KEY_SKEW_MS, String(skewMs));
  } catch {
    // ignorar
  }
}

export function obtenerSkewMs() {
  cargarSkewPersistido();
  return skewMs;
}

export function reiniciarSkewParaTests() {
  skewMs = 0;
  skewInicializado = false;
}

export function aplicarInstanteServidor(ahoraIso) {
  if (!ahoraIso) return null;
  const servidorMs = new Date(ahoraIso).getTime();
  if (!Number.isFinite(servidorMs)) return null;
  const nuevoSkew = servidorMs - Date.now();
  persistirSkewMs(nuevoSkew);
  return {
    ahora: new Date(servidorMs),
    skewMs: nuevoSkew,
    desincronizadoMinutos: Math.abs(nuevoSkew) / 60_000,
  };
}

export function ahoraNegocio() {
  cargarSkewPersistido();
  return new Date(Date.now() + skewMs);
}

export function fechaHoyNegocio(instante = ahoraNegocio()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_NEGOCIO }).format(instante);
}

export function claveFechaEnZonaNegocio(instante) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_NEGOCIO }).format(instante);
}

export function obtenerRangoFechaClaveNegocio(claveFecha) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(claveFecha ?? '').trim());
  if (!match) {
    const ahora = ahoraNegocio();
    return { inicio: ahora, fin: ahora };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const h = ZONA_NEGOCIO_UTC_OFFSET_HORAS;

  const inicio = new Date(Date.UTC(year, month - 1, day, h, 0, 0, 0));
  const fin = new Date(Date.UTC(year, month - 1, day + 1, h, 0, 0, 0) - 1);

  return { inicio, fin };
}

/**
 * Convierte valor de input datetime-local (pared Mérida) a ISO UTC para timestamptz.
 * No usa el reloj del equipo; funciona offline.
 */
export function programadoParaMeridaDesdeCaptura(captura) {
  const texto = String(captura ?? '').trim();
  const match = CAPTURA_LOCAL_REGEX.exec(texto);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);

  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    !Number.isFinite(hour) ||
    !Number.isFinite(minute)
  ) {
    return null;
  }

  const utcMs = Date.UTC(
    year,
    month - 1,
    day,
    hour + ZONA_NEGOCIO_UTC_OFFSET_HORAS,
    minute,
    0,
    0
  );

  return new Date(utcMs).toISOString();
}

export async function sincronizarInstanteNegocio(supabase) {
  if (!supabase) {
    cargarSkewPersistido();
    return { ok: false, usoSkewPersistido: true, desincronizadoMinutos: null };
  }

  const { data, error } = await supabase.rpc('instante_negocio');

  if (error || !data?.ahora) {
    cargarSkewPersistido();
    return {
      ok: false,
      usoSkewPersistido: true,
      error,
      desincronizadoMinutos: null,
    };
  }

  const resultado = aplicarInstanteServidor(data.ahora);
  return {
    ok: true,
    usoSkewPersistido: false,
    fecha: data.fecha ?? fechaHoyNegocio(resultado.ahora),
    zona: data.zona ?? ZONA_NEGOCIO,
    desincronizadoMinutos: resultado?.desincronizadoMinutos ?? null,
  };
}

export function minutosDesincronizacionReloj() {
  cargarSkewPersistido();
  return Math.abs(skewMs) / 60_000;
}

export const UMBRAL_AVISO_DESINCRONIZACION_MIN = 2;

export function debeMostrarAvisoRelojDesincronizado() {
  return minutosDesincronizacionReloj() > UMBRAL_AVISO_DESINCRONIZACION_MIN;
}

export function formatearHoraZonaNegocio(isoODate, opciones = {}) {
  const fecha = isoODate instanceof Date ? isoODate : new Date(isoODate);
  if (Number.isNaN(fecha.getTime())) return '—';

  return fecha.toLocaleTimeString('es-MX', {
    timeZone: ZONA_NEGOCIO,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...opciones,
  });
}

export function formatearFechaHoraZonaNegocio(isoODate, opciones = {}) {
  const fecha = isoODate instanceof Date ? isoODate : new Date(isoODate);
  if (Number.isNaN(fecha.getTime())) return '—';

  return fecha.toLocaleString('es-MX', {
    timeZone: ZONA_NEGOCIO,
    ...opciones,
  });
}

/** Fecha+hora corta para encabezados de jornada (día Mérida, independiente de TZ del equipo). */
export function formatearFechaHoraEncabezadoJornadaNegocio(isoODate) {
  return formatearFechaHoraZonaNegocio(isoODate, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/** Equivalente a toLocaleString es-MX dateStyle/timeStyle short en ZONA_NEGOCIO. */
export function formatearFechaHoraCortaZonaNegocio(isoODate) {
  const fecha = isoODate instanceof Date ? isoODate : new Date(isoODate);
  if (Number.isNaN(fecha.getTime())) return '—';

  return fecha.toLocaleString('es-MX', {
    timeZone: ZONA_NEGOCIO,
    dateStyle: 'short',
    timeStyle: 'short',
  });
}
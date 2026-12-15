import { ahoraNegocio } from './negocioTiempo';
import { productoEstaActivo } from './productoActivo';
import { ZONA_NEGOCIO } from './zonaNegocio';

export const DIAS_ISO = [1, 2, 3, 4, 5, 6, 7];

export const ETIQUETAS_DIA_CORTA = {
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
  7: 'Dom',
};

export const ETIQUETAS_DIA_COMPLETA = {
  1: 'Lunes',
  2: 'Martes',
  3: 'Miércoles',
  4: 'Jueves',
  5: 'Viernes',
  6: 'Sábado',
  7: 'Domingo',
};

const ISO_POR_WEEKDAY_EN = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function diaIsoAnterior(diaIso) {
  if (diaIso === 1) return 7;
  return diaIso - 1;
}

export function parseHoraAMinutos(valor) {
  if (valor == null || valor === '') return null;

  const texto = String(valor).trim();
  const coincidencia = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(texto);
  if (!coincidencia) return null;

  const horas = Number(coincidencia[1]);
  const minutos = Number(coincidencia[2]);
  const segundos = coincidencia[3] != null ? Number(coincidencia[3]) : 0;

  if (
    !Number.isFinite(horas) ||
    !Number.isFinite(minutos) ||
    !Number.isFinite(segundos) ||
    horas < 0 ||
    horas > 23 ||
    minutos < 0 ||
    minutos > 59 ||
    segundos < 0 ||
    segundos > 59
  ) {
    return null;
  }

  return horas * 60 + minutos;
}

export function formatearMinutosComoHora(minutos) {
  const total = Number(minutos);
  if (!Number.isFinite(total) || total < 0) return '00:00';

  const horas = Math.floor(total / 60) % 24;
  const mins = total % 60;
  return `${String(horas).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function formatearHoraCapturaParaInput(valor) {
  if (valor == null || valor === '') return '';
  const minutos = parseHoraAMinutos(valor);
  if (minutos == null) return '';
  return formatearMinutosComoHora(minutos);
}

function partesEnZonaNegocio(fecha) {
  const instante = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(instante.getTime())) {
    return null;
  }

  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_NEGOCIO,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(instante);

  const weekday = partes.find((parte) => parte.type === 'weekday')?.value;
  const hour = Number(partes.find((parte) => parte.type === 'hour')?.value);
  const minute = Number(partes.find((parte) => parte.type === 'minute')?.value);

  const diaIso = ISO_POR_WEEKDAY_EN[weekday];
  if (diaIso == null || !Number.isFinite(hour) || !Number.isFinite(minute)) {
    return null;
  }

  return { diaIso, minutos: hour * 60 + minute };
}

export function instanteDesdeNegocio(ahora = ahoraNegocio()) {
  return partesEnZonaNegocio(ahora) ?? { diaIso: 1, minutos: 0 };
}

export function diasSemanaEfectivos(raw, { valorPorDefecto = DIAS_ISO } = {}) {
  if (raw == null) {
    return [...valorPorDefecto];
  }

  if (!Array.isArray(raw) || raw.length === 0) {
    return [...valorPorDefecto];
  }

  const normalizados = [...new Set(raw.map((dia) => Number(dia)).filter((dia) => DIAS_ISO.includes(dia)))].sort(
    (a, b) => a - b
  );

  if (normalizados.length === 0) {
    return [...valorPorDefecto];
  }

  return normalizados;
}

function diasDisponiblesEfectivos(producto) {
  return diasSemanaEfectivos(producto?.dias_disponibles);
}

function tieneRestriccionHorarioEnCampos(horaInicio, horaFin) {
  if (horaInicio == null && horaFin == null) return false;
  if (horaInicio == null || horaFin == null) return false;
  return parseHoraAMinutos(horaInicio) != null && parseHoraAMinutos(horaFin) != null;
}

/**
 * Día ISO y minutos en ventana de disponibilidad (misma semántica que productos).
 * @param {{ dias?: number[] | null, horaInicio?: string | null, horaFin?: string | null }} reglas
 */
export function disponibilidadVentanaVigente(reglas, instante) {
  const dias = diasSemanaEfectivos(reglas?.dias);
  const diaIso = instante?.diaIso;
  const minutos = instante?.minutos;

  if (!DIAS_ISO.includes(diaIso) || !Number.isFinite(minutos)) {
    return true;
  }

  const horaInicio = reglas?.horaInicio;
  const horaFin = reglas?.horaFin;

  if (!tieneRestriccionHorarioEnCampos(horaInicio, horaFin)) {
    return dias.includes(diaIso);
  }

  const desdeMin = parseHoraAMinutos(horaInicio);
  const hastaMin = parseHoraAMinutos(horaFin);
  if (desdeMin == null || hastaMin == null) {
    return dias.includes(diaIso);
  }

  if (desdeMin < hastaMin) {
    return dias.includes(diaIso) && minutosEnRangoHorario(minutos, desdeMin, hastaMin);
  }

  const diaAnterior = diaIsoAnterior(diaIso);
  const enTramoNocturnoDiaDueño = dias.includes(diaIso) && minutos >= desdeMin;
  const enTramoMadrugadaDiaSiguiente = dias.includes(diaAnterior) && minutos < hastaMin;

  return enTramoNocturnoDiaDueño || enTramoMadrugadaDiaSiguiente;
}

function tieneTodosLosDias(dias) {
  return dias.length === 7 && DIAS_ISO.every((dia) => dias.includes(dia));
}

function tieneRestriccionDias(producto) {
  const dias = diasDisponiblesEfectivos(producto);
  const raw = producto?.dias_disponibles;
  if (raw == null) return false;
  if (!Array.isArray(raw) || raw.length === 0) return false;
  return !tieneTodosLosDias(dias);
}

function tieneRestriccionHorario(producto) {
  return tieneRestriccionHorarioEnCampos(producto?.hora_desde, producto?.hora_hasta);
}

export function productoTieneRestriccionDisponibilidad(producto) {
  return tieneRestriccionDias(producto) || tieneRestriccionHorario(producto);
}

function minutosEnRangoHorario(minutos, desdeMin, hastaMin) {
  if (desdeMin == null || hastaMin == null) return true;
  if (desdeMin === hastaMin) return false;

  if (desdeMin < hastaMin) {
    return minutos >= desdeMin && minutos < hastaMin;
  }

  return minutos >= desdeMin || minutos < hastaMin;
}

export function productoDisponible(producto, instante) {
  return disponibilidadVentanaVigente(
    {
      dias: producto?.dias_disponibles,
      horaInicio: producto?.hora_desde,
      horaFin: producto?.hora_hasta,
    },
    instante
  );
}

export function productoVendibleAhora(producto, instante) {
  return productoEstaActivo(producto) && productoDisponible(producto, instante);
}

function describirRangoDias(dias) {
  if (dias.length === 1) {
    return ETIQUETAS_DIA_CORTA[dias[0]];
  }

  const ordenados = [...dias].sort((a, b) => a - b);
  let inicio = ordenados[0];
  let anterior = ordenados[0];
  const segmentos = [];

  for (let indice = 1; indice < ordenados.length; indice += 1) {
    const actual = ordenados[indice];
    if (actual === anterior + 1) {
      anterior = actual;
      continue;
    }

    segmentos.push(
      inicio === anterior
        ? ETIQUETAS_DIA_CORTA[inicio]
        : `${ETIQUETAS_DIA_CORTA[inicio]}–${ETIQUETAS_DIA_CORTA[anterior]}`
    );
    inicio = actual;
    anterior = actual;
  }

  segmentos.push(
    inicio === anterior
      ? ETIQUETAS_DIA_CORTA[inicio]
      : `${ETIQUETAS_DIA_CORTA[inicio]}–${ETIQUETAS_DIA_CORTA[anterior]}`
  );

  return segmentos.join(', ');
}

export function describirDisponibilidad(producto) {
  if (!productoTieneRestriccionDisponibilidad(producto)) {
    return null;
  }

  const partes = [];
  const dias = diasDisponiblesEfectivos(producto);

  if (tieneRestriccionDias(producto)) {
    partes.push(describirRangoDias(dias));
  }

  if (tieneRestriccionHorario(producto)) {
    const desde = formatearHoraCapturaParaInput(producto.hora_desde);
    const hasta = formatearHoraCapturaParaInput(producto.hora_hasta);
    if (desde && hasta) {
      partes.push(`${desde}–${hasta}`);
    }
  }

  return partes.length > 0 ? partes.join(' · ') : null;
}

export function etiquetaNoDisponible(producto, instante) {
  const dias = diasDisponiblesEfectivos(producto);
  const diaIso = instante?.diaIso;

  if (tieneRestriccionHorario(producto)) {
    const desdeMin = parseHoraAMinutos(producto.hora_desde);
    const hastaMin = parseHoraAMinutos(producto.hora_hasta);
    const desdeTexto = formatearHoraCapturaParaInput(producto.hora_desde);
    const hastaTexto = formatearHoraCapturaParaInput(producto.hora_hasta);

    if (desdeMin != null && hastaMin != null && desdeTexto && hastaTexto) {
      if (productoDisponible(producto, instante)) {
        return null;
      }

      if (desdeMin > hastaMin) {
        const diaAnterior = diaIsoAnterior(diaIso);
        const enMadrugada = dias.includes(diaAnterior) && instante.minutos < hastaMin;
        if (enMadrugada || dias.includes(diaIso)) {
          return `Disponible de ${desdeTexto} a ${hastaTexto}`;
        }
      } else if (dias.includes(diaIso)) {
        return `Disponible de ${desdeTexto} a ${hastaTexto}`;
      }
    }
  }

  if (!dias.includes(diaIso)) {
    return 'No disponible hoy';
  }

  if (tieneRestriccionHorario(producto) && !productoDisponible(producto, instante)) {
    const desdeTexto = formatearHoraCapturaParaInput(producto.hora_desde);
    const hastaTexto = formatearHoraCapturaParaInput(producto.hora_hasta);
    if (desdeTexto && hastaTexto) {
      return `Disponible de ${desdeTexto} a ${hastaTexto}`;
    }
  }

  return null;
}
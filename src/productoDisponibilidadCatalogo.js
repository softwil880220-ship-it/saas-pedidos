import { DIAS_ISO, formatearHoraCapturaParaInput, parseHoraAMinutos } from './productoDisponibilidad';

export const DIAS_DISPONIBLES_FORM_DEFAULT = [...DIAS_ISO];

export function crearDisponibilidadFormVacia() {
  return {
    diasDisponibles: DIAS_DISPONIBLES_FORM_DEFAULT,
    limitarHorario: false,
    horaDesde: '',
    horaHasta: '',
  };
}

export function disponibilidadFormDesdeProducto(producto) {
  const raw = producto?.dias_disponibles;
  let diasDisponibles = DIAS_DISPONIBLES_FORM_DEFAULT;

  if (Array.isArray(raw) && raw.length > 0) {
    const normalizados = [...new Set(raw.map((dia) => Number(dia)).filter((dia) => DIAS_ISO.includes(dia)))].sort(
      (a, b) => a - b
    );
    if (normalizados.length > 0) {
      diasDisponibles = normalizados;
    }
  }

  const horaDesde = formatearHoraCapturaParaInput(producto?.hora_desde);
  const horaHasta = formatearHoraCapturaParaInput(producto?.hora_hasta);
  const limitarHorario = Boolean(horaDesde && horaHasta);

  return {
    diasDisponibles,
    limitarHorario,
    horaDesde: limitarHorario ? horaDesde : '',
    horaHasta: limitarHorario ? horaHasta : '',
  };
}

export function validarDisponibilidadForm(form) {
  const dias = Array.isArray(form?.diasDisponibles) ? form.diasDisponibles : [];
  const diasValidos = [...new Set(dias.map((dia) => Number(dia)).filter((dia) => DIAS_ISO.includes(dia)))];

  if (diasValidos.length === 0) {
    return { valido: false, mensaje: 'Selecciona al menos un día de disponibilidad.' };
  }

  if (!form?.limitarHorario) {
    return { valido: true, diasDisponibles: diasValidos.sort((a, b) => a - b) };
  }

  const horaDesde = String(form?.horaDesde ?? '').trim();
  const horaHasta = String(form?.horaHasta ?? '').trim();

  if (!horaDesde || !horaHasta) {
    return { valido: false, mensaje: 'Indica hora Desde y Hasta para limitar el horario.' };
  }

  const desdeMin = parseHoraAMinutos(horaDesde);
  const hastaMin = parseHoraAMinutos(horaHasta);

  if (desdeMin == null || hastaMin == null) {
    return { valido: false, mensaje: 'Las horas no son válidas.' };
  }

  if (desdeMin === hastaMin) {
    return { valido: false, mensaje: 'Hora Desde y Hasta deben ser distintas.' };
  }

  return { valido: true, diasDisponibles: diasValidos.sort((a, b) => a - b), horaDesde, horaHasta };
}

export function payloadDisponibilidadDesdeForm(form) {
  const validacion = validarDisponibilidadForm(form);
  if (!validacion.valido) {
    return { ok: false, mensaje: validacion.mensaje };
  }

  if (!form?.limitarHorario) {
    return {
      ok: true,
      payload: {
        dias_disponibles: validacion.diasDisponibles,
        hora_desde: null,
        hora_hasta: null,
      },
    };
  }

  return {
    ok: true,
    payload: {
      dias_disponibles: validacion.diasDisponibles,
      hora_desde: validacion.horaDesde,
      hora_hasta: validacion.horaHasta,
    },
  };
}
import {
  describirDisponibilidad,
  etiquetaNoDisponible,
  instanteDesdeNegocio,
  parseHoraAMinutos,
  productoDisponible,
  productoVendibleAhora,
} from './productoDisponibilidad';
import { productoEstaActivo } from './productoActivo';

function meridaUtc(year, month, day, hour, minute = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour + 6, minute, 0));
}

const INSTANTE_LUNES_MEDIODIA = { diaIso: 1, minutos: 12 * 60 };
const INSTANTE_MARTES_10 = { diaIso: 2, minutos: 10 * 60 };

describe('parseHoraAMinutos', () => {
  test('acepta HH:MM y HH:MM:SS', () => {
    expect(parseHoraAMinutos('12:00')).toBe(720);
    expect(parseHoraAMinutos('23:59:59')).toBe(23 * 60 + 59);
    expect(parseHoraAMinutos('00:00')).toBe(0);
  });
});

describe('instanteDesdeNegocio', () => {
  test('usa America/Merida y no la zona del navegador', () => {
    const fecha = meridaUtc(2024, 6, 17, 12, 30);
    expect(instanteDesdeNegocio(fecha)).toEqual({ diaIso: 1, minutos: 12 * 60 + 30 });
  });
});

describe('productoDisponible', () => {
  const productoBase = { id: 1, activo: true };

  test('default: todos los días y todo el día', () => {
    expect(productoDisponible(productoBase, INSTANTE_LUNES_MEDIODIA)).toBe(true);
    expect(productoDisponible({}, INSTANTE_MARTES_10)).toBe(true);
  });

  test('día excluido', () => {
    const producto = {
      ...productoBase,
      dias_disponibles: [1, 3, 5],
    };
    expect(productoDisponible(producto, INSTANTE_LUNES_MEDIODIA)).toBe(true);
    expect(productoDisponible(producto, INSTANTE_MARTES_10)).toBe(false);
  });

  test('rango normal: desde incluido, hasta excluido', () => {
    const producto = {
      ...productoBase,
      dias_disponibles: [1],
      hora_desde: '12:00',
      hora_hasta: '18:00',
    };

    expect(productoDisponible(producto, { diaIso: 1, minutos: 12 * 60 })).toBe(true);
    expect(productoDisponible(producto, { diaIso: 1, minutos: 17 * 60 + 59 })).toBe(true);
    expect(productoDisponible(producto, { diaIso: 1, minutos: 18 * 60 })).toBe(false);
    expect(productoDisponible(producto, { diaIso: 1, minutos: 11 * 60 + 59 })).toBe(false);
  });

  test('cruce de medianoche con día dueño en la lista', () => {
    const producto = {
      ...productoBase,
      dias_disponibles: [5],
      hora_desde: '23:00',
      hora_hasta: '02:00',
    };

    expect(productoDisponible(producto, { diaIso: 5, minutos: 23 * 60 + 30 })).toBe(true);
    expect(productoDisponible(producto, { diaIso: 6, minutos: 60 })).toBe(true);
    expect(productoDisponible(producto, { diaIso: 6, minutos: 3 * 60 })).toBe(false);
    expect(productoDisponible(producto, { diaIso: 6, minutos: 23 * 60 + 30 })).toBe(false);
  });

  test('límites 00:00 y 23:59 en rango diurno', () => {
    const producto = {
      ...productoBase,
      dias_disponibles: [1],
      hora_desde: '00:00',
      hora_hasta: '23:59',
    };

    expect(productoDisponible(producto, { diaIso: 1, minutos: 0 })).toBe(true);
    expect(productoDisponible(producto, { diaIso: 1, minutos: 23 * 60 + 58 })).toBe(true);
  });

  test('datos nulos o inválidos se tratan como disponible', () => {
    expect(productoDisponible({ dias_disponibles: [] }, INSTANTE_MARTES_10)).toBe(true);
    expect(productoDisponible({ dias_disponibles: [9, 10] }, INSTANTE_MARTES_10)).toBe(true);
    expect(
      productoDisponible(
        { dias_disponibles: [1], hora_desde: '08:00', hora_hasta: null },
        INSTANTE_LUNES_MEDIODIA
      )
    ).toBe(true);
  });
});

describe('describirDisponibilidad y etiquetaNoDisponible', () => {
  test('null sin restricción', () => {
    expect(describirDisponibilidad({ dias_disponibles: [1, 2, 3, 4, 5, 6, 7] })).toBeNull();
  });

  test('resume días y horario con abreviaturas de 3 letras', () => {
    const producto = {
      dias_disponibles: [1, 2, 3, 4, 5],
      hora_desde: '12:00:00',
      hora_hasta: '18:00:00',
    };
    expect(describirDisponibilidad(producto)).toBe('Lun–Vie · 12:00–18:00');
    expect(describirDisponibilidad({ dias_disponibles: [6] })).toBe('Sáb');
    expect(describirDisponibilidad({ dias_disponibles: [3] })).toBe('Mié');
  });

  test('etiqueta por día y por horario', () => {
    const soloSabado = { dias_disponibles: [6] };
    expect(etiquetaNoDisponible(soloSabado, INSTANTE_LUNES_MEDIODIA)).toBe('No disponible hoy');

    const conHorario = {
      dias_disponibles: [1],
      hora_desde: '12:00',
      hora_hasta: '18:00',
    };
    expect(etiquetaNoDisponible(conHorario, { diaIso: 1, minutos: 9 * 60 })).toBe(
      'Disponible de 12:00 a 18:00'
    );
  });
});

describe('productoVendibleAhora', () => {
  test('combina activo y disponibilidad', () => {
    const producto = {
      activo: false,
      dias_disponibles: [1, 2, 3, 4, 5, 6, 7],
    };
    expect(productoVendibleAhora(producto, INSTANTE_LUNES_MEDIODIA)).toBe(false);
    expect(
      productoVendibleAhora(
        { activo: true, dias_disponibles: [2] },
        INSTANTE_LUNES_MEDIODIA
      )
    ).toBe(false);
    expect(
      productoVendibleAhora(
        { activo: true, dias_disponibles: [1] },
        INSTANTE_LUNES_MEDIODIA
      )
    ).toBe(true);
    expect(productoEstaActivo({ activo: true })).toBe(true);
  });
});
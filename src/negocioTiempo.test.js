import { normalizarMeridianoHoraEs } from './jornadaHelpers';
import {
  programadoParaMeridaDesdeCaptura,
  obtenerRangoFechaClaveNegocio,
  aplicarInstanteServidor,
  fechaHoyNegocio,
  reiniciarSkewParaTests,
  ahoraNegocio,
  formatearFechaHoraCortaZonaNegocio,
  formatearFechaHoraEncabezadoJornadaNegocio,
  formatearHoraZonaNegocio,
} from './negocioTiempo';

const INSTANTE_ENCABEZADO_JORNADA = '2026-12-09T18:40:00.000Z';

function capitalizarMesEncabezadoJornada(texto) {
  return String(texto ?? '').replace(
    /(\d{1,2})\s+([a-záéíóúñ]+)\s+(\d{4})/i,
    (_, dia, mes, anio) => `${dia} ${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${anio}`
  );
}

function formatearEncabezadoJornadaComoDashboard(iso) {
  return capitalizarMesEncabezadoJornada(
    normalizarMeridianoHoraEs(formatearFechaHoraEncabezadoJornadaNegocio(iso))
  );
}

function conZonaEquipoSimulada(timeZone, fn) {
  const originalResolved = Intl.DateTimeFormat.prototype.resolvedOptions;
  Intl.DateTimeFormat.prototype.resolvedOptions = function resolvedOptions() {
    const base = originalResolved.call(this);
    return { ...base, timeZone };
  };

  try {
    fn();
  } finally {
    Intl.DateTimeFormat.prototype.resolvedOptions = originalResolved;
  }
}

describe('programadoParaMeridaDesdeCaptura', () => {
  test('medianoche Mérida → 06:00 UTC el mismo día', () => {
    expect(programadoParaMeridaDesdeCaptura('2026-12-09T00:00')).toBe(
      '2026-12-09T06:00:00.000Z'
    );
  });

  test('23:59 Mérida → 05:59 UTC del día siguiente', () => {
    expect(programadoParaMeridaDesdeCaptura('2026-12-09T23:59')).toBe(
      '2026-12-10T05:59:00.000Z'
    );
  });

  test('no depende del reloj del equipo (+3 h simulado)', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2030-01-01T15:00:00.000Z'));

    expect(programadoParaMeridaDesdeCaptura('2026-06-15T14:30')).toBe(
      '2026-06-15T20:30:00.000Z'
    );

    jest.useRealTimers();
  });

  test('no depende del reloj del equipo (-3 h simulado)', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2010-01-01T00:00:00.000Z'));

    expect(programadoParaMeridaDesdeCaptura('2026-06-15T14:30')).toBe(
      '2026-06-15T20:30:00.000Z'
    );

    jest.useRealTimers();
  });

  test('entrada inválida devuelve null', () => {
    expect(programadoParaMeridaDesdeCaptura('')).toBeNull();
    expect(programadoParaMeridaDesdeCaptura('2026/12/09 14:30')).toBeNull();
  });
});

describe('formatearFechaHoraEncabezadoJornadaNegocio', () => {
  test('muestra hora Mérida con equipo en America/New_York', () => {
    conZonaEquipoSimulada('America/New_York', () => {
      expect(formatearEncabezadoJornadaComoDashboard(INSTANTE_ENCABEZADO_JORNADA)).toBe(
        '09 Dic 2026, 12:40 p.m.'
      );
    });
  });

  test('muestra hora Mérida con equipo en Asia/Tokyo', () => {
    conZonaEquipoSimulada('Asia/Tokyo', () => {
      expect(formatearEncabezadoJornadaComoDashboard(INSTANTE_ENCABEZADO_JORNADA)).toBe(
        '09 Dic 2026, 12:40 p.m.'
      );
    });
  });
});

describe('formatearFechaHoraCortaZonaNegocio', () => {
  test('fecha/hora corta en Mérida con equipo en America/New_York', () => {
    conZonaEquipoSimulada('America/New_York', () => {
      expect(
        normalizarMeridianoHoraEs(
          formatearFechaHoraCortaZonaNegocio(INSTANTE_ENCABEZADO_JORNADA)
        )
      ).toBe('09/12/26, 12:40 p.m.');
    });
  });

  test('fecha/hora corta en Mérida con equipo en Asia/Tokyo', () => {
    conZonaEquipoSimulada('Asia/Tokyo', () => {
      expect(
        normalizarMeridianoHoraEs(
          formatearFechaHoraCortaZonaNegocio(INSTANTE_ENCABEZADO_JORNADA)
        )
      ).toBe('09/12/26, 12:40 p.m.');
    });
  });
});

describe('formatearHoraZonaNegocio', () => {
  test('hora en Mérida con equipo en America/New_York', () => {
    conZonaEquipoSimulada('America/New_York', () => {
      expect(
        normalizarMeridianoHoraEs(formatearHoraZonaNegocio(INSTANTE_ENCABEZADO_JORNADA))
      ).toBe('12:40 p.m.');
    });
  });

  test('hora en Mérida con equipo en Asia/Tokyo', () => {
    conZonaEquipoSimulada('Asia/Tokyo', () => {
      expect(
        normalizarMeridianoHoraEs(formatearHoraZonaNegocio(INSTANTE_ENCABEZADO_JORNADA))
      ).toBe('12:40 p.m.');
    });
  });
});

describe('obtenerRangoFechaClaveNegocio', () => {
  test('día calendario Mérida en UTC', () => {
    const { inicio, fin } = obtenerRangoFechaClaveNegocio('2026-12-09');
    expect(inicio.toISOString()).toBe('2026-12-09T06:00:00.000Z');
    expect(fin.toISOString()).toBe('2026-12-10T05:59:59.999Z');
  });
});

describe('skew y fechaHoyNegocio', () => {
  afterEach(() => {
    reiniciarSkewParaTests();
    jest.useRealTimers();
  });

  test('fechaHoyNegocio usa zona Mérida con skew aplicado', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-11-03T02:00:00.000Z'));
    reiniciarSkewParaTests();
    aplicarInstanteServidor('2026-11-03T02:00:00.000Z');

    expect(fechaHoyNegocio()).toBe('2026-11-02');
    expect(ahoraNegocio().toISOString()).toBe('2026-11-03T02:00:00.000Z');
  });

  test('fechaHoyNegocio es calendario Mérida aunque el equipo esté en America/New_York', () => {
    const originalResolved = Intl.DateTimeFormat.prototype.resolvedOptions;
    Intl.DateTimeFormat.prototype.resolvedOptions = function resolvedOptions() {
      const base = originalResolved.call(this);
      return { ...base, timeZone: 'America/New_York' };
    };

    try {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2026-11-03T05:45:00.000Z'));
      reiniciarSkewParaTests();
      aplicarInstanteServidor('2026-11-03T05:45:00.000Z');

      expect(fechaHoyNegocio()).toBe('2026-11-02');

      jest.setSystemTime(new Date('2026-11-03T06:30:00.000Z'));
      aplicarInstanteServidor('2026-11-03T06:30:00.000Z');

      expect(fechaHoyNegocio()).toBe('2026-11-03');
    } finally {
      Intl.DateTimeFormat.prototype.resolvedOptions = originalResolved;
    }
  });
});
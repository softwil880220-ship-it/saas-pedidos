import {
  construirRangosMesas,
  debeCerrarPanelAlSeleccionarRango,
  mesasVisiblesEnRango,
  numerosMesaOcupadosFueraDeConfig,
  rangoMuestraIndicadorOcupacion,
  rangoTieneMesasOcupadas,
  rangosMesasSonDistintos,
  resolverNumeroMesasNegocio,
} from './mesasRangosHelpers';

function ocupadas(...numeros) {
  return new Set(numeros.map(String));
}

describe('resolverNumeroMesasNegocio', () => {
  test('usa 10 si el valor es nulo o inválido', () => {
    expect(resolverNumeroMesasNegocio(null)).toBe(10);
    expect(resolverNumeroMesasNegocio(undefined)).toBe(10);
    expect(resolverNumeroMesasNegocio('x')).toBe(10);
  });
});

describe('construirRangosMesas', () => {
  test('10 mesas: un solo rango completo', () => {
    expect(construirRangosMesas(10)).toEqual([{ desde: 1, hasta: 10 }]);
  });

  test('25 mesas: tres rangos con el último parcial', () => {
    expect(construirRangosMesas(25)).toEqual([
      { desde: 1, hasta: 10 },
      { desde: 11, hasta: 20 },
      { desde: 21, hasta: 25 },
    ]);
  });

  test('40 mesas: cuatro rangos completos', () => {
    expect(construirRangosMesas(40)).toEqual([
      { desde: 1, hasta: 10 },
      { desde: 11, hasta: 20 },
      { desde: 21, hasta: 30 },
      { desde: 31, hasta: 40 },
    ]);
  });
});

describe('rangoTieneMesasOcupadas', () => {
  test('detecta ocupación dentro del rango', () => {
    expect(rangoTieneMesasOcupadas(11, 20, ocupadas(5, 12))).toBe(true);
    expect(rangoTieneMesasOcupadas(11, 20, ocupadas(5, 9))).toBe(false);
  });
});

describe('mesasVisiblesEnRango', () => {
  test('último rango parcial incluye solo mesas dentro del límite', () => {
    const mesas = mesasVisiblesEnRango({
      numeroMesas: 25,
      rango: { desde: 21, hasta: 25 },
      mesasOcupadas: ocupadas(),
    });

    expect(mesas.map((m) => m.numero)).toEqual([21, 22, 23, 24, 25]);
  });

  test('mesa ocupada fuera del número configurado aparece en el último rango', () => {
    const mesas = mesasVisiblesEnRango({
      numeroMesas: 8,
      rango: { desde: 1, hasta: 8 },
      mesasOcupadas: ocupadas(12),
    });

    expect(mesas.map((m) => m.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 12]);
    expect(mesas.find((m) => m.numero === 12)?.ocupada).toBe(true);
  });

  test('mesa ocupada fuera de config no aparece en rangos intermedios', () => {
    const mesas = mesasVisiblesEnRango({
      numeroMesas: 25,
      rango: { desde: 11, hasta: 20 },
      mesasOcupadas: ocupadas(30),
    });

    expect(mesas.map((m) => m.numero)).toEqual([
      11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
    ]);
  });
});

describe('numerosMesaOcupadosFueraDeConfig', () => {
  test('lista mesas ocupadas mayores al límite', () => {
    expect(numerosMesaOcupadosFueraDeConfig(10, ocupadas(3, 10, 11, 15))).toEqual([
      11, 15,
    ]);
  });
});

describe('rangoMuestraIndicadorOcupacion', () => {
  test('último rango marca ocupación si hay mesa fuera de config', () => {
    expect(
      rangoMuestraIndicadorOcupacion({
        numeroMesas: 8,
        rango: { desde: 1, hasta: 8 },
        mesasOcupadas: ocupadas(12),
      })
    ).toBe(true);
  });
});

describe('debeCerrarPanelAlSeleccionarRango', () => {
  const rango11a20 = { desde: 11, hasta: 20 };

  test('no cierra si el chip es el rango ya activo', () => {
    expect(
      debeCerrarPanelAlSeleccionarRango({
        rangoObjetivo: rango11a20,
        rangoActivo: rango11a20,
        hayPanelAbierto: true,
      })
    ).toBe(false);
  });

  test('no cierra si no hay panel abierto', () => {
    expect(
      debeCerrarPanelAlSeleccionarRango({
        rangoObjetivo: { desde: 1, hasta: 10 },
        rangoActivo: rango11a20,
        hayPanelAbierto: false,
      })
    ).toBe(false);
  });

  test('cierra si hay panel y el rango es distinto', () => {
    expect(
      debeCerrarPanelAlSeleccionarRango({
        rangoObjetivo: { desde: 1, hasta: 10 },
        rangoActivo: rango11a20,
        hayPanelAbierto: true,
      })
    ).toBe(true);
  });

  test('rangosMesasSonDistintos distingue desde y hasta', () => {
    expect(rangosMesasSonDistintos({ desde: 1, hasta: 10 }, { desde: 11, hasta: 20 })).toBe(
      true
    );
    expect(rangosMesasSonDistintos({ desde: 11, hasta: 20 }, { desde: 11, hasta: 20 })).toBe(
      false
    );
  });
});
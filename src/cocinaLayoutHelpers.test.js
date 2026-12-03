import {
  compararPedidosCocinaAntiguedadAsc,
  contarPedidosCocinaVisiblesEnLayout,
  MENSAJE_NEGOCIO_SIN_CANALES_COCINA,
  ordenarPedidosCocinaPresentacion,
  resolverLayoutVistaCocina,
  resolverTextosColumnaMostradorRecoger,
} from './cocinaLayoutHelpers';

const modulos = (overrides = {}) => ({
  habilitar_mesas: false,
  habilitar_mostrador: false,
  habilitar_recoger_domicilio: false,
  modulosCargados: true,
  ...overrides,
});

const textosCombinados = {
  tituloColumnaMostradorRecoger: 'Mostrador y recoger/domicilio',
  mensajeVacioColaMostradorRecoger:
    'No hay pedidos de mostrador ni recoger/domicilio en cola',
};

describe('resolverTextosColumnaMostradorRecoger', () => {
  test('sin cargar: textos combinados', () => {
    expect(
      resolverTextosColumnaMostradorRecoger(
        modulos({ modulosCargados: false, habilitar_mostrador: true })
      )
    ).toEqual(textosCombinados);
  });

  test('ambos canales', () => {
    expect(
      resolverTextosColumnaMostradorRecoger(
        modulos({
          habilitar_mostrador: true,
          habilitar_recoger_domicilio: true,
        })
      )
    ).toEqual(textosCombinados);
  });

  test('solo mostrador', () => {
    expect(
      resolverTextosColumnaMostradorRecoger(modulos({ habilitar_mostrador: true }))
    ).toEqual({
      tituloColumnaMostradorRecoger: 'Mostrador',
      mensajeVacioColaMostradorRecoger: 'No hay pedidos de mostrador en cola',
    });
  });

  test('solo recoger/domicilio', () => {
    expect(
      resolverTextosColumnaMostradorRecoger(
        modulos({ habilitar_recoger_domicilio: true })
      )
    ).toEqual({
      tituloColumnaMostradorRecoger: 'Recoger/domicilio',
      mensajeVacioColaMostradorRecoger: 'No hay pedidos de recoger/domicilio en cola',
    });
  });
});

describe('resolverLayoutVistaCocina', () => {
  test('módulos sin cargar: dos columnas y pestañas como hoy', () => {
    expect(
      resolverLayoutVistaCocina(
        modulos({
          modulosCargados: false,
          habilitar_mesas: false,
          habilitar_mostrador: false,
          habilitar_recoger_domicilio: false,
        })
      )
    ).toEqual({
      mostrarColumnaMesas: true,
      mostrarColumnaMostradorRecoger: true,
      esDosColumnas: true,
      gridTarjetasAnchoCompleto: false,
      mostrarTabsProgramados: true,
      sinCanalesCocinaHabilitados: false,
      ...textosCombinados,
    });
  });

  test('mesas y mostrador/recoger: dos columnas', () => {
    expect(
      resolverLayoutVistaCocina(
        modulos({
          habilitar_mesas: true,
          habilitar_mostrador: true,
          habilitar_recoger_domicilio: false,
        })
      )
    ).toMatchObject({
      mostrarColumnaMesas: true,
      mostrarColumnaMostradorRecoger: true,
      esDosColumnas: true,
      gridTarjetasAnchoCompleto: false,
      mostrarTabsProgramados: false,
      sinCanalesCocinaHabilitados: false,
      tituloColumnaMostradorRecoger: 'Mostrador',
      mensajeVacioColaMostradorRecoger: 'No hay pedidos de mostrador en cola',
    });

    expect(
      resolverLayoutVistaCocina(
        modulos({
          habilitar_mesas: true,
          habilitar_recoger_domicilio: true,
        })
      )
    ).toMatchObject({
      esDosColumnas: true,
      mostrarTabsProgramados: true,
      tituloColumnaMostradorRecoger: 'Recoger/domicilio',
    });
  });

  test('sin mesas: una columna mostrador/recoger con grilla ancha', () => {
    expect(
      resolverLayoutVistaCocina(
        modulos({
          habilitar_mostrador: true,
        })
      )
    ).toEqual({
      mostrarColumnaMesas: false,
      mostrarColumnaMostradorRecoger: true,
      esDosColumnas: false,
      gridTarjetasAnchoCompleto: true,
      mostrarTabsProgramados: false,
      sinCanalesCocinaHabilitados: false,
      tituloColumnaMostradorRecoger: 'Mostrador',
      mensajeVacioColaMostradorRecoger: 'No hay pedidos de mostrador en cola',
    });

    expect(
      resolverLayoutVistaCocina(
        modulos({
          habilitar_recoger_domicilio: true,
        })
      )
    ).toMatchObject({
      mostrarColumnaMesas: false,
      gridTarjetasAnchoCompleto: true,
      mostrarTabsProgramados: true,
      tituloColumnaMostradorRecoger: 'Recoger/domicilio',
    });
  });

  test('solo mesas: una columna mesas con grilla ancha', () => {
    expect(resolverLayoutVistaCocina(modulos({ habilitar_mesas: true }))).toEqual({
      mostrarColumnaMesas: true,
      mostrarColumnaMostradorRecoger: false,
      esDosColumnas: false,
      gridTarjetasAnchoCompleto: true,
      mostrarTabsProgramados: false,
      sinCanalesCocinaHabilitados: false,
      ...textosCombinados,
    });
  });

  test('ningún canal de cocina habilitado', () => {
    expect(resolverLayoutVistaCocina(modulos())).toEqual({
      mostrarColumnaMesas: false,
      mostrarColumnaMostradorRecoger: false,
      esDosColumnas: false,
      gridTarjetasAnchoCompleto: false,
      mostrarTabsProgramados: false,
      sinCanalesCocinaHabilitados: true,
      ...textosCombinados,
    });
  });

  test('mensaje de negocio sin canales', () => {
    expect(MENSAJE_NEGOCIO_SIN_CANALES_COCINA).toBe(
      'Este negocio no tiene canales de cocina habilitados'
    );
    expect(resolverLayoutVistaCocina(modulos()).sinCanalesCocinaHabilitados).toBe(
      true
    );
  });
});

describe('ordenarPedidosCocinaPresentacion', () => {
  test('ordena por created_at ascendente sin mutar el arreglo', () => {
    const pedidos = [
      { id: 'b', created_at: '2026-01-02T10:00:00.000Z' },
      { id: 'a', created_at: '2026-01-01T10:00:00.000Z' },
      { id: 'c', created_at: '2026-01-03T10:00:00.000Z' },
    ];

    const ordenados = ordenarPedidosCocinaPresentacion(pedidos);

    expect(ordenados.map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(pedidos.map((p) => p.id)).toEqual(['b', 'a', 'c']);
  });

  test('intercala mostrador y whatsapp por antigüedad', () => {
    const pedidos = [
      { id: 'm2', tipo: 'mostrador', created_at: '2026-01-02T12:00:00.000Z' },
      { id: 'w1', tipo: 'whatsapp', created_at: '2026-01-01T09:00:00.000Z' },
      { id: 'm1', tipo: 'mostrador', created_at: '2026-01-01T11:00:00.000Z' },
    ];

    expect(ordenarPedidosCocinaPresentacion(pedidos).map((p) => p.id)).toEqual([
      'w1',
      'm1',
      'm2',
    ]);
  });

  test('compararPedidosCocinaAntiguedadAsc trata fechas vacías como epoch', () => {
    expect(
      compararPedidosCocinaAntiguedadAsc(
        { created_at: null },
        { created_at: '2026-01-01T00:00:00.000Z' }
      )
    ).toBeLessThan(0);
  });
});

describe('contarPedidosCocinaVisiblesEnLayout', () => {
  const layoutAmbas = {
    mostrarColumnaMesas: true,
    mostrarColumnaMostradorRecoger: true,
  };

  test('suma solo columnas visibles', () => {
    expect(
      contarPedidosCocinaVisiblesEnLayout(layoutAmbas, {
        pedidosMesas: [1, 2],
        pedidosMostradorRecoger: [3],
      })
    ).toBe(3);

    expect(
      contarPedidosCocinaVisiblesEnLayout(
        { mostrarColumnaMesas: false, mostrarColumnaMostradorRecoger: true },
        {
          pedidosMesas: [1, 2],
          pedidosMostradorRecoger: [3],
        }
      )
    ).toBe(1);

    expect(
      contarPedidosCocinaVisiblesEnLayout(
        { mostrarColumnaMesas: true, mostrarColumnaMostradorRecoger: false },
        {
          pedidosMesas: [1],
          pedidosMostradorRecoger: [2, 3, 4],
        }
      )
    ).toBe(1);
  });
});
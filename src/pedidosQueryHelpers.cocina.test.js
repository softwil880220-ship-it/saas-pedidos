/* eslint-disable import/first -- jest.mock debe ir antes del import de usePedidosRealtime */
jest.mock('./supabase', () => ({ supabase: {} }));

import {
  FILTRO_COCINA_STATUS_OR,
  FILTRO_COCINA_TIPOS_OR,
  aplicarFiltrosQueryCocina,
  eventoPedidoSugiereRecargarJornadaAbierta,
  pedidoCoincideFiltroCocinaFetch,
} from './pedidosQueryHelpers';
import {
  pedidoWhatsappEnTabProgramadosCocina,
  pedidoWhatsappEnTabTiempoRealCocina,
} from './pedidosProgramadosHelpers';
import { COCINAS, pedidoVisibleEnCocina } from './pedidosShared';
import { sincronizarListaConEvento } from './usePedidosRealtime';

const JORNADA = {
  id: 'jornada-activa',
  abierta_en: '2026-11-24T08:00:00.000Z',
};

const FILTRO_JORNADA = { jornadaId: JORNADA.id };

const PRODUCTOS_COCINA1 = [{ id: 1, nombre: 'Taco', cocina: COCINAS.COCINA1 }];

function lineaCocina1() {
  return { cantidad: 1, descripcion: 'Taco', cocina: COCINAS.COCINA1, subtotal: 10 };
}

function coincideFetch(pedido) {
  return pedidoCoincideFiltroCocinaFetch(pedido, FILTRO_JORNADA);
}

function crearQueryMockCocina() {
  const llamadas = [];
  const query = {
    llamadas,
    eq(campo, valor) {
      llamadas.push(['eq', campo, valor]);
      return query;
    },
    is(campo, valor) {
      llamadas.push(['is', campo, valor]);
      return query;
    },
    or(expresion) {
      llamadas.push(['or', expresion]);
      return query;
    },
    limit(cantidad) {
      llamadas.push(['limit', cantidad]);
      return query;
    },
  };
  return query;
}

describe('pedidoCoincideFiltroCocinaFetch', () => {
  test('excluye mesa de jornada anterior aunque siga en-cocina', () => {
    expect(
      coincideFetch({
        tipo: 'mesa',
        status: 'en-cocina',
        status_cocina1: null,
        status_cocina2: null,
        jornada_id: 'jornada-vieja',
        deleted_at: null,
      })
    ).toBe(false);
  });

  test('excluye WhatsApp viejo en listo-para-recoger', () => {
    expect(
      coincideFetch({
        tipo: 'whatsapp',
        status: 'listo-para-recoger',
        jornada_id: 'jornada-vieja',
        programado_para: null,
        deleted_at: null,
      })
    ).toBe(false);
  });

  test('excluye programado con jornada distinta a la abierta', () => {
    const pedido = {
      tipo: 'whatsapp',
      status: 'en-cocina',
      jornada_id: 'jornada-creacion',
      programado_para: '2026-11-24T20:00:00.000Z',
      deleted_at: null,
    };

    expect(coincideFetch(pedido)).toBe(false);
    expect(
      pedidoWhatsappEnTabProgramadosCocina(
        pedido,
        JORNADA.id,
        30,
        new Date('2026-11-24T12:00:00.000Z')
      )
    ).toBe(true);
  });

  test('incluye programado de la jornada activa y separa pestañas al cruzar umbral', () => {
    const pedido = {
      tipo: 'whatsapp',
      status: 'en-cocina',
      jornada_id: JORNADA.id,
      programado_para: '2026-11-24T20:00:00.000Z',
      deleted_at: null,
    };
    const ahora = new Date('2026-11-24T19:45:00.000Z');

    expect(coincideFetch(pedido)).toBe(true);
    expect(pedidoWhatsappEnTabTiempoRealCocina(pedido, JORNADA.id, 30, ahora)).toBe(
      true
    );
    expect(pedidoWhatsappEnTabProgramadosCocina(pedido, JORNADA.id, 30, ahora)).toBe(
      false
    );
  });

  test('incluye mostrador listo-para-recoger de la jornada (flujo 3)', () => {
    const pedido = {
      tipo: 'mostrador',
      status: 'listo-para-recoger',
      jornada_id: JORNADA.id,
      deleted_at: null,
      lineas_detalle: [lineaCocina1()],
    };

    expect(coincideFetch(pedido)).toBe(true);
    expect(
      pedidoVisibleEnCocina(pedido, COCINAS.COCINA1, PRODUCTOS_COCINA1, 3)
    ).toBe(true);
    expect(
      pedidoVisibleEnCocina(pedido, COCINAS.COCINA1, PRODUCTOS_COCINA1, 2)
    ).toBe(false);
    expect(
      pedidoVisibleEnCocina(pedido, COCINAS.COCINA1, PRODUCTOS_COCINA1, 0)
    ).toBe(false);
  });

  test('sin jornada abierta o jornada cerrada no incluye ningún pedido', () => {
    const mesaActiva = {
      tipo: 'mesa',
      status: 'en-cocina',
      jornada_id: JORNADA.id,
      deleted_at: null,
    };
    const programado = {
      tipo: 'whatsapp',
      status: 'en-cocina',
      jornada_id: null,
      programado_para: '2026-11-24T20:00:00.000Z',
      deleted_at: null,
    };

    expect(pedidoCoincideFiltroCocinaFetch(mesaActiva, { jornadaId: null })).toBe(
      false
    );
    expect(pedidoCoincideFiltroCocinaFetch(programado, { jornadaId: null })).toBe(
      false
    );
  });

  test('incluye mesa y WhatsApp en-cocina de la jornada activa', () => {
    expect(
      coincideFetch({
        tipo: 'mesa',
        status: 'en-cocina',
        jornada_id: JORNADA.id,
        deleted_at: null,
      })
    ).toBe(true);
    expect(
      coincideFetch({
        tipo: null,
        status: 'en-cocina',
        jornada_id: JORNADA.id,
        deleted_at: null,
      })
    ).toBe(true);
  });

  test('excluye pendiente-repartidor, enviado, presencial y borrados', () => {
    expect(
      coincideFetch({
        tipo: 'whatsapp',
        status: 'pendiente-repartidor',
        jornada_id: JORNADA.id,
        deleted_at: null,
      })
    ).toBe(false);
    expect(
      coincideFetch({
        tipo: 'whatsapp',
        status: 'enviado',
        jornada_id: JORNADA.id,
        deleted_at: null,
      })
    ).toBe(false);
    expect(
      coincideFetch({
        tipo: 'presencial',
        status: 'en-cocina',
        jornada_id: JORNADA.id,
        deleted_at: null,
      })
    ).toBe(false);
    expect(
      coincideFetch({
        tipo: 'mesa',
        status: 'en-cocina',
        jornada_id: JORNADA.id,
        deleted_at: '2026-11-24T09:00:00.000Z',
      })
    ).toBe(false);
  });

  test('incluye mostrador en-preparacion de la jornada activa', () => {
    expect(
      coincideFetch({
        tipo: 'mostrador',
        status: 'en-preparacion',
        jornada_id: JORNADA.id,
        deleted_at: null,
      })
    ).toBe(true);
  });
});

describe('aplicarFiltrosQueryCocina', () => {
  test('sin jornada abierta usa limit(0)', () => {
    const query = crearQueryMockCocina();
    aplicarFiltrosQueryCocina(query, { jornadaId: null });

    expect(query.llamadas).toEqual([
      ['is', 'deleted_at', null],
      ['limit', 0],
    ]);
  });

  test('con jornada abierta filtra tipo, status y jornada_id', () => {
    const query = crearQueryMockCocina();
    aplicarFiltrosQueryCocina(query, FILTRO_JORNADA);

    expect(query.llamadas).toEqual([
      ['is', 'deleted_at', null],
      ['or', FILTRO_COCINA_TIPOS_OR],
      ['or', FILTRO_COCINA_STATUS_OR],
      ['eq', 'jornada_id', JORNADA.id],
    ]);
  });
});

describe('eventoPedidoSugiereRecargarJornadaAbierta', () => {
  test('INSERT con jornada distinta sugiere recarga', () => {
    expect(
      eventoPedidoSugiereRecargarJornadaAbierta(
        {
          eventType: 'INSERT',
          new: {
            jornada_id: 'jornada-nueva',
            status: 'en-cocina',
          },
        },
        JORNADA.id
      )
    ).toBe(true);
  });

  test('UPDATE de la misma jornada no sugiere recarga', () => {
    expect(
      eventoPedidoSugiereRecargarJornadaAbierta(
        {
          eventType: 'UPDATE',
          new: {
            jornada_id: JORNADA.id,
            status: 'en-preparacion',
          },
        },
        JORNADA.id
      )
    ).toBe(false);
  });

  test('DELETE e INSERT sin jornada_id no sugieren recarga', () => {
    expect(
      eventoPedidoSugiereRecargarJornadaAbierta(
        { eventType: 'DELETE', old: { jornada_id: 'otra' } },
        JORNADA.id
      )
    ).toBe(false);
    expect(
      eventoPedidoSugiereRecargarJornadaAbierta(
        { eventType: 'INSERT', new: { status: 'en-cocina' } },
        JORNADA.id
      )
    ).toBe(false);
  });

  test('con cocina sin jornada conocida, INSERT con jornada sugiere recarga', () => {
    expect(
      eventoPedidoSugiereRecargarJornadaAbierta(
        {
          eventType: 'INSERT',
          new: { jornada_id: JORNADA.id, status: 'en-cocina' },
        },
        null
      )
    ).toBe(true);
  });
});

describe('Realtime cocina usa el mismo filtro de fetch', () => {
  const filtrar = (pedido) => pedidoCoincideFiltroCocinaFetch(pedido, FILTRO_JORNADA);
  const negocioId = 'negocio-1';

  test('un pedido de otra jornada no entra', () => {
    const next = sincronizarListaConEvento(
      [],
      {
        eventType: 'INSERT',
        new: {
          id: 1,
          negocio_id: negocioId,
          tipo: 'mesa',
          status: 'en-cocina',
          jornada_id: 'jornada-vieja',
          deleted_at: null,
        },
      },
      { filtrar, negocioId }
    );

    expect(next).toEqual([]);
  });

  test('un pedido que sale de estados visibles desaparece', () => {
    const enCocina = {
      id: 2,
      negocio_id: negocioId,
      tipo: 'whatsapp',
      status: 'en-cocina',
      jornada_id: JORNADA.id,
      deleted_at: null,
    };

    const next = sincronizarListaConEvento(
      [enCocina],
      {
        eventType: 'UPDATE',
        new: { ...enCocina, status: 'pendiente-repartidor' },
        old: enCocina,
      },
      { filtrar, negocioId }
    );

    expect(next).toEqual([]);
  });

  test('primer pedido de jornada nueva entra tras INSERT con jornada activa', () => {
    const next = sincronizarListaConEvento(
      [],
      {
        eventType: 'INSERT',
        new: {
          id: 4,
          negocio_id: negocioId,
          tipo: 'mostrador',
          status: 'en-cocina',
          jornada_id: JORNADA.id,
          deleted_at: null,
        },
      },
      { filtrar, negocioId }
    );

    expect(next).toHaveLength(1);
    expect(next[0].id).toBe(4);
  });
});
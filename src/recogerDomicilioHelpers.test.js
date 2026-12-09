import { pedidoPerteneceJornada } from './jornadaHelpers';
import { ahoraNegocio, reiniciarSkewParaTests } from './negocioTiempo';
import {
  STATUS_PENDIENTE_REPARTIDOR,
  TIPOS_ENTREGA,
  obtenerStatusGlobalTrasCocinas,
} from './pedidosShared';
import {
  construirPayloadAsignacionRepartidor,
  construirPayloadAvancePedidoRecogerDomicilio,
  FILTRO_TIPO_ENTREGA,
  agruparPedidosEntregadosPorTipoEntrega,
  agruparPedidosPendientesEntregaPorSeccion,
  contarPedidosPorFiltroTipoEntrega,
  filtrarPedidosRecogerDomicilioPorTipoEntrega,
  navegacionRecogerDomicilioParaPedido,
  pedidoCoincideBusquedaRecogerDomicilio,
  pedidoRecogerDomicilioEnCocina,
  pedidoRecogerDomicilioEntregadoJornada,
  pedidoRecogerDomicilioPendienteEntrega,
  tabRecogerDomicilioParaPedido,
} from './recogerDomicilioHelpers';

const jornada = {
  id: 'jornada-1',
  abierta_en: '2026-08-23T08:00:00.000Z',
};

const pedidoBase = {
  id: 'p1',
  tipo: 'whatsapp',
  tipo_entrega: TIPOS_ENTREGA.DOMICILIO,
  jornada_id: 'jornada-1',
  cliente: 'Ana López',
  telefono: '5512345678',
  created_at: '2026-08-23T10:00:00.000Z',
  deleted_at: null,
};

describe('recogerDomicilioHelpers', () => {
  const instanteNegocioFijo = new Date('2026-08-23T15:00:00.000Z');

  beforeEach(() => {
    reiniciarSkewParaTests();
    jest.useFakeTimers();
    jest.setSystemTime(instanteNegocioFijo);
  });

  afterEach(() => {
    jest.useRealTimers();
    reiniciarSkewParaTests();
  });

  test('obtenerStatusGlobalTrasCocinas devuelve pendiente-repartidor para domicilio', () => {
    expect(obtenerStatusGlobalTrasCocinas(TIPOS_ENTREGA.DOMICILIO, 'whatsapp')).toBe(
      STATUS_PENDIENTE_REPARTIDOR
    );
  });

  test('tabRecogerDomicilioParaPedido mapea status a tabs operativos', () => {
    expect(
      tabRecogerDomicilioParaPedido({ ...pedidoBase, status: 'por-aceptar' })
    ).toBe('cocina');
    expect(
      tabRecogerDomicilioParaPedido({
        ...pedidoBase,
        status: STATUS_PENDIENTE_REPARTIDOR,
      })
    ).toBe('pendientes');
    expect(
      tabRecogerDomicilioParaPedido({ ...pedidoBase, status: 'enviado' })
    ).toBe('pendientes');
    expect(
      tabRecogerDomicilioParaPedido({ ...pedidoBase, status: 'entregado' })
    ).toBe('entregados');
  });

  test('pedidoCoincideBusquedaRecogerDomicilio busca por nombre o teléfono con mínimo 3 caracteres', () => {
    expect(pedidoCoincideBusquedaRecogerDomicilio(pedidoBase, 'an')).toBe(false);
    expect(pedidoCoincideBusquedaRecogerDomicilio(pedidoBase, 'ana')).toBe(true);
    expect(pedidoCoincideBusquedaRecogerDomicilio(pedidoBase, '1234')).toBe(true);
  });

  test('pendientes incluye enviado domicilio y listo-para-recoger sucursal', () => {
    expect(
      pedidoRecogerDomicilioPendienteEntrega({
        ...pedidoBase,
        status: STATUS_PENDIENTE_REPARTIDOR,
      })
    ).toBe(true);
    expect(
      pedidoRecogerDomicilioPendienteEntrega({ ...pedidoBase, status: 'enviado' })
    ).toBe(true);
    expect(
      pedidoRecogerDomicilioPendienteEntrega({
        ...pedidoBase,
        tipo_entrega: TIPOS_ENTREGA.SUCURSAL,
        status: 'listo-para-recoger',
      })
    ).toBe(true);
    expect(
      pedidoRecogerDomicilioPendienteEntrega({ ...pedidoBase, status: 'en-cocina' })
    ).toBe(false);
  });

  test('construirPayloadAsignacionRepartidor avanza a enviado con repartidor externo', () => {
    const pedido = { ...pedidoBase, status: STATUS_PENDIENTE_REPARTIDOR };
    const payload = construirPayloadAsignacionRepartidor(pedido, {
      repartidorExterno: true,
    });

    expect(payload).toEqual(
      expect.objectContaining({
        status: 'enviado',
        repartidor_externo: true,
        repartidor_usuario_id: null,
        repartidor_asignado_en: ahoraNegocio().toISOString(),
      })
    );
  });

  test('construirPayloadAvancePedidoRecogerDomicilio escribe entregado_en al pasar a entregado', () => {
    const pedido = { ...pedidoBase, status: 'enviado' };
    const payload = construirPayloadAvancePedidoRecogerDomicilio(pedido);

    expect(payload).toEqual(
      expect.objectContaining({
        status: 'entregado',
        entregado_en: ahoraNegocio().toISOString(),
      })
    );
  });

  test('construirPayloadAvancePedidoRecogerDomicilio no sobreescribe entregado_en existente', () => {
    const pedido = {
      ...pedidoBase,
      status: 'enviado',
      entregado_en: '2026-08-23T12:00:00.000Z',
    };
    const payload = construirPayloadAvancePedidoRecogerDomicilio(pedido);

    expect(payload).toEqual(
      expect.objectContaining({
        status: 'entregado',
      })
    );
    expect(payload).not.toHaveProperty('entregado_en');
  });

  test('filtrarPedidosRecogerDomicilioPorTipoEntrega separa domicilio y sucursal', () => {
    const pedidos = [
      { ...pedidoBase, id: 'd1', tipo_entrega: TIPOS_ENTREGA.DOMICILIO },
      {
        ...pedidoBase,
        id: 's1',
        tipo_entrega: TIPOS_ENTREGA.SUCURSAL,
      },
    ];

    expect(
      filtrarPedidosRecogerDomicilioPorTipoEntrega(pedidos, FILTRO_TIPO_ENTREGA.DOMICILIO).map(
        (pedido) => pedido.id
      )
    ).toEqual(['d1']);
    expect(
      filtrarPedidosRecogerDomicilioPorTipoEntrega(pedidos, FILTRO_TIPO_ENTREGA.SUCURSAL).map(
        (pedido) => pedido.id
      )
    ).toEqual(['s1']);
    expect(
      filtrarPedidosRecogerDomicilioPorTipoEntrega(pedidos, FILTRO_TIPO_ENTREGA.TODOS)
    ).toHaveLength(2);
  });

  test('contarPedidosPorFiltroTipoEntrega devuelve conteos por tipo', () => {
    const pedidos = [
      { ...pedidoBase, id: 'd1', tipo_entrega: TIPOS_ENTREGA.DOMICILIO },
      { ...pedidoBase, id: 'd2', tipo_entrega: TIPOS_ENTREGA.DOMICILIO },
      {
        ...pedidoBase,
        id: 's1',
        tipo_entrega: TIPOS_ENTREGA.SUCURSAL,
      },
    ];

    expect(contarPedidosPorFiltroTipoEntrega(pedidos)).toEqual({
      todos: 3,
      domicilio: 2,
      sucursal: 1,
    });
  });

  test('agruparPedidosPendientesEntregaPorSeccion agrupa domicilio por status', () => {
    const pedidos = [
      {
        ...pedidoBase,
        id: 'd-espera',
        status: STATUS_PENDIENTE_REPARTIDOR,
      },
      { ...pedidoBase, id: 'd-enviado', status: 'enviado' },
      {
        ...pedidoBase,
        id: 's-listo',
        tipo_entrega: TIPOS_ENTREGA.SUCURSAL,
        status: 'listo-para-recoger',
      },
    ];

    const secciones = agruparPedidosPendientesEntregaPorSeccion(
      pedidos,
      FILTRO_TIPO_ENTREGA.TODOS
    );

    expect(secciones.map((seccion) => seccion.id)).toEqual([
      'listo-para-recoger',
      'pendiente-repartidor',
      'enviado',
    ]);
    expect(secciones[0].pedidos.map((pedido) => pedido.id)).toEqual(['s-listo']);
    expect(secciones[1].pedidos.map((pedido) => pedido.id)).toEqual(['d-espera']);
    expect(secciones[2].pedidos.map((pedido) => pedido.id)).toEqual(['d-enviado']);
  });

  test('navegacionRecogerDomicilioParaPedido incluye tab y filtro de tipo de entrega', () => {
    expect(
      navegacionRecogerDomicilioParaPedido({
        ...pedidoBase,
        status: 'enviado',
      })
    ).toEqual({
      tab: 'pendientes',
      filtroTipoEntrega: TIPOS_ENTREGA.DOMICILIO,
    });

    expect(
      navegacionRecogerDomicilioParaPedido({
        ...pedidoBase,
        tipo_entrega: TIPOS_ENTREGA.SUCURSAL,
        status: 'entregado',
      })
    ).toEqual({
      tab: 'entregados',
      filtroTipoEntrega: TIPOS_ENTREGA.SUCURSAL,
    });
  });

  test('agruparPedidosEntregadosPorTipoEntrega separa sucursal y domicilio sin secciones vacías', () => {
    const pedidos = [
      { ...pedidoBase, id: 'd1', status: 'entregado' },
      {
        ...pedidoBase,
        id: 's1',
        tipo_entrega: TIPOS_ENTREGA.SUCURSAL,
        status: 'entregado',
      },
    ];

    const secciones = agruparPedidosEntregadosPorTipoEntrega(pedidos);

    expect(secciones.map((seccion) => seccion.id)).toEqual(['sucursal', 'domicilio']);
    expect(secciones[0].pedidos.map((pedido) => pedido.id)).toEqual(['s1']);
    expect(secciones[1].pedidos.map((pedido) => pedido.id)).toEqual(['d1']);
  });

  test('filtros por tab respetan jornada abierta', () => {
    const pedidos = [
      { ...pedidoBase, id: 'c1', status: 'en-cocina' },
      {
        ...pedidoBase,
        id: 'c2',
        status: STATUS_PENDIENTE_REPARTIDOR,
      },
      { ...pedidoBase, id: 'e1', status: 'entregado' },
      {
        ...pedidoBase,
        id: 'otra-jornada',
        jornada_id: 'jornada-2',
        status: 'en-cocina',
      },
    ];

    expect(
      pedidoRecogerDomicilioEnCocina(pedidos[0]) &&
        pedidoPerteneceJornada(pedidos[0], jornada)
    ).toBe(true);
    expect(pedidoRecogerDomicilioEntregadoJornada(pedidos[2], jornada)).toBe(true);
    expect(pedidoPerteneceJornada(pedidos[3], jornada)).toBe(false);
  });
});

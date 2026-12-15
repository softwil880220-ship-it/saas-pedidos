import { COLUMNAS_PEDIDOS_MOSTRADOR } from './pedidosQueryHelpers';
import { obtenerDesgloseLineasPedido } from './pedidoDesglose';
import { normalizarCamposPromocionPedido, pedidoDesdeFilaConsulta } from './promocionesPedido';

const filaCompletaEnBd = {
  id: 'p-1',
  tipo: 'mostrador',
  total: 160,
  descuento_promocion: 40,
  promociones_detalle: {
    descuentoTotal: 40,
    detalle: [{ promoId: 'x', nombre: '4 Combinadas', paquetes: 1, descuento: 40 }],
  },
  lineas_detalle: [
    {
      productoId: '2',
      nombre: 'Combo',
      cantidad: 4,
      precioBase: 50,
      precioUnitario: 50,
      subtotal: 200,
      descripcion: 'Combo',
    },
  ],
};

describe('COLUMNAS_PEDIDOS_MOSTRADOR', () => {
  test('incluye campos de promoción para desglose en pendientes/entregados', () => {
    expect(COLUMNAS_PEDIDOS_MOSTRADOR).toContain('descuento_promocion');
    expect(COLUMNAS_PEDIDOS_MOSTRADOR).toContain('promociones_detalle');
  });
});

describe('pedidoDesdeFilaConsulta (mapeo de fila Supabase)', () => {
  test('con select de mostrador conserva promo y el desglose cuadra con pedido.total', () => {
    const pedido = pedidoDesdeFilaConsulta(filaCompletaEnBd, COLUMNAS_PEDIDOS_MOSTRADOR);

    expect(normalizarCamposPromocionPedido(pedido).descuento_promocion).toBe(40);
    expect(pedido.promociones_detalle?.detalle).toHaveLength(1);

    const desglose = obtenerDesgloseLineasPedido(pedido, [], null);

    expect(desglose.lineasPromocion).toHaveLength(1);
    expect(desglose.lineasPromocion[0].nombre).toBe('4 Combinadas');
    expect(desglose.total).toBe(160);
  });

  test('sin columnas de promo en el select pierde descuento (regresión documentada)', () => {
    const columnasSinPromo = COLUMNAS_PEDIDOS_MOSTRADOR.replace(
      ', descuento_promocion',
      ''
    ).replace(', promociones_detalle', '');

    const pedido = pedidoDesdeFilaConsulta(filaCompletaEnBd, columnasSinPromo);

    expect(pedido.descuento_promocion).toBe(0);
    expect(pedido.promociones_detalle).toBeNull();

    const desglose = obtenerDesgloseLineasPedido(pedido, [], null);

    expect(desglose.lineasPromocion).toHaveLength(0);
    expect(desglose.total).toBe(200);
  });
});
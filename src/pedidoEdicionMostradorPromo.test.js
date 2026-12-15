/* eslint-disable import/first -- jest.mock antes del import */
jest.mock('./supabase', () => ({
  supabase: { from: jest.fn() },
}));

import { construirPayloadEdicionMostrador } from './pedidoEdicionHelpers';

const productos = [{ id: 'p1', nombre: 'Combo', precio: 99, categoria: 'Combinadas', cocina: 'cocina1' }];

describe('construirPayloadEdicionMostrador con promociones', () => {
  test('persiste total neto y detalle de promo', () => {
    const detallePedido = {
      lineas: [
        {
          productoId: 'p1',
          cantidad: 4,
          precioBase: 99,
          subtotal: 396,
          nombre: 'Combo',
          descripcion: 'Combo',
          cocina: 'cocina1',
        },
      ],
      total: 359,
      descuento_promocion: 37,
      promociones_detalle: {
        descuentoTotal: 37,
        detalle: [{ promoId: 'x', nombre: '4 Combinadas', paquetes: 1, descuento: 37 }],
      },
    };

    const payload = construirPayloadEdicionMostrador({
      pedidoOriginal: { id: 1, status: 'listo-para-recoger', tipo: 'mostrador' },
      detallePedido,
      resumen: 'Combo x4',
      form: { referencia: '', formaPago: 'efectivo' },
      productos,
    });

    expect(payload.total).toBe(359);
    expect(payload.descuento_promocion).toBe(37);
    expect(payload.promociones_detalle.detalle).toHaveLength(1);
    expect(payload.lineas_detalle[0].subtotal).toBe(396);
  });
});
/* eslint-disable import/first -- jest.mock antes del import */
jest.mock('./supabase', () => ({
  supabase: { from: jest.fn() },
}));

import {
  camposPromocionPayloadDesdeDetalle,
} from './promocionesPedido';
import { construirPayloadEdicionRecogerDomicilio } from './pedidoEdicionHelpers';

const productos = [
  { id: 'p1', nombre: 'Combo', precio: 99, categoria: 'Combinadas', cocina: 'cocina1' },
];

function detalleConPromo(extraLineas = []) {
  return {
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
      ...extraLineas,
    ],
    total: 359,
    descuento_promocion: 37,
    promociones_detalle: {
      descuentoTotal: 37,
      detalle: [{ promoId: 'x', nombre: '4 Combinadas', paquetes: 1, descuento: 37 }],
    },
  };
}

describe('promociones Recoger/Domicilio', () => {
  test('camposPromocionPayloadDesdeDetalle → payload offline/sync consistente', () => {
    const detalle = detalleConPromo([{ es_flete: true, subtotal: 50, monto: 50 }]);
    detalle.total = 359 + 50;

    const campos = camposPromocionPayloadDesdeDetalle(detalle);

    expect(campos.descuento_promocion).toBe(37);
    expect(campos.promociones_detalle.detalle).toHaveLength(1);

    const payloadInsert = {
      tipo: 'whatsapp',
      lineas_detalle: detalle.lineas,
      total: detalle.total,
      ...campos,
    };

    expect(payloadInsert.total).toBe(409);
    expect(payloadInsert.descuento_promocion).toBe(37);
    expect(payloadInsert.lineas_detalle.some((l) => l.es_flete)).toBe(true);
  });

  test('construirPayloadEdicionRecogerDomicilio persiste total neto y promo', () => {
    const detallePedido = detalleConPromo();

    const payload = construirPayloadEdicionRecogerDomicilio({
      pedidoOriginal: {
        id: 1,
        status: 'en-cocina',
        tipo: 'whatsapp',
        lineas_detalle: [],
      },
      detallePedido,
      resumen: 'Combo x4',
      form: {
        cliente: 'Ana',
        telefono: '',
        formaPago: 'efectivo',
        tipoEntrega: 'recoger',
        programarPedido: false,
        programadoPara: '',
      },
    });

    expect(payload.total).toBe(359);
    expect(payload.descuento_promocion).toBe(37);
    expect(payload.promociones_detalle.detalle[0].nombre).toBe('4 Combinadas');
    expect(payload.lineas_detalle[0].subtotal).toBe(396);
  });
});
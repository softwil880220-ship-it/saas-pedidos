import {
  contarArticulosLineasDetalle,
  obtenerDesgloseLineasPedido,
  OPCIONES_DESGLOSE_RECIBO_MOSTRADOR,
} from './pedidoDesglose';

const productos = [
  {
    id: '1',
    nombre: 'Elote (por Kg)',
    precio: 250,
    unidad_venta: 'peso',
  },
  {
    id: '2',
    nombre: 'Elote',
    precio: 20,
    unidad_venta: 'pieza',
  },
];

const variantesCtx = {
  categorias: [{ id: '10', nombre: 'Quesos', activa: true }],
  catalogos: {
    '10': [{ id: '100', nombre: 'Parmesano', precio: 5, activo: true }],
  },
  productoItems: {},
};

describe('obtenerDesgloseLineasPedido', () => {
  test('desglosa peso con extra fijo en línea base y fila de ingrediente extra', () => {
    const pedido = {
      total: 30,
      lineas_detalle: [
        {
          productoId: '1',
          nombre: 'Elote (por Kg)',
          cantidad: 100,
          unidad_venta: 'peso',
          precioBase: 250,
          extras: 5,
          subtotal: 30,
          descripcion: 'Elote (por Kg) (queso: Parmesano)',
          variantes: { '10': ['100'] },
        },
      ],
    };

    const { lineas, total } = obtenerDesgloseLineasPedido(pedido, productos, variantesCtx);

    expect(lineas).toHaveLength(2);
    expect(lineas[0]).toEqual({
      cantidad: '100g',
      nombre: 'Elote (por Kg)',
      precioLinea: 25,
    });
    expect(lineas[1]).toEqual({
      cantidad: 1,
      nombre: 'Ingrediente extra (queso: Parmesano)',
      precioLinea: 5,
    });
    expect(total).toBe(30);
  });

  test('opt-in mostrador: variante $0 en nombre sin fila extra', () => {
    const ctxCondimento = {
      categorias: [{ id: '20', nombre: 'Condimento', activo: true }],
      catalogos: {
        '20': [{ id: '200', nombre: 'Sin cebolla', precio: 0, activo: true }],
      },
      productoItems: {},
    };
    const pedido = {
      total: 99,
      lineas_detalle: [
        {
          productoId: '2',
          nombre: 'Torta de asado',
          cantidad: 1,
          unidad_venta: 'pieza',
          precioBase: 99,
          extras: 0,
          subtotal: 99,
          descripcion: 'Torta de asado',
          variantes: { '20': ['200'] },
        },
      ],
    };
    const productosTorta = [{ id: '2', nombre: 'Torta de asado', precio: 99, unidad_venta: 'pieza' }];

    const { lineas, total } = obtenerDesgloseLineasPedido(
      pedido,
      productosTorta,
      ctxCondimento,
      OPCIONES_DESGLOSE_RECIBO_MOSTRADOR
    );

    expect(lineas).toHaveLength(1);
    expect(lineas[0].nombre).toBe('Torta de asado (Sin cebolla)');
    expect(total).toBe(99);
  });

  test('opt-in mostrador: extra de pago sigue en fila aparte sin duplicar en nombre', () => {
    const pedido = {
      total: 25,
      lineas_detalle: [
        {
          productoId: '2',
          nombre: 'Elote',
          cantidad: 1,
          unidad_venta: 'pieza',
          precioBase: 20,
          extras: 5,
          precioUnitario: 25,
          subtotal: 25,
          descripcion: 'Elote (+Parmesano)',
          variantes: { '10': ['100'] },
        },
      ],
    };

    const { lineas } = obtenerDesgloseLineasPedido(
      pedido,
      productos,
      variantesCtx,
      OPCIONES_DESGLOSE_RECIBO_MOSTRADOR
    );

    expect(lineas).toHaveLength(2);
    expect(lineas[0].nombre).toBe('Elote');
    expect(lineas[1].nombre).toBe('Ingrediente extra (queso: Parmesano)');
  });

  test('sin opt-in mostrador, variante $0 no aparece en el nombre', () => {
    const ctxCondimento = {
      categorias: [{ id: '20', nombre: 'Condimento', activo: true }],
      catalogos: {
        '20': [{ id: '200', nombre: 'Sin cebolla', precio: 0, activo: true }],
      },
      productoItems: {},
    };
    const pedido = {
      total: 99,
      lineas_detalle: [
        {
          productoId: '2',
          nombre: 'Torta de asado',
          cantidad: 1,
          extras: 0,
          subtotal: 99,
          variantes: { '20': ['200'] },
        },
      ],
    };

    const { lineas } = obtenerDesgloseLineasPedido(
      pedido,
      [{ id: '2', nombre: 'Torta de asado', precio: 99 }],
      ctxCondimento
    );

    expect(lineas[0].nombre).toBe('Torta de asado');
  });

  test('peso sin variantes conserva una sola línea con subtotal base', () => {
    const pedido = {
      total: 25,
      lineas_detalle: [
        {
          productoId: '1',
          nombre: 'Elote (por Kg)',
          cantidad: 100,
          unidad_venta: 'peso',
          precioBase: 250,
          extras: 0,
          subtotal: 25,
          descripcion: 'Elote (por Kg)',
        },
      ],
    };

    const { lineas, total } = obtenerDesgloseLineasPedido(pedido, productos, variantesCtx);

    expect(lineas).toHaveLength(1);
    expect(lineas[0]).toEqual({
      cantidad: '100g',
      nombre: 'Elote (por Kg)',
      precioLinea: 25,
    });
    expect(total).toBe(25);
  });
});

describe('contarArticulosLineasDetalle', () => {
  test('producto simple por pieza cuenta 1 artículo', () => {
    const lineas = [
      {
        productoId: '2',
        nombre: 'Elote',
        cantidad: '1',
      },
    ];

    expect(contarArticulosLineasDetalle(lineas, productos)).toBe(1);
  });

  test('producto por peso con extra cuenta 1 artículo, no el extra', () => {
    const lineas = [
      {
        productoId: '1',
        nombre: 'Elote (por Kg)',
        cantidad: 100,
        unidad_venta: 'peso',
        extras: 5,
        variantes: { '10': ['100'] },
      },
    ];

    expect(contarArticulosLineasDetalle(lineas, productos)).toBe(1);
  });

  test('combinación pieza + peso con extra cuenta 2 artículos', () => {
    const lineas = [
      {
        productoId: '2',
        nombre: 'Elote',
        cantidad: '1',
      },
      {
        productoId: '1',
        nombre: 'Elote (por Kg)',
        cantidad: 100,
        unidad_venta: 'peso',
        extras: 5,
        variantes: { '10': ['100'] },
      },
    ];

    expect(contarArticulosLineasDetalle(lineas, productos)).toBe(2);
  });

  test('producto por pieza con cantidad mayor a 1 suma la cantidad', () => {
    const lineas = [
      {
        productoId: '2',
        nombre: 'Elote',
        cantidad: '3',
      },
    ];

    expect(contarArticulosLineasDetalle(lineas, productos)).toBe(3);
  });

  test('resta promoción guardada y alinea total con pedido.total', () => {
    const pedido = {
      total: 359,
      descuento_promocion: 37,
      promociones_detalle: {
        descuentoTotal: 37,
        detalle: [{ nombre: '4 Combinadas', descuento: 37 }],
      },
      lineas_detalle: [
        {
          productoId: '2',
          nombre: 'Elote',
          cantidad: 4,
          precioBase: 99,
          precioUnitario: 99,
          subtotal: 396,
          descripcion: 'Elote',
        },
      ],
    };

    const desglose = obtenerDesgloseLineasPedido(pedido, productos, variantesCtx);

    expect(desglose.lineasPromocion).toHaveLength(1);
    expect(desglose.lineasPromocion[0].descuento).toBe(37);
    expect(desglose.total).toBe(359);
  });
});

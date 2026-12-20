import { render, screen } from '@testing-library/react';
import MostradorPendienteRecibo from './MostradorPendienteRecibo.jsx';
import MostradorEntregadoRecibo from './MostradorEntregadoRecibo.jsx';

const productos = [
  {
    id: 'p-torta',
    nombre: 'Torta de asado',
    precio: 99,
    unidad_venta: 'pieza',
    cocina: 'cocina1',
  },
];

const variantesCtx = {
  categorias: [
    { id: 'cat-cond', nombre: 'Condimentos', orden: 1, activo: true },
    { id: 'cat-queso', nombre: 'Quesos', orden: 2, activo: true },
  ],
  catalogos: {
    'cat-cond': [{ id: 'v-sin-cebolla', nombre: 'Sin cebolla', precio: 0, activo: true }],
    'cat-queso': [{ id: 'v-parm', nombre: 'Parmesano', precio: 5, activo: true }],
  },
  productoItems: {},
};

function pedidoBase(overrides = {}) {
  return {
    id: 1,
    folio: 'ORD-6140',
    tipo: 'mostrador',
    created_at: '2026-12-20T12:00:00.000Z',
    status: 'listo-para-recoger',
    total: 99,
    referencia: null,
    lineas_detalle: [
      {
        productoId: 'p-torta',
        nombre: 'Torta de asado',
        cantidad: 1,
        unidad_venta: 'pieza',
        precioBase: 99,
        extras: 0,
        precioUnitario: 99,
        subtotal: 99,
        descripcion: 'Torta de asado',
        variantes: { 'cat-cond': ['v-sin-cebolla'] },
        cocina: 'cocina1',
      },
    ],
    ...overrides,
  };
}

function propsRecibo(pedido) {
  return {
    pedido,
    productos,
    variantesCtx,
    actualizando: false,
    editando: false,
    eliminando: false,
    onEntregado: () => {},
    onEditar: () => {},
    onEliminar: () => {},
  };
}

describe('MostradorPendienteRecibo', () => {
  test('muestra referencia cuando existe', () => {
    const pedido = pedidoBase({ referencia: 'Beto' });

    render(<MostradorPendienteRecibo {...propsRecibo(pedido)} />);

    expect(screen.getByText('Beto')).toHaveClass('mostrador-recibo-referencia');
  });

  test('sin referencia no renderiza el bloque', () => {
    const pedido = pedidoBase({ referencia: null });

    render(<MostradorPendienteRecibo {...propsRecibo(pedido)} />);

    expect(screen.queryByText('Beto')).not.toBeInTheDocument();
    expect(screen.getByText('ORD-6140')).toBeInTheDocument();
  });

  test('variante sin costo aparece en el nombre de la línea', () => {
    const pedido = pedidoBase({ referencia: 'Beto' });

    render(<MostradorPendienteRecibo {...propsRecibo(pedido)} />);

    expect(screen.getByText(/Torta de asado \(Sin cebolla\)/)).toBeInTheDocument();
  });

  test('variante con extra aparece una sola vez con monto', () => {
    const pedido = pedidoBase({
      total: 104,
      lineas_detalle: [
        {
          productoId: 'p-torta',
          nombre: 'Torta de asado',
          cantidad: 1,
          unidad_venta: 'pieza',
          precioBase: 99,
          extras: 5,
          precioUnitario: 104,
          subtotal: 104,
          descripcion: 'Torta de asado (+Parmesano)',
          variantes: { 'cat-queso': ['v-parm'] },
          cocina: 'cocina1',
        },
      ],
    });

    render(<MostradorPendienteRecibo {...propsRecibo(pedido)} />);

    expect(screen.getByText('Torta de asado')).toBeInTheDocument();
    expect(screen.getByText(/Ingrediente extra \(queso: Parmesano\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Torta de asado \(.*Parmesano/)).not.toBeInTheDocument();
  });

  test('línea de promoción y total se conservan', () => {
    const pedido = pedidoBase({
      total: 62,
      referencia: 'Beto',
      descuento_promocion: 37,
      promociones_detalle: {
        descuentoTotal: 37,
        detalle: [{ nombre: '4 Combinadas', descuento: 37 }],
      },
    });

    render(<MostradorPendienteRecibo {...propsRecibo(pedido)} />);

    expect(screen.getByText(/Promoción: 4 Combinadas/)).toBeInTheDocument();
    expect(screen.getByText('$62.00')).toBeInTheDocument();
  });
});

describe('MostradorEntregadoRecibo', () => {
  test('variante sin costo aparece en el nombre de la línea', () => {
    const pedido = pedidoBase({
      referencia: 'Beto',
      status: 'entregado',
      mostrador_entregado_at: '2026-12-20T13:00:00.000Z',
    });

    render(
      <MostradorEntregadoRecibo
        pedido={pedido}
        productos={productos}
        variantesCtx={variantesCtx}
      />
    );

    expect(screen.getByText(/Torta de asado \(Sin cebolla\)/)).toBeInTheDocument();
    expect(screen.getByText('Beto')).toBeInTheDocument();
  });
});
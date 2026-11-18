import {
  categoriasOfrecidasEnProducto,
  itemIdsDesdeFormActivas,
  itemsOfrecidosEnProducto,
  variantesActivasFormDesdeProducto,
} from './variantesDinamicas';

const categorias = [
  { id: 'c1', nombre: 'Salsas', orden: 1, activo: true },
  { id: 'c2', nombre: 'Quesos', orden: 2, activo: false },
  { id: 'c3', nombre: 'Chiles', orden: 3, activo: false },
];

describe('categoriasOfrecidasEnProducto', () => {
  test('no ofrece categorías inactivas que no están asignadas', () => {
    expect(categoriasOfrecidasEnProducto(categorias, []).map((categoria) => categoria.id)).toEqual([
      'c1',
    ]);
  });

  test('conserva la categoría inactiva ya asignada', () => {
    expect(
      categoriasOfrecidasEnProducto(categorias, ['c2']).map((categoria) => categoria.id)
    ).toEqual(['c1', 'c2']);
  });
});

describe('itemsOfrecidosEnProducto', () => {
  test('ofrece activos y el inactivo ya asignado', () => {
    const items = [
      { id: 'a', nombre: 'Roja', activo: true },
      { id: 'b', nombre: 'Verde' },
      { id: 'c', nombre: 'Vieja', activo: false },
      { id: 'd', nombre: 'Otra', activo: false },
    ];

    expect(itemsOfrecidosEnProducto(items, ['c']).map((item) => item.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });
});

describe('asignación guardada de variantes inactivas', () => {
  const ctx = {
    categorias,
    productoItems: {
      p1: { c1: ['a'], c2: ['c'] },
    },
  };

  test('el formulario incluye la categoría inactiva ya asignada', () => {
    const form = variantesActivasFormDesdeProducto(
      { id: 'p1', variantes_configuradas: true },
      ctx
    );

    expect(form.c1).toEqual({ categoria: true, items: ['a'] });
    expect(form.c2).toEqual({ categoria: true, items: ['c'] });
    expect(form.c3).toBeUndefined();
  });

  test('al guardar se conservan los ítems de la categoría inactiva marcada', () => {
    const form = {
      c1: { categoria: true, items: ['a'] },
      c2: { categoria: true, items: ['c'] },
      c3: { categoria: false, items: ['d'] },
    };

    expect(itemIdsDesdeFormActivas(form, ctx)).toEqual(['a', 'c']);
  });
});

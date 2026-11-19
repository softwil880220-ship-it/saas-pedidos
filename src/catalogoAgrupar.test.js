import {
  TITULO_SIN_CATEGORIA_CATALOGO,
  agruparProductosCatalogo,
} from './catalogoAgrupar';

describe('agruparProductosCatalogo', () => {
  test('ordena categorías alfabéticamente con locale es (acentos ignorados)', () => {
    const grupos = agruparProductosCatalogo([
      { id: 1, nombre: 'Zeta', categoria: 'Bebidas' },
      { id: 2, nombre: 'Alfa', categoria: 'Antojitos' },
      { id: 3, nombre: 'Beta', categoria: 'Entradas' },
    ]);

    expect(grupos.map((grupo) => grupo.titulo)).toEqual(['Antojitos', 'Bebidas', 'Entradas']);
    expect(grupos[0].productos.map((p) => p.nombre)).toEqual(['Alfa']);
  });

  test('distingue mayúsculas y acentos al ordenar nombres de producto', () => {
    const grupos = agruparProductosCatalogo([
      { id: 1, nombre: 'café', categoria: 'X' },
      { id: 2, nombre: 'Cafe', categoria: 'X' },
    ]);

    const nombres = grupos[0].productos.map((p) => p.nombre);
    expect(nombres).toHaveLength(2);
    expect(nombres.sort()).toEqual(['Cafe', 'café'].sort());
    expect(
      nombres[0].localeCompare(nombres[1], 'es', { sensitivity: 'base' })
    ).toBeLessThanOrEqual(0);
  });

  test('ordena productos dentro de cada categoría alfabéticamente', () => {
    const grupos = agruparProductosCatalogo([
      { id: 1, nombre: 'Ñoquis', categoria: 'Pastas' },
      { id: 2, nombre: 'Ñame', categoria: 'Pastas' },
      { id: 3, nombre: 'Arroz', categoria: 'Pastas' },
    ]);

    expect(grupos[0].productos.map((p) => p.nombre)).toEqual(['Arroz', 'Ñame', 'Ñoquis']);
  });

  test('agrupa productos sin categoría al final bajo Sin categoría', () => {
    const grupos = agruparProductosCatalogo([
      { id: 1, nombre: 'Agua', categoria: null },
      { id: 2, nombre: 'Taco', categoria: 'Antojitos' },
      { id: 3, nombre: 'Zarza', categoria: '' },
    ]);

    expect(grupos.map((g) => g.titulo)).toEqual(['Antojitos', TITULO_SIN_CATEGORIA_CATALOGO]);
    expect(grupos[1].productos.map((p) => p.nombre)).toEqual(['Agua', 'Zarza']);
  });

  test('no crea grupos vacíos (solo categorías con productos en la lista)', () => {
    const grupos = agruparProductosCatalogo([
      { id: 1, nombre: 'Solo', categoria: 'Única', activo: true },
    ]);

    expect(grupos).toHaveLength(1);
    expect(grupos[0].titulo).toBe('Única');
  });

  test('incluye inactivos cuando vienen en la lista de entrada', () => {
    const grupos = agruparProductosCatalogo([
      { id: 1, nombre: 'Activo', categoria: 'X', activo: true },
      { id: 2, nombre: 'Baja', categoria: 'X', activo: false },
    ]);

    expect(grupos[0].productos).toHaveLength(2);
    expect(grupos[0].productos.map((p) => p.id)).toEqual([1, 2]);
  });

  test('lista vacía devuelve arreglo vacío', () => {
    expect(agruparProductosCatalogo([])).toEqual([]);
    expect(agruparProductosCatalogo(null)).toEqual([]);
  });
});
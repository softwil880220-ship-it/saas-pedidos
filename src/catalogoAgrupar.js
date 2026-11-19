import { normalizarNombreCategoria } from './categoriaFrecuenciaPedidos';

export const TITULO_SIN_CATEGORIA_CATALOGO = 'Sin categoría';

const opcionesComparacionCatalogo = { sensitivity: 'base' };

function compararCategoriasCatalogo(nombreA, nombreB) {
  const a = String(nombreA || '');
  const b = String(nombreB || '');

  if (a === TITULO_SIN_CATEGORIA_CATALOGO && b !== TITULO_SIN_CATEGORIA_CATALOGO) {
    return 1;
  }

  if (b === TITULO_SIN_CATEGORIA_CATALOGO && a !== TITULO_SIN_CATEGORIA_CATALOGO) {
    return -1;
  }

  return a.localeCompare(b, 'es', opcionesComparacionCatalogo);
}

function compararProductosCatalogo(a, b) {
  return String(a?.nombre || '').localeCompare(
    String(b?.nombre || ''),
    'es',
    opcionesComparacionCatalogo
  );
}

/**
 * Agrupa productos ya filtrados (p. ej. visibles en catálogo) por categoría.
 * No incluye grupos vacíos: solo categorías con al menos un producto en la lista.
 */
export function agruparProductosCatalogo(productos) {
  const mapa = new Map();

  (productos || []).forEach((producto) => {
    const titulo = normalizarNombreCategoria(producto?.categoria);
    if (!mapa.has(titulo)) {
      mapa.set(titulo, []);
    }
    mapa.get(titulo).push(producto);
  });

  return [...mapa.entries()]
    .sort(([tituloA], [tituloB]) => compararCategoriasCatalogo(tituloA, tituloB))
    .map(([titulo, items]) => ({
      titulo,
      productos: [...items].sort(compararProductosCatalogo),
    }));
}
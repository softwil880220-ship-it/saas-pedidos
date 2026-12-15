import { useEffect, useMemo, useRef } from 'react';
import {
  normalizarNombreCategoria,
  ordenarCategoriasPorFrecuencia,
} from './categoriaFrecuenciaPedidos';
import { formatearMoneda } from './pedidosShared';
import { productoEstaActivo } from './productoActivo';
import {
  etiquetaNoDisponible,
  productoVendibleAhora,
} from './productoDisponibilidad';
import { etiquetaPrecioProducto } from './productoUnidadVenta';
import { useInstanteVentaNegocio } from './useInstanteVentaNegocio';

function agruparProductosPorCategoria(productos, frecuenciaCategorias) {
  const map = new Map();

  productos.forEach((producto) => {
    const categoria = normalizarNombreCategoria(producto.categoria);
    if (!map.has(categoria)) {
      map.set(categoria, []);
    }
    map.get(categoria).push(producto);
  });

  const nombresOrdenados = ordenarCategoriasPorFrecuencia(
    [...map.keys()],
    frecuenciaCategorias
  );

  return nombresOrdenados.map((nombre) => ({
    nombre,
    productos: map.get(nombre),
  }));
}

export default function SelectorProductosPedido({
  productos,
  frecuenciaCategorias,
  frecuenciaLista = false,
  categoriaActiva,
  onCategoriaChange,
  onAgregarProducto,
}) {
  const frecuencia = frecuenciaCategorias ?? new Map();
  const seleccionPorFrecuenciaAplicadaRef = useRef(false);
  const instanteVenta = useInstanteVentaNegocio();

  const productosVisibles = useMemo(
    () => (productos || []).filter(productoEstaActivo),
    [productos]
  );

  const estadosProductos = useMemo(
    () =>
      productosVisibles.map((producto) => ({
        producto,
        vendible: productoVendibleAhora(producto, instanteVenta),
        etiquetaBloqueo: etiquetaNoDisponible(producto, instanteVenta),
      })),
    [productosVisibles, instanteVenta]
  );

  const categorias = useMemo(
    () => agruparProductosPorCategoria(productosVisibles, frecuencia),
    [productosVisibles, frecuencia]
  );

  const estadosPorId = useMemo(
    () =>
      Object.fromEntries(
        estadosProductos.map((estado) => [String(estado.producto.id), estado])
      ),
    [estadosProductos]
  );

  useEffect(() => {
    if (!frecuenciaLista) {
      seleccionPorFrecuenciaAplicadaRef.current = false;
    }
  }, [frecuenciaLista]);

  useEffect(() => {
    if (categorias.length === 0 || !frecuenciaLista) return;

    if (!seleccionPorFrecuenciaAplicadaRef.current) {
      seleccionPorFrecuenciaAplicadaRef.current = true;
      onCategoriaChange(categorias[0].nombre);
      return;
    }

    const categoriaValida = categorias.some(
      (categoria) => categoria.nombre === categoriaActiva
    );

    if (!categoriaActiva || !categoriaValida) {
      onCategoriaChange(categorias[0].nombre);
    }
  }, [categorias, categoriaActiva, onCategoriaChange, frecuenciaLista]);

  const categoriaSeleccionada = categorias.find(
    (categoria) => categoria.nombre === categoriaActiva
  );

  if (categorias.length === 0) {
    return null;
  }

  return (
    <div className="selector-productos-pedido">
      <div
        className="selector-productos-categorias"
        role="tablist"
        aria-label="Categorías de productos"
      >
        {categorias.map(({ nombre }) => (
          <button
            key={nombre}
            type="button"
            role="tab"
            aria-selected={categoriaActiva === nombre}
            className={`selector-productos-categoria${
              categoriaActiva === nombre ? ' activa' : ''
            }`}
            onClick={() => onCategoriaChange(nombre)}
          >
            {nombre}
          </button>
        ))}
      </div>

      {categoriaSeleccionada ? (
        <div
          className="selector-productos-lista"
          role="tabpanel"
          aria-label={`Productos de ${categoriaSeleccionada.nombre}`}
        >
          {categoriaSeleccionada.productos.map((producto) => {
            const estado = estadosPorId[String(producto.id)];
            const vendible = estado?.vendible !== false;
            const etiquetaBloqueo = estado?.etiquetaBloqueo;

            return (
              <div
                key={producto.id}
                className={`selector-productos-item${
                  vendible ? '' : ' selector-productos-item-no-disponible'
                }`}
              >
                <div className="selector-productos-item-info">
                  <span className="selector-productos-item-nombre">{producto.nombre}</span>
                  <span className="selector-productos-item-precio">
                    {formatearMoneda(producto.precio)}
                    {etiquetaPrecioProducto(producto) === 'c/kg' ? ' /kg' : ''}
                  </span>
                  {!vendible && etiquetaBloqueo ? (
                    <span className="selector-productos-item-etiqueta-no-disponible" role="status">
                      {etiquetaBloqueo}
                    </span>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="selector-productos-agregar-btn"
                  onClick={() => onAgregarProducto(producto.id)}
                  disabled={!vendible}
                  aria-label={
                    vendible
                      ? `Agregar ${producto.nombre}`
                      : `${producto.nombre}: ${etiquetaBloqueo || 'No disponible'}`
                  }
                >
                  +
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
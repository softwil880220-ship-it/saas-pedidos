import { useState } from 'react';
import { buscarProductoPorId } from './pedidoCarritoCalculos';
import ModalSeleccionProductoPedido from './ModalSeleccionProductoPedido.jsx';
import SelectorProductosPedido from './SelectorProductosPedido.jsx';
import { productoTieneVariantesSeleccionables } from './productoVariantesHelpers';
import { etiquetaNoDisponible, productoVendibleAhora } from './productoDisponibilidad';
import { useInstanteVentaNegocio } from './useInstanteVentaNegocio';

export default function SelectorProductosPedidoConModal({
  productos,
  variantesCtx,
  onAgregarDirecto,
  onConfirmarLinea,
  ...selectorProps
}) {
  const [productoPendiente, setProductoPendiente] = useState(null);
  const [avisoAgregar, setAvisoAgregar] = useState(null);
  const instanteVenta = useInstanteVentaNegocio();

  const notificarNoDisponible = (producto) => {
    const etiqueta =
      etiquetaNoDisponible(producto, instanteVenta) || 'Producto no disponible en este momento.';
    setAvisoAgregar(etiqueta);
  };

  const handleAgregarProducto = (productoId) => {
    const producto = buscarProductoPorId(productos, productoId);
    if (!producto) return;

    if (!productoVendibleAhora(producto, instanteVenta)) {
      notificarNoDisponible(producto);
      return;
    }

    setAvisoAgregar(null);

    if (productoTieneVariantesSeleccionables(producto, variantesCtx)) {
      setProductoPendiente(producto);
      return;
    }

    const agregado = onAgregarDirecto(productoId);
    if (agregado === false) {
      notificarNoDisponible(producto);
    }
  };

  const handleConfirmarLinea = (lineaDraft) => {
    const producto = buscarProductoPorId(productos, lineaDraft.productoId);
    if (!producto || !productoVendibleAhora(producto, instanteVenta)) {
      if (producto) {
        notificarNoDisponible(producto);
      }
      return;
    }

    setAvisoAgregar(null);
    const agregado = onConfirmarLinea(lineaDraft);
    if (agregado === false) {
      notificarNoDisponible(producto);
      return;
    }

    setProductoPendiente(null);
  };

  return (
    <>
      {avisoAgregar ? (
        <p className="formulario-error-guardar" role="alert">
          {avisoAgregar}
        </p>
      ) : null}
      <SelectorProductosPedido
        {...selectorProps}
        productos={productos}
        onAgregarProducto={handleAgregarProducto}
      />
      {productoPendiente ? (
        <ModalSeleccionProductoPedido
          producto={productoPendiente}
          productos={productos}
          variantesCtx={variantesCtx}
          onCancelar={() => setProductoPendiente(null)}
          onConfirmar={handleConfirmarLinea}
        />
      ) : null}
    </>
  );
}
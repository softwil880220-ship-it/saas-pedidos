import { useState } from 'react';
import {
  buscarProductoPorId,
  calcularSubtotal,
  keyRenderLineaCarrito,
  redondearMoneda,
} from './pedidoCarritoCalculos';
import { esLineaFlete, etiquetaLineaFleteCarrito } from './pedidoFleteHelpers';
import { formatearMoneda } from './pedidosShared';
import {
  esProductoPorPeso,
  etiquetaPrecioProducto,
  formatearLineaProductoVenta,
  parseCantidadPieza,
} from './productoUnidadVenta';
import { calcularExtrasLinea } from './variantesDinamicas';
import { contarArticulosLineasDetalle } from './pedidoDesglose';
import VariantesPedido from './VariantesPedido.jsx';
import EntradaPesoMonto from './EntradaPesoMonto.jsx';

function etiquetaResumenLineas(cantidad, totalPedido, ocultarPrecios = false) {
  const etiquetaCantidad =
    cantidad === 1 ? '1 producto' : `${cantidad} productos`;

  if (ocultarPrecios) {
    return etiquetaCantidad;
  }

  return `${etiquetaCantidad} · ${formatearMoneda(totalPedido)}`;
}

export default function PedidoLineasCarrito({
  lineas,
  productos,
  variantesCtx,
  totalPedido,
  detallePromocion = null,
  colapsablePorDefecto = false,
  etiquetaResumenColapsado,
  etiquetaEncabezado = 'Productos del pedido',
  ocultarPrecios = false,
  onAjustarCantidad,
  onActualizarCantidad,
  onEliminarLinea,
  onCambiarVariante,
  children,
}) {
  const [expandido, setExpandido] = useState(!colapsablePorDefecto);
  const resumenColapsado =
    etiquetaResumenColapsado ??
    etiquetaResumenLineas(
      contarArticulosLineasDetalle(lineas, productos),
      totalPedido,
      ocultarPrecios
    );

  return (
    <>
      <div className="pedido-lineas">
        {colapsablePorDefecto ? (
          <button
            type="button"
            className="pedido-lineas-resumen"
            aria-expanded={expandido}
            onClick={() => setExpandido((valor) => !valor)}
          >
            <span>{resumenColapsado}</span>
            <span className="pedido-lineas-resumen-chevron" aria-hidden="true">
              {expandido ? '▴' : '▾'}
            </span>
          </button>
        ) : (
          <div className="pedido-lineas-encabezado">
            <span>{etiquetaEncabezado}</span>
          </div>
        )}

        {(!colapsablePorDefecto || expandido) &&
          lineas.map((linea, indice) => {
            if (esLineaFlete(linea)) {
              const subtotalFlete = redondearMoneda(Number(linea.monto) || 0);

              return (
                <div key={`flete-${linea.id}`} className="pedido-linea-contenedor pedido-linea-flete">
                  <div className="pedido-linea-cabecera">
                    <div className="pedido-linea-numero">#{indice + 1}</div>
                    <button
                      type="button"
                      className="eliminar-linea-btn"
                      onClick={() => onEliminarLinea(linea.id)}
                      aria-label={`Eliminar flete ${indice + 1}`}
                    >
                      ✕
                    </button>
                  </div>
                  <div className="pedido-linea pedido-linea-flete-cuerpo">
                    <div className="formulario-campo pedido-linea-producto">
                      <span className="pedido-linea-producto-label">Concepto</span>
                      <span className="pedido-linea-producto-nombre">
                        {etiquetaLineaFleteCarrito(linea)}
                      </span>
                    </div>
                    <div className="formulario-campo pedido-linea-subtotal">
                      <span className="pedido-linea-cantidad-label">Subtotal</span>
                      <input type="text" value={formatearMoneda(subtotalFlete)} readOnly />
                    </div>
                  </div>
                </div>
              );
            }

            const productoSeleccionado = buscarProductoPorId(productos, linea.productoId);
            const subtotal = calcularSubtotal(linea, productos, variantesCtx);
            const extras = redondearMoneda(calcularExtrasLinea(linea, variantesCtx));
            const esPorPeso = esProductoPorPeso(productoSeleccionado);
            const ctxRender = { ...variantesCtx, productos };
            const keyRender = keyRenderLineaCarrito(linea, ctxRender, indice);
            const textoLinea =
              esPorPeso && !ocultarPrecios && subtotal > 0
                ? formatearLineaProductoVenta({
                    nombre: productoSeleccionado.nombre,
                    cantidad: linea.cantidad,
                    unidadVenta: productoSeleccionado.unidad_venta,
                    subtotal,
                  })
                : esPorPeso && ocultarPrecios && parseInt(linea.cantidad, 10) > 0
                  ? `${linea.cantidad} g`
                  : null;

            return (
              <div key={keyRender} className="pedido-linea-contenedor">
                <div className="pedido-linea-cabecera">
                  <div className="pedido-linea-numero">#{indice + 1}</div>
                  <button
                    type="button"
                    className="eliminar-linea-btn"
                    onClick={() => onEliminarLinea(linea.id)}
                    aria-label={`Eliminar producto ${indice + 1}`}
                  >
                    ✕
                  </button>
                </div>
                <div className="pedido-linea">
                  <div className="formulario-campo pedido-linea-producto">
                    <span className="pedido-linea-producto-label">Producto</span>
                    <span className="pedido-linea-producto-nombre">
                      {productoSeleccionado
                        ? ocultarPrecios
                          ? productoSeleccionado.nombre
                          : `${productoSeleccionado.nombre} — ${formatearMoneda(productoSeleccionado.precio)} ${etiquetaPrecioProducto(productoSeleccionado)}`
                        : ''}
                    </span>
                    {textoLinea ? (
                      <span className="pedido-linea-producto-resumen">{textoLinea}</span>
                    ) : null}
                  </div>
                  {esPorPeso ? (
                    <EntradaPesoMonto
                      cantidad={linea.cantidad}
                      precioUnitario={productoSeleccionado.precio}
                      extras={extras}
                      onChangeCantidad={(valor) =>
                        onActualizarCantidad?.(linea.id, valor)
                      }
                      productoNombre={productoSeleccionado.nombre}
                      idBase={`cantidad-${keyRender}`}
                      ocultarMonto={ocultarPrecios}
                    />
                  ) : (
                    <>
                  <div className="formulario-campo pedido-linea-cantidad">
                    <span className="pedido-linea-cantidad-label">
                      Cantidad
                    </span>
                      <div
                        className="cantidad-stepper"
                        role="group"
                        aria-label={`Cantidad producto ${indice + 1}`}
                      >
                        <button
                          type="button"
                          className="cantidad-stepper-btn"
                          onClick={() => onAjustarCantidad(linea.id, -1)}
                          disabled={(parseInt(linea.cantidad, 10) || 1) <= 1}
                          aria-label="Reducir cantidad"
                        >
                          −
                        </button>
                        <span className="cantidad-stepper-valor" id={`cantidad-${linea.id}`}>
                          {parseInt(linea.cantidad, 10) || 1}
                        </span>
                        <button
                          type="button"
                          className="cantidad-stepper-btn"
                          onClick={() => onAjustarCantidad(linea.id, 1)}
                          aria-label="Aumentar cantidad"
                        >
                          +
                        </button>
                      </div>
                  </div>
                  {ocultarPrecios ? null : (
                    <div className="formulario-campo pedido-linea-subtotal">
                      <label htmlFor={`subtotal-${linea.id}`}>Subtotal</label>
                      <input
                        id={`subtotal-${linea.id}`}
                        type="text"
                        value={subtotal > 0 ? formatearMoneda(subtotal) : ''}
                        readOnly
                      />
                    </div>
                  )}
                    </>
                  )}
                </div>
                {onCambiarVariante && productoSeleccionado ? (
                  <VariantesPedido
                    key={`variantes-${keyRender}-${linea.productoId}`}
                    linea={linea}
                    producto={productoSeleccionado}
                    variantesCtx={variantesCtx}
                    onToggleVariante={onCambiarVariante}
                  />
                ) : null}
              </div>
            );
          })}
      </div>

      <div className="pedido-acciones">
        {ocultarPrecios ? null : (
          <>
            {Array.isArray(detallePromocion) &&
              detallePromocion.map((promo) =>
                promo?.descuento > 0 ? (
                  <div
                    key={`${promo.nombre}-${promo.descuento}`}
                    className="pedido-promocion-resumen"
                  >
                    <span className="pedido-promocion-etiqueta">
                      Promoción: {promo.nombre}
                    </span>
                    <span className="pedido-promocion-monto">−{formatearMoneda(promo.descuento)}</span>
                  </div>
                ) : null
              )}
            <div className="pedido-total-pedido">
              <span className="pedido-total-label">Total del pedido</span>
              <span className="pedido-total-valor">{formatearMoneda(totalPedido)}</span>
            </div>
          </>
        )}
        {children}
      </div>
    </>
  );
}

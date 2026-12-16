import { redondearMoneda } from './pedidoCarritoCalculos';

/** Venta neta de comida en mesa (sin propina), desde folio cerrado. */
export function ventaNetaFolioMesa(folio) {
  const totalCobrado = Number(folio?.total_cobrado) || 0;
  const propina = Number(folio?.propina_monto_aplicado) || 0;

  return redondearMoneda(Math.max(0, totalCobrado - propina));
}

export function totalVentasNetasMesasFolios(foliosLista) {
  return redondearMoneda(
    (foliosLista || []).reduce((suma, folio) => suma + ventaNetaFolioMesa(folio), 0)
  );
}

export function sumarDescuentoPromocionPedidos(pedidosLista) {
  return redondearMoneda(
    (pedidosLista || []).reduce(
      (suma, pedido) => suma + (Number(pedido?.descuento_promocion) || 0),
      0
    )
  );
}

export function sumarDescuentoPromocionFolios(foliosLista) {
  return redondearMoneda(
    (foliosLista || []).reduce(
      (suma, folio) => suma + (Number(folio?.descuento_promocion) || 0),
      0
    )
  );
}

export function calcularPromocionesDelDia({ pedidosMostradorYRecoger, foliosMesas }) {
  return redondearMoneda(
    sumarDescuentoPromocionPedidos(pedidosMostradorYRecoger) +
      sumarDescuentoPromocionFolios(foliosMesas)
  );
}

export function totalCobradoInformativoJornada(ventaNetaJornada, propinasMesas) {
  return redondearMoneda(
    (Number(ventaNetaJornada) || 0) + (Number(propinasMesas) || 0)
  );
}
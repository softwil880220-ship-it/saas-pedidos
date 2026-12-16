import { useCallback } from 'react';
import { calcularCobroMesaConPromocion } from './mesaCobroCalculos';
import { useInstanteVentaNegocio } from './useInstanteVentaNegocio';
import { usePromocionesRealtime } from './usePedidosRealtime';

export function usePromocionesCobroMesa({
  negocioId,
  productosConsolidados,
  productos,
  activo = true,
}) {
  const { promociones } = usePromocionesRealtime({
    channelName: 'mesas-cobro-promociones',
    negocioId: activo ? negocioId : null,
  });

  const instanteVenta = useInstanteVentaNegocio();

  const calcularCobro = useCallback(
    (ajustes = {}) =>
      calcularCobroMesaConPromocion({
        productosConsolidados,
        productos,
        promos: promociones,
        instante: instanteVenta,
        ...ajustes,
      }),
    [productosConsolidados, productos, promociones, instanteVenta]
  );

  return {
    promociones,
    instanteVenta,
    calcularCobro,
  };
}
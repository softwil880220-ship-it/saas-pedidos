import { useEffect, useMemo, useState } from 'react';
import { instanteDesdeNegocio } from './productoDisponibilidad';
import { useRelojNegocioOpcional } from './RelojNegocioContext';

const INTERVALO_REEVALUACION_MS = 60_000;

export function useInstanteVentaNegocio() {
  const { tick, ahoraNegocio } = useRelojNegocioOpcional();
  const [pulsoMinuto, setPulsoMinuto] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setPulsoMinuto((valor) => valor + 1);
    }, INTERVALO_REEVALUACION_MS);

    return () => clearInterval(id);
  }, []);

  return useMemo(
    () => instanteDesdeNegocio(ahoraNegocio()),
    [tick, pulsoMinuto, ahoraNegocio]
  );
}
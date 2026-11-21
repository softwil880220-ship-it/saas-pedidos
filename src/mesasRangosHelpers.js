export const NUMERO_MESAS_DEFAULT = 10;
export const MESAS_POR_PESTANA = 10;

export function resolverNumeroMesasNegocio(valor) {
  if (valor == null) {
    return NUMERO_MESAS_DEFAULT;
  }

  const numero = Number(valor);

  if (!Number.isFinite(numero)) {
    return NUMERO_MESAS_DEFAULT;
  }

  const entero = Math.trunc(numero);

  if (entero < 1) {
    return NUMERO_MESAS_DEFAULT;
  }

  return Math.min(entero, 200);
}

export function construirRangosMesas(
  numeroMesas,
  mesasPorPestana = MESAS_POR_PESTANA
) {
  const total = resolverNumeroMesasNegocio(numeroMesas);
  const tamPestana = Math.max(1, Math.trunc(mesasPorPestana) || MESAS_POR_PESTANA);
  const rangos = [];

  for (let desde = 1; desde <= total; desde += tamPestana) {
    const hasta = Math.min(desde + tamPestana - 1, total);
    rangos.push({ desde, hasta });
  }

  return rangos;
}

export function etiquetaRangoMesas(desde, hasta) {
  return desde === hasta ? `${desde}` : `${desde}–${hasta}`;
}

export function rangoTieneMesasOcupadas(desde, hasta, mesasOcupadas) {
  for (let numero = desde; numero <= hasta; numero += 1) {
    if (mesasOcupadas.has(String(numero))) {
      return true;
    }
  }

  return false;
}

export function rangoMuestraIndicadorOcupacion({
  numeroMesas,
  rango,
  mesasOcupadas,
  mesasPorPestana = MESAS_POR_PESTANA,
}) {
  if (!rango) {
    return false;
  }

  if (rangoTieneMesasOcupadas(rango.desde, rango.hasta, mesasOcupadas)) {
    return true;
  }

  if (esUltimoRangoMesas(rango, numeroMesas, mesasPorPestana)) {
    return numerosMesaOcupadosFueraDeConfig(numeroMesas, mesasOcupadas).length > 0;
  }

  return false;
}

export function etiquetaAccesibilidadRangoMesas(desde, hasta, hayOcupadas) {
  const rango = desde === hasta ? `Mesa ${desde}` : `Mesas ${desde} a ${hasta}`;

  if (hayOcupadas) {
    return `${rango}, con mesas ocupadas`;
  }

  return rango;
}

export function numerosMesaOcupadosFueraDeConfig(numeroMesas, mesasOcupadas) {
  const limite = resolverNumeroMesasNegocio(numeroMesas);
  const extras = [];

  mesasOcupadas.forEach((numeroTexto) => {
    const numero = Number(numeroTexto);

    if (Number.isFinite(numero) && numero > limite) {
      extras.push(numero);
    }
  });

  return extras.sort((a, b) => a - b);
}

export function esUltimoRangoMesas(rango, numeroMesas, mesasPorPestana = MESAS_POR_PESTANA) {
  const rangos = construirRangosMesas(numeroMesas, mesasPorPestana);
  const ultimo = rangos[rangos.length - 1];

  if (!ultimo || !rango) {
    return false;
  }

  return rango.desde === ultimo.desde && rango.hasta === ultimo.hasta;
}

export function mesasVisiblesEnRango({
  numeroMesas,
  rango,
  mesasOcupadas,
  mesasPorPestana = MESAS_POR_PESTANA,
}) {
  if (!rango) {
    return [];
  }

  const limite = resolverNumeroMesasNegocio(numeroMesas);
  const numeros = new Set();

  for (let numero = rango.desde; numero <= rango.hasta; numero += 1) {
    if (numero <= limite) {
      numeros.add(numero);
    }
  }

  if (esUltimoRangoMesas(rango, numeroMesas, mesasPorPestana)) {
    numerosMesaOcupadosFueraDeConfig(numeroMesas, mesasOcupadas).forEach((numero) => {
      numeros.add(numero);
    });
  }

  return Array.from(numeros)
    .sort((a, b) => a - b)
    .map((numero) => ({
      numero,
      ocupada: mesasOcupadas.has(String(numero)),
    }));
}

export function normalizarRangoSeleccionado(rangos, desdePreferido) {
  if (!rangos.length) {
    return { desde: 1, hasta: NUMERO_MESAS_DEFAULT };
  }

  const preferido = Number(desdePreferido);
  const coincide = rangos.find((rango) => rango.desde === preferido);

  if (coincide) {
    return coincide;
  }

  return rangos[0];
}

export function debeMostrarPestanasRangoMesas(numeroMesas) {
  return resolverNumeroMesasNegocio(numeroMesas) > MESAS_POR_PESTANA;
}

export function rangosMesasSonDistintos(rangoA, rangoB) {
  if (!rangoA || !rangoB) {
    return Boolean(rangoA) !== Boolean(rangoB);
  }

  return rangoA.desde !== rangoB.desde || rangoA.hasta !== rangoB.hasta;
}

export function debeCerrarPanelAlSeleccionarRango({
  rangoObjetivo,
  rangoActivo,
  hayPanelAbierto,
}) {
  if (!hayPanelAbierto) {
    return false;
  }

  return rangosMesasSonDistintos(rangoObjetivo, rangoActivo);
}
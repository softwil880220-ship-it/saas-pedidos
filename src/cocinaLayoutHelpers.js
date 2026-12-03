export const MENSAJE_NEGOCIO_SIN_CANALES_COCINA =
  'Este negocio no tiene canales de cocina habilitados';

/**
 * Título y mensaje de cola vacía de la columna mostrador/recoger según módulos.
 */
export function resolverTextosColumnaMostradorRecoger({
  habilitar_mostrador,
  habilitar_recoger_domicilio,
  modulosCargados,
}) {
  if (modulosCargados !== true) {
    return {
      tituloColumnaMostradorRecoger: 'Mostrador y recoger/domicilio',
      mensajeVacioColaMostradorRecoger:
        'No hay pedidos de mostrador ni recoger/domicilio en cola',
    };
  }

  const mostrador = habilitar_mostrador === true;
  const recoger = habilitar_recoger_domicilio === true;

  if (mostrador && recoger) {
    return {
      tituloColumnaMostradorRecoger: 'Mostrador y recoger/domicilio',
      mensajeVacioColaMostradorRecoger:
        'No hay pedidos de mostrador ni recoger/domicilio en cola',
    };
  }

  if (mostrador) {
    return {
      tituloColumnaMostradorRecoger: 'Mostrador',
      mensajeVacioColaMostradorRecoger: 'No hay pedidos de mostrador en cola',
    };
  }

  if (recoger) {
    return {
      tituloColumnaMostradorRecoger: 'Recoger/domicilio',
      mensajeVacioColaMostradorRecoger: 'No hay pedidos de recoger/domicilio en cola',
    };
  }

  return {
    tituloColumnaMostradorRecoger: 'Mostrador y recoger/domicilio',
    mensajeVacioColaMostradorRecoger:
      'No hay pedidos de mostrador ni recoger/domicilio en cola',
  };
}

/**
 * Decide qué columnas y pestañas muestra la vista de cocina según módulos contratados.
 *
 * @param {object} params
 * @param {boolean|null|undefined} params.habilitar_mesas
 * @param {boolean|null|undefined} params.habilitar_mostrador
 * @param {boolean|null|undefined} params.habilitar_recoger_domicilio
 * @param {boolean} params.modulosCargados — false mientras useAuth().cargando
 */
export function resolverLayoutVistaCocina({
  habilitar_mesas,
  habilitar_mostrador,
  habilitar_recoger_domicilio,
  modulosCargados,
}) {
  if (modulosCargados !== true) {
    const textosCargando = resolverTextosColumnaMostradorRecoger({
      habilitar_mostrador,
      habilitar_recoger_domicilio,
      modulosCargados,
    });

    return {
      mostrarColumnaMesas: true,
      mostrarColumnaMostradorRecoger: true,
      esDosColumnas: true,
      gridTarjetasAnchoCompleto: false,
      mostrarTabsProgramados: true,
      sinCanalesCocinaHabilitados: false,
      ...textosCargando,
    };
  }

  const mesas = habilitar_mesas === true;
  const mostrador = habilitar_mostrador === true;
  const recoger = habilitar_recoger_domicilio === true;
  const columnaMostradorRecoger = mostrador || recoger;
  const esDosColumnas = mesas && columnaMostradorRecoger;
  const unaSolaColumnaMostradorRecoger =
    !mesas && columnaMostradorRecoger;
  const textosColumna = resolverTextosColumnaMostradorRecoger({
    habilitar_mostrador,
    habilitar_recoger_domicilio,
    modulosCargados,
  });

  return {
    mostrarColumnaMesas: mesas,
    mostrarColumnaMostradorRecoger: columnaMostradorRecoger,
    esDosColumnas,
    gridTarjetasAnchoCompleto: unaSolaColumnaMostradorRecoger || (mesas && !columnaMostradorRecoger),
    mostrarTabsProgramados: recoger,
    sinCanalesCocinaHabilitados: !mesas && !mostrador && !recoger,
    ...textosColumna,
  };
}

/**
 * Orden de lectura en cocina: más antiguo primero (created_at ascendente).
 */
export function compararPedidosCocinaAntiguedadAsc(a, b) {
  return new Date(a?.created_at || 0) - new Date(b?.created_at || 0);
}

export function ordenarPedidosCocinaPresentacion(pedidos) {
  if (!Array.isArray(pedidos) || pedidos.length < 2) {
    return Array.isArray(pedidos) ? pedidos : [];
  }

  return [...pedidos].sort(compararPedidosCocinaAntiguedadAsc);
}

/**
 * Pedidos visibles en encabezado global según columnas mostradas (sin duplicar pestañas).
 */
export function contarPedidosCocinaVisiblesEnLayout(
  layout,
  { pedidosMesas, pedidosMostradorRecoger }
) {
  let total = 0;
  if (layout.mostrarColumnaMesas) {
    total += pedidosMesas.length;
  }
  if (layout.mostrarColumnaMostradorRecoger) {
    total += pedidosMostradorRecoger.length;
  }
  return total;
}
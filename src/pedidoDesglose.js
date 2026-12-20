import { buscarProductoPorId, redondearMoneda } from './pedidoCarritoCalculos';
import { formatearMoneda } from './pedidosShared';
import {
  UNIDAD_VENTA_PESO,
  calcularSubtotalPorUnidadVenta,
  esProductoPorPeso,
  normalizarUnidadVenta,
  parseCantidadPieza,
  parseGramosLinea,
} from './productoUnidadVenta';
import {
  categoriasVariantesActivas,
  clonarVariantesLinea,
  combinarVariantesLinea,
  crearVariantesLineaVacias,
  formatoResumenCategoria,
  formatearDetalleVariantesLineaSoloValor,
  parsearDetalleVariantes,
} from './variantesDinamicas';
import { normalizarCamposPromocionPedido } from './promocionesPedido';

function extraerNombreBase(descripcion, nombreLinea) {
  const nombre = String(nombreLinea ?? '').trim();
  if (nombre) {
    return nombre;
  }

  const texto = String(descripcion ?? '').trim();
  const indiceVariantes = texto.indexOf(' (');
  return indiceVariantes >= 0 ? texto.slice(0, indiceVariantes).trim() : texto;
}

function extraerEtiquetaVariantes(descripcion) {
  const texto = String(descripcion ?? '').trim();
  const coincidencia = texto.match(/\(([^)]+)\)\s*$/);
  if (!coincidencia) {
    return null;
  }

  return coincidencia[1].trim() || null;
}

function normalizarLineaDetalleRecibo(linea) {
  const unidadVenta = normalizarUnidadVenta(linea?.unidad_venta);
  const extras = redondearMoneda(Number(linea?.extras) || 0);
  const precioUnitarioGuardado = Number(linea?.precioUnitario ?? linea?.precio_unitario);
  const precioBaseGuardado = Number(linea?.precioBase);
  const precioBase = Number.isFinite(precioBaseGuardado)
    ? redondearMoneda(precioBaseGuardado)
    : Number.isFinite(precioUnitarioGuardado)
      ? redondearMoneda(precioUnitarioGuardado - extras)
      : 0;
  const precioUnitario = Number.isFinite(precioUnitarioGuardado)
    ? redondearMoneda(precioUnitarioGuardado)
    : redondearMoneda(precioBase + extras);
  const nombre = extraerNombreBase(linea?.descripcion, linea?.nombre);
  const etiquetaVariantes = extras > 0 ? extraerEtiquetaVariantes(linea?.descripcion) : null;

  if (unidadVenta === UNIDAD_VENTA_PESO) {
    const cantidad = parseGramosLinea(linea?.cantidad);
    const subtotal = redondearMoneda(
      Number(linea?.subtotal) ||
        calcularSubtotalPorUnidadVenta({
          unidadVenta,
          cantidad,
          precioUnitario,
        })
    );
    const subtotalBase = calcularSubtotalPorUnidadVenta({
      unidadVenta,
      cantidad,
      precioUnitario: precioBase,
    });
    const subtotalExtras = redondearMoneda(subtotal - subtotalBase);

    return {
      productoId: linea?.productoId != null ? String(linea.productoId) : '',
      nombre,
      cantidad,
      unidad_venta: unidadVenta,
      precioBase,
      subtotalBase,
      subtotalExtras,
      etiquetaVariantes,
      tieneVariantes: extras > 0,
      descripcion: linea?.descripcion || '',
      subtotal,
    };
  }

  const cantidad = parseCantidadPieza(linea?.cantidad);
  const precioBasePieza = Number.isFinite(precioBaseGuardado)
    ? redondearMoneda(precioBaseGuardado)
    : Number.isFinite(precioUnitarioGuardado)
      ? redondearMoneda(precioUnitarioGuardado - extras)
      : redondearMoneda((Number(linea?.subtotal) || 0) / cantidad - extras);

  const subtotal = redondearMoneda(
    Number(linea?.subtotal) || precioBasePieza * cantidad + extras * cantidad
  );
  const subtotalBase = redondearMoneda(precioBasePieza * cantidad);
  const subtotalExtras = redondearMoneda(subtotal - subtotalBase);

  return {
    productoId: linea?.productoId != null ? String(linea.productoId) : '',
    nombre,
    cantidad,
    unidad_venta: unidadVenta,
    precioBase: precioBasePieza,
    subtotalBase,
    subtotalExtras,
    etiquetaVariantes,
    tieneVariantes: extras > 0,
    descripcion: linea?.descripcion || '',
    subtotal,
  };
}

function buscarItemVariante(catalogos, categoriaId, id) {
  return (catalogos?.[String(categoriaId)] || []).find(
    (item) => String(item.id) === String(id)
  );
}

function reconstruirVariantesDesdeDescripcion(descripcion, variantesCtx) {
  const categorias = variantesCtx?.categorias;
  if (!Array.isArray(categorias) || categorias.length === 0) {
    return {};
  }

  const etiqueta = extraerEtiquetaVariantes(descripcion);
  if (!etiqueta) {
    return crearVariantesLineaVacias(categorias);
  }

  const partes = etiqueta
    .split(';')
    .map((parte) => parte.trim())
    .filter(Boolean);

  return partes.reduce(
    (acumulado, parte) =>
      combinarVariantesLinea(
        variantesCtx,
        acumulado,
        parsearDetalleVariantes(parte, variantesCtx)
      ),
    crearVariantesLineaVacias(categorias)
  );
}

function etiquetaIngredienteExtra(categoria, item) {
  const formato = formatoResumenCategoria(categoria);

  if (formato.tipo === 'plus') {
    return `Ingrediente extra (+${item.nombre})`;
  }

  return `Ingrediente extra (${formato.clave}: ${item.nombre})`;
}

function filaIngredienteExtraCombinado(normalizada, cantidad = normalizada.cantidad) {
  return {
    cantidad,
    nombre: `Ingrediente extra (${normalizada.etiquetaVariantes || 'Extra'})`,
    precioLinea: normalizada.subtotalExtras,
  };
}

function lineaTieneVariantesEstructuradas(linea) {
  const variantes = linea?.variantes;
  if (!variantes || typeof variantes !== 'object') return false;

  return Object.values(variantes).some(
    (ids) => Array.isArray(ids) && ids.length > 0
  );
}

function variantesDesdeLineaCruda(lineaCruda, normalizada, variantesCtx) {
  if (lineaTieneVariantesEstructuradas(lineaCruda)) {
    return clonarVariantesLinea(lineaCruda.variantes, variantesCtx?.categorias);
  }

  return reconstruirVariantesDesdeDescripcion(normalizada.descripcion, variantesCtx);
}

function etiquetaCantidadReciboPeso(gramos) {
  const valor = parseGramosLinea(gramos);
  return valor > 0 ? `${valor}g` : '—';
}

/** Opt-in para recibos de Mostrador: variantes $0 en el nombre de la línea base (como Cocina). */
export const OPCIONES_DESGLOSE_RECIBO_MOSTRADOR = {
  incluirVariantesSinCostoEnNombre: true,
};

function variantesSinCostoDesdeLinea(lineaForm, variantesCtx) {
  const filtrado = crearVariantesLineaVacias(variantesCtx.categorias);

  categoriasVariantesActivas(variantesCtx.categorias).forEach((categoria) => {
    const categoriaId = String(categoria.id);

    (lineaForm.variantes[categoriaId] || []).forEach((id) => {
      const item = buscarItemVariante(variantesCtx.catalogos, categoriaId, id);
      const precioUnitario = Number(item?.precio);

      if (item && Number.isFinite(precioUnitario) && precioUnitario > 0) {
        return;
      }

      if (!filtrado[categoriaId]) {
        filtrado[categoriaId] = [];
      }
      filtrado[categoriaId].push(String(id));
    });
  });

  return filtrado;
}

function nombreConVariantesSinCosto(nombreBase, lineaCruda, normalizada, variantesCtx) {
  if (!variantesCtx?.categorias?.length) {
    return nombreBase;
  }

  const lineaForm = {
    productoId: normalizada.productoId,
    cantidad: String(normalizada.cantidad),
    variantes: variantesDesdeLineaCruda(lineaCruda, normalizada, variantesCtx),
  };

  const variantesSinCosto = variantesSinCostoDesdeLinea(lineaForm, variantesCtx);
  const tieneSinCosto = Object.values(variantesSinCosto).some(
    (ids) => Array.isArray(ids) && ids.length > 0
  );

  if (!tieneSinCosto) {
    return nombreBase;
  }

  const detalles = formatearDetalleVariantesLineaSoloValor(
    { ...lineaForm, variantes: variantesSinCosto },
    variantesCtx
  );

  if (!detalles.length) {
    return nombreBase;
  }

  return `${nombreBase} (${detalles.join('; ')})`;
}

function aplicarVariantesSinCostoEnFilasBase(filas, lineaCruda, normalizada, variantesCtx) {
  if (!filas.length) {
    return filas;
  }

  const nombre = nombreConVariantesSinCosto(
    filas[0].nombre,
    lineaCruda,
    normalizada,
    variantesCtx
  );

  return [{ ...filas[0], nombre }, ...filas.slice(1)];
}

function crearFilasBaseRecibo(normalizada) {
  if (esProductoPorPeso(normalizada)) {
    return [
      {
        cantidad: etiquetaCantidadReciboPeso(normalizada.cantidad),
        nombre: normalizada.nombre,
        precioLinea: normalizada.subtotalBase,
      },
    ];
  }

  return [
    {
      cantidad: normalizada.cantidad,
      nombre: normalizada.nombre,
      precioLinea: normalizada.subtotalBase,
    },
  ];
}

function expandirLineaDetalleRecibo(lineaCruda, variantesCtx, opciones = {}) {
  if (lineaCruda?.es_flete === true) {
    const monto = redondearMoneda(Number(lineaCruda.subtotal ?? lineaCruda.precioUnitario) || 0);
    return [
      {
        cantidad: 1,
        nombre: lineaCruda.descripcion || lineaCruda.nombre || 'Flete',
        precioLinea: monto,
      },
    ];
  }

  const normalizada = normalizarLineaDetalleRecibo(lineaCruda);
  const esPorPeso = esProductoPorPeso(normalizada);
  let filas = crearFilasBaseRecibo(normalizada);
  const incluirVariantesSinCosto = opciones.incluirVariantesSinCostoEnNombre === true;

  if (incluirVariantesSinCosto) {
    filas = aplicarVariantesSinCostoEnFilasBase(filas, lineaCruda, normalizada, variantesCtx);
  }

  if (!normalizada.tieneVariantes || normalizada.subtotalExtras <= 0) {
    return filas;
  }

  const cantidadExtra = esPorPeso ? 1 : normalizada.cantidad;

  if (!variantesCtx?.categorias?.length) {
    filas.push(filaIngredienteExtraCombinado(normalizada, cantidadExtra));
    return filas;
  }

  const lineaForm = {
    productoId: normalizada.productoId,
    cantidad: String(normalizada.cantidad),
    variantes: variantesDesdeLineaCruda(lineaCruda, normalizada, variantesCtx),
  };

  const extrasItems = [];

  categoriasVariantesActivas(variantesCtx.categorias).forEach((categoria) => {
    const categoriaId = String(categoria.id);

    (lineaForm.variantes[categoriaId] || []).forEach((id) => {
      const item = buscarItemVariante(variantesCtx.catalogos, categoriaId, id);
      const precioUnitario = Number(item?.precio);

      if (!item || !Number.isFinite(precioUnitario) || precioUnitario <= 0) {
        return;
      }

      extrasItems.push({
        cantidad: cantidadExtra,
        nombre: etiquetaIngredienteExtra(categoria, item),
        precioLinea: esPorPeso
          ? redondearMoneda(precioUnitario)
          : redondearMoneda(precioUnitario * normalizada.cantidad),
      });
    });
  });

  if (extrasItems.length === 0) {
    filas.push(filaIngredienteExtraCombinado(normalizada, cantidadExtra));
    return filas;
  }

  const sumaExtras = redondearMoneda(
    extrasItems.reduce((suma, item) => suma + item.precioLinea, 0)
  );

  if (Math.abs(sumaExtras - normalizada.subtotalExtras) > 0.01) {
    filas.push(filaIngredienteExtraCombinado(normalizada, cantidadExtra));
    return filas;
  }

  filas.push(...extrasItems);
  return filas;
}

export function contarArticulosLineasDetalle(lineasDetalle, productos) {
  return (lineasDetalle || []).reduce((total, linea) => {
    if (!linea?.productoId) {
      return total;
    }

    const producto = buscarProductoPorId(productos, linea.productoId);

    if (esProductoPorPeso(producto)) {
      return total + 1;
    }

    return total + parseCantidadPieza(linea.cantidad);
  }, 0);
}

export function lineasPromocionDesdePedido(pedido) {
  const descuento = redondearMoneda(Number(pedido?.descuento_promocion) || 0);
  if (descuento <= 0) {
    return [];
  }

  const detalle = pedido?.promociones_detalle?.detalle;
  if (Array.isArray(detalle) && detalle.length > 0) {
    return detalle
      .filter((item) => Number(item?.descuento) > 0)
      .map((item) => ({
        nombre: item.nombre || 'Promoción',
        descuento: redondearMoneda(Number(item.descuento)),
      }));
  }

  return [{ nombre: 'Promoción', descuento }];
}

function totalDesgloseConPromocion(pedido, totalLineas) {
  const descuentoPromo = redondearMoneda(Number(pedido?.descuento_promocion) || 0);

  if (descuentoPromo > 0) {
    const totalGuardado = Number(pedido?.total);
    if (Number.isFinite(totalGuardado)) {
      return redondearMoneda(totalGuardado);
    }

    return redondearMoneda(Math.max(0, totalLineas - descuentoPromo));
  }

  return totalLineas;
}

export function obtenerDesgloseLineasPedido(
  pedido,
  productos,
  variantesCtx,
  opcionesDesglose = {}
) {
  const pedidoNormalizado = normalizarCamposPromocionPedido(pedido);

  if (pedidoNormalizado?.lineas_detalle?.length) {
    const lineas = pedidoNormalizado.lineas_detalle.flatMap((linea) =>
      expandirLineaDetalleRecibo(linea, variantesCtx, opcionesDesglose)
    );

    const totalLineas = redondearMoneda(
      lineas.reduce((suma, linea) => suma + (linea.precioLinea ?? 0), 0)
    );

  const total = totalDesgloseConPromocion(
      pedidoNormalizado,
      totalLineas || redondearMoneda(Number(pedidoNormalizado.total) || 0)
    );

    const lineasPromocion = lineasPromocionDesdePedido(pedidoNormalizado);

    return { lineas, lineasPromocion, total };
  }

  const total = totalDesgloseConPromocion(
    pedidoNormalizado,
    redondearMoneda(Number(pedidoNormalizado?.total) || 0)
  );
  const lineasPromocion = lineasPromocionDesdePedido(pedidoNormalizado);
  const producto = pedido?.producto?.trim();

  if (!producto) {
    return { lineas: [], lineasPromocion, total };
  }

  if (productos?.length && variantesCtx) {
    const partes = producto.split(', ').map((parte) => parte.trim()).filter(Boolean);
    const lineasExpandidas = partes.flatMap((parte, index) => {
      const productoCoincidente = productos.find((item) =>
        parte.toLowerCase().startsWith(String(item.nombre).toLowerCase())
      );

      if (!productoCoincidente) {
        return [
          {
            cantidad: 1,
            nombre: parte,
            precioLinea: index === 0 && total > 0 ? total : null,
          },
        ];
      }

      return expandirLineaDetalleRecibo(
        {
          productoId: productoCoincidente.id,
          nombre: productoCoincidente.nombre,
          descripcion: parte.includes('(') ? parte : productoCoincidente.nombre,
          cantidad: 1,
          precioBase: productoCoincidente.precio,
          extras: 0,
          subtotal: productoCoincidente.precio,
        },
        variantesCtx,
        opcionesDesglose
      );
    });

    if (lineasExpandidas.length > 0) {
      return {
        lineas: lineasExpandidas,
        lineasPromocion,
        total,
      };
    }
  }

  return {
    lineas: [
      {
        cantidad: 1,
        nombre: producto,
        precioLinea: total > 0 ? total : null,
      },
    ],
    lineasPromocion,
    total,
  };
}

export function formatearPrecioLineaRecibo(precioLinea) {
  if (precioLinea == null) return '—';
  return formatearMoneda(precioLinea);
}

import {
  TIPOS_AJUSTE_MONETARIO,
  calcularCobroMesaConPromocion,
  calcularMontoDescuentoMesa,
  calcularMontoPropinaMesa,
  calcularSubtotalConsolidadoMesa,
  calcularTotalCobroMesa,
  consolidarProductosRondasMesa,
  lineasMotorDesdeProductosConsolidadosMesa,
} from './mesaCobroCalculos';

const INSTANTE = { diaIso: 1, minutos: 12 * 60 };
const CATEGORIA = 'Combinadas';

const PROMO_4X359 = {
  id: 'a',
  nombre: '4 Combinadas',
  categoria: CATEGORIA,
  cantidad: 4,
  precio_paquete: 359,
  dias_semana: [1, 2, 3, 4, 5, 6, 7],
  hora_inicio: null,
  hora_fin: null,
  canales: ['mesas'],
  activo: true,
};

function lineaPieza(cantidad, { precioBase = 99, extras = 0, productoId = 'p1', nombre = 'Combo' } = {}) {
  const precioUnitario = precioBase + extras;
  return {
    productoId,
    nombre,
    cantidad,
    unidad_venta: 'pieza',
    precioBase,
    precioUnitario,
    extras,
    subtotal: precioUnitario * cantidad,
    descripcion: extras > 0 ? `${nombre} (Extra)` : nombre,
  };
}

function ronda(lineas) {
  return { lineas_detalle: lineas };
}

const productos = [
  { id: 'p1', nombre: 'Combo', precio: 99, categoria: CATEGORIA, cocina: 'cocina1' },
  { id: 'p2', nombre: 'Carne', precio: 100, categoria: 'Carnes', unidad_venta: 'peso' },
];

describe('promociones en cobro de mesa', () => {
  test('2 rondas de 2 piezas consolidan en paquete de 4', () => {
    const consolidado = consolidarProductosRondasMesa([
      ronda([lineaPieza(2)]),
      ronda([lineaPieza(2)]),
    ]);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [PROMO_4X359],
      instante: INSTANTE,
    });

    expect(cobro.subtotalBruto).toBe(396);
    expect(cobro.descuentoPromocion).toBe(37);
    expect(cobro.totalCobrado).toBe(359);
  });

  test('5 piezas: un paquete y una suelta', () => {
    const consolidado = consolidarProductosRondasMesa([ronda([lineaPieza(5)])]);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [PROMO_4X359],
      instante: INSTANTE,
    });

    expect(cobro.subtotalBruto).toBe(495);
    expect(cobro.descuentoPromocion).toBe(37);
    expect(cobro.totalCobrado).toBe(458);
  });

  test('variantes con extras: promo sobre base, extras en bruto sin descuento', () => {
    const consolidado = consolidarProductosRondasMesa([
      ronda([
        lineaPieza(2),
        lineaPieza(2, { extras: 22, descripcion: 'Combo (Torta)' }),
      ]),
    ]);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [PROMO_4X359],
      instante: INSTANTE,
    });

    expect(cobro.subtotalBruto).toBe(396 + 44);
    expect(cobro.descuentoPromocion).toBe(37);
    expect(cobro.totalCobrado).toBe(359 + 44);
  });

  test('producto por peso no cuenta como pieza para promo', () => {
    const consolidado = consolidarProductosRondasMesa([
      ronda([
        lineaPieza(4),
        {
          productoId: 'p2',
          nombre: 'Carne',
          cantidad: 500,
          unidad_venta: 'peso',
          precioBase: 100,
          precioUnitario: 100,
          subtotal: 200,
        },
      ]),
    ]);

    const lineasMotor = lineasMotorDesdeProductosConsolidadosMesa(consolidado, productos);
    expect(lineasMotor).toHaveLength(2);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [PROMO_4X359],
      instante: INSTANTE,
    });

    expect(cobro.descuentoPromocion).toBe(37);
    expect(cobro.subtotalBruto).toBe(396 + 50);
    expect(cobro.totalCobrado).toBe(359 + 50);
  });

  test('orden: neto de promo base para manual y propina', () => {
    const consolidado = consolidarProductosRondasMesa([ronda([lineaPieza(4)])]);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [PROMO_4X359],
      instante: INSTANTE,
      puedeAplicarDescuento: true,
      descuentoTipo: TIPOS_AJUSTE_MONETARIO.PORCENTAJE,
      descuentoValor: 10,
      propinaPorcentajeSeleccionado: 10,
    });

    const neto = 359;
    const descManual = neto * 0.1;
    const propina = neto * 0.1;

    expect(cobro.subtotalNetoPromo).toBe(neto);
    expect(cobro.descuentoMontoAplicado).toBe(descManual);
    expect(cobro.propinaMontoAplicado).toBe(propina);
    expect(cobro.totalCobrado).toBe(neto - descManual + propina);
  });

  test('descuento manual 100% deja solo propina', () => {
    const consolidado = consolidarProductosRondasMesa([ronda([lineaPieza(4)])]);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [PROMO_4X359],
      instante: INSTANTE,
      puedeAplicarDescuento: true,
      descuentoTipo: TIPOS_AJUSTE_MONETARIO.PORCENTAJE,
      descuentoValor: 100,
      propinaPorcentajeSeleccionado: 15,
    });

    expect(cobro.descuentoMontoAplicado).toBe(359);
    expect(cobro.propinaMontoAplicado).toBe(53.85);
    expect(cobro.totalCobrado).toBe(53.85);
  });

  test('descuento fijo mayor al neto se recorta al neto', () => {
    const consolidado = consolidarProductosRondasMesa([ronda([lineaPieza(2)])]);
    const bruto = calcularSubtotalConsolidadoMesa(consolidado);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [],
      instante: INSTANTE,
      puedeAplicarDescuento: true,
      descuentoTipo: TIPOS_AJUSTE_MONETARIO.MONTO_FIJO,
      descuentoValor: 999,
    });

    expect(bruto).toBe(198);
    expect(cobro.descuentoMontoAplicado).toBe(198);
    expect(cobro.totalCobrado).toBe(0);
  });

  test('sin promo coincide con cálculo anterior (regresión)', () => {
    const consolidado = consolidarProductosRondasMesa([ronda([lineaPieza(3)])]);
    const subtotal = calcularSubtotalConsolidadoMesa(consolidado);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [],
      instante: INSTANTE,
      puedeAplicarDescuento: true,
      descuentoTipo: TIPOS_AJUSTE_MONETARIO.PORCENTAJE,
      descuentoValor: 10,
      propinaPorcentajeSeleccionado: 15,
    });

    const descuentoMontoAplicado = calcularMontoDescuentoMesa({
      subtotal,
      tipo: TIPOS_AJUSTE_MONETARIO.PORCENTAJE,
      valor: 10,
      puedeAplicarDescuento: true,
    });
    const propinaMontoAplicado = calcularMontoPropinaMesa({
      subtotal,
      tipo: TIPOS_AJUSTE_MONETARIO.PORCENTAJE,
      valor: 15,
      montoExactoActivo: false,
      montoExacto: '',
    });
    const totalLegacy = calcularTotalCobroMesa({
      subtotal,
      descuentoMontoAplicado,
      propinaMontoAplicado,
    });

    expect(cobro.descuentoPromocion).toBe(0);
    expect(cobro.totalCobrado).toBe(totalLegacy);
  });

  test('payload de cierre incluye campos de promoción', () => {
    const consolidado = consolidarProductosRondasMesa([ronda([lineaPieza(4)])]);

    const cobro = calcularCobroMesaConPromocion({
      productosConsolidados: consolidado,
      productos,
      promos: [PROMO_4X359],
      instante: INSTANTE,
    });

    const payloadFolio = {
      subtotal: cobro.subtotalBruto,
      descuento_promocion: cobro.descuentoPromocion,
      promociones_detalle: cobro.promociones_detalle,
      total_cobrado: cobro.totalCobrado,
    };

    expect(payloadFolio.descuento_promocion).toBe(37);
    expect(payloadFolio.promociones_detalle.detalle[0].nombre).toBe('4 Combinadas');
    expect(payloadFolio.total_cobrado).toBe(359);
  });
});
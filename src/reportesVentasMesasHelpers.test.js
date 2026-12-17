jest.mock('jspdf', () => ({
  jsPDF: jest.fn(),
}));

jest.mock('jspdf-autotable', () => jest.fn());

import {
  calcularConciliacionBrutoReporteVentas,
  calcularResumenVentasReporte,
  construirListaVentasReporte,
  filaListaVentaDesdeFolioMesa,
  sumarDescuentoManualFolios,
} from './reportesVentasMesasHelpers';

const JORNADA = {
  'j-1': { id: 'j-1', abierta_en: '2026-12-01T15:00:00.000Z' },
};

function folioCerrado(overrides = {}) {
  return {
    id: 'f1',
    folio: 101,
    jornada_id: 'j-1',
    numero_mesa: 3,
    estado: 'cerrada',
    cerrada_en: '2026-12-01T20:00:00.000Z',
    forma_pago: 'efectivo',
    total_cobrado: 409,
    propina_monto_aplicado: 50,
    descuento_promocion: 37,
    descuento_monto_aplicado: 0,
    ...overrides,
  };
}

function rondaMesa(totalBruto) {
  return {
    id: 'ronda-1',
    tipo: 'mesa',
    total: totalBruto,
    jornada_id: 'j-1',
    created_at: '2026-12-01T19:00:00.000Z',
  };
}

describe('calcularResumenVentasReporte — mesas por folio', () => {
  test('mesa con promo: neto = total_cobrado − propina (promo ya en cobro)', () => {
    const resumen = calcularResumenVentasReporte({
      pedidos: [rondaMesa(396)],
      foliosCerrados: [folioCerrado()],
      filtroVenta: 'mesas',
      habilitarMesas: true,
    });

    expect(resumen.montoAcumulado).toBe(359);
    expect(resumen.totalPedidos).toBe(1);
    expect(resumen.promocionesDelPeriodo).toBe(37);
  });

  test('mesa sin promo histórico (descuento_promocion = 0)', () => {
    const folio = folioCerrado({ descuento_promocion: 0, total_cobrado: 220, propina_monto_aplicado: 20 });
    const resumen = calcularResumenVentasReporte({
      pedidos: [],
      foliosCerrados: [folio],
      filtroVenta: 'mesas',
      habilitarMesas: true,
    });

    expect(resumen.montoAcumulado).toBe(200);
    expect(resumen.promocionesDelPeriodo).toBe(0);
  });

  test('descuento manual 100% + propina: neto 0 en resumen', () => {
    const folio = folioCerrado({
      descuento_promocion: 0,
      descuento_monto_aplicado: 300,
      total_cobrado: 45,
      propina_monto_aplicado: 45,
    });

    const resumen = calcularResumenVentasReporte({
      pedidos: [rondaMesa(300)],
      foliosCerrados: [folio],
      filtroVenta: 'mesas',
      habilitarMesas: true,
    });

    expect(resumen.montoAcumulado).toBe(0);
  });

  test('rondas sin folio cobrado no suman (solo folio en lista mesas)', () => {
    const resumen = calcularResumenVentasReporte({
      pedidos: [rondaMesa(500)],
      foliosCerrados: [],
      filtroVenta: 'todos',
      habilitarMesas: true,
    });

    expect(resumen.montoMesas).toBe(0);
    expect(resumen.montoAcumulado).toBe(0);
    expect(resumen.totalPedidos).toBe(0);
  });

  test('Mesas + Mostrador + RD: total cuadra con canales netos', () => {
    const resumen = calcularResumenVentasReporte({
      pedidos: [
        rondaMesa(396),
        { id: 'm1', tipo: 'mostrador', total: 100, descuento_promocion: 10 },
        { id: 'w1', tipo: 'whatsapp', total: 80, descuento_promocion: 5 },
      ],
      foliosCerrados: [folioCerrado()],
      filtroVenta: 'todos',
      habilitarMesas: true,
    });

    expect(resumen.montoPedidos).toBe(180);
    expect(resumen.montoMesas).toBe(359);
    expect(resumen.montoAcumulado).toBe(539);
    expect(resumen.promocionesDelPeriodo).toBe(52);
  });

  test('habilitar_mesas apagado: Mesas = 0', () => {
    const resumen = calcularResumenVentasReporte({
      pedidos: [rondaMesa(99)],
      foliosCerrados: [folioCerrado()],
      filtroVenta: 'todos',
      habilitarMesas: false,
    });

    expect(resumen.montoMesas).toBe(0);
    expect(resumen.montoAcumulado).toBe(0);
    expect(resumen.promocionesDelPeriodo).toBe(0);
  });
});

describe('calcularConciliacionBrutoReporteVentas', () => {
  test('fallback cliente: bruto categorías − promo folio = monto resumen', () => {
    const folio = folioCerrado();
    const resumen = calcularResumenVentasReporte({
      pedidos: [rondaMesa(396)],
      foliosCerrados: [folio],
      filtroVenta: 'mesas',
      habilitarMesas: true,
    });
    const categorias = [{ nombre: 'Tortas', cantidadVendida: 10, totalFacturado: 396 }];

    const conciliacion = calcularConciliacionBrutoReporteVentas({
      categorias,
      montoAcumulado: resumen.montoAcumulado,
      filtroVenta: 'mesas',
      foliosCerrados: [folio],
      resumenPromocionesDelPeriodo: resumen.promocionesDelPeriodo,
      habilitarMesas: true,
    });

    expect(conciliacion.totalBrutoLineas).toBe(396);
    expect(conciliacion.promociones).toBe(37);
    expect(conciliacion.montoNetoConciliado).toBe(359);
    expect(conciliacion.cuadraConResumen).toBe(true);
  });

  test('usa campos RPC cuando vienen', () => {
    const conciliacion = calcularConciliacionBrutoReporteVentas({
      categorias: [{ totalFacturado: 100 }],
      totalBrutoLineas: 1500,
      promociones: 50,
      descuentosManuales: 10,
      montoAcumulado: 1440,
      filtroVenta: 'todos',
      foliosCerrados: [],
      resumenPromocionesDelPeriodo: 99,
      habilitarMesas: true,
    });

    expect(conciliacion.totalBrutoLineas).toBe(1500);
    expect(conciliacion.promociones).toBe(50);
    expect(conciliacion.descuentosManuales).toBe(10);
    expect(conciliacion.montoNetoConciliado).toBe(1440);
  });

  test('descuentos manuales desde folios en fallback', () => {
    const folio = folioCerrado({ descuento_monto_aplicado: 25 });
    expect(sumarDescuentoManualFolios([folio])).toBe(25);
  });
});

describe('construirListaVentasReporte', () => {
  test('excluye rondas y muestra fila de folio cobrado', () => {
    const lista = construirListaVentasReporte({
      pedidos: [rondaMesa(396)],
      foliosCerrados: [folioCerrado()],
      filtroVenta: 'todos',
      habilitarMesas: true,
    });

    expect(lista).toHaveLength(1);
    expect(lista[0].total).toBe(359);
    expect(filaListaVentaDesdeFolioMesa(folioCerrado()).folio).toBe(101);
  });
});
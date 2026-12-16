import {
  calcularPromocionesDelDia,
  totalCobradoInformativoJornada,
  totalVentasNetasMesasFolios,
  ventaNetaFolioMesa,
} from './dashboardJornadaVentasHelpers';
import { canalModuloHabilitado } from './pedidosQueryHelpers';

describe('dashboardJornadaVentasHelpers', () => {
  test('Mesas con promo y propina: neto = total_cobrado − propina', () => {
    const folio = {
      subtotal: 396,
      descuento_promocion: 37,
      descuento_monto_aplicado: 0,
      total_cobrado: 359 + 50,
      propina_monto_aplicado: 50,
    };

    expect(ventaNetaFolioMesa(folio)).toBe(359);
    expect(totalVentasNetasMesasFolios([folio])).toBe(359);
  });

  test('folio histórico sin promo (descuento_promocion = 0)', () => {
    const folio = {
      descuento_promocion: 0,
      total_cobrado: 200,
      propina_monto_aplicado: 20,
    };

    expect(ventaNetaFolioMesa(folio)).toBe(180);
  });

  test('descuento manual 100% + propina: neto 0, propina no resta del cobrado en neto', () => {
    const folio = {
      subtotal: 300,
      descuento_promocion: 0,
      descuento_monto_aplicado: 300,
      total_cobrado: 45,
      propina_monto_aplicado: 45,
    };

    expect(ventaNetaFolioMesa(folio)).toBe(0);
    expect(totalCobradoInformativoJornada(0, 45)).toBe(45);
  });

  test('promociones del día: pedidos mostrador/rd + folios, sin manuales', () => {
    const promos = calcularPromocionesDelDia({
      pedidosMostradorYRecoger: [
        { tipo: 'mostrador', descuento_promocion: 37 },
        { tipo: 'whatsapp', descuento_promocion: 10 },
        { tipo: 'mostrador', descuento_monto_aplicado: 99 },
      ],
      foliosMesas: [{ descuento_promocion: 37 }, { descuento_promocion: 0 }],
    });

    expect(promos).toBe(84);
  });

  test('lista de folios vacía → ventas mesas 0 (mesa abierta no aporta)', () => {
    expect(totalVentasNetasMesasFolios([])).toBe(0);
  });

  test('total cobrado informativo = venta neta + propinas mesas', () => {
    expect(totalCobradoInformativoJornada(1000, 80)).toBe(1080);
  });

  test('habilitar_mesas apagado: sin folios en dashboard → Mesas $0', () => {
    expect(canalModuloHabilitado('mesas', { habilitar_mesas: false })).toBe(false);
    expect(totalVentasNetasMesasFolios([])).toBe(0);
  });
});
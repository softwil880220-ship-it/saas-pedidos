jest.mock('jspdf', () => ({
  jsPDF: jest.fn(),
}));

jest.mock('jspdf-autotable', () => jest.fn());

import { ventaNetaFolioMesa } from './dashboardJornadaVentasHelpers';
import { fechaNegocioFolioReporte } from './reportesVentasMesasHelpers';

/**
 * Paridad con SQL:
 * analitica_venta_neta_folio_mesa(total_cobrado, propina_monto_aplicado)
 * analitica_fecha_venta_folio_mesa(cerrada_en, jornada_id, jornada.abierta_en)
 */

describe('analitica ↔ reportes paridad mesas', () => {
  test('venta neta: GREATEST(0, total_cobrado − propina)', () => {
    expect(ventaNetaFolioMesa({ total_cobrado: 409, propina_monto_aplicado: 50 })).toBe(359);
    expect(ventaNetaFolioMesa({ total_cobrado: 45, propina_monto_aplicado: 45 })).toBe(0);
    expect(ventaNetaFolioMesa({ descuento_promocion: 37 })).toBe(0);
  });

  test('fecha venta folio con jornada usa abierta_en (America/Merida)', () => {
    const folio = {
      jornada_id: 'j-1',
      cerrada_en: '2026-12-02T08:00:00.000Z',
    };
    const jornadasPorId = {
      'j-1': { abierta_en: '2026-12-01T21:00:00.000Z' },
    };

    expect(fechaNegocioFolioReporte(folio, jornadasPorId)).toBe('2026-12-01');
  });

  test('fecha venta folio sin jornada usa cerrada_en', () => {
    const folio = {
      jornada_id: null,
      cerrada_en: '2026-12-15T18:00:00.000Z',
    };

    expect(fechaNegocioFolioReporte(folio, {})).toBe('2026-12-15');
  });

  test('folio histórico sin promo: neto coherente con cobro', () => {
    expect(
      ventaNetaFolioMesa({
        descuento_promocion: 0,
        total_cobrado: 220,
        propina_monto_aplicado: 20,
      })
    ).toBe(200);
  });
});
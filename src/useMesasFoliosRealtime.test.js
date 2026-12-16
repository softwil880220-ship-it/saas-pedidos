jest.mock('./supabase', () => ({
  supabase: {
    channel: jest.fn(),
    removeChannel: jest.fn(),
  },
}));

import { construirNombreCanalMesasFoliosRealtime } from './useMesasFoliosRealtime';

describe('useMesasFoliosRealtime', () => {
  test('dos instancias del hook generan nombres de canal distintos para el mismo negocio', () => {
    const negocioId = 'neg-1';
    const nombreA = construirNombreCanalMesasFoliosRealtime(negocioId, ':r0:');
    const nombreB = construirNombreCanalMesasFoliosRealtime(negocioId, ':r1:');

    expect(nombreA).not.toBe(nombreB);
    expect(nombreA).toBe('mesas-folios-neg-1-:r0:');
    expect(nombreB).toBe('mesas-folios-neg-1-:r1:');
  });

  test('reutilizar el mismo instanciaId reproduce el nombre (cleanup + remount en StrictMode)', () => {
    const negocioId = 'neg-strict';
    const instanciaId = ':r2:';
    const primero = construirNombreCanalMesasFoliosRealtime(negocioId, instanciaId);
    const segundo = construirNombreCanalMesasFoliosRealtime(negocioId, instanciaId);

    expect(primero).toBe(segundo);
  });
});
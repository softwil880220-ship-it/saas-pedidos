import {
  STORAGE_KEY_DISPOSITIVO_CONOCIDO,
  esDispositivoConocidoUrtech,
  marcarDispositivoConocidoUrtech,
} from './landingDispositivoHelpers';

describe('landingDispositivoHelpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  test('marca y detecta dispositivo conocido', () => {
    expect(esDispositivoConocidoUrtech()).toBe(false);
    marcarDispositivoConocidoUrtech();
    expect(window.localStorage.getItem(STORAGE_KEY_DISPOSITIVO_CONOCIDO)).toBe('1');
    expect(esDispositivoConocidoUrtech()).toBe(true);
  });
});
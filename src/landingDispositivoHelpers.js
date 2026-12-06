export const STORAGE_KEY_DISPOSITIVO_CONOCIDO = 'urtech_dispositivo_conocido';

export function marcarDispositivoConocidoUrtech() {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(STORAGE_KEY_DISPOSITIVO_CONOCIDO, '1');
  } catch {
    // Ignorar errores de almacenamiento local.
  }
}

export function esDispositivoConocidoUrtech() {
  if (typeof window === 'undefined') return false;

  try {
    return window.localStorage.getItem(STORAGE_KEY_DISPOSITIVO_CONOCIDO) === '1';
  } catch {
    return false;
  }
}
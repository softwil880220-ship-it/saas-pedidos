const CLAVE_SILENCIO_LOCAL_COCINA = 'urtech_cocina_sonido_silenciado';

export function leerSilencioLocalCocina() {
  try {
    return window.localStorage.getItem(CLAVE_SILENCIO_LOCAL_COCINA) === '1';
  } catch {
    return false;
  }
}

export function guardarSilencioLocalCocina(silenciado) {
  try {
    if (silenciado) {
      window.localStorage.setItem(CLAVE_SILENCIO_LOCAL_COCINA, '1');
    } else {
      window.localStorage.removeItem(CLAVE_SILENCIO_LOCAL_COCINA);
    }
  } catch {
    // ignorar almacenamiento no disponible
  }
}

export function normalizarVolumenCocina(valor, predeterminado = 70) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return predeterminado;
  return Math.max(0, Math.min(100, Math.round(numero)));
}
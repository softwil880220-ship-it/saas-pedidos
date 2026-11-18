export function productoEstaActivo(producto) {
  return producto?.activo !== false;
}

export function mensajeFalloCambioActivo(error, data, nombre) {
  if (error) {
    const mensaje = typeof error.message === 'string' ? error.message.trim() : '';
    return mensaje || 'No se pudo actualizar el producto.';
  }

  if (!Array.isArray(data) || data.length === 0) {
    const texto = nombre == null ? '' : String(nombre).trim();
    return texto ? `No se actualizó «${texto}».` : 'No se actualizó el producto.';
  }

  return null;
}

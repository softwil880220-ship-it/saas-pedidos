import { mensajeFalloCambioActivo, productoEstaActivo } from './productoActivo';
import { productoVendibleAhora } from './productoDisponibilidad';

describe('productoEstaActivo', () => {
  test('un producto activo sigue en venta', () => {
    expect(productoEstaActivo({ id: 1, activo: true })).toBe(true);
  });

  test('activo false sale de las listas para agregar', () => {
    expect(productoEstaActivo({ id: 1, activo: false })).toBe(false);
  });

  test('sin el campo sigue visible', () => {
    expect(productoEstaActivo({ id: 1 })).toBe(true);
    expect(productoEstaActivo({ id: 1, activo: undefined })).toBe(true);
    expect(productoEstaActivo({ id: 1, activo: null })).toBe(true);
  });
});

describe('productoVendibleAhora con activo', () => {
  test('un producto inactivo no se vende aunque el horario aplique', () => {
    expect(
      productoVendibleAhora(
        { activo: false, dias_disponibles: [1] },
        { diaIso: 1, minutos: 600 }
      )
    ).toBe(false);
  });
});

describe('mensajeFalloCambioActivo', () => {
  test('muestra el mensaje del error y no trata la fila como actualizada', () => {
    expect(
      mensajeFalloCambioActivo({ message: 'permiso denegado' }, null, 'Taco')
    ).toBe('permiso denegado');
  });

  test('un update sin filas también es fallo', () => {
    expect(mensajeFalloCambioActivo(null, [], 'Taco')).toBe('No se actualizó «Taco».');
    expect(mensajeFalloCambioActivo(null, null, 'Taco')).toBe('No se actualizó «Taco».');
  });

  test('no devuelve mensaje cuando el update afectó filas', () => {
    expect(mensajeFalloCambioActivo(null, [{ id: 1, activo: false }], 'Taco')).toBeNull();
  });
});

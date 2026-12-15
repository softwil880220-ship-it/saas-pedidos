import { describirCuandoPromocion } from './promocionesCatalogoHelpers';

describe('describirCuandoPromocion', () => {
  test('un solo día', () => {
    expect(describirCuandoPromocion({ dias_semana: [6] })).toBe('Solo Sáb');
  });

  test('días seguidos', () => {
    expect(describirCuandoPromocion({ dias_semana: [1, 2, 3, 4, 5] })).toBe('Lun a Vie');
  });

  test('rango y día suelto', () => {
    expect(describirCuandoPromocion({ dias_semana: [1, 2, 3, 4, 5, 7] })).toBe('Lun a Vie y Dom');
  });

  test('días no seguidos sin rangos', () => {
    expect(describirCuandoPromocion({ dias_semana: [1, 3, 5] })).toBe('Lun, Mié y Vie');
  });

  test('toda la semana', () => {
    expect(describirCuandoPromocion({ dias_semana: [1, 2, 3, 4, 5, 6, 7] })).toBe('Todos los días');
  });

  test('con horario', () => {
    expect(
      describirCuandoPromocion({
        dias_semana: [1, 2, 3, 4, 5],
        hora_inicio: '13:00',
        hora_fin: '17:00',
      })
    ).toBe('Lun a Vie · 13:00–17:00');
  });

  test('todos los días con horario', () => {
    expect(
      describirCuandoPromocion({
        dias_semana: [1, 2, 3, 4, 5, 6, 7],
        hora_inicio: '09:00',
        hora_fin: '14:00',
      })
    ).toBe('Todos los días · 09:00–14:00');
  });
});
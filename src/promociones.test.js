import { calcularPromociones, promoVigente } from './promociones';

const CATEGORIA_COMBINADAS = 'Combinadas';
const INSTANTE_LUNES = { diaIso: 1, minutos: 12 * 60 };
const INSTANTE_SABADO = { diaIso: 6, minutos: 12 * 60 };
const INSTANTE_DOMINGO = { diaIso: 7, minutos: 12 * 60 };

const PROMO_A = {
  id: 'promo-a',
  nombre: '4 Combinadas',
  categoria: CATEGORIA_COMBINADAS,
  cantidad: 4,
  precio_paquete: 359,
  dias_semana: [1, 2, 3, 4, 5, 7],
  hora_inicio: null,
  hora_fin: null,
  canales: ['mostrador', 'recoger_domicilio', 'mesas'],
  activo: true,
};

const PROMO_B = {
  id: 'promo-b',
  nombre: '2 Combinadas sábado',
  categoria: CATEGORIA_COMBINADAS,
  cantidad: 2,
  precio_paquete: 169,
  dias_semana: [6],
  hora_inicio: null,
  hora_fin: null,
  canales: ['mostrador', 'recoger_domicilio', 'mesas'],
  activo: true,
};

function lineasCombinadas(cantidad, extras = {}) {
  return [
    {
      cantidad,
      categoria: CATEGORIA_COMBINADAS,
      precioBase: 99,
      ...extras,
    },
  ];
}

describe('calcularPromociones — Combinadas', () => {
  test('4 piezas a $99 con promo 4x$359 = descuento 37', () => {
    const resultado = calcularPromociones({
      lineas: lineasCombinadas(4),
      promos: [PROMO_A],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(37);
    expect(resultado.detalle).toHaveLength(1);
    expect(resultado.detalle[0]).toMatchObject({
      promoId: 'promo-a',
      paquetes: 1,
      descuento: 37,
    });
  });

  test('7 piezas = 1 paquete + 3 normales, descuento 37', () => {
    const resultado = calcularPromociones({
      lineas: lineasCombinadas(7),
      promos: [PROMO_A],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(37);
    expect(resultado.detalle[0].paquetes).toBe(1);
  });

  test('sábado 2x$169 con 2 piezas = descuento 29', () => {
    const resultado = calcularPromociones({
      lineas: lineasCombinadas(2),
      promos: [PROMO_B],
      instante: INSTANTE_SABADO,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(29);
    expect(resultado.detalle[0]).toMatchObject({ promoId: 'promo-b', paquetes: 1, descuento: 29 });
  });

  test('sábado 2x$169 con 5 piezas = 2 paquetes', () => {
    const resultado = calcularPromociones({
      lineas: lineasCombinadas(5),
      promos: [PROMO_B],
      instante: INSTANTE_SABADO,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(58);
    expect(resultado.detalle[0].paquetes).toBe(2);
  });

  test('piezas de productos distintos de la misma categoría suman juntas', () => {
    const resultado = calcularPromociones({
      lineas: [
        { cantidad: 2, categoria: CATEGORIA_COMBINADAS, precioBase: 99 },
        { cantidad: 2, categoria: CATEGORIA_COMBINADAS, precioBase: 99, productoId: 'otro' },
      ],
      promos: [PROMO_A],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(37);
  });

  test('producto de otra categoría no cuenta', () => {
    const resultado = calcularPromociones({
      lineas: [
        { cantidad: 2, categoria: CATEGORIA_COMBINADAS, precioBase: 99 },
        { cantidad: 10, categoria: 'Bebidas', precioBase: 50 },
      ],
      promos: [PROMO_A],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(0);
    expect(resultado.detalle).toHaveLength(0);
  });

  test('recargo de variante no cambia el descuento (solo precio base)', () => {
    const resultado = calcularPromociones({
      lineas: [
        {
          cantidad: 4,
          categoria: CATEGORIA_COMBINADAS,
          precioBase: 99,
          precioUnitario: 121,
        },
      ],
      promos: [PROMO_A],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(37);
  });

  test('canal no incluido: sin descuento', () => {
    const resultado = calcularPromociones({
      lineas: lineasCombinadas(4),
      promos: [PROMO_A],
      instante: INSTANTE_LUNES,
      canal: 'presencial',
    });

    expect(resultado.descuentoTotal).toBe(0);
  });

  test('fuera de día: sin descuento', () => {
    const resultado = calcularPromociones({
      lineas: lineasCombinadas(4),
      promos: [{ ...PROMO_A, dias_semana: [2, 3, 4, 5, 6] }],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(0);
  });

  test('fuera de horario', () => {
    const resultado = calcularPromociones({
      lineas: lineasCombinadas(4),
      promos: [
        {
          ...PROMO_A,
          hora_inicio: '14:00',
          hora_fin: '18:00',
        },
      ],
      instante: { diaIso: 1, minutos: 10 * 60 },
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(0);
  });

  test('horario que cruza medianoche: vigente en madrugada del día siguiente', () => {
    const promoNocturna = {
      ...PROMO_A,
      dias_semana: [1],
      hora_inicio: '22:00',
      hora_fin: '02:00',
    };

    expect(
      promoVigente(promoNocturna, { diaIso: 2, minutos: 60 }, 'mostrador')
    ).toBe(true);

    const resultado = calcularPromociones({
      lineas: lineasCombinadas(4),
      promos: [promoNocturna],
      instante: { diaIso: 2, minutos: 60 },
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(37);
  });

  test('promo inactiva: sin descuento', () => {
    const resultado = calcularPromociones({
      lineas: lineasCombinadas(4),
      promos: [{ ...PROMO_A, activo: false }],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(0);
  });

  test('dos promos vigentes de la misma categoría elige la de mayor ahorro', () => {
    const promoBarata = {
      ...PROMO_A,
      id: 'promo-pequena',
      nombre: '3 por $280',
      cantidad: 3,
      precio_paquete: 280,
    };

    const resultado = calcularPromociones({
      lineas: lineasCombinadas(4),
      promos: [PROMO_A, promoBarata],
      instante: INSTANTE_DOMINGO,
      canal: 'mostrador',
    });

    expect(resultado.descuentoTotal).toBe(37);
    expect(resultado.detalle[0].promoId).toBe('promo-a');
  });

  test('datos inválidos no lanzan error', () => {
    expect(() =>
      calcularPromociones({
        lineas: null,
        promos: null,
        instante: null,
        canal: null,
      })
    ).not.toThrow();

    expect(
      calcularPromociones({
        lineas: [{ cantidad: 'x', categoria: CATEGORIA_COMBINADAS, precioBase: 99 }],
        promos: [PROMO_A],
        instante: { diaIso: 99, minutos: NaN },
        canal: 'mostrador',
      }).descuentoTotal
    ).toBe(0);
  });
});
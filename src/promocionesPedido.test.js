import { aplicarPromocionesADetallePedido } from './promocionesPedido';

const INSTANTE_LUNES = { diaIso: 1, minutos: 12 * 60 };
const INSTANTE_SABADO = { diaIso: 6, minutos: 12 * 60 };
const CATEGORIA = 'Combinadas';

const PROMO_4X359 = {
  id: 'a',
  nombre: '4 Combinadas',
  categoria: CATEGORIA,
  cantidad: 4,
  precio_paquete: 359,
  dias_semana: [1, 2, 3, 4, 5, 6, 7],
  hora_inicio: null,
  hora_fin: null,
  canales: ['mostrador'],
  activo: true,
};

const PROMO_2X169 = {
  id: 'b',
  nombre: '2 Combinadas sábado',
  categoria: CATEGORIA,
  cantidad: 2,
  precio_paquete: 169,
  dias_semana: [6],
  hora_inicio: null,
  hora_fin: null,
  canales: ['mostrador'],
  activo: true,
};

function lineaPiezas(cantidad, precioBase = 99) {
  return {
    productoId: 'p1',
    cantidad,
    precioBase,
    precioUnitario: precioBase,
    subtotal: cantidad * precioBase,
    unidad_venta: 'pieza',
    nombre: 'Combo',
    categoria: CATEGORIA,
  };
}

const productos = [{ id: 'p1', nombre: 'Combo', precio: 99, categoria: CATEGORIA }];

describe('aplicarPromocionesADetallePedido', () => {
  test('4 piezas → total $359 (descuento $37)', () => {
    const resultado = aplicarPromocionesADetallePedido({
      detalleLineas: [lineaPiezas(4)],
      promos: [PROMO_4X359],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
      productos,
    });

    expect(resultado.subtotalLista).toBe(396);
    expect(resultado.descuentoPromo).toBe(37);
    expect(resultado.total).toBe(359);
    expect(resultado.promociones_detalle?.detalle[0].nombre).toBe('4 Combinadas');
  });

  test('7 piezas → total $656 (un paquete + tres normales)', () => {
    const resultado = aplicarPromocionesADetallePedido({
      detalleLineas: [lineaPiezas(7)],
      promos: [PROMO_4X359],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
      productos,
    });

    expect(resultado.subtotalLista).toBe(693);
    expect(resultado.descuentoPromo).toBe(37);
    expect(resultado.total).toBe(656);
  });

  test('5 piezas sábado 2x$169 → dos paquetes + una normal', () => {
    const resultado = aplicarPromocionesADetallePedido({
      detalleLineas: [lineaPiezas(5)],
      promos: [PROMO_2X169],
      instante: INSTANTE_SABADO,
      canal: 'mostrador',
      productos,
    });

    expect(resultado.subtotalLista).toBe(495);
    expect(resultado.descuentoPromo).toBe(58);
    expect(resultado.total).toBe(437);
    expect(resultado.detallePromo[0].paquetes).toBe(2);
  });

  test('flete y peso no cuentan para promo', () => {
    const resultado = aplicarPromocionesADetallePedido({
      detalleLineas: [
        lineaPiezas(4),
        { es_flete: true, subtotal: 50, monto: 50 },
        {
          productoId: 'p2',
          cantidad: 500,
          subtotal: 200,
          unidad_venta: 'peso',
          precioBase: 100,
        },
      ],
      promos: [PROMO_4X359],
      instante: INSTANTE_LUNES,
      canal: 'mostrador',
      productos: [...productos, { id: 'p2', nombre: 'Carne', precio: 100, unidad_venta: 'peso' }],
    });

    expect(resultado.descuentoPromo).toBe(37);
    expect(resultado.total).toBe(359 + 50 + 200);
  });

  test('canal recoger_domicilio: 4 piezas + flete, descuento solo en piezas', () => {
    const promoRd = { ...PROMO_4X359, canales: ['recoger_domicilio'] };
    const resultado = aplicarPromocionesADetallePedido({
      detalleLineas: [lineaPiezas(4), { es_flete: true, subtotal: 50, monto: 50 }],
      promos: [promoRd],
      instante: INSTANTE_LUNES,
      canal: 'recoger_domicilio',
      productos,
    });

    expect(resultado.descuentoPromo).toBe(37);
    expect(resultado.total).toBe(359 + 50);
  });

  test('canal recoger_domicilio: 5 piezas sin paquete completo extra', () => {
    const promoRd = { ...PROMO_4X359, canales: ['recoger_domicilio'] };
    const resultado = aplicarPromocionesADetallePedido({
      detalleLineas: [lineaPiezas(5)],
      promos: [promoRd],
      instante: INSTANTE_LUNES,
      canal: 'recoger_domicilio',
      productos,
    });

    expect(resultado.subtotalLista).toBe(495);
    expect(resultado.descuentoPromo).toBe(37);
    expect(resultado.total).toBe(458);
  });

  test('sin canal no aplica', () => {
    const resultado = aplicarPromocionesADetallePedido({
      detalleLineas: [lineaPiezas(4)],
      promos: [PROMO_4X359],
      instante: INSTANTE_LUNES,
      canal: null,
      productos,
    });

    expect(resultado.total).toBe(396);
    expect(resultado.descuentoPromo).toBe(0);
  });
});
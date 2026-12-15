import {
  canalPromocionDesdeModoCaptura,
  canalPromocionDesdeTipoPedido,
} from './promocionesCanales';

describe('canalPromocionDesdeTipoPedido', () => {
  test('mostrador y recoger/domicilio', () => {
    expect(canalPromocionDesdeTipoPedido('mostrador')).toBe('mostrador');
    expect(canalPromocionDesdeTipoPedido('whatsapp')).toBe('recoger_domicilio');
  });

  test('mesas', () => {
    expect(canalPromocionDesdeTipoPedido('mesa')).toBe('mesas');
    expect(canalPromocionDesdeTipoPedido('mesas')).toBe('mesas');
  });

  test('caja sin promo', () => {
    expect(canalPromocionDesdeTipoPedido('presencial')).toBeNull();
    expect(canalPromocionDesdeTipoPedido(null)).toBeNull();
  });
});

describe('canalPromocionDesdeModoCaptura', () => {
  test('alinea con tipo de pedido', () => {
    expect(canalPromocionDesdeModoCaptura('mostrador')).toBe('mostrador');
    expect(canalPromocionDesdeModoCaptura('presencial')).toBeNull();
  });
});
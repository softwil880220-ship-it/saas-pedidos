jest.mock('./supabase', () => ({
  supabase: {
    from: jest.fn(),
  },
}));

import { renderHook } from '@testing-library/react';
import useVariantesCtx from './useVariantesCtx';

describe('useVariantesCtx', () => {
  test('sin argumentos no entra en bucle de updates', () => {
    expect(() => {
      const { result, rerender } = renderHook(() => useVariantesCtx());
      const ctxInicial = result.current.variantesCtx;

      rerender();
      rerender();

      expect(result.current.variantesCtx).toBe(ctxInicial);
      expect(result.current.categoriasVariantes).toEqual([]);
      expect(result.current.catalogosVariantes).toEqual({});
      expect(result.current.productoItemsVariantes).toEqual({});
    }).not.toThrow();
  });
});

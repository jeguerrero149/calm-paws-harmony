import { describe, it, expect } from 'vitest';
import { validateSalesImport } from './salesImport';
const products = [{ id: 'p1', title: 'Snack x30', price: 69900 }];
const row = { Referencia: 'V-1', Fecha: '2026-11-30', Nombre: 'Prueba', Telefono: '3001234567', Producto: 'p1', Cantidad: 1, 'Precio unitario COP': 69900, Estado: 'completado' };
describe('importación de ventas', () => {
  it('agrupa varios productos en una venta por referencia', () => {
    const result = validateSalesImport([row, { ...row, Cantidad: 2 }], products, '2026-12-01');
    expect(result.errors).toEqual([]);
    expect(result.sales).toHaveLength(1);
    expect(result.sales[0].items).toHaveLength(2);
    expect(result.sales[0].phone).toBe('573001234567');
    expect(result.sales[0].items.reduce((sum, item) => sum + item.quantity * item.price, 0)).toBe(209700);
  });
  it('rechaza líneas de la misma referencia con distinto cliente', () => {
    expect(validateSalesImport([row, { ...row, Nombre: 'Otro' }], products, '2026-12-01').errors).toHaveLength(1);
  });
  it('rechaza producto desconocido, cantidad fraccionaria y precio vacío', () => {
    expect(validateSalesImport([{ ...row, Producto: 'otro', Cantidad: 1.5, 'Precio unitario COP': '' }], products, '2026-12-01').errors[0]).toContain('producto desconocido');
    expect(validateSalesImport([{ ...row, Cantidad: -1 }], products, '2026-12-01').errors).toHaveLength(1);
  });
  it('rechaza fechas futuras e inexistentes', () => {
    expect(validateSalesImport([{ ...row, Fecha: '2026-12-02' }], products, '2026-12-01').errors).toHaveLength(1);
    expect(validateSalesImport([{ ...row, Fecha: '2026-02-30' }], products, '2026-12-01').errors).toHaveLength(1);
  });
});
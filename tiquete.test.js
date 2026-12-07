import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerTiquete, precioDe, tamanoDe, adivinarProducto, normalizar } from './tiquete.js';

const TIQUETE = `SUPER EJEMPLO S.A.
CED JUR 3-101-000000
FACTURA 00100001
ARROZ TIO 1.8KG          1 850,00 G
FRIJ NEG 900G            1.150,00
LECHE SEMID 1L             995.00 E
CAFE MOLIDO 500 GR       2,400.00
HUEVOS 15 UN              2600
SUBTOTAL                 9 995,00
IVA 1%                      99,95
TOTAL                   10 094,95
EFECTIVO                20 000,00`;

test('lee artículos y salta totales/impuestos', () => {
  const r = leerTiquete(TIQUETE);
  assert.deepEqual(r.map(x => x.precio), [1850, 1150, 995, 2400, 2600]);
  assert.equal(r[0].texto, 'ARROZ TIO 1.8KG');
});

test('formatos de precio', () => {
  assert.equal(precioDe('1 850,00'), 1850);
  assert.equal(precioDe('1.850,50'), 1850.5);
  assert.equal(precioDe('1,850.00'), 1850);
  assert.equal(precioDe('1850'), 1850);
});

test('tamaños se pasan a kg / L / u', () => {
  assert.deepEqual(tamanoDe('ARROZ 1.8KG'), { tamano: 1.8, unidad: 'kg' });
  assert.deepEqual(tamanoDe('FRIJ 900G'), { tamano: 0.9, unidad: 'kg' });
  assert.deepEqual(tamanoDe('LECHE 946 ML'), { tamano: 0.946, unidad: 'L' });
  assert.deepEqual(tamanoDe('HUEVOS 15 UN'), { tamano: 15, unidad: 'u' });
  assert.equal(tamanoDe('PAN DULCE'), null);
});

test('adivina producto por abreviatura y por alias aprendido', () => {
  const ps = [{ id: 'a', nombre: 'leche' }, { id: 'b', nombre: 'leche en polvo' }, { id: 'c', nombre: 'frijoles negros' }, { id: 'd', nombre: 'café molido' }];
  assert.equal(adivinarProducto('LECHE SEMID 1L', ps), 'a');
  assert.equal(adivinarProducto('FRIJ NEG 900G', ps), 'c');
  assert.equal(adivinarProducto('CAFE MOLIDO 500 GR', ps), 'd');
  assert.equal(adivinarProducto('XYZ 123', ps), null);
  assert.equal(adivinarProducto('XYZ 123', ps, { [normalizar('XYZ 123')]: 'b' }), 'b');
});

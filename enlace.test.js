import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listaAEnlace, enlaceALista } from './enlace.js';

test('ida y vuelta con tildes y decimales', () => {
  const items = [{ nombre: 'Plátano maduro', unidad: 'kg', cantidad: 1.5, prioridad: 1 }, { nombre: 'Leche', unidad: 'L', cantidad: 4, prioridad: 2 }];
  assert.deepEqual(enlaceALista(listaAEnlace(items)), items);
});

test('descarta basura y enlaces ajenos', () => {
  assert.equal(enlaceALista(''), null);
  assert.equal(enlaceALista('#otra=1'), null);
  assert.equal(enlaceALista('#lista=%%%'), null);
  assert.equal(enlaceALista('#lista=' + encodeURIComponent('{"a":1}')), null);
  const mezcla = [['Arroz', 'kg', 2, 1], ['<img>', 'zz', 1, 1], ['Sal', 'kg', -1, 1], ['Pan', 'u', 1e9, 2]];
  assert.deepEqual(enlaceALista('#lista=' + encodeURIComponent(JSON.stringify(mezcla))), [{ nombre: 'Arroz', unidad: 'kg', cantidad: 2, prioridad: 1 }]);
});

test('formato corto: la mitad de largo y se rechaza basura', () => {
  const items = [{ nombre: 'frijoles negros', unidad: 'kg', cantidad: 1, prioridad: 1 }, { nombre: 'arroz', unidad: 'kg', cantidad: 2.5, prioridad: 1 }];
  const h = listaAEnlace(items);
  assert.equal(h, '#l=frijoles_negros~1~k1!arroz~2.5~k1');
  assert.deepEqual(enlaceALista(h), items);
  assert.equal(enlaceALista('#l=arroz~2~x1!sal~-1~k1!pan~1~u9!~~'), null);
  assert.equal(enlaceALista('#l=%E0%A4%A'), null); // % roto no rompe la app
});

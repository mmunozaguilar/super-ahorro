import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sugerir, redondear } from './sugerencias.js';

const productos = [
  { id: 'arroz', unidad: 'kg', prioridad: 1 },
  { id: 'huevos', unidad: 'u', prioridad: 1 },
  { id: 'gaseosa', unidad: 'L', prioridad: 3 },
  { id: 'cafe', unidad: 'kg', prioridad: 1 },
];
const compra = (...items) => ({ fecha: '2026-12-01', items: items.map(([productoId, cantidad, prioridad = 2]) => ({ productoId, cantidad, prioridad })) });

test('sin historial sugiere lo básico, nunca vacío', () => {
  const s = sugerir({ productos });
  assert.deepEqual(s.map(x => x.productoId), ['arroz', 'huevos', 'cafe']);
});

test('con historial: lo más comprado primero y cantidad promedio de las últimas 3', () => {
  const historial = [
    compra(['arroz', 10], ['gaseosa', 2, 3]),
    compra(['arroz', 2], ['huevos', 30, 1]),
    compra(['arroz', 3], ['huevos', 15, 1]),
    compra(['arroz', 4]),
  ];
  const s = sugerir({ historial, productos });
  assert.deepEqual(s.map(x => x.productoId), ['arroz', 'huevos', 'gaseosa']);
  assert.equal(s[0].cantidad, 3); // (2+3+4)/3
  assert.equal(s[1].cantidad, 23); // (30+15)/2 = 22.5 → 23
});

test('no repite lo que ya está en la lista ni productos borrados', () => {
  const historial = [compra(['arroz', 1], ['borrado', 1])];
  assert.deepEqual(sugerir({ historial, productos, lista: [{ productoId: 'arroz' }] }), []);
});

test('redondeo amable', () => {
  assert.equal(redondear(1.3, 'kg'), 1.5);
  assert.equal(redondear(0.1, 'L'), 0.5);
  assert.equal(redondear(0.2, 'u'), 1);
});

test('buscador: plural, tildes y sinónimos', async () => {
  const { buscarProductos } = await import('./sugerencias.js');
  const ps = [
    { id: 1, nombre: 'queso fresco', prioridad: 2 },
    { id: 2, nombre: 'frescos de paquete', alias: 'fresco en polvo, tang, zuko', prioridad: 2 },
    { id: 3, nombre: 'plátano', prioridad: 1 },
    { id: 4, nombre: 'frijoles negros', prioridad: 1 },
  ];
  const ids = q => buscarProductos(q, ps).map(p => p.id);
  assert.deepEqual(ids('frescos de paquete'), [2]);
  assert.deepEqual(ids('zuko'), [2]);
  assert.deepEqual(ids('fresco').sort(), [1, 2]);
  assert.deepEqual(ids('platano'), [3]);
  assert.deepEqual(ids('frijol negro'), [4]);
  assert.deepEqual(ids('de'), []);
});

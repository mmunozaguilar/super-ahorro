import { test } from 'node:test';
import assert from 'node:assert/strict';
import { optimizar, preciosVigentes } from './optimizador.js';

const T = (id, costoViaje = 0) => ({ id, nombre: id, costoViaje });
const P = (productoId, tiendaId, precio, tamano = 1, fecha = '2026-12-01') => ({ productoId, tiendaId, precio, tamano, fecha });
const L = (productoId, cantidad = 1, prioridad = 2) => ({ productoId, cantidad, prioridad });

test('una tienda más barata gana', () => {
  const r = optimizar({ tiendas: [T('pali'), T('coope')], precios: [P('arroz', 'pali', 1000), P('arroz', 'coope', 1200)], lista: [L('arroz', 2)] });
  assert.deepEqual(r.tiendas, ['pali']);
  assert.equal(r.total, 2000);
});

test('compara por precio unitario', () => {
  // 1 kg a ₡1000 vs 2 kg a ₡1800 → coope más barato por kg
  const r = optimizar({ tiendas: [T('pali'), T('coope')], precios: [P('arroz', 'pali', 1000, 1), P('arroz', 'coope', 1800, 2)], lista: [L('arroz', 2)] });
  assert.deepEqual(r.tiendas, ['coope']);
  assert.equal(r.total, 1800);
});

test('dividir en dos tiendas solo si el ahorro supera el viaje', () => {
  const precios = [P('a', 'x', 1000), P('a', 'y', 1500), P('b', 'x', 1500), P('b', 'y', 1000)];
  const barato = optimizar({ tiendas: [T('x', 100), T('y', 100)], precios, lista: [L('a'), L('b')] });
  assert.deepEqual(barato.tiendas, ['x', 'y']);
  assert.equal(barato.total + barato.viaje, 2200);
  const caro = optimizar({ tiendas: [T('x', 1000), T('y', 1000)], precios, lista: [L('a'), L('b')] });
  assert.equal(caro.tiendas.length, 1);
  assert.equal(caro.total + caro.viaje, 3500);
});

test('artículo sin precio en ninguna tienda va a sinPrecio', () => {
  const r = optimizar({ tiendas: [T('x')], precios: [P('a', 'x', 500)], lista: [L('a'), L('zzz')] });
  assert.deepEqual(r.sinPrecio.map(i => i.productoId), ['zzz']);
  assert.equal(r.total, 500);
});

test('prefiere no perder un básico aunque cueste otra tienda', () => {
  const precios = [P('a', 'x', 100), P('b', 'y', 100)];
  const r = optimizar({ tiendas: [T('x', 500), T('y', 500)], precios, lista: [L('a', 1, 1), L('b', 1, 1)] });
  assert.deepEqual(r.tiendas, ['x', 'y']);
  assert.equal(r.faltantes.length, 0);
});

test('presupuesto quita primero prioridad 3', () => {
  const precios = [P('a', 'x', 1000), P('b', 'x', 1000), P('c', 'x', 1000)];
  const r = optimizar({ tiendas: [T('x')], precios, lista: [L('a', 1, 1), L('b', 1, 3), L('c', 1, 2)], presupuesto: 2000 });
  assert.deepEqual(r.quitados.map(i => i.productoId), ['b']);
  assert.equal(r.total, 2000);
});

test('presupuesto 0 quita todo; null no limita', () => {
  const args = { tiendas: [T('x')], precios: [P('a', 'x', 1000)], lista: [L('a')] };
  assert.equal(optimizar({ ...args, presupuesto: 0 }).asignacion.length, 0);
  assert.equal(optimizar({ ...args, presupuesto: null }).asignacion.length, 1);
});

test('precio vigente = fecha más reciente', () => {
  const m = preciosVigentes([P('a', 'x', 900, 1, '2026-12-05'), P('a', 'x', 500, 1, '2026-11-01')]);
  assert.equal(m.get('a|x').precio, 900);
});

test('sin tiendas no lanza error', () => {
  const r = optimizar({ lista: [L('a')] });
  assert.deepEqual(r.tiendas, []);
  assert.equal(r.sinPrecio.length, 1);
});

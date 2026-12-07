import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elegir } from './precios-online.mjs';

const R = (nombre, precio, disponible = 10) => ({ nombre, precio, disponible, url: 'u' });

test('elige el más barato por kg y descarta procesados', () => {
  const m = elegir({ nombre: 'frijoles negros', unidad: 'kg' }, [
    R('Frijoles Negros Indiana - 3000 g', 3310),
    R('Frijoles negros volteados La Chula - 400 g', 300),
    R('Frijoles Negros Con Salsa Lizano  - 227 g', 250),
    R('Frijoles Ducal negros enteros - 1820 g', 1600),
  ]);
  assert.equal(m.nombre, 'Frijoles Ducal negros enteros - 1820 g');
  assert.equal(m.tamano, 1.82);
});

test('el tipo de producto debe ir primero y coincidir la unidad', () => {
  assert.equal(elegir({ nombre: 'arroz', unidad: 'kg' }, [R('Harina de arroz 500 g', 900), R('Bebida de arroz 1 L', 800)]), null);
  assert.equal(elegir({ nombre: 'arroz', unidad: 'kg' }, [R('Arroz Tío Pelón 99% - 1800 g', 1850)]).precio, 1850);
});

test('descarta otra cosa con el mismo nombre y tamaños absurdos', () => {
  assert.equal(elegir({ nombre: 'mantequilla', unidad: 'kg' }, [R('Mantequilla de Maní Jif - 454 g', 3590)]), null);
  assert.equal(elegir({ nombre: 'leche', unidad: 'L' }, [R('Leche Dos Pinos proteína - 2838 L', 4500)]), null);
});

test('frutas y verduras: por kg, por unidad y solo de su sección', () => {
  const FV = '/Frutas y Verduras/Verduras/';
  const V = (nombre, precio, porKg, categorias = FV) => ({ ...R(nombre, precio), porKg, categorias });
  const tomate = elegir({ nombre: 'tomate', unidad: 'kg', categoria: 'Frutas y verduras' }, [
    V('Tomate Pera Kilo -6 A 8 Unidades Por Kg', 2113, true),
    V('Tomate Hortifruti empacado -1 kg', 2950, false),
    V('Tomate frito en lata - 400 g', 300, false, '/Abarrotes/'),
  ]);
  assert.deepEqual([tomate.precio, tomate.tamano], [2113, 1]);
  const lechuga = elegir({ nombre: 'lechuga', unidad: 'u', categoria: 'Frutas y verduras' }, [V('Lechuga Americana unidad', 190, false), V('3 Pack Lechuga Crespy', 150, false)]);
  assert.equal(lechuga.precio, 190);
  assert.equal(elegir({ nombre: 'papa', unidad: 'kg', categoria: 'Frutas y verduras' }, [V('Papa tostada Kitty - 180 g', 1610, false, '/Abarrotes/Snacks/')]), null);
});

test('huevos por kilo, sin codorniz', () => {
  const m = elegir({ nombre: 'huevos', unidad: 'kg' }, [
    { ...R('Huevos Magna de codorniz - 200 g', 2900) },
    { ...R('Huevo Gallina Precio Indicado Por Kilo Don Cristobal Blanco Cartón de 15', 1390), porKg: true },
  ]);
  assert.deepEqual([m.precio, m.tamano], [1390, 1]);
});

test('ignora agotados y sin precio', () => {
  assert.equal(elegir({ nombre: 'leche', unidad: 'L' }, [R('Leche Dos Pinos 1 L', 990, 0), R('Leche Pinito 946 ml', 0)]), null);
});

test('unidades y rollos cuentan como u', () => {
  assert.equal(elegir({ nombre: 'huevos', unidad: 'u' }, [R('Huevos Kikiriki - 30 Unidades', 4200)]).tamano, 30);
  assert.equal(elegir({ nombre: 'papel higiénico', unidad: 'u' }, [R('Papel Higiénico Nevax 12 rollos', 5000)]).tamano, 12);
});

test('frescos de paquete: coincide con otro nombre y cuenta por sobre', () => {
  const cat = { nombre: 'frescos de paquete', coincide: 'bebida zuko', unidad: 'u', cadaUno: true };
  const m = elegir(cat, [R('Bebida Zuko Durazno - 13 g', 180), R('BebidaZuko En Polvo Maracuyá - 315 g', 1450), R('Queso fresco 500 g', 1500)]);
  assert.deepEqual([m.precio, m.tamano], [180, 1]);
});

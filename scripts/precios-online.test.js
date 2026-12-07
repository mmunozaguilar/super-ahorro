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

test('ignora agotados y sin precio', () => {
  assert.equal(elegir({ nombre: 'leche', unidad: 'L' }, [R('Leche Dos Pinos 1 L', 990, 0), R('Leche Pinito 946 ml', 0)]), null);
});

test('unidades y rollos cuentan como u', () => {
  assert.equal(elegir({ nombre: 'huevos', unidad: 'u' }, [R('Huevos Kikiriki - 30 Unidades', 4200)]).tamano, 30);
  assert.equal(elegir({ nombre: 'papel higiénico', unidad: 'u' }, [R('Papel Higiénico Nevax 12 rollos', 5000)]).tamano, 12);
});

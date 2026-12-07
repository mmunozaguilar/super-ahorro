// Sugerencias para que la lista nunca empiece en blanco. Puro y testeable.
// historial: [{fecha, items:[{productoId, cantidad, prioridad}]}], la compra más reciente al final.

import { normalizar } from './tiquete.js';
const promedio = xs => xs.reduce((a, b) => a + b, 0) / xs.length;
// Cantidades fáciles de leer: unidades enteras; kg y L de medio en medio.
export const redondear = (x, unidad) => unidad === 'u' ? Math.max(1, Math.round(x)) : Math.max(0.5, Math.round(x * 2) / 2);

export function sugerir({ historial = [], productos = [], lista = [], max = 12 }) {
  const enLista = new Set(lista.map(i => i.productoId));
  const prod = new Map(productos.map(p => [p.id, p]));
  // Sin historial: lo básico del catálogo.
  if (!historial.length) {
    return productos.filter(p => p.prioridad === 1 && !enLista.has(p.id)).slice(0, max)
      .map(p => ({ productoId: p.id, cantidad: p.cantidad ?? 1, prioridad: 1, veces: 0 }));
  }
  // Con historial: lo que más compra, en la cantidad que suele llevar (promedio de sus últimas 3 compras).
  const stats = new Map();
  for (const compra of historial) {
    for (const i of compra.items) {
      const s = stats.get(i.productoId) ?? { veces: 0, cants: [], prioridad: 2 };
      s.veces++;
      s.cants.push(i.cantidad);
      s.prioridad = i.prioridad ?? s.prioridad; // la última vez manda
      stats.set(i.productoId, s);
    }
  }
  return [...stats]
    .filter(([id]) => prod.has(id) && !enLista.has(id))
    .sort((a, b) => b[1].veces - a[1].veces || a[1].prioridad - b[1].prioridad)
    .slice(0, max)
    .map(([id, s]) => ({ productoId: id, cantidad: redondear(promedio(s.cants.slice(-3)), prod.get(id).unidad), prioridad: s.prioridad, veces: s.veces }));
}

// Buscador que entiende como habla la gente: sin tildes, plural o singular, sinónimos (alias) y pedazos de palabra.
const raiz = w => w.replace(/S$/, '').replace(/E$/, ''); // FRIJOLES→FRIJOL, PAQUETE(S)→PAQUET
export function buscarProductos(q, productos, max = 8) {
  const qs = normalizar(q).split(' ').filter(w => w.length >= 2 && !['DE', 'EN', 'LA', 'EL', 'DEL', 'LOS', 'LAS', 'PARA'].includes(w)).map(raiz);
  if (!qs.length) return [];
  return productos.map(p => {
    const nom = normalizar(p.nombre).split(' ').map(raiz), ali = normalizar(p.alias ?? '').split(' ').map(raiz);
    const pega = ws => qs.every(q => ws.some(w => w.startsWith(q)));
    return { p, puntos: pega(nom) ? 2 : pega([...nom, ...ali]) ? 1 : 0 };
  }).filter(x => x.puntos).sort((a, b) => b.puntos - a.puntos || a.p.prioridad - b.p.prioridad).slice(0, max).map(x => x.p);
}

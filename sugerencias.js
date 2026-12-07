// Sugerencias para que la lista nunca empiece en blanco. Puro y testeable.
// historial: [{fecha, items:[{productoId, cantidad, prioridad}]}], la compra más reciente al final.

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

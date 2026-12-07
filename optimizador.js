// Optimizador puro: elige 1–2 tiendas para la lista minimizando compras + viaje.

// Precio vigente por (producto, tienda): el de mayor fecha; si empatan, el último del arreglo.
export function preciosVigentes(precios) {
  const m = new Map();
  for (const p of precios) {
    const k = p.productoId + '|' + p.tiendaId;
    const a = m.get(k);
    if (!a || p.fecha >= a.fecha) m.set(k, p);
  }
  return m;
}

// shortcut: costo proporcional al precio unitario, ignora redondeo a paquetes enteros; cambiar si molesta en la práctica.
export const costoDe = (cantidad, p) => (cantidad * p.precio) / p.tamano;

const sumar = (xs, f) => xs.reduce((s, x) => s + f(x), 0);

export function optimizar({ tiendas = [], precios = [], lista = [], presupuesto = null }) {
  const vig = preciosVigentes(precios);
  const pr = (prod, t) => vig.get(prod + '|' + t);
  const items = lista.map(i => ({ ...i, prioridad: i.prioridad ?? 2 }));
  const sinPrecio = items.filter(i => !tiendas.some(t => pr(i.productoId, t.id)));
  const conPrecio = items.filter(i => !sinPrecio.includes(i));
  const viajeDe = asig => sumar(tiendas.filter(t => asig.some(a => a.tiendaId === t.id)), t => t.costoViaje || 0);

  const ids = tiendas.map(t => t.id);
  const combos = ids.flatMap((a, i) => [[a], ...ids.slice(i + 1).map(b => [a, b])]);

  let mejor = null;
  for (const combo of combos) {
    const asignacion = [], faltantes = [], quitados = [];
    for (const i of conPrecio) {
      let best = null;
      for (const t of combo) {
        const p = pr(i.productoId, t);
        if (!p) continue;
        const costo = costoDe(i.cantidad, p);
        if (!best || costo < best.costo) best = { productoId: i.productoId, tiendaId: t, costo, prioridad: i.prioridad, cantidad: i.cantidad };
      }
      best ? asignacion.push(best) : faltantes.push(i);
    }
    if (presupuesto != null) {
      // shortcut: quita voraz (menos importante y más caro primero), no óptimo; basta para listas de súper.
      const orden = [...asignacion].sort((a, b) => b.prioridad - a.prioridad || b.costo - a.costo);
      while (asignacion.length && sumar(asignacion, a => a.costo) + viajeDe(asignacion) > presupuesto) {
        const q = orden.shift();
        asignacion.splice(asignacion.indexOf(q), 1);
        quitados.push(q);
      }
    }
    const total = sumar(asignacion, a => a.costo);
    const viaje = viajeDe(asignacion);
    const usadas = combo.filter(t => asignacion.some(a => a.tiendaId === t));
    // Perdidos por prioridad: perder un básico pesa más que cualquier cantidad de prescindibles.
    const perdidos = [1, 2, 3].map(p => [...faltantes, ...quitados].filter(x => x.prioridad === p).length);
    const r = { tiendas: usadas, asignacion, total, viaje, quitados, faltantes, perdidos };
    if (!mejor || esMejor(r, mejor)) mejor = r;
  }
  const vacio = { tiendas: [], asignacion: [], total: 0, viaje: 0, quitados: [], faltantes: [], perdidos: [0, 0, 0] };
  return { ...(mejor || vacio), sinPrecio };
}

function esMejor(a, b) {
  for (let k = 0; k < 3; k++) if (a.perdidos[k] !== b.perdidos[k]) return a.perdidos[k] < b.perdidos[k];
  const da = a.total + a.viaje, db = b.total + b.viaje;
  if (Math.abs(da - db) > 1e-9) return da < db;
  return a.tiendas.length < b.tiendas.length;
}

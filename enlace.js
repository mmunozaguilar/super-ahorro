// La lista viaja dentro del enlace (después del #, que el navegador no manda al servidor).
// Va por nombre porque los id de productos son distintos en cada teléfono.
const UNIDADES = ['kg', 'L', 'u'];

export function listaAEnlace(items) {
  return '#lista=' + encodeURIComponent(JSON.stringify(items.map(i => [i.nombre, i.unidad, i.cantidad, i.prioridad])));
}

// Lo que llega en un enlace es de afuera: se valida todo. Devuelve null si no sirve.
export function enlaceALista(hash) {
  if (!hash?.startsWith('#lista=')) return null;
  let crudo;
  try { crudo = JSON.parse(decodeURIComponent(hash.slice(7))); } catch { return null; }
  if (!Array.isArray(crudo) || crudo.length > 300) return null;
  const items = crudo.flatMap(x => {
    if (!Array.isArray(x)) return [];
    const [nombre, unidad, cantidad, prioridad] = x;
    const ok = typeof nombre === 'string' && nombre.trim() && nombre.length <= 80 && UNIDADES.includes(unidad)
      && Number.isFinite(cantidad) && cantidad > 0 && cantidad <= 1000 && [1, 2, 3].includes(prioridad);
    return ok ? [{ nombre: nombre.trim(), unidad, cantidad, prioridad }] : [];
  });
  return items.length ? items : null;
}

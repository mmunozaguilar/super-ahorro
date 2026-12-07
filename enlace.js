// La lista viaja dentro del enlace (después del #, que el navegador no manda al servidor).
// Va por nombre porque los id de productos son distintos en cada teléfono.
// Formato corto: #l=arroz~2~k1!frijoles_negros~1~k1  (nombre~cantidad~unidad+prioridad, separados por !)
const UNIDADES = ['kg', 'L', 'u'];
const LETRA = { kg: 'k', L: 'L', u: 'u' }, DE_LETRA = { k: 'kg', L: 'L', u: 'u' };

export function listaAEnlace(items) {
  return '#l=' + items.map(i => [
    encodeURIComponent(i.nombre.replace(/[_~!]/g, ' ').trim().replace(/ +/g, '_')),
    String(i.cantidad), LETRA[i.unidad] + i.prioridad,
  ].join('~')).join('!');
}

// Lo que llega en un enlace es de afuera: se valida todo. Devuelve null si no sirve.
export function enlaceALista(hash) {
  let crudo;
  try {
    if (hash?.startsWith('#l=')) crudo = hash.slice(3).split('!').map(x => {
      const [n, c, up] = x.split('~');
      return [decodeURIComponent(n ?? '').replace(/_/g, ' '), DE_LETRA[up?.[0]], Number(c), Number(up?.slice(1))];
    });
    else if (hash?.startsWith('#lista=')) crudo = JSON.parse(decodeURIComponent(hash.slice(7))); // enlaces viejos ya enviados
    else return null;
  } catch { return null; }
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

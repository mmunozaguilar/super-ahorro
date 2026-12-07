// Convierte el texto OCR de un tiquete en líneas {texto, precio, tamano?, unidad?}. Puro y testeable.

const sinTildes = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '');
export const normalizar = s => sinTildes(s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

const IGNORAR = /\b(SUB ?TOTAL|TOTAL|IVA|I\.V\.A|IMPUESTO|CAMBIO|EFECTIVO|TARJETA|VUELTO|DESCUENTO|AHORRO|PAGO|SALDO|CEDULA|FACTURA|CLAVE|CONSECUTIVO|TEL|ARTICULOS|SINPE)\b/;

// "1 850,00" / "1.850,00" / "1,850.00" / "1850" → 1850
export function precioDe(txt) {
  const s = txt.replace(/\s/g, '');
  const m = s.match(/^(.*?)[.,](\d{2})$/);
  return Number((m ? m[1] : s).replace(/[.,]/g, '')) + (m ? Number(m[2]) / 100 : 0);
}

export function tamanoDe(linea) {
  const m = sinTildes(linea).toUpperCase().match(/(\d+(?:[.,]\d+)?)\s*(KGS?|K|GRS?|G|ML|LTS?|L|UNIDADES|UNIDAD|UNDS?|UN|U|ROLLOS)\b/);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.')), u = m[2];
  if (u[0] === 'K') return { tamano: n, unidad: 'kg' };
  if (u[0] === 'G') return { tamano: n / 1000, unidad: 'kg' };
  if (u === 'ML') return { tamano: n / 1000, unidad: 'L' };
  if (u[0] === 'L') return { tamano: n, unidad: 'L' };
  return { tamano: n, unidad: 'u' }; // unidades, rollos
}

// shortcut: toma el último número de la línea como precio; en líneas "2 X ..." puede ser el total, el usuario lo corrige al revisar.
export function leerTiquete(texto) {
  const out = [];
  for (const raw of String(texto).split('\n')) {
    const l = sinTildes(raw).toUpperCase().replace(/[₡¢]/g, ' ').trim();
    if (IGNORAR.test(l)) continue;
    const m = l.match(/^(.*?[A-Z].*?)\s+(\d{1,3}(?:[ .,]\d{3})+(?:[.,]\d{2})?|\d+(?:[.,]\d{2})?)\s*[A-Z*]{0,2}$/);
    if (!m) continue;
    const precio = precioDe(m[2]);
    if (!(precio >= 50)) continue; // menos de ₡50 casi siempre es ruido del OCR
    const nombre = m[1].replace(/\s+/g, ' ').trim();
    out.push({ texto: nombre, precio, ...(tamanoDe(nombre) || {}) });
  }
  return out;
}

// Adivina el producto: primero por lo aprendido (alias), luego por prefijos de palabras (los tiquetes abrevian: "FRIJ NEG").
export function adivinarProducto(texto, productos, alias = {}) {
  const n = normalizar(texto);
  if (alias[n]) return alias[n];
  const pals = n.split(' ').filter(x => x.length >= 3);
  const pega = (a, b) => { const k = Math.min(4, a.length, b.length); return k >= 3 && a.slice(0, k) === b.slice(0, k); };
  let mejor = null, puntos = 0;
  for (const p of productos) {
    const ws = normalizar(p.nombre).split(' ').filter(w => w.length >= 3);
    const hits = ws.filter(w => pals.some(x => pega(w, x))).length;
    if (hits && hits / ws.length > puntos) { mejor = p.id; puntos = hits / ws.length; }
  }
  return mejor;
}

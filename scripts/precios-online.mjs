// Baja precios de la canasta (catalogo.json) de las cadenas de Walmart CR (plataforma VTEX, API pública de catálogo).
// Uso: node scripts/precios-online.mjs  → escribe precios-online.json. Lo corre a diario .github/workflows/precios.yml.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tamanoDe, normalizar } from '../tiquete.js';

export const CADENAS = [
  { tienda: 'Walmart', host: 'https://www.walmart.co.cr' },
  { tienda: 'Masxmenos', host: 'https://www.masxmenos.cr' },
  { tienda: 'Maxi Palí', host: 'https://www.maxipali.co.cr' },
];

// Palabras de productos procesados o de otra cosa; se descartan salvo que el nombre del catálogo las tenga.
const EXCLUIR = ['CON', 'VOLTEADOS', 'VOLTEADO', 'SABOR', 'POLVO', 'CONDENSADA', 'EVAPORADA', 'FRITO', 'FRITAS', 'PERRO', 'PERROS', 'GATO', 'GATOS', 'BEBE', 'HARINA', 'GALLETA', 'GALLETAS', 'CEREAL',
  'MANI', 'AHUMADA', 'AHUMADO', 'CONGELADO', 'CONGELADA', 'ENLATADO', 'LATA', 'ENCURTIDOS', 'PICADA', 'RALLADA', 'LIMPIEZA', 'ALMENDRA', 'HUMEDO', 'HUMEDAS', 'PACK', 'TABLETA', 'TABLETAS', 'CAPSULAS', 'CODORNIZ'];
const TOPE = { kg: 25, L: 25, u: 500 }; // tamaños mayores son errores del sitio ("2838 L")
const pega = (a, b) => { const k = Math.min(4, a.length, b.length); return k >= 3 && a.slice(0, k) === b.slice(0, k); };

// Entre los resultados de búsqueda, elige la opción más barata por kg/L/u que de verdad sea ese producto.
export function elegir(cat, resultados) {
  const ws = normalizar(cat.coincide ?? cat.nombre).split(' ').filter(w => w.length >= 3);
  let mejor = null;
  for (const r of resultados) {
    if (!(r.precio > 0) || !(r.disponible > 0)) continue;
    const pals = normalizar(r.nombre).split(' ');
    if (!ws.length || !pega(ws[0], pals[0])) continue; // el tipo de producto va primero: "Frijoles Negros Ducal"
    if (!ws.every(w => pals.some(x => pega(w, x)))) continue;
    if (pals.some(x => EXCLUIR.includes(x) && !ws.includes(x))) continue;
    // Frescos: solo de la sección de frutas y verduras (evita "papas tostadas", "jugo de tomate").
    if (cat.categoria === 'Frutas y verduras' && !/frutas y verduras/i.test(r.categorias ?? '')) continue;
    // Lo que se vende por peso (measurementUnit kg) trae el precio por kg; si no, el tamaño sale del nombre o "unidad" = 1.
    // cadaUno: se cuenta por paquete/lata/sobre aunque el nombre traiga gramos.
    const t = cat.cadaUno ? { tamano: 1, unidad: 'u' } : r.porKg ? { tamano: 1, unidad: 'kg' } : tamanoDe(r.nombre) ?? (pals.includes('UNIDAD') ? { tamano: 1, unidad: 'u' } : null);
    if (!t || t.unidad !== cat.unidad || !(t.tamano > 0) || t.tamano > TOPE[t.unidad]) continue;
    const c = { nombre: r.nombre, precio: r.precio, tamano: t.tamano, url: r.url };
    if (!mejor || c.precio / c.tamano < mejor.precio / mejor.tamano) mejor = c;
  }
  return mejor;
}

async function buscar(host, texto) {
  const url = `${host}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(texto)}&_from=0&_to=49`;
  const r = await fetch(url, { headers: { 'User-Agent': 'SuperAhorro/1.0 (app personal; github.com/mmunozaguilar/super-ahorro)' } });
  if (!r.ok && r.status !== 206) throw new Error(`${r.status} ${url}`);
  return (await r.json()).map(p => {
    const o = p.items?.[0]?.sellers?.[0]?.commertialOffer ?? {};
    return { nombre: p.productName, precio: o.Price, disponible: o.AvailableQuantity, url: p.link,
      porKg: p.items?.[0]?.measurementUnit === 'kg', categorias: (p.categories ?? []).join(' ') };
  });
}

async function main() {
  const catalogo = JSON.parse(await readFile(new URL('../catalogo.json', import.meta.url)));
  const precios = [];
  let fallos = 0;
  for (const cadena of CADENAS) {
    for (const cat of catalogo) {
      try {
        const m = elegir(cat, await buscar(cadena.host, cat.buscar ?? cat.nombre));
        if (m) precios.push({ producto: cat.nombre, tienda: cadena.tienda, ...m });
      } catch (e) { fallos++; console.error(e.message); }
      await new Promise(r => setTimeout(r, 400)); // ir despacio con su servidor
    }
    console.log(cadena.tienda, precios.filter(p => p.tienda === cadena.tienda).length, 'precios');
  }
  // No pisar el archivo bueno si todo falló (sitio caído o API cambiada).
  if (precios.length < 20) throw new Error(`Solo ${precios.length} precios (${fallos} fallos); no se actualiza.`);
  const out = { actualizado: new Date().toISOString().slice(0, 10), precios };
  await writeFile(new URL('../precios-online.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.message); process.exit(1); });

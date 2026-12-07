import { optimizar, preciosVigentes } from './optimizador.js';

const KEY = 'compras.v1';
const TIENDAS = ['Pali', 'CoopePalmares', 'Compre Bien', 'Los Chinos de Carranza', 'Masxmenos'];
const $ = sel => document.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const col = n => '₡' + Math.round(n).toLocaleString('es-CR');
const uid = () => Math.random().toString(36).slice(2, 9);
const num = v => Number(String(v).trim().replace(',', '.'));
const hoy = () => new Date().toISOString().slice(0, 10);

let s;
function cargar() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
function guardar() {
  localStorage.setItem(KEY, JSON.stringify(s));
  render();
}
async function iniciar() {
  s = cargar();
  if (!s) {
    const cat = await fetch('catalogo.json').then(r => r.json());
    s = {
      v: 1,
      tiendas: TIENDAS.map(nombre => ({ id: uid(), nombre, costoViaje: 0 })),
      productos: cat.map(p => ({ id: uid(), ...p })),
      precios: [], lista: [],
      ajustes: { presupuesto: null, periodo: 'quincena' },
    };
    localStorage.setItem(KEY, JSON.stringify(s));
  }
  navigator.storage?.persist?.();
  render();
}

const prod = id => s.productos.find(p => p.id === id);
const tienda = id => s.tiendas.find(t => t.id === id);
const porNombre = n => s.productos.find(p => p.nombre.toLowerCase() === n.trim().toLowerCase());

// Busca el producto por nombre o lo crea con la unidad elegida.
function asegurarProducto(nombre, unidad) {
  return porNombre(nombre) || (s.productos.push({ id: uid(), nombre: nombre.trim(), categoria: 'Otros', unidad, prioridad: 2 }), s.productos.at(-1));
}

function render() {
  $('#productos').innerHTML = s.productos.map(p => `<option value="${esc(p.nombre)}">`).join('');
  $('#tienda-precio').innerHTML = s.tiendas.map(t => `<option value="${t.id}">${esc(t.nombre)}</option>`).join('');
  $('#presupuesto').value = s.ajustes.presupuesto ?? '';
  $('#periodo').value = s.ajustes.periodo;
  renderLista(); renderPrecios(); renderTiendas();
}

function renderLista() {
  $('#items').innerHTML = s.lista.length ? s.lista.map((i, k) => {
    const p = prod(i.productoId);
    return `<li><span class="pri p${i.prioridad}" title="Prioridad">${i.prioridad}</span>
      <span class="nom">${esc(p.nombre)}</span>
      <input type="text" inputmode="decimal" value="${i.cantidad}" data-cant="${k}" aria-label="Cantidad de ${esc(p.nombre)}"> <small>${p.unidad}</small>
      <button class="x" data-quitar="${k}" aria-label="Quitar ${esc(p.nombre)}">×</button></li>`;
  }).join('') : '<li class="vacio">Lista vacía. Agregue lo que necesita.</li>';

  const r = optimizar({ tiendas: s.tiendas, precios: s.precios, lista: s.lista, presupuesto: s.ajustes.presupuesto });
  const pres = s.ajustes.presupuesto;
  const gasto = r.total + r.viaje;
  let h = '';
  if (r.tiendas.length) {
    h += `<div class="total"><span>Total estimado</span><b>${col(gasto)}</b></div>`;
    if (pres != null) h += `<p class="${gasto <= pres ? 'ok' : 'mal'}">Presupuesto ${col(pres)} · ${gasto <= pres ? 'sobra' : 'excede'} ${col(Math.abs(pres - gasto))}</p>`;
    if (r.viaje) h += `<p class="sub">Incluye ${col(r.viaje)} de viaje</p>`;
    for (const t of r.tiendas) {
      const items = r.asignacion.filter(a => a.tiendaId === t);
      h += `<h3>${esc(tienda(t).nombre)} <small>${col(items.reduce((x, a) => x + a.costo, 0))}</small></h3><ul class="compra">` +
        items.map(a => `<li>${esc(prod(a.productoId).nombre)} <small>${a.cantidad} ${prod(a.productoId).unidad}</small><span>${col(a.costo)}</span></li>`).join('') + '</ul>';
    }
    // Ahorro frente a comprar todo en la mejor tienda sola.
    const sola = s.tiendas.map(t => optimizar({ tiendas: [t], precios: s.precios, lista: s.lista }))
      .filter(x => x.faltantes.length === 0 && x.tiendas.length).sort((a, b) => a.total + a.viaje - b.total - b.viaje)[0];
    if (sola && r.tiendas.length > 1 && sola.total + sola.viaje > gasto) h += `<p class="ok">Ahorra ${col(sola.total + sola.viaje - gasto)} frente a ir solo a ${esc(tienda(sola.tiendas[0]).nombre)}</p>`;
  }
  const aviso = (t, xs) => xs.length ? `<p class="mal">${t}: ${xs.map(i => esc(prod(i.productoId).nombre)).join(', ')}</p>` : '';
  h += aviso('No alcanza el presupuesto, se quitó', r.quitados);
  h += aviso('Sin precio en las tiendas elegidas', r.faltantes);
  h += aviso('Sin ningún precio registrado (vaya a Precios)', r.sinPrecio);
  $('#resultado').innerHTML = h || '<p class="sub">Agregue artículos y precios para ver dónde conviene comprar.</p>';
}

function renderPrecios() {
  const vig = [...preciosVigentes(s.precios).values()];
  const grupos = s.productos.map(p => ({ p, xs: vig.filter(x => x.productoId === p.id).sort((a, b) => a.precio / a.tamano - b.precio / b.tamano) })).filter(g => g.xs.length);
  $('#tabla-precios').innerHTML = grupos.length ? grupos.map(({ p, xs }) => `<div class="card"><h3>${esc(p.nombre)}</h3><ul>` +
    xs.map((x, k) => `<li class="${k === 0 && xs.length > 1 ? 'mejor' : ''}">${esc(tienda(x.tiendaId)?.nombre ?? '?')}
      <small>${col(x.precio)} / ${x.tamano} ${p.unidad} · ${x.fecha}</small>
      <b>${col(x.precio / x.tamano)}/${p.unidad}</b>
      <button class="x" data-borrar-precio="${s.precios.indexOf(x)}" aria-label="Borrar precio">×</button></li>`).join('') + '</ul></div>').join('')
    : '<p class="sub">Aún no hay precios. Anote los de su próximo tiquete.</p>';
}

function renderTiendas() {
  $('#tiendas').innerHTML = s.tiendas.map(t => `<li><span class="nom">${esc(t.nombre)}</span>
    <label>Viaje ₡ <input type="number" inputmode="numeric" min="0" value="${t.costoViaje}" data-viaje="${t.id}"></label>
    <button class="x" data-borrar-tienda="${t.id}" aria-label="Borrar ${esc(t.nombre)}">×</button></li>`).join('');
}

// Al escribir un producto conocido, sugiere su unidad y prioridad.
for (const [inp, uni, pri] of [['#prod-lista', '#uni-lista', '#pri-lista'], ['#prod-precio', '#uni-precio', null]]) {
  $(inp).addEventListener('input', e => {
    const p = porNombre(e.target.value);
    if (p) { $(uni).value = p.unidad; if (pri) $(pri).value = p.prioridad; }
  });
}

$('#form-lista').addEventListener('submit', e => {
  e.preventDefault();
  const p = asegurarProducto($('#prod-lista').value, $('#uni-lista').value);
  const cantidad = num($('#cant-lista').value) || 1;
  const prioridad = Number($('#pri-lista').value);
  const ya = s.lista.find(i => i.productoId === p.id);
  ya ? Object.assign(ya, { cantidad, prioridad }) : s.lista.push({ productoId: p.id, cantidad, prioridad });
  e.target.reset();
  guardar();
  $('#prod-lista').focus();
});

$('#form-precio').addEventListener('submit', e => {
  e.preventDefault();
  const precio = Number($('#precio').value), tamano = num($('#tamano').value);
  if (!(precio > 0 && tamano > 0)) return;
  const p = asegurarProducto($('#prod-precio').value, $('#uni-precio').value);
  s.precios.push({ productoId: p.id, tiendaId: $('#tienda-precio').value, precio, tamano, fecha: hoy() });
  const t = $('#tienda-precio').value;
  e.target.reset();
  $('#tienda-precio').value = t; // misma tienda para anotar el tiquete seguido
  guardar();
  $('#prod-precio').focus();
});

$('#form-tienda').addEventListener('submit', e => {
  e.preventDefault();
  s.tiendas.push({ id: uid(), nombre: $('#nueva-tienda').value.trim(), costoViaje: 0 });
  e.target.reset();
  guardar();
});

document.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.cant != null) s.lista[d.cant].cantidad = Math.max(0, num(e.target.value) || 0);
  else if (d.viaje) tienda(d.viaje).costoViaje = Math.max(0, Number(e.target.value) || 0);
  else if (e.target.id === 'presupuesto') s.ajustes.presupuesto = e.target.value === '' ? null : Math.max(0, Number(e.target.value));
  else if (e.target.id === 'periodo') s.ajustes.periodo = e.target.value;
  else return;
  guardar();
});

document.addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.quitar != null) s.lista.splice(d.quitar, 1);
  else if (d.borrarPrecio != null) s.precios.splice(d.borrarPrecio, 1);
  else if (d.borrarTienda) {
    if (!confirm(`¿Borrar ${tienda(d.borrarTienda).nombre} y sus precios?`)) return;
    s.tiendas = s.tiendas.filter(t => t.id !== d.borrarTienda);
    s.precios = s.precios.filter(p => p.tiendaId !== d.borrarTienda);
  } else if (d.tab) {
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b === e.target));
    document.querySelectorAll('main > section').forEach(sec => sec.hidden = sec.id !== d.tab);
    return;
  } else return;
  guardar();
});

$('#exportar').addEventListener('click', () => {
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([JSON.stringify(s, null, 1)], { type: 'application/json' })),
    download: `super-ahorro-${hoy()}.json`,
  });
  a.click();
});

$('#importar').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d?.v !== 1 || !['tiendas', 'productos', 'precios', 'lista'].every(k => Array.isArray(d[k])) || typeof d.ajustes !== 'object') throw new Error('formato');
    if (!confirm('Esto reemplaza todos sus datos actuales. ¿Seguir?')) return;
    s = d;
    guardar();
  } catch { alert('Archivo no válido: no es un respaldo de Súper Ahorro.'); }
  e.target.value = '';
});

const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
if (ios && !navigator.standalone) $('#pista-ios').hidden = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

iniciar();

import { optimizar, preciosVigentes } from './optimizador.js';
import { leerTiquete, adivinarProducto, normalizar } from './tiquete.js';
import { sugerir, buscarProductos } from './sugerencias.js';
import { listaAEnlace, enlaceALista } from './enlace.js';

const KEY = 'compras.v1';
const PASAJE = 500; // pasaje de bus aproximado: evita mandarla a 2 súper por ahorrar unos colones
const DE_SIEMPRE = 'Maxi Palí'; // el de Palmares (Cruz Roja 100 m N): sin pasaje
const pasajeDe = nombre => nombre === DE_SIEMPRE ? 0 : PASAJE;
const TIENDAS = ['Pali', 'CoopePalmares', 'Compre Bien', 'Los Chinos de Carranza', 'Masxmenos'];
const $ = sel => document.querySelector(sel);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const col = n => '₡' + Math.round(n).toLocaleString('es-CR');
const uid = () => Math.random().toString(36).slice(2, 9);
const num = v => Number(String(v).trim().replace(',', '.'));
const hoy = () => new Date().toLocaleDateString('en-CA'); // AAAA-MM-DD en hora de Costa Rica
const fechaBonita = f => new Date(f + 'T12:00').toLocaleDateString('es-CR', { day: 'numeric', month: 'long' });
const entero = v => Number(String(v).replace(/\D/g, '')); // "50.000" → 50000

let s;
function cargar() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
const PASILLOS = ['Frutas y verduras', 'Carnes', 'Lácteos', 'Panadería', 'Granos', 'Despensa', 'Bebidas', 'Limpieza', 'Higiene'];
const pasillo = i => { const k = PASILLOS.indexOf(prod(i.productoId)?.categoria); return k < 0 ? 99 : k; };
function guardar() {
  s.lista.sort((a, b) => pasillo(a) - pasillo(b)); // en el orden en que se recorre el súper
  localStorage.setItem(KEY, JSON.stringify(s));
  render();
}
async function iniciar() {
  s = cargar();
  if (!s) {
    const cat = await fetch('catalogo.json').then(r => r.json()).catch(() => null);
    if (!cat) { document.querySelector('main').innerHTML = '<p class="card aviso">Abra la app con internet la primera vez para preparar la lista.</p>'; return; }
    s = {
      v: 1,
      tiendas: TIENDAS.map(nombre => ({ id: uid(), nombre, costoViaje: pasajeDe(nombre) })),
      productos: cat.map(p => ({ id: uid(), ...p })),
      precios: [], lista: [],
      ajustes: { presupuesto: null, periodo: 'quincena' },
    };
    localStorage.setItem(KEY, JSON.stringify(s));
  }
  s.historial ??= [];
  // Una sola vez para quien ya tenía la app: Maxi Palí en ₡0 y Pali de vuelta a ₡500, si nadie los cambió.
  if (!s.maxiCero) {
    const m = tiendaPorNombre(DE_SIEMPRE), p = tiendaPorNombre('Pali');
    if (m?.costoViaje === PASAJE) m.costoViaje = 0;
    if (s.paliCero && p?.costoViaje === 0) p.costoViaje = PASAJE;
    delete s.paliCero; s.maxiCero = true;
  }
  navigator.storage?.persist?.();
  fetch('catalogo.json').then(r => r.json()).then(mezclarCatalogo).catch(() => {});
  recibirLista();
  render();
  // Precios en línea (los baja a diario GitHub Actions); sin internet se usa la copia en caché o nada.
  fetch('precios-online.json').then(r => r.ok ? r.json() : null).then(j => {
    if (!j?.precios) return;
    web = j;
    s.webVistas ??= [];
    for (const nombre of new Set(j.precios.map(p => p.tienda))) {
      if (s.webVistas.includes(nombre)) continue; // si el usuario la borró, no volver a agregarla
      s.webVistas.push(nombre);
      if (!tiendaPorNombre(nombre)) s.tiendas.push({ id: uid(), nombre, costoViaje: pasajeDe(nombre) });
    }
    guardar();
  }).catch(() => {});
}

// Abrió un enlace de lista que le mandaron por WhatsApp: la carga en su app.
function recibirLista() {
  const items = enlaceALista(location.hash);
  history.replaceState(null, '', location.pathname); // que recargar no la vuelva a cargar
  if (!items || (s.lista.length && !confirm(`Le mandaron una lista de ${items.length} cosas. ¿Cambiar su lista por esa?`))) return;
  s.lista = items.map(i => ({ productoId: asegurarProducto(i.nombre, i.unidad).id, cantidad: i.cantidad, prioridad: i.prioridad }));
  localStorage.setItem(KEY, JSON.stringify(s));
}
const enlaceLista = () => location.origin + location.pathname + listaAEnlace(s.lista.map(i => ({ ...i, nombre: prod(i.productoId).nombre, unidad: prod(i.productoId).unidad })));

// Productos nuevos del catálogo, emoji y sinónimos; no toca lo que ella cambió (unidad, prioridad).
function mezclarCatalogo(cat) {
  for (const c of cat) {
    const p = porNombre(c.nombre);
    if (p) Object.assign(p, { emoji: c.emoji, alias: c.alias, categoria: p.categoria === 'Otros' ? c.categoria : p.categoria });
    else s.productos.push({ id: uid(), ...c });
  }
  guardar();
}
addEventListener('hashchange', () => { recibirLista(); guardar(); }); // enlace tocado con la app ya abierta

let web = null;
const tiendaPorNombre = n => s.tiendas.find(t => t.nombre.toLowerCase() === n.toLowerCase());
// Precios propios + en línea. Los propios van después: con la misma fecha, ganan.
function todosPrecios() {
  const extra = (web?.precios ?? []).flatMap(w => {
    const p = porNombre(w.producto), t = tiendaPorNombre(w.tienda);
    return p && t ? [{ productoId: p.id, tiendaId: t.id, precio: w.precio, tamano: w.tamano, fecha: web.actualizado, web: w }] : [];
  });
  return [...extra, ...s.precios];
}

const prod = id => s.productos.find(p => p.id === id);
const tienda = id => s.tiendas.find(t => t.id === id);
const porNombre = n => s.productos.find(p => normalizar(p.nombre) === normalizar(n)); // "platano" = "Plátano"

// Busca el producto por nombre o lo crea con la unidad elegida.
function asegurarProducto(nombre, unidad) {
  return porNombre(nombre) || (s.productos.push({ id: uid(), nombre: nombre.trim(), categoria: 'Otros', unidad, prioridad: 2 }), s.productos.at(-1));
}

function render() {
  $('#productos').innerHTML = s.productos.map(p => `<option value="${esc(p.nombre)}">`).join('');
  const sel = $('#tienda-precio').value; // conservar la tienda elegida al redibujar
  $('#tienda-precio').innerHTML = s.tiendas.map(t => `<option value="${t.id}">${esc(t.nombre)}</option>`).join('');
  if (tienda(sel)) $('#tienda-precio').value = sel;
  $('#presupuesto').value = s.ajustes.presupuesto ?? '';
  $('#periodo').value = s.ajustes.periodo;
  renderLista(); renderPrecios(); renderTiendas(); renderHistorial();
}

const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
const nomE = p => `${p.emoji ? `<span class="emo" aria-hidden="true">${p.emoji}</span>` : ''}${esc(cap(p.nombre))}`;
const UNI = { kg: ['kg', 'kg'], L: ['litro', 'litros'], u: ['unidad', 'unidades'] };
const cantTxt = (c, unidad) => `${String(c).replace('.', ',')} ${(UNI[unidad] ?? [unidad, unidad])[c == 1 ? 0 : 1]}`;
const paso = unidad => unidad === 'u' ? 1 : 0.5;
let sugeridas = [], mensaje = '', quitado = null, ultimoToque = 0;

function renderLista() {
  const vacia = !s.lista.length;
  // Nunca pantalla en blanco: con la lista vacía se ofrece llenarla con lo de siempre (o lo básico la primera vez).
  const todas = sugerir({ historial: s.historial, productos: s.productos, lista: s.lista, max: 60 });
  $('#inicio').hidden = !vacia;
  if (vacia) {
    const primera = !s.historial.length;
    $('#inicio').innerHTML = (mensaje ? `<p class="aviso">${mensaje}</p>` : '') +
      `<h2 style="margin-top:0">${primera ? '¡Bienvenida! Empecemos la lista' : 'Nueva compra'}</h2>
      <p>${primera ? 'Le preparé una lista con lo básico. Después puede quitar o agregar lo que quiera.'
        : `Según sus compras anteriores, esto es lo que suele llevar (${todas.length} cosas).`}</p>
      <button id="llenar" class="btn btn-grande">${primera ? '🧺 Empezar con lo básico' : '🔁 Llenar con lo de siempre'}</button>`;
  }
  $('#titulo-items').hidden = $('#items').hidden = vacia;
  $('#deshacer-aviso').hidden = !quitado;
  if (quitado) $('#deshacer-aviso').innerHTML = `Quitó ${esc(prod(quitado.item.productoId).nombre)}. <button id="deshacer" class="btn btn-suave" style="flex:0 0 auto;min-height:52px;padding:0 18px;margin-left:auto">↩ Deshacer</button>`;
  $('#items').innerHTML = s.lista.map((i, k) => {
    const p = prod(i.productoId);
    return `<li><span class="nom">${nomE(p)}${i.prioridad === 3 ? ' <small class="tag">si alcanza</small>' : ''}</span>
      <span class="cant"><button data-menos="${k}" aria-label="Menos ${esc(p.nombre)}">−</button>
      <b>${cantTxt(i.cantidad, p.unidad)}</b>
      <button data-mas="${k}" aria-label="Más ${esc(p.nombre)}">+</button></span>
      <button class="x" data-quitar="${k}" aria-label="Quitar ${esc(p.nombre)}">🗑</button></li>`;
  }).join('');

  sugeridas = sugerir({ historial: s.historial, productos: s.productos, lista: s.lista, max: 12 });
  $('#sugerencias').hidden = vacia || !sugeridas.length;
  $('#chips').innerHTML = sugeridas.map((x, k) => `<button data-sug="${k}">+ ${nomE(prod(x.productoId))} · ${cantTxt(x.cantidad, prod(x.productoId).unidad)}</button>`).join('');

  $('#bloque-resultado').hidden = vacia;
  $('#barra-enviar').hidden = vacia;
  if (vacia) return;
  const { precios, r } = calcular();
  const pres = s.ajustes.presupuesto;
  const gasto = r.total + r.viaje;
  let h = '';
  if (r.tiendas.length) {
    h += `<div class="total"><span>Va a gastar más o menos</span><b>${col(gasto)}</b></div>`;
    if (pres != null) h += `<p class="${gasto <= pres ? 'ok' : 'mal'}">${gasto <= pres ? `Le sobran ${col(pres - gasto)} de sus ${col(pres)}` : `Se pasa por ${col(gasto - pres)}`}</p>`;
    if (r.viaje) h += `<p class="sub">Incluye ${col(r.viaje)} de pasajes</p>`;
    for (const t of r.tiendas) {
      const hecho = a => s.lista.find(i => i.productoId === a.productoId)?.hecho;
      const items = r.asignacion.filter(a => a.tiendaId === t).sort((a, b) => !!hecho(a) - !!hecho(b));
      const faltan = items.filter(a => !hecho(a)).length;
      h += `<h3>🏪 ${esc(tienda(t).nombre)} <small>${col(items.reduce((x, a) => x + a.costo, 0))}</small></h3>
        <p class="sub" style="margin:0 0 6px">${faltan ? `Faltan ${faltan} de ${items.length} · toque lo que ya echó al carrito` : '✅ Todo listo en esta tienda'}</p><ul class="compra">` +
        items.map(a => `<li><button class="marca${hecho(a) ? ' hecho' : ''}" data-marcar="${a.productoId}" aria-pressed="${!!hecho(a)}">
          <span class="caja" aria-hidden="true">${hecho(a) ? '✅' : '⬜'}</span><span class="nom">${nomE(prod(a.productoId))} <small>${cantTxt(a.cantidad, prod(a.productoId).unidad)}</small></span><span class="precio">${col(a.costo)}</span></button></li>`).join('') + '</ul>';
    }
    // Ahorro frente a comprar todo en la mejor tienda sola.
    const sola = s.tiendas.map(t => optimizar({ tiendas: [t], precios, lista: s.lista }))
      .filter(x => x.faltantes.length === 0 && x.tiendas.length).sort((a, b) => a.total + a.viaje - b.total - b.viaje)[0];
    if (sola && r.tiendas.length > 1 && sola.total + sola.viaje > gasto) h += `<p class="ok">Se ahorra ${col(sola.total + sola.viaje - gasto)} en vez de ir solo a ${esc(tienda(sola.tiendas[0]).nombre)}</p>`;
  }
  const aviso = (t, xs) => xs.length ? `<p class="mal">${t}: ${xs.map(i => esc(prod(i.productoId).nombre)).join(', ')}</p>` : '';
  h += aviso('No alcanza la plata, se dejó para después', r.quitados);
  h += aviso('No hay precio en esas tiendas', r.faltantes);
  h += aviso('Todavía sin precio (anótelo en Precios o con la foto del tiquete)', r.sinPrecio);
  $('#resultado').innerHTML = h;
  $('#ya-compre').dataset.total = Math.round(gasto);
  pdfListo = null; // la lista cambió
  import(JSPDF).catch(() => {}); // precarga para que compartir sea inmediato
}

function calcular() {
  const precios = todosPrecios();
  return { precios, r: optimizar({ tiendas: s.tiendas, precios, lista: s.lista, presupuesto: s.ajustes.presupuesto }) };
}

// PDF de la lista, agrupado por tienda y con casillas para marcar. Se comparte por WhatsApp/correo desde el teléfono.
const JSPDF = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm';
const pc = n => '¢' + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); // Helvetica del PDF no tiene ₡ ni espacios finos
async function crearPDF() {
  const { jsPDF } = await import(JSPDF);
  const { r } = calcular();
  const doc = new jsPDF({ unit: 'mm', format: [148, 297] }); // ancho A5: en el teléfono se lee sin zoom
  const pres = s.ajustes.presupuesto, gasto = r.total + r.viaje;
  let y = 18;
  const linea = (txt, { size = 13, bold = false, precio = null, casilla = false, sangria = 0 } = {}) => {
    if (y > (size >= 16 ? 262 : 280)) { doc.addPage(); y = 18; } // un título nunca queda solo al pie
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(size);
    if (casilla) doc.rect(15 + sangria, y - 4, 4.5, 4.5);
    doc.text(txt, 15 + sangria + (casilla ? 8 : 0), y);
    if (precio != null) doc.text(precio, 133, y, { align: 'right' });
    y += size * 0.5 + 2;
  };
  const fecha = new Date().toLocaleDateString('es-CR', { day: 'numeric', month: 'long', year: 'numeric' });
  linea('Lista de compras', { size: 22, bold: true });
  linea(`${s.ajustes.periodo === 'mes' ? 'Compra del mes' : 'Compra de la quincena'} · ${fecha}`, { size: 12 });
  if (r.tiendas.length) linea(`Total estimado: ${pc(gasto)}${pres != null ? `   ·   Presupuesto: ${pc(pres)}` : ''}`, { size: 13, bold: true });
  y += 3;
  for (const t of r.tiendas) {
    const items = r.asignacion.filter(a => a.tiendaId === t);
    linea(tienda(t).nombre, { size: 16, bold: true, precio: pc(items.reduce((x, a) => x + a.costo, 0)) });
    for (const a of items) linea(`${cap(prod(a.productoId).nombre)} — ${cantTxt(a.cantidad, prod(a.productoId).unidad)}`, { casilla: true, precio: pc(a.costo), sangria: 2 });
    y += 3;
  }
  const otros = [...r.faltantes, ...r.sinPrecio];
  if (otros.length) {
    linea('Sin precio: donde convenga', { size: 16, bold: true });
    for (const i of otros) linea(`${cap(prod(i.productoId).nombre)} — ${cantTxt(i.cantidad, prod(i.productoId).unidad)}`, { casilla: true, sangria: 2 });
    y += 3;
  }
  if (r.quitados.length) {
    linea('Si alcanza la plata', { size: 16, bold: true });
    for (const i of r.quitados) linea(`${cap(prod(i.productoId).nombre)} — ${cantTxt(i.cantidad, prod(i.productoId).unidad)}`, { casilla: true, sangria: 2 });
    y += 3;
  }
  linea('Precios estimados: en la tienda pueden cambiar. Hecho con Súper Ahorro.', { size: 10 });
  return new File([doc.output('blob')], `lista-compras-${hoy()}.pdf`, { type: 'application/pdf' });
}

let pdfListo = null;
const TEXTO_PDF = '📤 Enviar lista en PDF';
async function enviarPDF(boton) {
  if (boton.disabled) return; // evita doble toque
  boton.disabled = true;
  try {
    if (!pdfListo) { boton.textContent = 'Preparando el PDF…'; pdfListo = await crearPDF(); }
    if (navigator.canShare?.({ files: [pdfListo] })) await navigator.share({ files: [pdfListo], title: 'Lista de compras', text: 'Lista de compras. Para verla en Súper Ahorro: ' + enlaceLista() });
    else { const url = URL.createObjectURL(pdfListo); window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 60000); }
    pdfListo = null;
    boton.textContent = TEXTO_PDF;
  } catch (err) {
    if (err.name === 'AbortError') { pdfListo = null; boton.textContent = TEXTO_PDF; return; } // la persona cerró el menú
    // iPhone a veces pide un segundo toque si el PDF tardó en armarse: queda listo para el próximo.
    const reintento = pdfListo && err.name === 'NotAllowedError';
    boton.textContent = reintento ? '📤 Toque otra vez para enviar' : TEXTO_PDF;
    if (!reintento) alert('No se pudo crear el PDF. Revise el internet e intente de nuevo.');
  } finally {
    boton.disabled = false;
  }
}

function renderHistorial() {
  $('#historial').innerHTML = s.historial.length ? [...s.historial].reverse().map((c, k) => `<li><span class="nom">${fechaBonita(c.fecha)}</span>
    <span>${c.items.length} cosas${c.total ? ' · ' + col(c.total) : ''}</span>
    <button class="x" data-borrar-compra="${s.historial.length - 1 - k}" aria-label="Borrar compra del ${fechaBonita(c.fecha)}">🗑</button></li>`).join('')
    : '<li class="sub">Todavía no hay compras guardadas.</li>';
}

function renderPrecios() {
  const vig = [...preciosVigentes(todosPrecios()).values()];
  const grupos = s.productos.map(p => ({ p, xs: vig.filter(x => x.productoId === p.id).sort((a, b) => a.precio / a.tamano - b.precio / b.tamano) })).filter(g => g.xs.length);
  const nota = web ? `<p class="sub">Incluye precios en línea de ${esc([...new Set(web.precios.map(p => p.tienda))].join(', '))} al ${fechaBonita(web.actualizado)}. Pueden diferir de la tienda física.</p>` : '';
  $('#tabla-precios').innerHTML = nota + (grupos.length ? grupos.map(({ p, xs }) => `<div class="card"><h3>${esc(p.nombre)}</h3><ul>` +
    xs.map((x, k) => `<li class="${k === 0 && xs.length > 1 ? 'mejor' : ''}">${esc(tienda(x.tiendaId)?.nombre ?? '?')}
      <small>${col(x.precio)} / ${x.tamano} ${p.unidad} · ${x.web ? esc(x.web.nombre) : fechaBonita(x.fecha)}</small>
      <b>${col(x.precio / x.tamano)}/${p.unidad}</b>
      ${x.web ? `<a class="x" href="${esc(x.web.url)}" target="_blank" rel="noopener" aria-label="Ver en el sitio">↗</a>`
    : `<button class="x" data-borrar-precio="${s.precios.indexOf(x)}" aria-label="Borrar precio">×</button>`}</li>`).join('') + '</ul></div>').join('')
    : '<p class="sub">Aún no hay precios. Anote los de su próximo tiquete.</p>');
}

function renderTiendas() {
  $('#tiendas').innerHTML = s.tiendas.map(t => `<li><span class="nom">${esc(t.nombre)}</span>
    <label>Pasaje ₡ <input type="text" inputmode="numeric" value="${t.costoViaje}" data-viaje="${t.id}"></label>
    <button class="x" data-borrar-tienda="${t.id}" aria-label="Borrar ${esc(t.nombre)}">🗑</button></li>`).join('');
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
  agregar(asegurarProducto($('#prod-lista').value, $('#uni-lista').value));
  e.target.reset();
  $('#resultados-busqueda').innerHTML = '';
  document.activeElement?.blur(); // cierra el teclado para que vea la lista
});
function agregar(p) {
  const ultima = [...s.historial].reverse().flatMap(c => c.items).find(i => i.productoId === p.id);
  const ya = s.lista.find(i => i.productoId === p.id);
  const c = num($('#cant-lista').value);
  // Si ya estaba, suma un poco en vez de borrar lo que ella ajustó.
  const cantidad = c > 0 ? c : ya ? ya.cantidad + paso(p.unidad) : ultima?.cantidad || 1;
  const prioridad = $('#pri-lista').closest('details').open ? Number($('#pri-lista').value) : ya?.prioridad ?? 2;
  ya ? Object.assign(ya, { cantidad, prioridad }) : s.lista.push({ productoId: p.id, cantidad, prioridad });
  quitado = null;
  guardar();
}
$('#prod-lista').addEventListener('input', e => {
  $('#resultados-busqueda').innerHTML = buscarProductos(e.target.value, s.productos)
    .map(p => `<button type="button" data-elegir="${p.id}">+ ${nomE(p)}</button>`).join('');
});

$('#form-precio').addEventListener('submit', e => {
  e.preventDefault();
  const precio = entero($('#precio').value), tamano = num($('#tamano').value);
  if (!(precio > 0 && tamano > 0)) return;
  const p = asegurarProducto($('#prod-precio').value, $('#uni-precio').value);
  s.precios.push({ productoId: p.id, tiendaId: $('#tienda-precio').value, precio, tamano, fecha: hoy() });
  e.target.reset();
  guardar();
  $('#prod-precio').focus();
});

$('#form-tienda').addEventListener('submit', e => {
  e.preventDefault();
  s.tiendas.push({ id: uid(), nombre: $('#nueva-tienda').value.trim(), costoViaje: PASAJE });
  e.target.reset();
  guardar();
});

document.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.viaje) tienda(d.viaje).costoViaje = entero(e.target.value);
  else if (e.target.id === 'presupuesto') s.ajustes.presupuesto = e.target.value.trim() === '' ? null : entero(e.target.value);
  else if (e.target.id === 'periodo') s.ajustes.periodo = e.target.value;
  else return;
  guardar();
});

document.addEventListener('click', e => {
  const d = e.target.dataset;
  if (d.tab == null) mensaje = '';
  if (e.target.id !== 'deshacer' && d.quitar == null && (d.mas ?? d.menos ?? d.sug) != null) quitado = null;
  if ((d.quitar ?? d.sug) != null) { if (Date.now() - ultimoToque < 600) return; ultimoToque = Date.now(); } // doble toque
  if (d.quitar != null) quitado = { k: Number(d.quitar), item: s.lista.splice(d.quitar, 1)[0] };
  else if (d.mas != null || d.menos != null) {
    const i = s.lista[d.mas ?? d.menos], st = paso(prod(i.productoId).unidad);
    i.cantidad = Math.max(st, Math.round((i.cantidad + (d.mas != null ? st : -st)) * 2) / 2);
  } else if (d.sug != null) s.lista.push(sugeridas[d.sug]);
  else if (e.target.id === 'llenar') quitado = null, s.lista.push(...sugerir({ historial: s.historial, productos: s.productos, lista: s.lista, max: 60 }));
  else if (e.target.id === 'enviar-pdf') return enviarPDF(e.target);
  else if (e.target.id === 'deshacer') { if (!s.lista.some(i => i.productoId === quitado.item.productoId)) s.lista.splice(quitado.k, 0, quitado.item); quitado = null; }
  else if (d.marcar) { const i = s.lista.find(x => x.productoId === d.marcar); i.hecho = !i.hecho; }
  else if (d.elegir) { agregar(prod(d.elegir)); $('#form-lista').reset(); $('#resultados-busqueda').innerHTML = ''; document.activeElement?.blur(); }
  else if (e.target.id === 'ya-compre') {
    // Si marcaron cosas en la tienda, se guarda solo lo comprado y lo demás queda para después.
    const marcados = s.lista.filter(i => i.hecho), comprados = marcados.length ? marcados : s.lista;
    if (!confirm(marcados.length && marcados.length < s.lista.length
      ? `¿Ya se hizo la compra? Se guardan las ${marcados.length} cosas marcadas; las otras ${s.lista.length - marcados.length} quedan en la lista.`
      : '¿Ya se hizo la compra? Se guarda en su historial y la lista queda limpia para la próxima vez.')) return;
    s.historial.push({ fecha: hoy(), total: Number(d.total) || 0, items: comprados.map(({ productoId, cantidad, prioridad }) => ({ productoId, cantidad, prioridad })) });
    s.lista = s.lista.filter(i => !comprados.includes(i));
    quitado = null;
    mensaje = '✅ ¡Listo! Su compra quedó guardada. La próxima lista se arma con lo que compró.';
    scrollTo(0, 0);
  } else if (d.borrarCompra != null) {
    if (!confirm('¿Borrar esta compra del historial?')) return;
    s.historial.splice(d.borrarCompra, 1);
  }
  else if (d.borrarPrecio != null) { if (!confirm('¿Borrar este precio?')) return; s.precios.splice(d.borrarPrecio, 1); }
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
    s.historial ??= [];
    s.ajustes ||= { presupuesto: null, periodo: 'quincena' };
    guardar();
  } catch { alert('Archivo no válido: no es un respaldo de Súper Ahorro.'); }
  e.target.value = '';
});

// Foto del tiquete → OCR en el teléfono (Tesseract, sin enviar la foto a ningún servidor) → revisar → guardar.
let filas = [];
$('#foto').addEventListener('change', async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const estado = $('#ocr-estado');
  estado.hidden = false;
  estado.textContent = 'Preparando el lector, puede tardar un poco la primera vez…';
  $('#revision').innerHTML = '';
  let worker;
  try {
    const { default: { createWorker } } = await import('https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js');
    worker = await createWorker('spa', 1, {
      logger: m => { if (m.status === 'recognizing text') estado.textContent = `Leyendo tiquete… ${Math.round(m.progress * 100)}%`; },
    });
    const { data } = await worker.recognize(f);
    filas = leerTiquete(data.text).map(l => {
      const p = prod(adivinarProducto(l.texto, s.productos, s.alias));
      return { ...l, nombre: p?.nombre ?? '', unidad: p?.unidad ?? l.unidad ?? 'u', tamano: l.tamano ?? '' };
    });
    estado.textContent = filas.length
      ? `Encontré ${filas.length} líneas. Revise nombre, precio y tamaño; desmarque lo que no sirva.`
      : 'No encontré precios. Pruebe otra foto: tiquete plano, con buena luz y de cerca.';
    renderRevision();
  } catch (err) {
    estado.textContent = 'No se pudo leer el tiquete. Revise que tenga internet e intente otra vez.';
  } finally {
    worker?.terminate();
  }
});

function renderRevision() {
  $('#revision').innerHTML = filas.length ? '<ul>' + filas.map((r, k) => `<li>
    <input type="checkbox" data-fila="${k}" ${r.nombre ? 'checked' : ''} aria-label="Guardar línea ${k + 1}">
    <input type="text" list="productos" value="${esc(r.nombre)}" data-campo="nombre" data-k="${k}" placeholder="¿Qué producto es?" aria-label="Producto">
    <input class="n" type="text" inputmode="numeric" value="${r.precio}" data-campo="precio" data-k="${k}" aria-label="Precio">
    <input class="n" type="text" inputmode="decimal" value="${r.tamano}" data-campo="tamano" data-k="${k}" placeholder="tam." aria-label="Tamaño"> <small>${esc(r.texto)} · ${r.unidad}</small></li>`).join('') +
    '</ul><button id="guardar-tiquete" class="btn" style="width:100%;margin-top:8px">Guardar marcados</button>' : '';
}

$('#revision').addEventListener('input', e => {
  const { campo, k, fila } = e.target.dataset;
  if (fila != null) return;
  if (campo) filas[k][campo] = e.target.value;
  if (campo === 'nombre') {
    const p = porNombre(e.target.value);
    if (p) filas[k].unidad = p.unidad;
    e.target.closest('li').querySelector('[data-fila]').checked = !!e.target.value.trim();
  }
});

$('#revision').addEventListener('click', e => {
  if (e.target.id !== 'guardar-tiquete') return;
  const tiendaId = $('#tienda-precio').value;
  s.alias ??= {};
  let ok = 0, malos = 0;
  document.querySelectorAll('#revision [data-fila]').forEach(cb => {
    if (!cb.checked) return;
    const r = filas[cb.dataset.fila];
    const precio = num(r.precio), tamano = num(r.tamano);
    if (!r.nombre.trim() || !(precio > 0) || !(tamano > 0)) return malos++;
    const p = asegurarProducto(r.nombre, r.unidad);
    s.precios.push({ productoId: p.id, tiendaId, precio, tamano, fecha: hoy() });
    s.alias[normalizar(r.texto)] = p.id; // la próxima vez reconoce esta línea sola
    ok++;
  });
  filas = [];
  $('#revision').innerHTML = '';
  $('#ocr-estado').textContent = `Guardé ${ok} precios en ${tienda(tiendaId).nombre}.` + (malos ? ` ${malos} sin nombre, precio o tamaño no se guardaron.` : '');
  guardar();
});

const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
if (ios && !navigator.standalone) $('#pista-ios').hidden = false;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

iniciar();

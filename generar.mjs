// Arma index.html a partir de los .md de la carpeta de arriba.
// Uso: node panel/generar.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aca = dirname(fileURLToPath(import.meta.url));
const leer = f => readFileSync(join(aca, '..', f), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

const DOCS = [
  { id: 'guion', archivo: 'guion-llamada.md', nombre: 'Guion', corto: 'Guion' },
  { id: 'nicho', archivo: 'nicho.md', nombre: 'Nicho', corto: 'Nicho' },
  { id: 'partida', archivo: 'punto-de-partida.md', nombre: 'Punto de partida', corto: 'Partida' },
  { id: 'oferta', archivo: 'oferta.md', nombre: 'Oferta', corto: 'Oferta' },
];

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

// Huecos que se completan solos con los datos del negocio.
const HUECOS = { 'nombre del negocio': 'negocio', 'lo que dice la reseña': 'dice', 'cantidad': 'cantidad', 'puntaje': 'puntaje' };
let docActual = '';
function linea(s) {
  const codigos = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => `\u0001${codigos.push(c) - 1}\u0001`);
  s = esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\s][^*]*)\*/g, '<em>$1</em>')
    .replace(/(^|[\s(])_([^_]+)_(?=$|[\s).,])/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\[([^\]\[]{3,40})\](?!\()/g, (t, n) => {
      const k = HUECOS[n] || (n === 'nombre' && docActual === 'guion' ? 'cliente' : '');
      return `<span class="hueco"${k ? ` data-k="${k}"` : ''} data-v="${t}">${t}</span>`;
    });
  return s.replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${esc(codigos[i])}</code>`);
}

const esItem = l => /^\s*([-*]|\d+\.)\s+/.test(l);
const corta = l => !l.trim() || esItem(l) || /^(>|#|\|)/.test(l);

function bloques(lineas) {
  let out = '', i = 0;
  while (i < lineas.length) {
    const l = lineas[i];
    if (!l.trim()) { i++; continue; }
    let m;
    if ((m = l.match(/^(#{1,6})\s+(.*)/))) { out += `<h3>${linea(m[2])}</h3>`; i++; continue; }
    if (l.startsWith('>')) {
      const q = [];
      while (i < lineas.length && lineas[i].startsWith('>')) q.push(lineas[i++].replace(/^>\s?/, ''));
      out += `<div class="cita"><blockquote>${bloques(q)}</blockquote><button type="button" class="copiar">Copiar</button></div>`;
      continue;
    }
    if (l.startsWith('|')) {
      const f = [];
      while (i < lineas.length && lineas[i].startsWith('|')) f.push(lineas[i++].trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
      const cab = f[0], filas = f.slice(2);
      out += `<div class="tabla" tabindex="0"><table><thead><tr>${cab.map(c => `<th scope="col">${linea(c)}</th>`).join('')}</tr></thead><tbody>${filas.map(r => `<tr>${r.map(c => `<td>${linea(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      continue;
    }
    if (esItem(l)) {
      const ord = /^\s*\d/.test(l), items = [];
      while (i < lineas.length && esItem(lineas[i]) && /^\s*\d/.test(lineas[i]) === ord) items.push(lineas[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''));
      out += `<${ord ? 'ol' : 'ul'}>${items.map(t => {
        const c = t.match(/^\[( |x|X)\]\s+(.*)/);
        if (!c) return `<li>${linea(t)}</li>`;
        const ok = c[1] !== ' ';
        return `<li class="tarea${ok ? ' hecha' : ''}"><span class="marca">${ok ? 'Listo' : 'Falta'}</span><span>${linea(c[2])}</span></li>`;
      }).join('')}</${ord ? 'ol' : 'ul'}>`;
      continue;
    }
    const p = [l]; i++;
    while (i < lineas.length && !corta(lineas[i])) p.push(lineas[i++]);
    out += `<p>${linea(p.join(' '))}</p>`;
  }
  return out;
}

function partir(texto) {
  const sec = []; let act = { nivel: 0, titulo: '', lineas: [] };
  for (const l of texto.split('\n')) {
    const m = l.match(/^(#{1,2})\s+(.*)/);
    if (m) { sec.push(act); act = { nivel: m[1].length, titulo: m[2].trim(), lineas: [] }; } else act.lineas.push(l);
  }
  sec.push(act);
  return sec.filter(s => s.titulo || s.lineas.some(x => x.trim()));
}

const docs = DOCS.map(d => {
  docActual = d.id;
  const [cab, ...resto] = partir(leer(d.archivo));
  const usados = new Set();
  const secs = resto.map(s => {
    let id = `${d.id}-${slug(s.titulo)}`; while (usados.has(id)) id += '-b'; usados.add(id);
    return { ...s, id };
  });
  return { ...d, titulo: cab.titulo, intro: bloques(cab.lineas), secs, abiertas: secs.flatMap(s => s.lineas).filter(l => /^\s*- \[ \]/.test(l)).length };
});

// Vista "Para llamar": pasos de la llamada combinada y respuestas a objeciones, sacados del guion.
docActual = 'guion';
const guion = docs[0];
const buscar = re => guion.secs.find(s => re.test(s.titulo));
const combinada = buscar(/^Versión para/i) || buscar(/^Apertura/i);
if (!combinada) throw new Error('No encontré la sección de la llamada en guion-llamada.md');
const pasos = []; const suelto = [];
for (const l of combinada.lineas) {
  const m = l.match(/^\*\*(\d+)\.\s*(.+?)\*\*(.*)$/);
  if (m) pasos.push({ titulo: m[2], lineas: [m[3].replace(/^[\s:.]+/, '')] });
  else if (/^\*\*Cómo leer/.test(l)) pasos.push({ cierre: true, titulo: 'Cómo leer las 5 conversaciones', lineas: [l] });
  else (pasos.length ? pasos.at(-1).lineas : suelto).push(l);
}
if (!pasos.length) pasos.push({ titulo: combinada.titulo, lineas: suelto.splice(0) });

const objeciones = [];
const wsp = buscar(/mandámelo por WhatsApp/i);
if (wsp) objeciones.push({ q: '«Mandámelo por WhatsApp»', html: bloques(wsp.lineas) });
for (const l of buscar(/^Otras respuestas/i)?.lineas || []) {
  const m = l.match(/^- \*(.+?)\*\s*→\s*(.*)/);
  if (m) objeciones.push({ q: m[1], html: `<p>${linea(m[2])}</p>` });
}
if (!objeciones.length) throw new Error('No encontré las respuestas frecuentes en guion-llamada.md');

const llamar = {
  intro: bloques(suelto),
  pasos: pasos.map((p, n) => `<li class="paso${p.cierre ? ' cierre' : ''}">${p.cierre ? '' : `<span class="num" aria-hidden="true">${n + 1}</span>`}<div><h3>${linea(p.titulo)}</h3>${bloques(p.lineas)}</div></li>`).join(''),
  obj: objeciones.map(o => `<details><summary>${linea(o.q)}</summary><div>${o.html}</div></details>`).join(''),
};

const vistas = docs.map(d => `<article class="vista doc" id="v-${d.id}" data-nombre="${d.nombre}" hidden>
<header><h1>${linea(d.titulo)}</h1><div class="intro">${d.intro}</div>${d.abiertas ? `<p class="aviso">Quedan <strong>${d.abiertas}</strong> ${d.abiertas === 1 ? 'decisión abierta' : 'decisiones abiertas'}.</p>` : ''}</header>
<div class="cuerpo"><nav class="indice" aria-label="Secciones de ${d.nombre}">${d.secs.map(s => `<a href="#${s.id}" class="n${s.nivel}">${linea(s.titulo)}</a>`).join('')}</nav>
<div class="texto"><label class="salto">Ir a la sección<select data-salto><option value="">Elegí una</option>${d.secs.map(s => `<option value="${s.id}">${esc(s.titulo.replace(/[*\`]/g, ''))}</option>`).join('')}</select></label>
${d.secs.map(s => `<section id="${s.id}" class="n${s.nivel}"><h2>${linea(s.titulo)}</h2>${bloques(s.lineas)}</section>`).join('\n')}</div></div></article>`);

// bloques() de cada documento necesita saber en qué documento está para los huecos con [nombre].
const conDoc = docs.map((d, i) => {
  if (d.id === 'guion') return vistas[i];
  return vistas[i].replace(/ data-k="cliente"/g, '');
});

const fecha = new Date().toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
const datos = {
  TABS: docs.map(d => `<a href="#${d.id}" data-tab="${d.id}"><span class="largo">${d.nombre}</span><span class="corto">${d.corto}</span></a>`).join(''),
  INTRO: llamar.intro, PASOS: llamar.pasos, OBJ: llamar.obj, VISTAS: conDoc.join('\n'), FECHA: fecha,
};
const html = readFileSync(join(aca, 'plantilla.html'), 'utf8').replace(/\{\{(\w+)\}\}/g, (_, k) => {
  if (!(k in datos)) throw new Error('Falta ' + k);
  return datos[k];
});
writeFileSync(join(aca, 'index.html'), html);
console.log(`index.html listo: ${docs.map(d => `${d.nombre} ${d.secs.length} secciones`).join(', ')}; ${pasos.length} pasos, ${objeciones.length} respuestas.`);

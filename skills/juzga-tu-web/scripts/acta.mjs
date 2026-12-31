// Comprueba juicio.json contra el código y escribe acta.html. Uso: node acta.mjs juicio.json [carpeta del proyecto] [plan.json]
// No usa internet ni modifica el proyecto.
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

export const AMBITOS = ['Entrada y sesiones', 'Permisos', 'Inyección', 'Código en el navegador', 'Pedidos falsificados', 'Secretos', 'Datos personales', 'Archivos y rutas',
  'Visitas del servidor', 'Reglas del negocio', 'Dependencias', 'Configuración', 'Caídas y errores', 'Registros y avisos', 'Funciones con IA', 'API y tiempo real'];
const GRAVEDAD = { critica: ['Crítica', 'F'], alta: ['Alta', 'D'], media: ['Media', 'C'], baja: ['Baja', 'B'] };
const VEREDICTO = { demostrada: 'Demostrada', probable: 'Probable', absuelta: 'Absuelta' };
const lee = r => readFileSync(new URL(r, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
export const PREGUNTAS = JSON.parse(lee('../references/interrogatorio.json'));
const RESPUESTAS = ['si', 'no', 'no aplica', 'no se sabe'];
const orden = Object.keys(GRAVEDAD);
const e = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const junto = t => t.replace(/[\s\\]+/g, ''); // las barras se pierden al pasar por JSON

// La cita tiene que estar en su línea (con 3 de margen). «…» tapa secretos: se comparan los pedazos.
export function citaMala({ archivo, linea, cita }, raiz) {
  let texto;
  try {
    const base = realpathSync(raiz), ruta = realpathSync(resolve(base, archivo));
    if (!ruta.startsWith(base + sep)) return 'está fuera del proyecto';
    texto = readFileSync(ruta, 'utf8').split(/\r?\n/);
  } catch { return 'el archivo no existe'; }
  if (!Number.isInteger(linea) || linea < 1 || linea > texto.length) return `el archivo tiene ${texto.length} líneas`;
  const trozo = junto(texto.slice(Math.max(0, linea - 4), linea + 3 + String(cita).split('\n').length).join(''));
  const partes = String(cita ?? '').split('…').map(junto).filter(Boolean);
  if (!partes.length) return 'falta la cita';
  return partes.every(p => trozo.includes(p)) ? '' : 'la cita no está en esa línea';
}

export function revisar(j, raiz) {
  const malo = [];
  const citas = (lugares, di) => { for (const l of lugares ?? []) {
    const m = raiz ? citaMala(l, raiz) : 'indica la carpeta del proyecto para comprobar la cita';
    if (m) di(`${l.archivo}:${l.linea}: ${m}`);
  } };
  if (!j.sitio || !Array.isArray(j.casos) || !Array.isArray(j.respuestas)) return ['Faltan «sitio», «casos» o «respuestas»'];
  j.casos.forEach((c, i) => {
    const di = t => malo.push(`Caso ${i + 1} (${c.titulo ?? 'sin título'}): ${t}`);
    for (const k of ['titulo', 'acusacion', 'defensa']) if (!c[k]) di(`falta «${k}»`);
    if (!(c.gravedad in GRAVEDAD)) di('gravedad: critica, alta, media o baja');
    if (!(c.veredicto in VEREDICTO)) di('veredicto: demostrada, probable o absuelta');
    if (!AMBITOS[c.ambito - 1]) di('ambito: un número del 1 al 16');
    if (c.veredicto !== 'absuelta' && !c.arreglo) di('falta «arreglo»');
    const probada = c.prueba?.orden && c.prueba?.respuesta;
    if (c.veredicto === 'demostrada' && !probada) di('sin «prueba» ejecutada no puede ser «demostrada»');
    if (c.cerrada && !c.cierre) di('para cerrarla, repite el ataque y pon la respuesta nueva en «cierre»');
    if (!c.lugares?.length && !probada) di('sin lugar en el código necesita una prueba');
    if (!c.cerrada) citas(c.lugares, di); // ya arreglada, esa línea no está
  });
  for (const p of PREGUNTAS) {
    const r = j.respuestas.find(x => x.id === p.id), di = t => malo.push(`Pregunta ${p.id} (${p.pregunta}): ${t}`);
    if (!RESPUESTAS.includes(r?.respuesta)) { di('contesta si, no, no aplica o no se sabe'); continue; }
    if (r.respuesta === 'si' && !r.lugares?.length) di('cita la línea que lo protege, o no es «si»');
    if (r.respuesta === 'no' && (!j.casos[r.caso - 1] || j.casos[r.caso - 1].veredicto === 'absuelta')) di('un «no» necesita su caso, y que no esté absuelto');
    if (r.respuesta.startsWith('no ') && !r.nota) di('explica por qué en «nota»');
    citas(r.lugares, di);
  }
  return malo;
}

const sinLeer = (j, plan) => (plan?.salas ?? []).filter(s => !j.salas_leidas?.includes(s.n));

// La nota sale de la falla abierta más grave. Con preguntas sin saber es provisional.
export function nota(j, plan) {
  const abiertas = j.casos.filter(c => c.veredicto !== 'absuelta' && !c.cerrada);
  const peor = orden.find(g => abiertas.some(c => c.gravedad === g));
  return { letra: peor ? GRAVEDAD[peor][1] : 'A', provisional: j.respuestas.some(r => r.respuesta === 'no se sabe') || sinLeer(j, plan).length > 0, abiertas };
}

const parrafo = x => x ? `<p>${e(x).replaceAll('\n', '<br>')}</p>` : '';
const lugares = (c, clase = '') => (c.lugares ?? []).map(l => `<p class="lugar">${e(l.archivo)}, línea ${e(l.linea)}</p><pre class="${clase}">${e(l.cita)}</pre>`).join('');

// Lo que se pega en una IA para corregir ese caso y volver a probarlo.
export const pedido = c => [`Arregla solo esta falla de mi sitio (el código es mío): ${c.titulo}.`, ...(c.lugares ?? []).map(l => `Está en ${l.archivo}, línea ${l.linea}: ${l.cita}`), `Qué pasa: ${c.acusacion}`, `Arreglo propuesto: ${c.arreglo}${c.codigo ? `\n${c.codigo}` : ''}`,
  'Cambia lo menos posible y muéstrame la diferencia.', c.prueba?.orden ? `Después, en una copia local, prueba el uso normal y repite este ataque:\n${c.prueba.orden}\nAntes respondía: ${c.prueba.respuesta}` : 'Después dime cómo comprobar, en una copia local, que lo normal sigue andando y el ataque ya no entra.'].join('\n\n');

function caso(c) {
  const libre = c.cerrada || c.veredicto === 'absuelta', sello = c.cerrada ? 'Cerrada' : VEREDICTO[c.veredicto];
  const parte = (clave, titulo, dentro) => dentro ? `<section data-p="${clave}"><h4>${titulo}</h4>${dentro}</section>` : '';
  return `<article class="caso ${libre ? 'libre' : c.gravedad}" data-g="${c.gravedad}" data-v="${c.veredicto}" data-a="${c.ambito}" data-abierto="${libre ? 0 : 1}" data-grave="${GRAVEDAD[c.gravedad][0]}" data-sello="${sello}" data-pedido="${e(pedido(c))}">
<div class="cab"><div><p class="suave">${AMBITOS[c.ambito - 1]}<span class="grave"> · Gravedad ${GRAVEDAD[c.gravedad][0].toLowerCase()}</span>${c.dos_opiniones ? ' · Dos opiniones' : ''}</p><h3>${e(c.titulo)}</h3></div><span class="sello">${sello}</span></div>
${parte('acusacion', 'Acusación', parrafo(c.acusacion) + lugares(c, 'mal'))}
${parte('defensa', 'Defensa', parrafo(c.defensa))}
${parte('prueba', 'Prueba', c.prueba ? `<p class="lugar">Se hizo esto:</p><pre>${e(c.prueba.orden)}</pre><p class="lugar">Respondió:</p><pre>${e(c.prueba.respuesta)}</pre>` : '<p>No se ejecutó. El camino se ve en el código.</p>')}
${parte('arreglo', 'Arreglo', c.arreglo ? parrafo(c.arreglo) + (c.codigo ? `<p class="lugar">Así quedaría:</p><pre class="bien">${e(c.codigo)}</pre>` : '') + (c.cerrada ? `<p class="lugar">El mismo ataque, después del arreglo:</p><pre class="bien">${e(c.cierre)}</pre>` : '') : '')}
<div class="voto" data-js hidden><p></p><div class="barra"><button type="button" class="boton" data-v="1">Culpable</button><button type="button" class="boton" data-v="0">Inocente</button></div></div>
<div class="acciones"${libre ? ' style="display:none"' : ' data-js hidden'}><button type="button" class="boton fuerte copiar">Copiar pedido para arreglarla</button>${libre ? '' : '<label><input type="checkbox" class="simula"> ¿Y si arreglo esta?</label>'}</div></article>`;
}

function mapa(j) {
  return AMBITOS.map((a, i) => {
    const suyos = j.casos.filter(c => c.ambito === i + 1), abiertos = suyos.filter(c => c.veredicto !== 'absuelta' && !c.cerrada), peor = orden.find(g => abiertos.some(c => c.gravedad === g));
    const rs = PREGUNTAS.filter(p => p.ambito === i + 1).map(p => j.respuestas.find(x => x.id === p.id)), r = rs.map(x => x.respuesta);
    const ajenos = rs.map(x => j.casos[x.caso - 1]).filter(c => c && c.ambito !== i + 1 && c.veredicto !== 'absuelta' && !c.cerrada), noSe = r.includes('no se sabe');
    const clase = peor ?? orden.find(g => ajenos.some(c => c.gravedad === g)) ?? (noSe || r.every(x => x === 'no aplica') ? 'nada' : 'libre');
    const texto = abiertos.length ? `${abiertos.length} ${abiertos.length === 1 ? 'falla' : 'fallas'}` : ajenos.length ? 'Ver en otro ámbito' : noSe ? 'No se sabe' : clase === 'nada' ? 'No aplica' : suyos.length ? 'Resuelto' : 'Protegido';
    return suyos.length ? `<button type="button" class="${clase}" data-c="${clase}" data-a="${i + 1}" aria-pressed="false">${a}<b>${texto}</b></button>` : `<div class="${clase}">${a}<b>${texto}</b></div>`;
  }).join('');
}

function fila(p, j) {
  const r = j.respuestas.find(x => x.id === p.id), c = r.respuesta === 'no' && j.casos[r.caso - 1];
  const [texto, clase] = c?.cerrada ? ['Arreglado', 'ok'] : { si: ['Sí', 'ok'], no: ['No', 'falta'], 'no aplica': ['No aplica', ''], 'no se sabe': ['No se sabe', 'falta'] }[r.respuesta];
  return `<tr><td>${e(p.pregunta)}</td><td class="${clase}">${texto}</td><td>${e(c ? c.titulo : r.nota ?? r.lugares.map(l => `${l.archivo}, línea ${l.linea}`).join('; '))}</td></tr>`;
}

export function html(j, plan) {
  const n = nota(j, plan), faltan = j.respuestas.filter(r => r.respuesta === 'no se sabe').length, sin = sinLeer(j, plan), js = lee('../assets/acta.js');
  const peso = c => (c.veredicto === 'absuelta' ? 20 : c.cerrada ? 10 : 0) + orden.indexOf(c.gravedad) + (c.veredicto === 'demostrada' ? 0 : .5);
  const casos = [...j.casos].sort((a, b) => peso(a) - peso(b)), porque = [faltan && `${faltan} de ${PREGUNTAS.length} preguntas sin respuesta`, sin.length && `${sin.length} de ${plan.salas.length} salas sin leer`].filter(Boolean).join(' y ');
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${createHash('sha256').update(js).digest('base64')}'"><title>Acta: ${e(j.sitio)}</title><style>${lee('../assets/acta.css')}</style></head><body><main>
<header><div class="nota ${n.letra}" role="img" aria-label="Nota ${n.letra}">${n.letra}</div><div><h1>${e(j.sitio)}</h1><p>${e(j.alcance)}</p><p>${e(j.fecha)}${plan ? ` · ${plan.archivos} archivos, ${plan.lineas} líneas` : ''}${porque ? ` · <strong>Nota provisional: ${porque}</strong>` : ''}</p></div></header>
<h2>Los 16 ámbitos</h2><div id="mapa">${mapa(j)}</div>
<h2>Los casos</h2>${n.abiertas.length ? '' : '<p>No se encontraron fallas abiertas. Eso no quiere decir que no existan.</p>'}
<div class="barra" data-js hidden><input id="busca" type="search" placeholder="Buscar en los casos" aria-label="Buscar en los casos"><select id="filtro" aria-label="Filtrar"><option value="">Todos</option>${orden.map(g => `<option value="${g}">${GRAVEDAD[g][0]}</option>`).join('')}<option value="libre">Cerradas y absueltas</option></select><button type="button" class="boton" id="limpia">Quitar filtros</button><button type="button" class="boton fuerte" id="jurado">Jugar de jurado</button></div>
<p id="aviso" class="suave" role="status"></p><p id="vacio" data-js hidden>Ningún caso coincide.</p>
<div class="sala"><nav id="lista" aria-label="Casos"></nav><div>${casos.map(caso).join('')}</div></div>
<h2>El interrogatorio</h2><details><summary>Ver las ${PREGUNTAS.length} preguntas y sus respuestas</summary><table><tr><th>Pregunta</th><th>Respuesta</th><th>Por qué</th></tr>${PREGUNTAS.map(p => fila(p, j)).join('')}</table></details>
<h2>Límites de este juicio</h2><ul>${[...(j.limites ?? []), ...sin.map(s => `Sala ${s.n} sin leer entera: ${s.archivos.map(a => a.ruta).join(', ')}`)].map(l => `<li>${e(l)}</li>`).join('')}<li>Lo hizo una IA y puede equivocarse. Para un sitio con pagos o datos delicados, consulta también a un profesional.</li><li>La nota sale de la falla abierta más grave: F crítica, D alta, C media, B baja, A ninguna encontrada.</li><li>Esta acta explica cómo atacar el sitio: no la publiques.</li></ul>
</main><script>${js}</script></body></html>`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [archivo, raiz, reparto] = process.argv.slice(2);
  if (!archivo) { console.error('Uso: node acta.mjs juicio.json [carpeta del proyecto] [plan.json]'); process.exit(1); }
  const plan = reparto && JSON.parse(readFileSync(reparto, 'utf8'));
  const j = JSON.parse(readFileSync(archivo, 'utf8')), malo = revisar(j, raiz);
  if (malo.length) { console.error('El acta no se escribió. Corrige esto:\n- ' + malo.join('\n- ')); process.exit(1); }
  const sale = join(dirname(resolve(archivo)), 'acta.html'), n = nota(j, plan);
  writeFileSync(sale, html(j, plan));
  console.log(`Nota ${n.letra}${n.provisional ? ' (provisional)' : ''}, ${n.abiertas.length} fallas abiertas. Citas comprobadas.\n${sale}`);
}

// node prueba.mjs  -> comprueba los dos programas de la skill, sin internet
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PREGUNTAS, citaMala, html, nota, revisar } from './skills/juzga-tu-web/scripts/acta.mjs';
import { repartir } from './skills/juzga-tu-web/scripts/repartir.mjs';
import { mirar } from './skills/juzga-tu-web/scripts/mirar.mjs';
import { guardar, correr } from './skills/juzga-tu-web/scripts/guardias.mjs';
import { enfrentar } from './skills/juzga-tu-web/scripts/dos-clientes.mjs';

const d = mkdtempSync(join(tmpdir(), 'juicio-'));
writeFileSync(join(d, 'a.js'), 'uno\ndos\nconst CLAVE = "sk_live_123456789";\n' + 'x\n'.repeat(20) + 'fin');
assert.equal(citaMala({ archivo: 'a.js', linea: 3, cita: 'const CLAVE = "sk_…"' }, d), '');
assert.match(citaMala({ archivo: 'a.js', linea: 20, cita: 'const CLAVE' }, d), /no está/);
assert.match(citaMala({ archivo: 'a.js', linea: 532, cita: 'x' }, d), /líneas/);
assert.match(citaMala({ archivo: 'a.js', linea: 3, cita: '…' }, d), /falta/);
assert.match(citaMala({ archivo: '../../otro.js', linea: 1, cita: 'x' }, d), /no existe|fuera/);

const c = { titulo: '<script>alert(1)</script>', ambito: 6, gravedad: 'alta', veredicto: 'probable', acusacion: 'a', defensa: 'd', arreglo: 'r', lugares: [{ archivo: 'a.js', linea: 3, cita: 'CLAVE' }] };
const j = { sitio: 'S', casos: [c], respuestas: PREGUNTAS.map(p => p.id === '6a' ? { id: p.id, respuesta: 'no', caso: 1 } : { id: p.id, respuesta: 'no aplica', nota: 'n' }) };
assert.deepEqual(revisar(j, d), []);
assert.equal(nota(j).letra, 'D');
const pagina = html({ ...j, casos: [{ ...c, acusacion: '"><script>alert(2)</script>' }] });
assert.equal(pagina.match(/<script/g).length, 1, 'el acta no puede tener XSS');
assert.equal(revisar({ ...j, casos: [{ ...c, veredicto: 'demostrada' }] }, d).length, 1);
assert.equal(revisar({ ...j, casos: [{ ...c, cerrada: true }] }, d).length, 1);
assert.equal(nota({ ...j, casos: [{ ...c, cerrada: true }] }).letra, 'A');
assert.deepEqual(revisar({ ...j, casos: [{ ...c, cerrada: true, cierre: '403', lugares: [{ archivo: 'a.js', linea: 3, cita: 'ya no está' }] }] }, d), []);
assert.equal(revisar({ ...j, respuestas: j.respuestas.slice(1) }, d).length, 1);
const cambia = r => ({ ...j, respuestas: j.respuestas.map(x => x.id === '1a' ? { id: '1a', ...r } : x) });
assert.equal(revisar(cambia({ respuesta: 'si' }), d).length, 1, 'un «si» sin cita no vale');
assert.equal(revisar(cambia({ respuesta: 'si', lugares: [{ archivo: 'a.js', linea: 1, cita: 'inventada' }] }), d).length, 1);
assert.equal(revisar(cambia({ respuesta: 'no', caso: 9 }), d).length, 1);
assert(nota(cambia({ respuesta: 'no se sabe', nota: 'n' })).provisional);

const g = join(d, 'grande'); mkdirSync(join(g, 'rutas'), { recursive: true }); mkdirSync(join(g, 'node_modules'));
for (let i = 0; i < 30; i++) writeFileSync(join(g, 'rutas', `r${i}.js`), 'x\n');
writeFileSync(join(g, 'largo.py'), 'x\n'.repeat(4000)); writeFileSync(join(g, '.env'), 'CLAVE=1'); writeFileSync(join(g, 'node_modules', 'z.js'), 'x');
const plan = repartir(g), leidos = plan.salas.flatMap(s => s.archivos.map(a => a.ruta));
assert.equal(leidos.length, 31); assert.equal(new Set(leidos).size, 31); assert(plan.salas.every(s => s.archivos.length <= 12));
assert(plan.fuera.some(f => f.ruta === '.env'));
assert(nota({ ...j, salas_leidas: [1] }, plan).provisional && !nota({ ...j, salas_leidas: plan.salas.map(s => s.n) }, plan).provisional);

const sitio = seguro => createServer((q, r) => {
  if (seguro) { r.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'"); r.setHeader('X-Content-Type-Options', 'nosniff'); return r.end('<h1>portada para todo</h1>'); }
  r.setHeader('Set-Cookie', 's=1'); r.setHeader('Access-Control-Allow-Origin', q.headers.origin ?? '*'); r.setHeader('Access-Control-Allow-Credentials', 'true');
  r.end({ '/': '<script src="/app.js"></script>', '/app.js': 'const k="sk_live_abcdefghijk"', '/.env': 'CLAVE=1', '/.git/HEAD': 'ref: refs/heads/main' }[q.url] ?? 'Traceback (most recent call last)');
});
const ver = async seguro => { const s = sitio(seguro); await new Promise(ok => s.listen(0, '127.0.0.1', ok)); try { return (await mirar(`http://127.0.0.1:${s.address().port}`)).resultados; } finally { s.close(); s.closeAllConnections(); } };
const mal = (await ver(false)).filter(x => x.estado === 'falla').map(x => x.que).join('\n');
for (const t of ['CSP', 'nosniff', 'marco', 'CORS', '/.env', '/.git/HEAD', 'Stripe', 'internos']) assert(mal.includes(t), `no vio: ${t}`);
assert(!mal.includes('abcdefghijk'), 'no debe repetir la clave');
assert.deepEqual((await ver(true)).filter(x => x.estado === 'falla'), []);
// Ataques guardados: solo los demostrados o cerrados, con su señal.
const jg = { sitio: 'S', casos: [
  { titulo: 'abierta', gravedad: 'alta', veredicto: 'demostrada', prueba: { orden: 'echo ROTO', senal: 'ROTO' } },
  { titulo: 'cerrada', gravedad: 'alta', veredicto: 'demostrada', cerrada: true, cierre: '403', prueba: { orden: 'echo ok', senal: 'NUNCA' } },
  { titulo: 'sin prueba', gravedad: 'baja', veredicto: 'probable' } ] };
const gd = guardar(jg);
assert.equal(gd.guardias.length, 2, 'guarda solo las que tienen ataque');
const rc = await correr(gd);
assert.equal(rc.find(r => r.titulo === 'abierta').entra, true, 'la señal sigue -> abierta');
assert.equal(rc.find(r => r.titulo === 'cerrada').entra, false, 'la señal no está -> cerrada');

// Dos clientes: Ana no debe ver la marca de Beto; cuando la ve, es fuga con prueba lista.
const cfg = { base: 'http://x', login: { ruta: '/e' }, clientes: [
  { nombre: 'Ana', datos: { u: 'ana' } }, { nombre: 'Beto', datos: { u: 'beto' } } ],
  pruebas: [ { ruta: '/p/2', dueno: 'Beto', marca: 'beto@ej.com' }, { ruta: '/p/1', dueno: 'Ana', marca: 'ana@ej.com' } ] };
let paso = 0;
const falso = async (url, opc) => {
  if (url.endsWith('/e')) return { status: 200, headers: new Map([['set-cookie', `s=${++paso};Path=/`]]) };
  const cookie = opc.headers.cookie;
  // /p/2 es de Beto; lo pide Ana (su galleta). El servidor malo no revisa dueño: entrega la marca.
  const cuerpo = url.endsWith('/p/2') ? 'hola beto@ej.com' : '403';
  return { status: url.endsWith('/p/2') ? 200 : 403, text: async () => cuerpo };
};
const hall = await enfrentar(cfg, falso);
const fuga = hall.find(h => h.ruta === '/p/2');
assert.equal(fuga.entra, true); assert.equal(fuga.intruso, 'Ana'); assert.equal(fuga.prueba.senal, 'beto@ej.com');
assert.equal(hall.find(h => h.ruta === '/p/1').entra, false);

console.log('Todo bien');

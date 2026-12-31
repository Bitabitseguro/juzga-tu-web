// Mira desde afuera un sitio propio, con unas 15 visitas normales. No ataca ni envía datos. Uso: node mirar.mjs https://mi-sitio.com --es-mio
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const CLAVES = [[/sk_live_\w{8,}/, 'clave secreta de Stripe'], [/\bAKIA[0-9A-Z]{16}\b/, 'clave de AWS'], [/\bgh[pousr]_\w{30,}/, 'clave de GitHub'], [/\bsk-(ant|proj)-[\w-]{16,}/, 'clave de un modelo de IA'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'llave privada'], [/\bAIza[\w-]{35}/, 'clave de Google: puede ser pública, revisa que esté restringida a tu sitio']];
// Se reconoce por el contenido: muchos sitios responden 200 con su portada a cualquier dirección.
const OLVIDADOS = [['/.env', /^\s*(export\s+)?[A-Z][A-Z0-9_]+\s*=/m], ['/.git/HEAD', /^ref: refs\//], ['/.git/config', /^\[core\]/m], ['/phpinfo.php', /PHP Version/], ['/backup.sql', /(INSERT INTO|CREATE TABLE)/i]];

export async function mirar(direccion) {
  const r = [], di = (estado, que) => r.push({ estado, que });
  const pide = async (u, h = {}) => {
    const x = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'juzga-tu-web', ...h } });
    let t = ''; const d = new TextDecoder(); // tope de 3 MB por archivo
    if (x.body) for await (const p of x.body) { t += d.decode(p, { stream: true }); if (t.length > 3e6) break; }
    return { x, t };
  };
  let u = new URL(direccion), p = await pide(u, { Origin: 'https://otro-sitio.invalid' });
  const simple = h => h.replace(/^www\./, '');
  for (let i = 0; i < 4 && p.x.status >= 300 && p.x.status < 400 && p.x.headers.get('location'); i++) {
    const v = new URL(p.x.headers.get('location'), u);
    if (simple(v.hostname) !== simple(u.hostname)) { di('mirar', `Manda a otro sitio, ${v.hostname}: ahí no entré`); break; }
    u = v; p = await pide(u, { Origin: 'https://otro-sitio.invalid' });
  }
  const h = p.x.headers, html = p.t, local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  if (!p.x.ok) di('mirar', `La portada respondió ${p.x.status}: lo que sigue puede estar incompleto`);

  if (!local) {
    if (u.protocol !== 'https:') di('falla', 'El sitio se abre sin cifrar (http)');
    else {
      try {
        const s = await pide(`http://${u.hostname}/`);
        di(s.x.headers.get('location')?.startsWith('https:') ? 'bien' : 'falla', 'La dirección http pasa a https');
      } catch { di('mirar', 'La dirección http no respondió'); }
      di(h.has('strict-transport-security') ? 'bien' : 'falla', 'Obliga al navegador a usar https (HSTS)');
    }
  }
  const csp = h.get('content-security-policy') ?? '';
  di(csp ? 'bien' : 'falla', 'Limita de dónde salen los scripts (CSP)');
  di(/nosniff/i.test(h.get('x-content-type-options')) ? 'bien' : 'falla', 'No deja adivinar tipos de archivo (nosniff)');
  di(/frame-ancestors/i.test(csp) || h.has('x-frame-options') ? 'bien' : 'falla', 'No deja que otro sitio la meta en un marco');
  if (/\d/.test(h.get('server') ?? '') || h.has('x-powered-by')) di('mirar', `Cuenta qué programa usa: ${[h.get('server'), h.get('x-powered-by')].filter(Boolean).join(', ')}`);
  if (h.get('access-control-allow-origin') === 'https://otro-sitio.invalid') di(h.get('access-control-allow-credentials') === 'true' ? 'falla' : 'mirar', 'Acepta pedidos desde cualquier otro sitio (CORS)');
  for (const c of h.getSetCookie()) {
    const faltan = ['HttpOnly', ...(local ? [] : ['Secure']), 'SameSite'].filter(k => !new RegExp(`;\\s*${k}`, 'i').test(c));
    di(faltan.length ? 'mirar' : 'bien', `Galleta «${c.split('=')[0]}»${faltan.length ? ` sin ${faltan.join(', ')}` : ' protegida'}`);
  }
  for (const [ruta, señal] of OLVIDADOS) {
    try { const a = await pide(new URL(ruta, u)); if (a.x.ok && señal.test(a.t) && (ruta.endsWith('.php') || !/^\s*</.test(a.t))) di('falla', `Cualquiera puede abrir ${ruta}`); }
    catch { di('mirar', `${ruta} no respondió`); }
  }
  const scripts = [...html.matchAll(/<script[^>]+src=["']([^"']+)/gi)].map(m => { try { return new URL(m[1].replaceAll('&amp;', '&'), u); } catch { return null; } }).filter(s => s?.origin === u.origin);
  const textos = [['la portada', html]];
  for (const s of scripts.slice(0, 5)) try { textos.push([s.pathname, (await pide(s)).t]); } catch { di('mirar', `${s.pathname} no respondió`); }
  if (scripts.length > 5) di('mirar', `Solo leí 5 de ${scripts.length} scripts`);
  for (const [donde, t] of textos) for (const [re, que] of CLAVES) { const m = t.match(re); if (m) di(que.includes('puede') ? 'mirar' : 'falla', `En ${donde} hay una ${que} (empieza por ${m[0].slice(0, 7)}…)`); }
  const raro = await pide(new URL('/juzga-tu-web-no-existe', u)).catch(() => null);
  if (raro && /(Traceback \(most recent|at \S+ \(\S+:\d+:\d+\)|Stack trace:|Werkzeug Debugger|DEBUG = True)/.test(raro.t)) di('falla', 'La página de error muestra datos internos');
  return { direccion: u.href, resultados: r };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const dir = process.argv[2];
  if (!/^https?:\/\//.test(dir ?? '') || !process.argv.includes('--es-mio')) { console.error('Uso: node mirar.mjs https://mi-sitio.com --es-mio\nSolo para un sitio tuyo o con permiso.'); process.exit(1); }
  try {
    const { direccion, resultados } = await mirar(dir);
    console.log(direccion);
    for (const k of ['falla', 'mirar', 'bien']) for (const x of resultados.filter(y => y.estado === k)) console.log(`${k.toUpperCase().padEnd(6)} ${x.que}`);
    console.log('\nFALLA aquí quiere decir «no cumple»: la gravedad la decide el juicio.');
  } catch (err) { console.error(`No pude abrir ${dir}: ${err.cause?.code ?? err.message}`); process.exit(1); }
}

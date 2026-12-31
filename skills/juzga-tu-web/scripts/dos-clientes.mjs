// Dos clientes enfrentados: crea a Ana y a Beto y mira si uno ve o toca lo del otro.
// Es la falla más común y la que un lector solo no ve: no hay línea mala, falta la comprobación
// del dueño. Lo demuestra sin adivinar: pide el recurso de Beto con la sesión de Ana y busca la
// marca de Beto en la respuesta. Solo contra una copia local tuya, con datos inventados.
//   node dos-clientes.mjs enfrenta.json
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Entra como un cliente y devuelve su galleta de sesión. `login` dice ruta y campos; cada copia
// local es distinta, así que el juicio llena enfrenta.json a la medida del sitio.
async function entrar(base, login, quien, traer) {
  const r = await traer(base + login.ruta, {
    method: 'POST',
    headers: { 'content-type': login.json ? 'application/json' : 'application/x-www-form-urlencoded' },
    body: login.json ? JSON.stringify(quien.datos) : new URLSearchParams(quien.datos),
    redirect: 'manual',
  });
  const galleta = (r.headers.get('set-cookie') ?? '').split(';')[0];
  if (!galleta) throw new Error(`${quien.nombre} no pudo entrar (${r.status})`);
  return galleta;
}

export async function enfrentar(cfg, traer = fetch) {
  const base = cfg.base.replace(/\/$/, '');
  const sesion = {};
  for (const quien of cfg.clientes) sesion[quien.nombre] = await entrar(base, cfg.login, quien, traer);
  const hallazgos = [];
  // Cada prueba: una ruta de un dueño, y la marca que solo debería ver ese dueño.
  for (const p of cfg.pruebas) {
    const dueno = p.dueno, otro = cfg.clientes.find(c => c.nombre !== dueno)?.nombre;
    const r = await traer(base + p.ruta, { headers: { cookie: sesion[otro] }, redirect: 'manual' });
    const cuerpo = await r.text();
    const entra = r.status < 300 && cuerpo.includes(p.marca);
    hallazgos.push({
      ruta: p.ruta, dueno, intruso: otro,
      entra,
      // La prueba es que llegó un 200 CON la marca del otro: no es una sospecha, es una fuga real.
      prueba: entra
        ? { orden: `GET ${p.ruta} con la sesión de ${otro}`, senal: p.marca, respuesta: `${r.status}, apareció «${p.marca}» (de ${dueno})` }
        : { respuesta: `${r.status}, sin la marca de ${dueno}: bien` },
    });
  }
  return hallazgos;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const archivo = process.argv[2];
  if (!archivo) { console.error('Uso: node dos-clientes.mjs enfrenta.json'); process.exit(1); }
  const fugas = (await enfrentar(JSON.parse(readFileSync(archivo, 'utf8')))).filter(h => h.entra);
  for (const h of fugas) console.log(`FUGA  ${h.intruso} leyó ${h.ruta} de ${h.dueno}`);
  console.log(fugas.length ? `\n${fugas.length} fugas entre clientes. Cópialas al juicio como ámbito 2.` : '\nNinguno vio lo del otro.');
}

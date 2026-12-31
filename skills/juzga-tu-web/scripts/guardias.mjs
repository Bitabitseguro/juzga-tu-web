// Ataques guardados: cada falla demostrada queda como una prueba que se repite.
// Si un cambio vuelve a abrirla, se nota. Solo corre contra una copia local tuya.
//   node guardias.mjs guardar juicio.json [guardias.json]   -> saca los ataques demostrados
//   node guardias.mjs correr guardias.json                  -> los repite y dice cuáles siguen abiertas
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const corre = promisify(execFile);

// Una guardia nace de un caso con ataque ejecutado: la orden, y la señal que prueba que entró.
// `señal` es un pedazo de la respuesta que SOLO aparece cuando el ataque funciona (un dato ajeno,
// un 200 donde debería haber un 403, la caída). Sin señal clara, usamos la respuesta entera.
export function guardar(juicio) {
  const guardias = [];
  for (const c of juicio.casos ?? []) {
    if (!c.prueba?.orden || (c.veredicto !== 'demostrada' && !c.cerrada)) continue;
    guardias.push({
      titulo: c.titulo,
      gravedad: c.gravedad,
      orden: c.prueba.orden,
      senal: c.prueba.senal ?? c.prueba.respuesta,
      // Mientras siga abierta, la señal aparece. Cuando se arregla, desaparece.
      espera: c.cerrada ? 'cerrada' : 'abierta',
    });
  }
  return { sitio: juicio.sitio, fecha: juicio.fecha, guardias };
}

// Corre una orden de shell y dice si la señal aparece. La orden la escribió el juicio contra una
// copia local; no se pasa texto de nadie de fuera.
async function unaGuardia(g) {
  let salida;
  try {
    const r = await corre(process.env.SHELL || 'bash', ['-c', g.orden], { timeout: 15000, maxBuffer: 4 << 20 });
    salida = r.stdout + r.stderr;
  } catch (e) {
    // Si la orden tumbó al servidor (una caída demostrada), el error ES la señal.
    salida = (e.stdout ?? '') + (e.stderr ?? '') + ' ' + (e.code ?? '') + ' ' + (e.message ?? '');
  }
  const partes = String(g.senal).split('…').map(s => s.trim()).filter(Boolean);
  const entra = partes.length > 0 && partes.every(p => salida.includes(p));
  // Abierta de verdad = la señal sigue ahí. Cerrada = ya no.
  return { ...g, entra, bien: entra === (g.espera === 'abierta') ? false : true };
}

export async function correr(doc) {
  const res = [];
  for (const g of doc.guardias) res.push(await unaGuardia(g));
  return res;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [modo, archivo, salida] = process.argv.slice(2);
  if (modo === 'guardar' && archivo) {
    const doc = guardar(JSON.parse(readFileSync(archivo, 'utf8')));
    const sale = salida ?? archivo.replace(/juicio\.json$/, 'guardias.json').replace(/\.json$/, '.guardias.json');
    writeFileSync(sale, JSON.stringify(doc, null, 1));
    console.log(`${doc.guardias.length} ataques guardados en ${sale}.`);
  } else if (modo === 'correr' && archivo) {
    const res = await correr(JSON.parse(readFileSync(archivo, 'utf8')));
    const abiertas = res.filter(r => r.entra);
    for (const r of res) console.log(`${r.entra ? 'SIGUE ABIERTA' : 'ya no entra  '}  [${r.gravedad}] ${r.titulo}`);
    console.log(`\n${abiertas.length} de ${res.length} ataques todavía entran.`);
    process.exit(abiertas.length ? 1 : 0); // sirve para la CI: rojo si una falla volvió
  } else {
    console.error('Uso:\n  node guardias.mjs guardar juicio.json [guardias.json]\n  node guardias.mjs correr guardias.json');
    process.exit(1);
  }
}

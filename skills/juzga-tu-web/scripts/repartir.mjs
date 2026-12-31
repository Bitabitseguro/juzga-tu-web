// Reparte un proyecto en salas para que ningún archivo quede sin leer. Solo lee. Uso: node repartir.mjs CARPETA [plan.json]
import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX_ARCHIVOS = 12, MAX_LINEAS = 1500;
const CARPETAS = /(^|\/)(node_modules|\.git|dist|build|out|vendor|\.venv|venv|__pycache__|\.next|\.nuxt|coverage|target)(\/|$)/;
const CODIGO = new Set('.js .mjs .cjs .jsx .ts .tsx .vue .svelte .astro .html .htm .ejs .hbs .pug .njk .twig .py .rb .erb .php .java .kt .cs .cshtml .go .rs .scala .ex .exs .lua .pl .sh .ps1 .bat .sql .prisma .graphql .gql .proto .rules .yml .yaml .json .toml .ini .conf .xml .tf .gradle'.split(' '));
const NOMBRES = /^(Dockerfile|Caddyfile|Procfile|Makefile|\.htaccess|_headers|_redirects|requirements.*\.txt)$/i;
const BLOQUEO = /^(package-lock\.json|npm-shrinkwrap\.json|composer\.lock|pnpm-lock\.yaml)$|\.min\.(js|css)$|\.map$/i;

function rutas(raiz) {
  try {
    const arriba = execFileSync('git', ['-C', raiz, 'rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    if (realpathSync(arriba) === realpathSync(raiz)) return execFileSync('git', ['-C', raiz, 'ls-files', '-coz', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1e8 }).split('\0').filter(Boolean);
  } catch { /* no usa Git */ }
  const r = [], entra = d => { for (const x of readdirSync(join(raiz, d), { withFileTypes: true })) { const p = d ? `${d}/${x.name}` : x.name; if (x.isDirectory()) { if (!CARPETAS.test(p)) entra(p); } else r.push(p); } };
  entra(''); return r;
}

export function repartir(raiz) {
  const archivos = [], fuera = [];
  for (const ruta of [...new Set(rutas(raiz))].sort()) {
    const nombre = basename(ruta), no = motivo => fuera.push({ ruta, motivo });
    let s; try { s = lstatSync(join(raiz, ruta)); } catch { continue; } // borrado, pero Git todavía lo nombra
    if (CARPETAS.test(ruta)) no('dependencia o archivo generado');
    else if (s.isSymbolicLink()) no('enlace: mira a dónde apunta antes de seguirlo');
    else if (!s.isFile()) no('no es un archivo común');
    else if (/^\.env/.test(nombre)) no('puede tener claves: comprueba que no esté publicado ni en Git, sin copiar su contenido');
    else if (BLOQUEO.test(nombre)) no('bloqueo o código comprimido: se mira en dependencias');
    else if (!CODIGO.has(extname(nombre).toLowerCase()) && !NOMBRES.test(nombre)) no('no es código');
    else if (s.size > 400_000) no('muy grande: míralo aparte');
    else archivos.push({ ruta, lineas: readFileSync(join(raiz, ruta), 'utf8').split('\n').length });
  }
  const salas = []; let sala = null;
  for (const a of archivos) {
    const lineas = sala?.archivos.reduce((t, x) => t + x.lineas, 0) ?? 0;
    const otra = sala && dirname(a.ruta) !== dirname(sala.archivos.at(-1).ruta) && (sala.archivos.length >= MAX_ARCHIVOS / 2 || lineas >= MAX_LINEAS / 2);
    if (!sala || otra || sala.archivos.length >= MAX_ARCHIVOS || lineas + a.lineas > MAX_LINEAS) salas.push(sala = { n: salas.length + 1, archivos: [] });
    sala.archivos.push(a);
  }
  return { archivos: archivos.length, lineas: archivos.reduce((t, a) => t + a.lineas, 0), salas, fuera };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [raiz, sale] = process.argv.slice(2);
  if (!raiz) { console.error('Uso: node repartir.mjs CARPETA [plan.json]'); process.exit(1); }
  const p = repartir(raiz), n = p.salas.length;
  if (sale) writeFileSync(sale, JSON.stringify(p, null, 1));
  console.log(`${p.archivos} archivos, ${p.lineas} líneas, ${n} salas.`);
  for (const s of p.salas) console.log(`  Sala ${s.n}: ${s.archivos.length} archivos, ${s.archivos.reduce((t, a) => t + a.lineas, 0)} líneas (${s.archivos[0].ruta} … ${s.archivos.at(-1).ruta})`);
  const raros = p.fuera.filter(f => !/^no es código|^dependencia/.test(f.motivo));
  if (raros.length) console.log('Fuera de las salas, para mirar aparte:\n' + raros.slice(0, 20).map(f => `  ${f.ruta}: ${f.motivo}`).join('\n'));
  console.log(n <= 1 ? 'Alcanza con el juicio rápido.' : `Juicio a fondo: unos ${n + Math.ceil(n / 10) + Math.ceil(n / 3) + 1} ayudantes (${n} salas, careo, defensa y variantes).`);
}

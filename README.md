# Juzga tu web

Una skill gratuita, en español, que lleva a juicio la seguridad de **tu propio sitio**. No entrega una lista de sospechas: acusa, defiende, prueba y da un veredicto.

![Un acta con nota F, el conteo de fallas y el primer caso](img/acta.jpg)

1. **Encuentra.** Recorre 16 ámbitos y contesta 27 preguntas sobre tu código. Para decir «esto está protegido» tiene que citar la línea que lo protege, y un programa comprueba que esa línea exista.
2. **Muestra.** Hace el ataque en una copia, en tu computadora y con datos inventados, y guarda qué respondió.
3. **Juzga.** Antes de culpar, intenta desmentir cada falla. Al final pone una nota, de la A a la F, y ordena qué arreglar primero.
4. **Vuelve a juzgar.** Después de cada arreglo repite el mismo ataque. Si ya no entra, cierra el caso.

## El acta se usa, no solo se lee

- **Filtra** por ámbito, gravedad o palabra.
- **¿Y si arreglo esta?** Marca una falla y mira cómo cambiaría la nota. Así sabes por dónde empezar.
- **Copia el pedido** para que una IA arregle esa falla y repita el ataque.
- **Juega de jurado.** Tapa los veredictos, vota caso por caso y compara.

Es un solo archivo, funciona sin internet y no envía nada. Prueba el [acta de ejemplo](ejemplo/acta.html): descárgala y ábrela en tu navegador.

## Dos juicios

| | Rápido | A fondo |
|---|---|---|
| Para | Un proyecto pequeño o una primera mirada | Varios módulos, clientes o dinero |
| Quién lee | Una IA, de corrido | Un ayudante por sala, para que ningún archivo quede sin leer |
| Quién defiende | La misma IA | Otro ayudante, que no ve la explicación ni la gravedad |
| Además | | Cruza dudas entre salas, compara todas las entradas, busca el mismo error en otros lados y une fallas pequeñas |
| Gasto | Bajo | Varias veces más. Te dice cuántos ayudantes usará y espera tu sí |

También puede juzgar solo un cambio: «juzga lo que cambié en esta rama».

## Instalar

Necesitas [Claude Code](https://claude.com/claude-code), [Git](https://git-scm.com) y [Node](https://nodejs.org) 20 o más nuevo. Antes de instalar esta skill, o cualquier otra, **ábrela y léela**: son textos y tres programas cortos.

Lo más corto, en cualquier sistema:

```
npx skills add Bitabitseguro/juzga-tu-web -g -a claude-code
```

En Windows, escríbelo en **Símbolo del sistema**: PowerShell suele bloquear `npx` con el aviso «la ejecución de scripts está deshabilitada». El `-g` la deja lista para todos tus proyectos; sin él, queda solo en la carpeta donde estés. Si dice «Git was not found», falta instalar Git.

Ese instalador es de [skills.sh](https://www.skills.sh/docs) y cuenta las instalaciones de forma anónima. Si prefieres copiarla a mano, en Windows (PowerShell):

```powershell
git clone https://github.com/Bitabitseguro/juzga-tu-web "$HOME\juzga-tu-web"
```

```powershell
New-Item -ItemType Directory -Force "$HOME\.claude\skills" | Out-Null; Copy-Item -Recurse "$HOME\juzga-tu-web\skills\juzga-tu-web" "$HOME\.claude\skills\"
```

En Mac o Linux:

```bash
git clone https://github.com/Bitabitseguro/juzga-tu-web ~/juzga-tu-web
mkdir -p ~/.claude/skills && cp -r ~/juzga-tu-web/skills/juzga-tu-web ~/.claude/skills/
```

## Usar

Abre Claude Code y escribe, con tu ruta:

```
Juzga la seguridad de mi sitio. El código es mío y está en C:\ruta\de\mi-proyecto
```

Te va a pedir permiso antes de encender algo. Si prefieres que solo lea, dilo: las fallas saldrán como «probables».

¿Solo tienes la dirección publicada? Dale la dirección y confirma que es tuya. Hace unas 15 visitas normales y mira cabeceras, galletas, archivos olvidados y claves a la vista. Desde afuera se ve mucho menos que con el código.

**Para practicar:** pídele que juzgue la carpeta `ejemplo/veterinaria`, sin mostrarle el acta. Ese programa necesita Node 24 o más nuevo. No publiques ese programa: tiene fallas a propósito.

## Qué revisa

Entrada y sesiones · Permisos · Inyección · Código en el navegador (XSS) · Pedidos falsificados (CSRF y CORS) · Secretos · Datos personales · Archivos · Visitas del servidor (SSRF y webhooks) · Reglas del negocio · Dependencias · Configuración · Caídas · Registros · Funciones con IA · API y tiempo real

## Qué probamos

El 30 de diciembre de 2026, con Gemini 3.8 Flash leyendo el código sin ejecutarlo. Dos programas con fallas que ya conocíamos:

| | Pedido normal | Con la skill |
|---|---|---|
| Página de 248 líneas, 8 fallas | 5 a 6 (3 intentos) | **8** (2 intentos) |
| API en Python, 11 fallas | 7 (3 intentos) | **9 a 10** (3 intentos) |
| Lo que escribe la IA | 2.000 a 4.000 tokens | 7.000 a 12.000 tokens |

- **Es una prueba nuestra y favorable:** mejoramos la skill mirando qué se le escapaba en esos dos programas. En otro sitio puede ir peor.
- **Con programas que la skill nunca había visto** (dos páginas de unas 800 líneas): el juicio rápido encontró la falla que conocíamos en una, igual que el pedido normal. En la otra, que ya había resistido nuestros ataques, el pedido normal acusó 5 fallas, con 1 o 2 «altas». El juicio a fondo acusó 4 y su defensa descartó 2; quedaron una media y una baja. Eso último es **un solo intento**.
- El filtro de Gemini rechazó varios pedidos, uno de ellos sobre la página de la tabla. No los contamos.
- Los ataques del acta de ejemplo sí se ejecutaron, y dos fallas se arreglaron y se volvieron a atacar.
- **El juicio rápido completo, dentro de Claude Code** (un solo intento, con la página de 248 líneas y sin mostrarle el acta): tardó 6 minutos y medio, atacó una copia y cubrió las 11 fallas que conocíamos, agrupadas en 9 casos. Halló además otra forma de tumbar la página. Puso D y no F, porque calificó de «alta» la clave de fábrica; después de eso aclaramos la regla y no la hemos vuelto a medir. La nota puede cambiar de un juicio a otro.
- **No está probado:** el juicio a fondo en un proyecto grande. A fondo, Gemini solo terminó 2 de 11 intentos: bloqueó casi todos los demás.

## Límites

- «No encontré fallas» no significa que no haya. Si tu sitio maneja pagos o datos delicados, busca también a un profesional.
- Tu código se envía a la empresa de la IA que uses.
- El acta explica cómo atacar tu sitio: no la subas a internet.
- Úsala solo en sitios tuyos o con permiso.

## Lo que le sumamos

- **Ataques que quedan guardados.** Cada falla demostrada se vuelve una prueba que repites con un comando (`guardias.mjs`). Si un cambio futuro reabre una falla ya cerrada, te avisa; sirve en la CI.
- **Dos clientes enfrentados.** Crea a Ana y a Beto y comprueba si uno puede leer o tocar lo del otro (`dos-clientes.mjs`). Un repaso línea por línea suele no verlo. La idea la vimos antes en otra skill de seguridad, gauntlet.
- **Pagos y bots de Latinoamérica.** Avisos de pago de Wompi y Mercado Pago sin firma o sin revisar el monto, bots de WhatsApp, y bases de Supabase o Firebase abiertas (`references/pagos-latam.md`). Las firmas salieron de la documentación oficial.

## ¿Es como la de Cloudflare?

No. [security-audit](https://github.com/cloudflare/security-audit-skill) cubre mucho más: programas de escritorio, nube, memoria, protocolos y dependencias, con decenas de ayudantes en proyectos grandes. De ella aprendimos a repartir el código, cruzar las dudas y verificar aparte. Esta se queda en sitios web, está en español y termina en un acta que entiende cualquiera. Para un sistema grande usa la de ellos, o las dos. En [audita-tu-codigo](https://github.com/Bitabitseguro/audita-tu-codigo) contamos cuánto nos costó.

¿Quieres comparar skills de seguridad con el mismo rasero? El [marcador de seguridad](https://github.com/Bitabitseguro/marcador-seguridad) es un banco de pruebas abierto: programas con fallas y sanos, y un puntero que mide detección y falsas alarmas.

## Para cambiar algo

Las preguntas están en `references/interrogatorio.json`, los ámbitos en `references/ambitos.md`, el juicio grande en `references/a-fondo.md` y el diseño del acta en `assets/`. Después de editar: `node prueba.mjs`

¿Encontraste una falla que se le escapó? Abre un *issue* con un ejemplo inventado, nunca con datos de tu sitio.

## Licencia

MIT. Hecha por [Bit a Bit Seguro](https://www.youtube.com/@bitabitseguro).

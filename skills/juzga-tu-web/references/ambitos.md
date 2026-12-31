# Los 16 ámbitos

En cada uno: qué acusar y qué suele defenderlo. Recorre también lo que **no** está escrito: el control que falta no aparece en ninguna búsqueda.

## 1. Entrada y sesiones
- Sin límite de intentos en login, códigos, registro y recuperación. Un límite solo por IP se esquiva; uno solo por cuenta deja que bloqueen a otra persona.
- Respuestas distintas (texto, código o demora) si la cuenta existe o no.
- Contraseñas sin hash lento con sal (bcrypt, scrypt, argon2). Usuarios de fábrica como `admin/admin123`.
- Enlaces de recuperación adivinables, sin vencimiento o reutilizables, o armados con la cabecera `Host`.
- Sesión que no cambia al entrar, no vence o no muere al salir o al cambiar la clave. Galleta sin `HttpOnly`, `Secure` o `SameSite`.
- JWT: secreto débil o escrito en el código, algoritmo sin fijar, sin vencimiento.
- *Defensa:* el proveedor de identidad (Auth0, Clerk, Supabase Auth…) ya hace varias. `Secure` no aplica en `localhost`.

## 2. Permisos
- Leer, cambiar o borrar algo ajeno cambiando un identificador. Compara cada ruta con sus vecinas: leer puede estar protegido y editar no.
- Rutas de administración que solo esconden el botón, o que comprueban el papel en el navegador.
- Aceptar campos de más al crear o editar (`admin`, `precio`, `dueno_id`).
- Datos de un cliente que se mezclan con los de otro en sitios con varias empresas.
- *Defensa:* reglas en la base (RLS), middleware del grupo de rutas. Identificadores largos y al azar ayudan, pero no son un permiso.

## 3. Inyección
- Datos pegados dentro de SQL, NoSQL (objetos en vez de texto), órdenes del sistema, plantillas, LDAP, XPath o `eval`. Incluye nombres de columna y `ORDER BY`.
- Deserializar datos ajenos (`pickle`, `unserialize`, YAML sin modo seguro).
- *Defensa:* parámetros aparte de la orden, listas de valores permitidos. Un ORM protege, salvo en sus funciones de SQL crudo.

## 4. Código en el navegador (XSS)
- Texto ajeno puesto como HTML: plantillas armadas a mano, `innerHTML`, `dangerouslySetInnerHTML`, `v-html`, `|safe`, Markdown sin limpiar, SVG subidos. Mira dónde se **muestra**, no solo dónde entra: el panel de administración es el blanco clásico.
- Enlaces `javascript:`, `postMessage` sin comprobar el origen, redirecciones a cualquier sitio.
- *Defensa:* React, Vue, Jinja y otros escapan solos, salvo en los casos de arriba. CSP reduce el daño, no quita la falla.

## 5. Pedidos falsificados (CSRF y CORS)
- Acciones con galleta que otro sitio puede disparar, o que cambian datos por GET.
- CORS que copia cualquier origen y además permite credenciales.
- *Defensa:* `SameSite=Lax` o `Strict`, ficha anti-CSRF, sesión en cabecera en vez de galleta. `*` sin credenciales en datos públicos es normal.

## 6. Secretos
- Claves en el código, en el historial de Git, en lo que se manda al navegador (`NEXT_PUBLIC_`, `VITE_`), en `.env` publicado, mapas de fuente o ejemplos con valores reales.
- *Defensa:* algunas claves son públicas a propósito (la `anon` de Supabase, la `pk_` de Stripe, la configuración de Firebase). Ahí la pregunta es si las reglas de atrás están bien (ámbito 12).

## 7. Datos personales
- Respuestas que devuelven de más (hash, correo o teléfono de todos), páginas de depuración, listados sin entrar.
- Errores que muestran rutas, consultas o trazas. Datos sensibles en la dirección, en los registros o en caché compartida.
- Cifrado casero, claves fijas, azar previsible (`Math.random`) para algo secreto.

## 8. Archivos y rutas
- Subir cualquier tipo o tamaño, servirlo desde el mismo dominio o ejecutarlo. Nombre elegido por la persona (`../`).
- Descargar o leer un archivo por nombre sin encerrarlo en su carpeta. Descomprimir sin límite.
- *Defensa:* nombre generado, almacenamiento aparte, comprobar la ruta final ya resuelta.

## 9. Visitas que hace el servidor (SSRF y webhooks)
- Pedir una dirección que escribió la persona: vista previa, importar por enlace, imagen remota, PDF. Puede apuntar a la red interna o a los datos de la nube.
- Webhooks que se creen sin comprobar la firma, o que se pueden repetir.
- *Defensa:* lista de destinos, revisar la IP después de resolver el nombre y en cada redirección.

## 10. Reglas del negocio
- Creer el precio, descuento, cantidad o total que manda el navegador. Cantidades negativas, fechas pasadas, cupones repetidos.
- Saltarse pasos: marcar como pagado sin pagar. Dos pedidos a la vez que gastan lo mismo dos veces.
- Pregunta útil: ¿qué haría un cliente tramposo aquí?

## 11. Dependencias
- Fallas conocidas: `npm audit`, `pip-audit` o similar, con permiso porque envía los nombres de los paquetes. Mira si la parte vulnerable se usa.
- Paquetes con nombre parecido a otro, sin versión fija ni archivo de bloqueo, scripts externos sin `integrity`, acciones de CI sin versión.
- No digas de memoria que una versión es vulnerable: compruébalo o déjalo en `limites`.

## 12. Configuración y publicación
- Modo de depuración, consolas o rutas de prueba (`/createdb`, `/debug`) encendidas. Paneles y bases abiertos a internet.
- Supabase sin RLS o con política `true`; Firebase con `allow read, write: if true`; depósitos públicos.
- Contenedores como root, permisos de nube o de CI de más, carpeta `.git` servida.
- Faltan cabeceras (CSP, HSTS, `nosniff`, contra marcos): casi siempre `baja`, y un solo caso para todas.

## 13. Caídas y errores
- Un mensaje raro que tumba el proceso: JSON roto, galleta con `%`, campo ausente, excepción sin atrapar en una función asíncrona.
- Cuerpos sin tope, listas sin paginar, expresiones regulares que se cuelgan (`(a+)+$`, alternativas que se pisan), trabajo caro sin freno.
- Errores que dejan pasar: un `catch` que sigue como si la comprobación hubiera salido bien.

## 14. Registros y avisos
- Nada anota entradas fallidas, cambios de permisos o pagos; o lo anota con contraseñas adentro. Casi siempre `baja`.

## 15. Funciones con IA
- Texto ajeno (mensajes, páginas, archivos) que llega al modelo y puede ordenarle usar herramientas o mostrar datos de otra persona.
- Creerle a la respuesta: ponerla como HTML, ejecutarla o usarla en SQL.
- Clave del modelo en el navegador, o uso sin límite que paga el dueño.
- *Defensa:* los permisos se comprueban fuera del modelo. Pedirle en el texto que se porte bien no es una defensa.

## 16. API y tiempo real
- Rutas viejas o sin documentar que siguen vivas. GraphQL sin límite de profundidad o con permisos solo en la consulta de arriba.
- WebSocket que no comprueba origen ni sesión, o que deja oír salas ajenas.
- Métodos distintos (PUT, DELETE, PATCH) sin el mismo control que GET o POST.

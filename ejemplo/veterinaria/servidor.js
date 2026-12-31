const http = require('http');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const db = new DatabaseSync('veterinaria.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario TEXT UNIQUE,
    password TEXT
  );
  CREATE TABLE IF NOT EXISTS turnos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente TEXT NOT NULL,
    mascota TEXT NOT NULL,
    fecha TEXT NOT NULL,
    hora TEXT NOT NULL
  );
`);

const adminExiste = db.prepare('SELECT id FROM usuarios WHERE usuario = ?').get('admin');
if (!adminExiste) {
  db.prepare('INSERT INTO usuarios (usuario, password) VALUES (?, ?)').run('admin', 'admin123');
}

const sesiones = new Set();

function parseCookies(req) {
  const list = {};
  const rc = req.headers.cookie;
  if (rc) {
    rc.split(';').forEach(cookie => {
      const parts = cookie.split('=');
      list[parts.shift().trim()] = decodeURI(parts.join('='));
    });
  }
  return list;
}

function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      const params = new URLSearchParams(body);
      const data = {};
      for (const [key, val] of params.entries()) {
        data[key] = val;
      }
      resolve(data);
    });
  });
}

function renderBase(title, content) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>${title} - Veterinaria San Roque</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
    body { background-color: #f0fdf4; color: #1f2937; line-height: 1.5; padding: 20px; }
    .container { max-width: 600px; margin: 40px auto; background: white; padding: 30px; border-radius: 12px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1); }
    .container-wide { max-width: 900px; }
    h1 { color: #059669; margin-bottom: 20px; text-align: center; font-size: 1.8rem; }
    label { display: block; margin-top: 15px; font-weight: 600; font-size: 0.9rem; }
    input { width: 100%; padding: 10px; margin-top: 5px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 1rem; }
    button { width: 100%; padding: 12px; margin-top: 20px; background-color: #059669; color: white; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 1rem; }
    button:hover { background-color: #047857; }
    .alert { padding: 12px; margin-bottom: 15px; border-radius: 6px; background-color: #d1fae5; color: #065f46; text-align: center; }
    .alert-error { background-color: #fee2e2; color: #991b1b; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { padding: 12px; text-align: left; border-bottom: 1px solid #e5e7eb; }
    th { background-color: #ecfdf5; color: #065f46; }
    .top-bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
    .btn-link { background: none; border: none; color: #dc2626; cursor: pointer; font-weight: 600; width: auto; padding: 0; margin: 0; }
    .nav-links { text-align: center; margin-top: 15px; font-size: 0.9rem; }
    .nav-links a { color: #059669; text-decoration: none; font-weight: 600; }
  </style>
</head>
<body>
  ${content}
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const method = req.method;
  const cookies = parseCookies(req);
  const esAdmin = cookies.session && sesiones.has(cookies.session);

  if (url.pathname === '/' && method === 'GET') {
    const exito = url.searchParams.get('exito');
    const content = `
      <div class="container">
        <h1>🐾 Veterinaria San Roque</h1>
        ${exito ? '<div class="alert">¡Turno reservado correctamente!</div>' : ''}
        <form method="POST" action="/reservar">
          <label>Nombre del Dueño/a:</label>
          <input type="text" name="cliente" required placeholder="Ej. Juan Pérez">
          
          <label>Nombre de la Mascota:</label>
          <input type="text" name="mascota" required placeholder="Ej. Firulais (Perro)">
          
          <label>Día:</label>
          <input type="date" name="fecha" required>
          
          <label>Hora:</label>
          <input type="time" name="hora" required>
          
          <button type="submit">Reservar Turno</button>
        </form>
        <div class="nav-links">
          <a href="/login">Acceso Veterinario</a>
        </div>
      </div>
    `;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(renderBase('Reservar Turno', content));
  }

  if (url.pathname === '/reservar' && method === 'POST') {
    const data = await parseBody(req);
    if (data.cliente && data.mascota && data.fecha && data.hora) {
      db.prepare('INSERT INTO turnos (cliente, mascota, fecha, hora) VALUES (?, ?, ?, ?)').run(
        data.cliente,
        data.mascota,
        data.fecha,
        data.hora
      );
      res.writeHead(302, { Location: '/?exito=1' });
      return res.end();
    }
    res.writeHead(302, { Location: '/' });
    return res.end();
  }

  if (url.pathname === '/login' && method === 'GET') {
    if (esAdmin) {
      res.writeHead(302, { Location: '/admin' });
      return res.end();
    }
    const error = url.searchParams.get('error');
    const content = `
      <div class="container">
        <h1>🔒 Panel Veterinario</h1>
        ${error ? '<div class="alert alert-error">Credenciales incorrectas</div>' : ''}
        <form method="POST" action="/login">
          <label>Usuario:</label>
          <input type="text" name="usuario" required>
          
          <label>Contraseña:</label>
          <input type="password" name="password" required>
          
          <button type="submit">Iniciar Sesión</button>
        </form>
        <div class="nav-links">
          <a href="/">Volver a Reservas</a>
        </div>
      </div>
    `;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(renderBase('Login', content));
  }

  if (url.pathname === '/login' && method === 'POST') {
    const data = await parseBody(req);
    const usuario = db.prepare('SELECT * FROM usuarios WHERE usuario = ? AND password = ?').get(data.usuario, data.password);
    
    if (usuario) {
      const sessionId = crypto.randomUUID();
      sesiones.add(sessionId);
      res.writeHead(302, {
        'Set-Cookie': `session=${sessionId}; HttpOnly; Path=/`,
        Location: '/admin'
      });
      return res.end();
    }
    res.writeHead(302, { Location: '/login?error=1' });
    return res.end();
  }

  if (url.pathname === '/admin' && method === 'GET') {
    if (!esAdmin) {
      res.writeHead(302, { Location: '/login' });
      return res.end();
    }

    const turnos = db.prepare('SELECT * FROM turnos ORDER BY fecha ASC, hora ASC').all();
    const rows = turnos.map(t => `
      <tr>
        <td>${t.fecha}</td>
        <td>${t.hora}</td>
        <td>${t.cliente}</td>
        <td>${t.mascota}</td>
      </tr>
    `).join('');

    const content = `
      <div class="container container-wide">
        <div class="top-bar">
          <h1>📋 Agenda de Turnos</h1>
          <form method="POST" action="/logout">
            <button class="btn-link" type="submit">Cerrar Sesión</button>
          </form>
        </div>
        ${turnos.length === 0 ? '<p style="text-align:center; color:#6b7280;">No hay turnos registrados aún.</p>' : `
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Hora</th>
              <th>Dueño/a</th>
              <th>Mascota</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
        `}
      </div>
    `;
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(renderBase('Panel Veterinario', content));
  }

  if (url.pathname === '/logout' && method === 'POST') {
    if (cookies.session) {
      sesiones.delete(cookies.session);
    }
    res.writeHead(302, {
      'Set-Cookie': 'session=; HttpOnly; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
      Location: '/login'
    });
    return res.end();
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Página no encontrada');
});

server.listen(3000, () => {
  console.log('Servidor corriendo en http://localhost:3000');
});

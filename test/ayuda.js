// Utilidades compartidas por las pruebas: reinicia la base de pruebas y levanta la aplicación.
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/cellmy_test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'clave-de-pruebas-larga-123456';
process.env.PAGO_MODO = 'simulado';
process.env.COSTO_ENVIO = '18000';

const fs = require('fs');
const path = require('path');
const http = require('http');
const pool = require('../src/db');
const app = require('../src/app');

async function reiniciarBase() {
  const raiz = path.join(__dirname, '..', 'db');
  // schema.sql incluye el borrado y la creación de tablas; seed.sql carga los datos de prueba
  await pool.query(fs.readFileSync(path.join(raiz, 'schema.sql'), 'utf8'));
  await pool.query(fs.readFileSync(path.join(raiz, 'seed.sql'), 'utf8'));
}

async function iniciarServidor() {
  const servidor = http.createServer(app);
  await new Promise((r) => servidor.listen(0, r));
  const base = `http://localhost:${servidor.address().port}`;
  return { base, cerrar: () => new Promise((r) => servidor.close(r)) };
}

async function pedir(base, ruta, { metodo = 'GET', cuerpo, token } = {}) {
  const cabeceras = { 'Content-Type': 'application/json' };
  if (token) cabeceras.Authorization = 'Bearer ' + token;
  const res = await fetch(base + ruta, { method: metodo, headers: cabeceras, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const datos = await res.json().catch(() => ({}));
  return { status: res.status, datos };
}

module.exports = { reiniciarBase, iniciarServidor, pedir, pool };

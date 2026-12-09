const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { reiniciarBase, iniciarServidor, pedir, pool } = require('./ayuda');

let srv;
const correo = `recupera${Date.now()}@correo.com`;
let idCliente;
const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

before(async () => {
  await reiniciarBase();
  srv = await iniciarServidor();
  const r = await pedir(srv.base, '/api/auth/registro', { metodo: 'POST', cuerpo: { nombre: 'Recupera', correo, password: 'claveVieja1' } });
  assert.equal(r.status, 201);
  idCliente = (await pool.query('SELECT id_cliente FROM cliente WHERE correo = $1', [correo])).rows[0].id_cliente;
});
after(async () => { await srv.cerrar(); await pool.end(); });

test('la solicitud responde igual exista o no la cuenta', async () => {
  const existe = await pedir(srv.base, '/api/auth/olvide', { metodo: 'POST', cuerpo: { correo } });
  const noExiste = await pedir(srv.base, '/api/auth/olvide', { metodo: 'POST', cuerpo: { correo: 'nadie@correo.com' } });
  assert.equal(existe.status, 200);
  assert.equal(noExiste.status, 200);
  assert.equal(existe.datos.mensaje, noExiste.datos.mensaje);
});

test('un token válido cambia la contraseña y solo puede usarse una vez', async () => {
  const token = 'token-de-prueba-valido';
  await pool.query("INSERT INTO recuperacion_clave (id_cliente, token_hash, expira) VALUES ($1, $2, NOW() + INTERVAL '30 minutes')", [idCliente, hash(token)]);

  const ok = await pedir(srv.base, '/api/auth/restablecer', { metodo: 'POST', cuerpo: { token, password: 'claveNueva2026' } });
  assert.equal(ok.status, 200);

  const login = await pedir(srv.base, '/api/auth/login', { metodo: 'POST', cuerpo: { correo, password: 'claveNueva2026' } });
  assert.equal(login.status, 200);

  const repetido = await pedir(srv.base, '/api/auth/restablecer', { metodo: 'POST', cuerpo: { token, password: 'otraClave999' } });
  assert.equal(repetido.status, 400);
});

test('un token vencido no sirve', async () => {
  const token = 'token-de-prueba-vencido';
  await pool.query("INSERT INTO recuperacion_clave (id_cliente, token_hash, expira) VALUES ($1, $2, NOW() - INTERVAL '1 minute')", [idCliente, hash(token)]);
  const r = await pedir(srv.base, '/api/auth/restablecer', { metodo: 'POST', cuerpo: { token, password: 'claveNueva2026' } });
  assert.equal(r.status, 400);
});

test('una contraseña nueva demasiado corta se rechaza', async () => {
  const r = await pedir(srv.base, '/api/auth/restablecer', { metodo: 'POST', cuerpo: { token: 'x', password: 'corta' } });
  assert.equal(r.status, 400);
});

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { reiniciarBase, iniciarServidor, pedir, pool } = require('./ayuda');

let srv;
let clienteToken;
let adminToken;
let idDireccion;
const correo = `prueba${Date.now()}@correo.com`;

before(async () => {
  await reiniciarBase();
  srv = await iniciarServidor();
  // Administrador de prueba (el script crear-admin hace lo mismo en producción)
  const hash = await bcrypt.hash('ClaveAdmin2026', 10);
  await pool.query(
    "INSERT INTO usuario_administrativo (id_rol, nombre, correo, password_hash) VALUES ((SELECT id_rol FROM rol WHERE nombre = 'Administrador'), 'Prueba', 'admin@prueba.com', $1)",
    [hash]
  );
});
after(async () => { await srv.cerrar(); await pool.end(); });

test('el cliente se registra y recibe sesión', async () => {
  const r = await pedir(srv.base, '/api/auth/registro', { metodo: 'POST', cuerpo: { nombre: 'Ana Prueba', correo, password: 'clave12345' } });
  assert.equal(r.status, 201);
  assert.ok(r.datos.token);
  clienteToken = r.datos.token;
});

test('no se puede registrar dos veces el mismo correo', async () => {
  const r = await pedir(srv.base, '/api/auth/registro', { metodo: 'POST', cuerpo: { nombre: 'Otra', correo, password: 'clave12345' } });
  assert.equal(r.status, 409);
});

test('el inicio de sesión rechaza una contraseña incorrecta', async () => {
  const r = await pedir(srv.base, '/api/auth/login', { metodo: 'POST', cuerpo: { correo, password: 'mala-clave' } });
  assert.equal(r.status, 401);
});

test('el cliente agrega una dirección y un producto al carrito', async () => {
  const d = await pedir(srv.base, '/api/cuenta/direcciones', { metodo: 'POST', token: clienteToken,
    cuerpo: { direccion: 'Calle 10 # 5-23', ciudad: 'Tocaima', departamento: 'Cundinamarca', telefono_contacto: '3000000000' } });
  assert.equal(d.status, 201);
  idDireccion = d.datos.id;
  const v = await pedir(srv.base, '/api/carrito/items', { metodo: 'POST', token: clienteToken, cuerpo: { id_variante: 1, cantidad: 2 } });
  assert.equal(v.status, 201);
  assert.equal(v.datos.items[0].cantidad, 2);
});

test('el carrito no permite más unidades que el stock', async () => {
  const r = await pedir(srv.base, '/api/carrito/items', { metodo: 'POST', token: clienteToken, cuerpo: { id_variante: 1, cantidad: 500 } });
  assert.equal(r.status, 409);
});

test('la compra queda pendiente de pago, reserva el carrito y no descuenta stock todavía', async () => {
  const antes = (await pool.query('SELECT stock FROM variante_producto WHERE id_variante = 1')).rows[0].stock;
  const r = await pedir(srv.base, '/api/pedidos', { metodo: 'POST', token: clienteToken,
    cuerpo: { id_direccion: idDireccion, tipo_documento: 'Cédula de ciudadanía', numero_documento: '1023456789', medio_pago: 'transferencia' } });
  assert.equal(r.status, 201);
  assert.equal(r.datos.estado, 'pendiente');
  const despues = (await pool.query('SELECT stock FROM variante_producto WHERE id_variante = 1')).rows[0].stock;
  assert.equal(despues, antes);
  const carrito = await pedir(srv.base, '/api/carrito', { token: clienteToken });
  assert.equal(carrito.datos.items.length, 0);
});

test('un medio de pago no válido se rechaza', async () => {
  await pedir(srv.base, '/api/carrito/items', { metodo: 'POST', token: clienteToken, cuerpo: { id_variante: 1, cantidad: 1 } });
  const r = await pedir(srv.base, '/api/pedidos', { metodo: 'POST', token: clienteToken,
    cuerpo: { id_direccion: idDireccion, tipo_documento: 'NIT', numero_documento: '900123456', medio_pago: 'otro' } });
  assert.equal(r.status, 400);
});

test('un cliente no puede entrar al panel administrativo', async () => {
  const r = await pedir(srv.base, '/api/admin/pedidos', { token: clienteToken });
  assert.equal(r.status, 403);
});

test('el administrador avanza el pedido en orden y no puede saltar etapas', async () => {
  const login = await pedir(srv.base, '/api/admin/login', { metodo: 'POST', cuerpo: { correo: 'admin@prueba.com', password: 'ClaveAdmin2026' } });
  assert.equal(login.status, 200);
  adminToken = login.datos.token;
  const { rows } = await pool.query('SELECT MAX(id_pedido) AS id FROM pedido');
  const id = rows[0].id;

  // El administrador confirma el pago recibido por WhatsApp: ahora sí se descuenta el stock
  const stockAntes = (await pool.query('SELECT stock FROM variante_producto WHERE id_variante = 1')).rows[0].stock;
  const conf = await pedir(srv.base, `/api/admin/pedidos/${id}/confirmar-pago`, { metodo: 'PATCH', token: adminToken });
  assert.equal(conf.status, 200);
  assert.equal(conf.datos.estado, 'pagado');
  const stockDespues = (await pool.query('SELECT stock FROM variante_producto WHERE id_variante = 1')).rows[0].stock;
  assert.equal(stockDespues, stockAntes - 2); // el pedido de prueba tiene 2 unidades
  const dobleConfirmacion = await pedir(srv.base, `/api/admin/pedidos/${id}/confirmar-pago`, { metodo: 'PATCH', token: adminToken });
  assert.equal(dobleConfirmacion.status, 409);

  const salto = await pedir(srv.base, `/api/admin/pedidos/${id}/estado`, { metodo: 'PATCH', token: adminToken, cuerpo: { estado: 'enviado' } });
  assert.equal(salto.status, 409);

  for (const estado of ['en_proceso', 'enviado', 'entregado']) {
    const r = await pedir(srv.base, `/api/admin/pedidos/${id}/estado`, { metodo: 'PATCH', token: adminToken, cuerpo: { estado } });
    assert.equal(r.status, 200);
    assert.equal(r.datos.estado, estado);
  }
  const guia = (await pool.query('SELECT numero_guia FROM pedido WHERE id_pedido = $1', [id])).rows[0].numero_guia;
  assert.match(guia, /^IR-\d{8}$/);
});

test('el cliente ve el estado final de su pedido', async () => {
  const r = await pedir(srv.base, '/api/pedidos', { token: clienteToken });
  assert.equal(r.status, 200);
  assert.equal(r.datos[0].estado, 'entregado');
});

test('el administrador escribe la guía y el cliente la ve en su pedido', async () => {
  const { rows } = await pool.query('SELECT MAX(id_pedido) AS id FROM pedido');
  const id = rows[0].id;
  const r = await pedir(srv.base, `/api/admin/pedidos/${id}/guia`, { metodo: 'PATCH', token: adminToken, cuerpo: { numero_guia: 'IR-99887766' } });
  assert.equal(r.status, 200);
  const cliente = await pedir(srv.base, `/api/pedidos/${id}`, { token: clienteToken });
  assert.equal(cliente.datos.numero_guia, 'IR-99887766');
});

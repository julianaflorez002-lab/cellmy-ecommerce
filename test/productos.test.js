const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { reiniciarBase, iniciarServidor, pedir, pool } = require('./ayuda');

let srv, token, idCategoria, idProducto;
const ref = `TEST-${Date.now()}`;

before(async () => {
  await reiniciarBase();
  srv = await iniciarServidor();
  const hash = await bcrypt.hash('ClaveAdmin2026', 10);
  await pool.query("INSERT INTO usuario_administrativo (id_rol, nombre, correo, password_hash) VALUES ((SELECT id_rol FROM rol WHERE nombre = 'Administrador'), 'Prueba', 'admin@prueba.com', $1)", [hash]);
  token = (await pedir(srv.base, '/api/admin/login', { metodo: 'POST', cuerpo: { correo: 'admin@prueba.com', password: 'ClaveAdmin2026' } })).datos.token;
  idCategoria = (await pool.query("SELECT id_categoria FROM categoria WHERE nombre = 'Celulares'")).rows[0].id_categoria;
});
after(async () => { await srv.cerrar(); await pool.end(); });

const cuerpoValido = () => ({
  nombre: 'Celular de prueba', referencia: ref, marca: 'Marca', id_categoria: idCategoria, precio_base: 500000,
  precio_anterior: '', estado: 'activo', descripcion: 'Equipo de prueba', proveedores: [],
  variantes: [{ sku: `${ref}-NG`, color: 'Negro', capacidad_almacenamiento: '128 GB', stock: 5, precio_adicional: 0, codigo_siigo: '0901' }],
});

test('el administrador crea un producto con su variante', async () => {
  const r = await pedir(srv.base, '/api/admin/productos', { metodo: 'POST', token, cuerpo: cuerpoValido() });
  assert.equal(r.status, 201);
  idProducto = r.datos.id;
  const det = await pedir(srv.base, `/api/admin/productos/${idProducto}`, { token });
  assert.equal(det.status, 200);
  assert.equal(det.datos.variantes.length, 1);
  assert.equal(det.datos.variantes[0].stock, 5);
});

test('no se puede repetir la referencia', async () => {
  const r = await pedir(srv.base, '/api/admin/productos', { metodo: 'POST', token, cuerpo: cuerpoValido() });
  assert.equal(r.status, 409);
});

test('se rechazan datos inválidos con un mensaje claro', async () => {
  const malo = { ...cuerpoValido(), referencia: `${ref}-2`, precio_base: -5, variantes: [{ sku: '', stock: -1 }] };
  const r = await pedir(srv.base, '/api/admin/productos', { metodo: 'POST', token, cuerpo: malo });
  assert.equal(r.status, 400);
  assert.match(r.datos.error, /precio/i);
  assert.match(r.datos.error, /SKU/);
});

test('editar cambia el precio y el stock sin perder la variante', async () => {
  const actual = (await pedir(srv.base, `/api/admin/productos/${idProducto}`, { token })).datos;
  const cambio = { ...cuerpoValido(), referencia: ref, precio_base: 480000, precio_anterior: 550000,
    variantes: [{ ...actual.variantes[0], stock: 9 }] };
  const r = await pedir(srv.base, `/api/admin/productos/${idProducto}`, { metodo: 'PUT', token, cuerpo: cambio });
  assert.equal(r.status, 200);
  const despues = (await pedir(srv.base, `/api/admin/productos/${idProducto}`, { token })).datos;
  assert.equal(despues.precio_base, 480000);
  assert.equal(despues.variantes.length, 1);
  assert.equal(despues.variantes[0].id, actual.variantes[0].id);
  assert.equal(despues.variantes[0].stock, 9);
});

test('un cliente no puede crear productos', async () => {
  const r = await pedir(srv.base, '/api/admin/productos', { metodo: 'POST', cuerpo: cuerpoValido() });
  assert.equal(r.status, 401);
});

test('una variante ya vendida no se puede quitar', async () => {
  const idVariante = (await pool.query('SELECT id_variante FROM variante_producto WHERE id_producto = $1 LIMIT 1', [idProducto])).rows[0].id_variante;
  let pedido = (await pool.query('SELECT id_pedido FROM pedido LIMIT 1')).rows[0];
  if (!pedido) {
    // Crea un pedido mínimo para probar la protección
    const cli = (await pool.query("INSERT INTO cliente (nombre, correo, password_hash) VALUES ('X', 'x@prueba.com', 'h') RETURNING id_cliente")).rows[0];
    const dir = (await pool.query("INSERT INTO direccion_cliente (id_cliente, direccion, ciudad, departamento, telefono_contacto) VALUES ($1,'d','c','d','1') RETURNING id_direccion", [cli.id_cliente])).rows[0];
    pedido = (await pool.query("INSERT INTO pedido (id_cliente, id_direccion, subtotal, total) VALUES ($1,$2,1,1) RETURNING id_pedido", [cli.id_cliente, dir.id_direccion])).rows[0];
  }
  await pool.query('INSERT INTO detalle_pedido (id_pedido, id_variante, cantidad, precio_unitario, subtotal) VALUES ($1, $2, 1, 1, 1)', [pedido.id_pedido, idVariante]);
  const cambio = { ...cuerpoValido(), referencia: ref, variantes: [{ sku: `${ref}-NUEVA`, stock: 1 }] };
  const r = await pedir(srv.base, `/api/admin/productos/${idProducto}`, { metodo: 'PUT', token, cuerpo: cambio });
  assert.equal(r.status, 409);
});

test('se puede eliminar un producto que nunca se vendió', async () => {
  const r = await pedir(srv.base, '/api/admin/productos', { metodo: 'POST', token, cuerpo: { ...cuerpoValido(), referencia: `${ref}-DEL`, variantes: [{ sku: `${ref}-DEL`, stock: 1 }] } });
  assert.equal(r.status, 201);
  const borrar = await pedir(srv.base, `/api/admin/productos/${r.datos.id}`, { metodo: 'DELETE', token });
  assert.equal(borrar.status, 200);
});

test('el administrador crea una categoría y un proveedor, y no se repite la categoría', async () => {
  const cat = await pedir(srv.base, '/api/admin/categorias', { metodo: 'POST', token, cuerpo: { nombre: `Accesorios ${ref}`, descripcion: 'Prueba' } });
  assert.equal(cat.status, 201);
  const repetida = await pedir(srv.base, '/api/admin/categorias', { metodo: 'POST', token, cuerpo: { nombre: `Accesorios ${ref}` } });
  assert.equal(repetida.status, 409);
  const pr = await pedir(srv.base, '/api/admin/proveedores', { metodo: 'POST', token, cuerpo: { nombre: `Proveedor ${ref}`, correo: 'ventas@proveedor.com' } });
  assert.equal(pr.status, 201);
  const malo = await pedir(srv.base, '/api/admin/proveedores', { metodo: 'POST', token, cuerpo: { nombre: 'Prov', correo: 'no-es-correo' } });
  assert.equal(malo.status, 400);
});

test('se editan categorías y proveedores', async () => {
  const cat = await pedir(srv.base, '/api/admin/categorias', { metodo: 'POST', token, cuerpo: { nombre: `Editable ${ref}` } });
  const cambio = await pedir(srv.base, `/api/admin/categorias/${cat.datos.id}`, { metodo: 'PUT', token, cuerpo: { nombre: `Editada ${ref}`, descripcion: 'nueva' } });
  assert.equal(cambio.status, 200);
  const pr = await pedir(srv.base, '/api/admin/proveedores', { metodo: 'POST', token, cuerpo: { nombre: `Prov ${ref}` } });
  const pc = await pedir(srv.base, `/api/admin/proveedores/${pr.datos.id}`, { metodo: 'PUT', token, cuerpo: { nombre: `Prov editado ${ref}`, telefono: '3001112233', estado: 'inactivo' } });
  assert.equal(pc.status, 200);
});

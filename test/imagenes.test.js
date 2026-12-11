const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { reiniciarBase, iniciarServidor, pedir, pool } = require('./ayuda');

let srv, token, idProducto;
// Imagen PNG de 1×1 píxel
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

before(async () => {
  await reiniciarBase();
  srv = await iniciarServidor();
  const hash = await bcrypt.hash('ClaveAdmin2026', 10);
  await pool.query("INSERT INTO usuario_administrativo (id_rol, nombre, correo, password_hash) VALUES ((SELECT id_rol FROM rol WHERE nombre = 'Administrador'), 'Prueba', 'admin@prueba.com', $1)", [hash]);
  token = (await pedir(srv.base, '/api/admin/login', { metodo: 'POST', cuerpo: { correo: 'admin@prueba.com', password: 'ClaveAdmin2026' } })).datos.token;
  idProducto = (await pool.query('SELECT id_producto FROM producto ORDER BY id_producto LIMIT 1')).rows[0].id_producto;
});
after(async () => { await srv.cerrar(); await pool.end(); });

test('la primera foto queda como principal y se puede ver en la página', async () => {
  const r = await pedir(srv.base, `/api/admin/productos/${idProducto}/imagenes`, { metodo: 'POST', token, cuerpo: { imagen: PNG } });
  assert.equal(r.status, 201);
  assert.equal(r.datos.principal, true);
  const imagen = await fetch(`${srv.base}/api/imagenes/${r.datos.id}`);
  assert.equal(imagen.status, 200);
  assert.equal(imagen.headers.get('content-type'), 'image/png');
});

test('el catálogo muestra la foto principal de cada producto', async () => {
  const r = await pedir(srv.base, `/api/productos?limite=50`);
  const producto = r.datos.productos.find((p) => p.id === idProducto);
  assert.ok(producto.imagen_id);
  const sinFoto = r.datos.productos.find((p) => p.id !== idProducto);
  assert.equal(sinFoto.imagen_id, null);
});

test('una segunda foto no reemplaza a la principal, y se puede cambiar', async () => {
  const dos = await pedir(srv.base, `/api/admin/productos/${idProducto}/imagenes`, { metodo: 'POST', token, cuerpo: { imagen: PNG } });
  assert.equal(dos.datos.principal, false);
  const cambio = await pedir(srv.base, `/api/admin/imagenes/${dos.datos.id}/principal`, { metodo: 'PATCH', token });
  assert.equal(cambio.status, 200);
  const marcadas = (await pool.query('SELECT COUNT(*)::int AS n FROM imagen_producto WHERE id_producto = $1 AND principal = TRUE', [idProducto])).rows[0].n;
  assert.equal(marcadas, 1);
});

test('se rechazan formatos no válidos y fotos demasiado grandes', async () => {
  const texto = await pedir(srv.base, `/api/admin/productos/${idProducto}/imagenes`, { metodo: 'POST', token, cuerpo: { imagen: 'data:text/plain;base64,aGk=' } });
  assert.equal(texto.status, 400);
  const grande = 'data:image/png;base64,' + Buffer.alloc(320 * 1024, 1).toString('base64');
  const r = await pedir(srv.base, `/api/admin/productos/${idProducto}/imagenes`, { metodo: 'POST', token, cuerpo: { imagen: grande } });
  assert.equal(r.status, 400);
});

test('al eliminar la principal, otra foto la reemplaza', async () => {
  const principal = (await pool.query('SELECT id_imagen FROM imagen_producto WHERE id_producto = $1 AND principal = TRUE', [idProducto])).rows[0].id_imagen;
  const r = await pedir(srv.base, `/api/admin/imagenes/${principal}`, { metodo: 'DELETE', token });
  assert.equal(r.status, 200);
  const restante = (await pool.query('SELECT COUNT(*)::int AS n FROM imagen_producto WHERE id_producto = $1 AND principal = TRUE', [idProducto])).rows[0].n;
  assert.equal(restante, 1);
  const gone = await fetch(`${srv.base}/api/imagenes/${principal}`);
  assert.equal(gone.status, 404);
});

test('un cliente no puede subir fotos', async () => {
  const r = await pedir(srv.base, `/api/admin/productos/${idProducto}/imagenes`, { metodo: 'POST', cuerpo: { imagen: PNG } });
  assert.equal(r.status, 401);
});

test('el administrador sube, reemplaza y quita la imagen de la página principal', async () => {
  const sube = await pedir(srv.base, '/api/admin/sitio/imagenes/banner-principal', { metodo: 'PUT', token, cuerpo: { imagen: PNG } });
  assert.equal(sube.status, 200);
  const ver = await fetch(`${srv.base}/api/sitio/imagenes/banner-principal`);
  assert.equal(ver.status, 200);
  assert.equal(ver.headers.get('content-type'), 'image/png');
  const mal = await pedir(srv.base, '/api/admin/sitio/imagenes/otra-cosa', { metodo: 'PUT', token, cuerpo: { imagen: PNG } });
  assert.equal(mal.status, 400);
  await pedir(srv.base, '/api/admin/sitio/imagenes/banner-principal', { metodo: 'DELETE', token });
  const sinImagen = await fetch(`${srv.base}/api/sitio/imagenes/banner-principal`);
  assert.equal(sinImagen.status, 404);
});

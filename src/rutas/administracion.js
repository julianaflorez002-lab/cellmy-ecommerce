// Datos para las pantallas del panel administrativo (según el prototipo de Figma).
const express = require('express');
const pool = require('../db');
const { requiere } = require('../servicios/sesion');

const router = express.Router();
const auth = requiere('admin');
// Estados que cuentan como venta confirmada
const VENTA = "('pagado','en_proceso','enviado','entregado')";

// Indicadores del dashboard, ventas por semana, productos más vistos y pedidos recientes
router.get('/admin/resumen', auth, async (req, res, next) => {
  try {
    const kpi = await pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM pedido WHERE date_trunc('month', fecha_pedido) = date_trunc('month', NOW())) AS pedidos_mes,
        (SELECT COALESCE(SUM(total),0)::float8 FROM pedido
          WHERE date_trunc('month', fecha_pedido) = date_trunc('month', NOW()) AND estado IN ${VENTA}) AS ventas_mes,
        (SELECT COUNT(*)::int FROM producto WHERE estado = 'activo') AS productos_activos,
        (SELECT COUNT(*)::int FROM variante_producto v JOIN producto p ON p.id_producto = v.id_producto
          WHERE v.stock <= 3 AND p.estado = 'activo') AS stock_bajo`);

    const semanas = await pool.query(`
      SELECT to_char(s, 'DD/MM') AS semana, valor FROM (
        SELECT date_trunc('week', fecha_pedido) AS s, SUM(total)::float8 AS valor
          FROM pedido
         WHERE fecha_pedido >= date_trunc('week', NOW()) - INTERVAL '5 weeks' AND estado IN ${VENTA}
         GROUP BY 1) t
       ORDER BY s`);

    const vistos = await pool.query(`
      SELECT p.nombre, COUNT(i.id_interaccion)::int AS vistas
        FROM interaccion_producto i JOIN producto p ON p.id_producto = i.id_producto
       WHERE i.tipo = 'visualizacion'
       GROUP BY p.nombre ORDER BY vistas DESC LIMIT 5`);

    const recientes = await pool.query(`
      SELECT p.id_pedido AS id, to_char(p.fecha_pedido, 'DD/MM/YYYY') AS fecha, c.nombre AS cliente,
             p.total::float8 AS total, p.medio_pago, p.estado
        FROM pedido p JOIN cliente c ON c.id_cliente = p.id_cliente
       ORDER BY p.fecha_pedido DESC LIMIT 5`);

    res.json({ kpi: kpi.rows[0], ventas_semana: semanas.rows, mas_vistos: vistos.rows, pedidos_recientes: recientes.rows });
  } catch (err) { next(err); }
});

// Productos con su categoría, stock total y proveedores
router.get('/admin/productos', auth, async (req, res, next) => {
  try {
    const q = req.query.q ? String(req.query.q).trim() : null;
    const { rows } = await pool.query(`
      SELECT p.id_producto AS id, p.nombre, p.referencia, c.nombre AS categoria,
             p.precio_base::float8 AS precio, p.estado,
             (SELECT COUNT(*)::int FROM variante_producto v WHERE v.id_producto = p.id_producto) AS variantes,
             (SELECT COALESCE(SUM(v.stock),0)::int FROM variante_producto v WHERE v.id_producto = p.id_producto) AS stock,
             (SELECT COALESCE(STRING_AGG(pr.nombre, ', '), '') FROM producto_proveedor pp
                JOIN proveedor pr ON pr.id_proveedor = pp.id_proveedor WHERE pp.id_producto = p.id_producto) AS proveedores
        FROM producto p JOIN categoria c ON c.id_categoria = p.id_categoria
       WHERE ($1::text IS NULL OR p.nombre ILIKE '%' || $1 || '%' OR p.referencia ILIKE '%' || $1 || '%')
       ORDER BY p.nombre`, [q]);
    res.json(rows);
  } catch (err) { next(err); }
});

// Activar o desactivar un producto
router.patch('/admin/productos/:id/estado', auth, async (req, res, next) => {
  try {
    const estado = String(req.body.estado || '');
    if (!['activo', 'inactivo'].includes(estado)) return res.status(400).json({ error: 'Estado no válido' });
    const { rows } = await pool.query(
      'UPDATE producto SET estado = $2 WHERE id_producto = $1 RETURNING id_producto AS id, estado',
      [Number.parseInt(req.params.id, 10), estado]);
    if (!rows.length) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

router.get('/admin/categorias', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT c.id_categoria AS id, c.nombre, c.descripcion,
             (SELECT COUNT(*)::int FROM producto p WHERE p.id_categoria = c.id_categoria) AS productos
        FROM categoria c ORDER BY c.nombre`);
    res.json(rows);
  } catch (err) { next(err); }
});

router.get('/admin/proveedores', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT pr.id_proveedor AS id, pr.nombre, pr.contacto, pr.telefono, pr.correo, pr.estado,
             (SELECT COUNT(*)::int FROM producto_proveedor pp WHERE pp.id_proveedor = pr.id_proveedor) AS productos
        FROM proveedor pr ORDER BY pr.nombre`);
    res.json(rows);
  } catch (err) { next(err); }
});

router.get('/admin/clientes', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT c.id_cliente AS id, c.nombre, c.correo, c.telefono, c.estado, c.fecha_registro,
             (SELECT COUNT(*)::int FROM pedido p WHERE p.id_cliente = c.id_cliente) AS pedidos,
             (SELECT COALESCE(SUM(p.total),0)::float8 FROM pedido p
               WHERE p.id_cliente = c.id_cliente AND p.estado IN ${VENTA}) AS total_comprado
        FROM cliente c ORDER BY c.fecha_registro DESC`);
    res.json(rows);
  } catch (err) { next(err); }
});

// Reporte de los últimos días: pedidos y valor por día, y totales por medio de pago
router.get('/admin/reportes', auth, async (req, res, next) => {
  try {
    const dias = Math.min(Math.max(Number.parseInt(req.query.dias || 30, 10), 1), 365);
    const porDia = await pool.query(`
      SELECT to_char(d, 'DD/MM') AS dia, pedidos, valor FROM (
        SELECT date_trunc('day', fecha_pedido) AS d, COUNT(*)::int AS pedidos, SUM(total)::float8 AS valor
          FROM pedido
         WHERE fecha_pedido >= NOW() - ($1::int * INTERVAL '1 day') AND estado IN ${VENTA}
         GROUP BY 1) t
       ORDER BY d`, [dias]);
    const porMedio = await pool.query(`
      SELECT medio_pago, COUNT(*)::int AS pedidos, SUM(total)::float8 AS valor
        FROM pedido WHERE estado IN ${VENTA} GROUP BY medio_pago ORDER BY medio_pago`);
    const totales = await pool.query(`
      SELECT COUNT(*)::int AS pedidos, COALESCE(SUM(total),0)::float8 AS valor
        FROM pedido WHERE estado IN ${VENTA}`);
    res.json({ dias, por_dia: porDia.rows, por_medio: porMedio.rows, totales: totales.rows[0] });
  } catch (err) { next(err); }
});

router.get('/admin/usuarios', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(`
      SELECT u.id_usuario AS id, u.nombre, u.correo, r.nombre AS rol, u.estado, u.fecha_creacion
        FROM usuario_administrativo u JOIN rol r ON r.id_rol = u.id_rol ORDER BY u.nombre`);
    res.json(rows);
  } catch (err) { next(err); }
});

// ---------- Crear y editar productos desde el panel ----------
const ESTADOS_PRODUCTO = ['activo', 'inactivo'];

function errorHttp(status, mensaje) { return Object.assign(new Error(mensaje), { status, mensaje }); }

function validarProducto(b) {
  const errores = [];
  if (!String(b.nombre || '').trim()) errores.push('El nombre es obligatorio');
  if (!String(b.referencia || '').trim()) errores.push('La referencia es obligatoria');
  if (!Number.isInteger(Number(b.id_categoria)) || Number(b.id_categoria) <= 0) errores.push('Selecciona una categoría');
  if (b.precio_base === '' || b.precio_base == null || !(Number(b.precio_base) >= 0)) errores.push('El precio debe ser mayor o igual a 0');
  if (b.precio_anterior !== '' && b.precio_anterior != null && !(Number(b.precio_anterior) > 0)) errores.push('El precio anterior no es válido');
  if (!ESTADOS_PRODUCTO.includes(b.estado)) errores.push('El estado no es válido');
  const variantes = Array.isArray(b.variantes) ? b.variantes : [];
  if (!variantes.length) errores.push('Agrega al menos una variante');
  const skus = new Set();
  variantes.forEach((v, i) => {
    const n = i + 1;
    if (!String(v.sku || '').trim()) errores.push(`La variante ${n} necesita un SKU`);
    else if (skus.has(v.sku)) errores.push(`El SKU ${v.sku} está repetido`);
    else skus.add(v.sku);
    if (!(Number.isInteger(Number(v.stock)) && Number(v.stock) >= 0)) errores.push(`El stock de la variante ${n} debe ser un número entero mayor o igual a 0`);
    if (!(Number(v.precio_adicional || 0) >= 0)) errores.push(`El precio adicional de la variante ${n} no es válido`);
  });
  return errores;
}

function datosProducto(b) {
  return [
    String(b.nombre).trim(), b.marca ? String(b.marca).trim() : null, String(b.referencia).trim(),
    b.descripcion ? String(b.descripcion).trim() : null, Number(b.precio_base),
    b.precio_anterior === '' || b.precio_anterior == null ? null : Number(b.precio_anterior),
    b.estado, Number(b.id_categoria),
  ];
}

// Guarda producto, proveedores y variantes dentro de una transacción
async function guardarProducto(db, idProducto, b) {
  if (idProducto) {
    await db.query(
      `UPDATE producto SET nombre=$2, marca=$3, referencia=$4, descripcion=$5, precio_base=$6,
              precio_anterior=$7, estado=$8, id_categoria=$9 WHERE id_producto=$1`,
      [idProducto, ...datosProducto(b)]);
  } else {
    const r = await db.query(
      `INSERT INTO producto (nombre, marca, referencia, descripcion, precio_base, precio_anterior, estado, id_categoria)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id_producto`, datosProducto(b));
    idProducto = r.rows[0].id_producto;
  }

  await db.query('DELETE FROM producto_proveedor WHERE id_producto = $1', [idProducto]);
  for (const idPr of (b.proveedores || []).map(Number)) {
    await db.query('INSERT INTO producto_proveedor (id_producto, id_proveedor) VALUES ($1, $2)', [idProducto, idPr]);
  }

  const existentes = (await db.query('SELECT id_variante FROM variante_producto WHERE id_producto = $1', [idProducto]))
    .rows.map((r) => r.id_variante);
  const conservadas = [];
  for (const v of b.variantes) {
    const valores = [
      String(v.sku).trim(), v.color || null, v.capacidad_almacenamiento || null, v.tamano_pulgadas || null,
      Number(v.precio_adicional || 0), Number(v.stock), v.codigo_siigo || null,
    ];
    if (v.id && existentes.includes(Number(v.id))) {
      await db.query(
        `UPDATE variante_producto SET sku=$2, color=$3, capacidad_almacenamiento=$4, tamano_pulgadas=$5,
                precio_adicional=$6, stock=$7, codigo_siigo=$8 WHERE id_variante=$1`,
        [Number(v.id), ...valores]);
      conservadas.push(Number(v.id));
    } else {
      const r = await db.query(
        `INSERT INTO variante_producto (id_producto, sku, color, capacidad_almacenamiento, tamano_pulgadas,
                precio_adicional, stock, codigo_siigo) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id_variante`,
        [idProducto, ...valores]);
      conservadas.push(r.rows[0].id_variante);
    }
  }
  // Variantes quitadas en el formulario: solo se eliminan si nunca se vendieron
  for (const idV of existentes.filter((x) => !conservadas.includes(x))) {
    const vendida = await db.query('SELECT 1 FROM detalle_pedido WHERE id_variante = $1 LIMIT 1', [idV]);
    if (vendida.rows.length) {
      throw errorHttp(409, 'Una variante ya tiene pedidos y no puede eliminarse. Ponle stock 0 en lugar de quitarla.');
    }
    await db.query('DELETE FROM variante_producto WHERE id_variante = $1', [idV]);
  }
  return idProducto;
}

function mapearErrorDuplicado(err) {
  if (err.code === '23505') {
    if (String(err.constraint || '').includes('referencia')) return errorHttp(409, 'Ya existe un producto con esa referencia');
    if (String(err.constraint || '').includes('sku')) return errorHttp(409, 'Ya existe una variante con ese SKU');
  }
  return err;
}

// Detalle de un producto para el formulario
router.get('/admin/productos/:id(\\d+)', auth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.id_producto AS id, p.nombre, p.marca, p.referencia, p.descripcion, p.id_categoria,
              p.precio_base::float8 AS precio_base, p.precio_anterior::float8 AS precio_anterior, p.estado,
              COALESCE((SELECT ARRAY_AGG(pp.id_proveedor) FROM producto_proveedor pp WHERE pp.id_producto = p.id_producto), '{}') AS proveedores
         FROM producto p WHERE p.id_producto = $1`, [Number(req.params.id)]);
    if (!rows.length) return res.status(404).json({ error: 'Producto no encontrado' });
    const variantes = await pool.query(
      `SELECT id_variante AS id, sku, color, capacidad_almacenamiento, tamano_pulgadas,
              precio_adicional::float8 AS precio_adicional, stock, codigo_siigo
         FROM variante_producto WHERE id_producto = $1 ORDER BY sku`, [Number(req.params.id)]);
    const imagenes = await pool.query(
      'SELECT id_imagen AS id, principal FROM imagen_producto WHERE id_producto = $1 ORDER BY principal DESC, orden, id_imagen', [Number(req.params.id)]);
    res.json({ ...rows[0], variantes: variantes.rows, imagenes: imagenes.rows });
  } catch (err) { next(err); }
});

router.post('/admin/productos', auth, async (req, res, next) => {
  const db = await pool.connect();
  try {
    const errores = validarProducto(req.body || {});
    if (errores.length) return res.status(400).json({ error: errores.join('. ') });
    await db.query('BEGIN');
    const id = await guardarProducto(db, null, req.body);
    await db.query('COMMIT');
    res.status(201).json({ id });
  } catch (err) {
    await db.query('ROLLBACK');
    const e = mapearErrorDuplicado(err);
    if (e.status) return res.status(e.status).json({ error: e.mensaje });
    next(err);
  } finally { db.release(); }
});

router.put('/admin/productos/:id(\\d+)', auth, async (req, res, next) => {
  const db = await pool.connect();
  try {
    const errores = validarProducto(req.body || {});
    if (errores.length) return res.status(400).json({ error: errores.join('. ') });
    await db.query('BEGIN');
    const id = await guardarProducto(db, Number(req.params.id), req.body);
    await db.query('COMMIT');
    res.json({ id });
  } catch (err) {
    await db.query('ROLLBACK');
    const e = mapearErrorDuplicado(err);
    if (e.status) return res.status(e.status).json({ error: e.mensaje });
    next(err);
  } finally { db.release(); }
});

// ---------- Fotos de producto ----------
const MAX_FOTO_BYTES = 300 * 1024;
const MAX_FOTOS_PRODUCTO = 6;

router.post('/admin/productos/:id(\\d+)/imagenes', auth, async (req, res, next) => {
  try {
    const idProducto = Number(req.params.id);
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.imagen || ''));
    if (!m) return res.status(400).json({ error: 'Formato de imagen no válido. Usa JPG, PNG o WebP.' });
    const contenido = Buffer.from(m[2], 'base64');
    if (contenido.length > MAX_FOTO_BYTES) return res.status(400).json({ error: 'La imagen supera 300 KB. Usa una foto más pequeña.' });
    const existe = await pool.query('SELECT 1 FROM producto WHERE id_producto = $1', [idProducto]);
    if (!existe.rows.length) return res.status(404).json({ error: 'Producto no encontrado' });
    const conteo = (await pool.query('SELECT COUNT(*)::int AS n FROM imagen_producto WHERE id_producto = $1', [idProducto])).rows[0].n;
    if (conteo >= MAX_FOTOS_PRODUCTO) return res.status(400).json({ error: `Un producto puede tener hasta ${MAX_FOTOS_PRODUCTO} fotos.` });
    const principal = conteo === 0 || req.body.principal === true;
    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      if (principal) await db.query('UPDATE imagen_producto SET principal = FALSE WHERE id_producto = $1', [idProducto]);
      const r = await db.query(
        `INSERT INTO imagen_producto (id_producto, url, tipo, contenido, orden, principal)
         VALUES ($1, NULL, $2, $3, $4, $5) RETURNING id_imagen AS id, principal`,
        [idProducto, m[1], contenido, conteo + 1, principal]);
      await db.query('COMMIT');
      res.status(201).json(r.rows[0]);
    } catch (err) {
      await db.query('ROLLBACK');
      throw err;
    } finally { db.release(); }
  } catch (err) { next(err); }
});

router.patch('/admin/imagenes/:id(\\d+)/principal', auth, async (req, res, next) => {
  const db = await pool.connect();
  try {
    const id = Number(req.params.id);
    const f = await db.query('SELECT id_producto FROM imagen_producto WHERE id_imagen = $1', [id]);
    if (!f.rows.length) return res.status(404).json({ error: 'Foto no encontrada' });
    await db.query('BEGIN');
    await db.query('UPDATE imagen_producto SET principal = FALSE WHERE id_producto = $1', [f.rows[0].id_producto]);
    await db.query('UPDATE imagen_producto SET principal = TRUE WHERE id_imagen = $1', [id]);
    await db.query('COMMIT');
    res.json({ id, principal: true });
  } catch (err) {
    await db.query('ROLLBACK');
    next(err);
  } finally { db.release(); }
});

router.delete('/admin/imagenes/:id(\\d+)', auth, async (req, res, next) => {
  const db = await pool.connect();
  try {
    const id = Number(req.params.id);
    await db.query('BEGIN');
    const borrada = await db.query('DELETE FROM imagen_producto WHERE id_imagen = $1 RETURNING id_producto, principal', [id]);
    if (!borrada.rows.length) {
      await db.query('ROLLBACK');
      return res.status(404).json({ error: 'Foto no encontrada' });
    }
    // Si se borró la principal, otra foto del producto pasa a ser la principal
    if (borrada.rows[0].principal) {
      await db.query(
        `UPDATE imagen_producto SET principal = TRUE WHERE id_imagen = (
           SELECT id_imagen FROM imagen_producto WHERE id_producto = $1 ORDER BY orden, id_imagen LIMIT 1)`,
        [borrada.rows[0].id_producto]);
    }
    await db.query('COMMIT');
    res.json({ id, eliminada: true });
  } catch (err) {
    await db.query('ROLLBACK');
    next(err);
  } finally { db.release(); }
});

// Eliminar un producto que nunca se ha vendido (sus variantes, fotos y proveedores se borran con él)
router.delete('/admin/productos/:id(\\d+)', auth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const vendido = await pool.query(
      'SELECT 1 FROM detalle_pedido d JOIN variante_producto v ON v.id_variante = d.id_variante WHERE v.id_producto = $1 LIMIT 1', [id]);
    if (vendido.rows.length) {
      return res.status(409).json({ error: 'El producto tiene pedidos. Desactívalo en lugar de eliminarlo.' });
    }
    const r = await pool.query('DELETE FROM producto WHERE id_producto = $1 RETURNING id_producto', [id]);
    if (!r.rows.length) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json({ id, eliminado: true });
  } catch (err) { next(err); }
});

// ---------- Crear categorías y proveedores ----------
router.post('/admin/categorias', auth, async (req, res, next) => {
  try {
    const nombre = String(req.body?.nombre || '').trim();
    const descripcion = String(req.body?.descripcion || '').trim() || null;
    if (nombre.length < 2) return res.status(400).json({ error: 'El nombre de la categoría es obligatorio' });
    const r = await pool.query(
      'INSERT INTO categoria (nombre, descripcion) VALUES ($1, $2) RETURNING id_categoria AS id, nombre', [nombre, descripcion]);
    res.status(201).json(r.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe una categoría con ese nombre' });
    next(err);
  }
});

router.post('/admin/proveedores', auth, async (req, res, next) => {
  try {
    const b = req.body || {};
    const nombre = String(b.nombre || '').trim();
    const correo = String(b.correo || '').trim() || null;
    if (nombre.length < 2) return res.status(400).json({ error: 'El nombre del proveedor es obligatorio' });
    if (correo && !/^\S+@\S+\.\S+$/.test(correo)) return res.status(400).json({ error: 'El correo del proveedor no es válido' });
    const r = await pool.query(
      `INSERT INTO proveedor (nombre, contacto, telefono, correo, estado) VALUES ($1, $2, $3, $4, 'activo')
       RETURNING id_proveedor AS id, nombre`,
      [nombre, String(b.contacto || '').trim() || null, String(b.telefono || '').trim() || null, correo]);
    res.status(201).json(r.rows[0]);
  } catch (err) { next(err); }
});

// ---------- Editar categorías y proveedores ----------
router.put('/admin/categorias/:id(\\d+)', auth, async (req, res, next) => {
  try {
    const nombre = String(req.body?.nombre || '').trim();
    const descripcion = String(req.body?.descripcion || '').trim() || null;
    if (nombre.length < 2) return res.status(400).json({ error: 'El nombre de la categoría es obligatorio' });
    const r = await pool.query(
      'UPDATE categoria SET nombre = $2, descripcion = $3 WHERE id_categoria = $1 RETURNING id_categoria AS id, nombre',
      [Number(req.params.id), nombre, descripcion]);
    if (!r.rows.length) return res.status(404).json({ error: 'Categoría no encontrada' });
    res.json(r.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe una categoría con ese nombre' });
    next(err);
  }
});

router.put('/admin/proveedores/:id(\\d+)', auth, async (req, res, next) => {
  try {
    const b = req.body || {};
    const nombre = String(b.nombre || '').trim();
    const correo = String(b.correo || '').trim() || null;
    if (nombre.length < 2) return res.status(400).json({ error: 'El nombre del proveedor es obligatorio' });
    if (correo && !/^\S+@\S+\.\S+$/.test(correo)) return res.status(400).json({ error: 'El correo del proveedor no es válido' });
    const estado = ['activo', 'inactivo'].includes(b.estado) ? b.estado : null;
    const r = await pool.query(
      `UPDATE proveedor SET nombre = $2, contacto = $3, telefono = $4, correo = $5, estado = COALESCE($6, estado)
        WHERE id_proveedor = $1 RETURNING id_proveedor AS id, nombre`,
      [Number(req.params.id), nombre, String(b.contacto || '').trim() || null, String(b.telefono || '').trim() || null, correo, estado]);
    if (!r.rows.length) return res.status(404).json({ error: 'Proveedor no encontrado' });
    res.json(r.rows[0]);
  } catch (err) { next(err); }
});

// ---------- Imágenes de la página principal ----------
const CLAVES_SITIO = ['banner-principal', 'banner-celulares', 'banner-televisores'];
const MAX_SITIO_BYTES = 500 * 1024;

router.get('/admin/sitio/imagenes', auth, async (req, res, next) => {
  try {
    const r = await pool.query('SELECT clave FROM imagen_sitio');
    res.json(r.rows.map((x) => x.clave));
  } catch (err) { next(err); }
});

router.put('/admin/sitio/imagenes/:clave', auth, async (req, res, next) => {
  try {
    const clave = String(req.params.clave);
    if (!CLAVES_SITIO.includes(clave)) return res.status(400).json({ error: 'Lugar de imagen no válido' });
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.imagen || ''));
    if (!m) return res.status(400).json({ error: 'Formato no válido. Usa JPG, PNG o WebP.' });
    const contenido = Buffer.from(m[2], 'base64');
    if (contenido.length > MAX_SITIO_BYTES) return res.status(400).json({ error: 'La imagen supera 500 KB. Usa una foto más pequeña.' });
    await pool.query(
      `INSERT INTO imagen_sitio (clave, tipo, contenido, actualizado) VALUES ($1, $2, $3, NOW())
       ON CONFLICT (clave) DO UPDATE SET tipo = EXCLUDED.tipo, contenido = EXCLUDED.contenido, actualizado = NOW()`,
      [clave, m[1], contenido]);
    res.json({ clave, guardada: true });
  } catch (err) { next(err); }
});

router.delete('/admin/sitio/imagenes/:clave', auth, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM imagen_sitio WHERE clave = $1', [String(req.params.clave)]);
    res.json({ clave: req.params.clave, eliminada: true });
  } catch (err) { next(err); }
});

module.exports = router;

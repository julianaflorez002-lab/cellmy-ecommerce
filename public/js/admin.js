// Panel administrativo: menú lateral y secciones según el prototipo de Figma.
const SECCIONES = [
  ['dashboard', 'Dashboard'], ['productos', 'Productos'], ['categorias', 'Categorías'],
  ['proveedores', 'Proveedores'], ['pedidos', 'Pedidos'], ['clientes', 'Clientes'],
  ['reportes', 'Reportes'], ['sitio', 'Imágenes de inicio'],
  ['usuarios', 'Usuarios y roles'],
];
const ETIQUETA_ESTADO = {
  pendiente: 'Pendiente', pagado: 'Pagado', en_proceso: 'En proceso', enviado: 'Enviado',
  entregado: 'Entregado', rechazado: 'Rechazado', activo: 'Activo', inactivo: 'Inactivo',
};
const SIGUIENTE = { pagado: 'en_proceso', en_proceso: 'enviado', enviado: 'entregado' };
const TIPO_ESTADO = {
  pagado: 'ok', entregado: 'ok', activo: 'ok', en_proceso: 'aviso', pendiente: 'aviso',
  enviado: 'envio', inactivo: 'neutro', rechazado: 'error',
};

const app = document.getElementById('app');
const menu = document.getElementById('menu');
const titulo = document.getElementById('titulo');
const salirBtn = document.getElementById('salir');

const admin = (ruta, opciones = {}) => api(ruta, { clave: TOKEN_ADMIN, ...opciones });
const esAcceso = (err) => err.status === 401 || err.status === 403;

function badge(estado) {
  const span = crear('span', 'adm-badge ' + (TIPO_ESTADO[estado] || 'neutro'), ETIQUETA_ESTADO[estado] || estado);
  return span;
}
function celdaHtml(texto) { return crear('span', '', texto ?? '—'); }

function tabla(cabeceras, filas) {
  const t = crear('table', 'tabla');
  const tr = crear('tr');
  cabeceras.forEach((c) => tr.append(crear('th', '', c)));
  t.append(crear('thead'));
  t.querySelector('thead').append(tr);
  const cuerpo = crear('tbody');
  filas.forEach((fila) => {
    const r = crear('tr');
    fila.forEach((celda) => {
      const td = crear('td');
      if (celda instanceof Node) td.append(celda); else td.append(celdaHtml(celda));
      r.append(td);
    });
    cuerpo.append(r);
  });
  t.append(cuerpo);
  return t;
}

function panel(titulo_, ...hijos) {
  const p = crear('section', 'adm-panel');
  p.append(crear('h2', '', titulo_), ...hijos);
  return p;
}

function kpi(etiqueta, valor, nota) {
  const k = crear('div', 'adm-kpi');
  k.append(crear('span', 'adm-kpi-etiqueta', etiqueta), crear('strong', 'adm-kpi-valor', valor), crear('span', 'adm-kpi-nota', nota));
  return k;
}

// Columnas verticales (ventas por semana o por día)
function columnas(items, etiqueta, valor) {
  const max = Math.max(...items.map((i) => i[valor]), 1);
  const cont = crear('div', 'adm-barras');
  items.forEach((i) => {
    const col = crear('div', 'adm-col');
    const barra = crear('div', 'adm-col-barra');
    barra.style.height = Math.max((i[valor] / max) * 100, 2) + '%';
    barra.title = formatoCop.format(i[valor]);
    col.append(barra, crear('span', 'adm-col-etiqueta', i[etiqueta]));
    cont.append(col);
  });
  return cont;
}

// Barras horizontales (productos más vistos)
function filasBarra(items, etiqueta, valor, unidad) {
  const max = Math.max(...items.map((i) => i[valor]), 1);
  const cont = crear('div', 'adm-filas');
  items.forEach((i) => {
    const fila = crear('div', 'adm-fila');
    const pista = crear('div', 'adm-fila-pista');
    const barra = crear('div', 'adm-fila-barra');
    barra.style.width = (i[valor] / max) * 100 + '%';
    pista.append(barra);
    fila.append(crear('span', 'adm-fila-nombre', i[etiqueta]), pista, crear('span', 'adm-fila-valor', i[valor] + ' ' + unidad));
    cont.append(fila);
  });
  return cont;
}

function enmascarar(correo) {
  const [usuario, dominio] = String(correo).split('@');
  return usuario.slice(0, 1) + '***@' + dominio;
}

function pintarEn(contenedor, nodos) { contenedor.replaceChildren(...nodos); }

// ---------- Secciones ----------
async function vistaDashboard() {
  const d = await admin('/admin/resumen');
  const grid = crear('div', 'adm-kpis');
  grid.append(
    kpi('Pedidos del mes', String(d.kpi.pedidos_mes), 'Pedidos registrados este mes'),
    kpi('Ventas del mes', formatoCop.format(d.kpi.ventas_mes), 'Pedidos pagados o en curso'),
    kpi('Productos activos', String(d.kpi.productos_activos), 'Productos visibles en la tienda'),
    kpi('Stock bajo', String(d.kpi.stock_bajo), 'Variantes con 3 unidades o menos'),
  );
  const ventas = panel('Ventas por semana',
    d.ventas_semana.length ? columnas(d.ventas_semana, 'semana', 'valor') : crear('p', 'adm-vacio', 'Aún no hay ventas en las últimas semanas.'));
  const vistos = panel('Productos con más interacción',
    d.mas_vistos.length ? filasBarra(d.mas_vistos, 'nombre', 'vistas', 'vistas') : crear('p', 'adm-vacio', 'Aún no hay visitas registradas.'));
  const grid2 = crear('div', 'adm-grid2');
  grid2.append(ventas, vistos);
  const recientes = panel('Pedidos recientes', d.pedidos_recientes.length
    ? tabla(['Pedido', 'Fecha', 'Cliente', 'Total', 'Pago', 'Estado'],
        d.pedidos_recientes.map((p) => ['#' + p.id, p.fecha, p.cliente, formatoCop.format(p.total), p.medio_pago || '—', badge(p.estado)]))
    : crear('p', 'adm-vacio', 'Todavía no hay pedidos.'));
  return [grid, grid2, recientes];
}

async function vistaProductos() {
  const barra = crear('div', 'adm-barra');
  const buscar = crear('input'); buscar.type = 'search'; buscar.placeholder = 'Buscar por nombre o referencia';
  const boton = crear('button', 'boton-secundario', 'Buscar');
  boton.type = 'button';
  const nuevo = crear('button', 'boton-principal', '+ Nuevo producto');
  nuevo.addEventListener('click', async () => {
    try { pintarEn(app, await formularioProducto(null)); } catch (err) { alert(err.message); }
  });
  barra.append(buscar, boton, nuevo);
  const contenedor = crear('div');

  async function cargar(q) {
    const datos = await admin('/admin/productos' + (q ? '?q=' + encodeURIComponent(q) : ''));
    const filas = datos.map((p) => {
      const acciones = crear('div', 'adm-acciones');
      const editar = crear('button', 'adm-accion', 'Editar');
      editar.addEventListener('click', async () => {
        try { pintarEn(app, await formularioProducto(p.id)); } catch (err) { alert(err.message); }
      });
      const cambiar = crear('button', 'adm-accion', p.estado === 'activo' ? 'Desactivar' : 'Activar');
      cambiar.addEventListener('click', async () => {
        try {
          await admin(`/admin/productos/${p.id}/estado`, { metodo: 'PATCH', cuerpo: { estado: p.estado === 'activo' ? 'inactivo' : 'activo' } });
          cargar(buscar.value.trim());
        } catch (err) { alert(err.message); }
      });
      const eliminarProducto = crear('button', 'adm-accion adm-peligro', 'Eliminar');
      eliminarProducto.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar "${p.nombre}"? Esta acción no se puede deshacer.`)) return;
        try { await admin(`/admin/productos/${p.id}`, { metodo: 'DELETE' }); cargar(buscar.value.trim()); }
        catch (err) { alert(err.message); }
      });
      acciones.append(editar, cambiar, eliminarProducto);
      const stock = p.stock === 0 ? 'Sin stock' : String(p.stock);
      return [p.nombre, p.categoria, String(p.variantes), stock, p.proveedores || '—', formatoCop.format(p.precio), badge(p.estado), acciones];
    });
    pintarEn(contenedor, [datos.length
      ? tabla(['Producto', 'Categoría', 'Variantes', 'Stock', 'Proveedor', 'Precio', 'Estado', 'Acciones'], filas)
      : crear('p', 'adm-vacio', 'No hay productos que coincidan con la búsqueda.')]);
  }
  boton.addEventListener('click', () => cargar(buscar.value.trim()));
  buscar.addEventListener('keydown', (e) => { if (e.key === 'Enter') cargar(buscar.value.trim()); });
  await cargar('');
  return [barra, contenedor];
}

// Formulario para crear (idProducto = null) o editar un producto, con sus variantes
async function formularioProducto(idProducto) {
  const [categorias, proveedores, existente] = await Promise.all([
    admin('/admin/categorias'),
    admin('/admin/proveedores'),
    idProducto ? admin(`/admin/productos/${idProducto}`) : Promise.resolve(null),
  ]);
  const d = existente || {
    nombre: '', referencia: '', marca: '', id_categoria: '', precio_base: '', precio_anterior: '',
    estado: 'activo', descripcion: '', proveedores: [],
    variantes: [{ sku: '', color: '', capacidad_almacenamiento: '', tamano_pulgadas: '', precio_adicional: 0, stock: 0, codigo_siigo: '' }],
  };

  const aviso = crear('div');
  const form = crear('form', 'adm-form');
  const titulo = crear('h2', '', idProducto ? 'Editar producto' : 'Nuevo producto');

  const campo = (etiqueta, elemento, clase) => {
    const l = crear('label', clase ? 'adm-campo ' + clase : 'adm-campo', etiqueta);
    l.append(elemento);
    return l;
  };
  const entrada = (valor, tipo = 'text', extra = {}) => {
    const i = crear('input'); i.type = tipo; i.value = valor ?? '';
    Object.assign(i, extra);
    return i;
  };

  const nombre = entrada(d.nombre, 'text', { required: true });
  const referencia = entrada(d.referencia, 'text', { required: true });
  const marca = entrada(d.marca);
  const categoria = crear('select');
  categorias.forEach((c) => { const o = crear('option', '', c.nombre); o.value = c.id; categoria.append(o); });
  categoria.value = d.id_categoria || (categorias[0] ? categorias[0].id : '');
  const precio = entrada(d.precio_base, 'number', { min: 0, required: true });
  const precioAnterior = entrada(d.precio_anterior, 'number', { min: 0 });
  const estado = crear('select');
  [['activo', 'Activo'], ['inactivo', 'Inactivo']].forEach(([v, t]) => { const o = crear('option', '', t); o.value = v; estado.append(o); });
  estado.value = d.estado;
  const descripcion = crear('textarea'); descripcion.value = d.descripcion || ''; descripcion.rows = 3;

  const checksProv = proveedores.map((p) => {
    const l = crear('label', 'adm-check');
    const c = crear('input'); c.type = 'checkbox'; c.value = p.id;
    c.checked = (d.proveedores || []).map(Number).includes(Number(p.id));
    l.append(c, ' ' + p.nombre);
    return { l, c };
  });

  const datosGenerales = crear('div', 'adm-form-grid');
  datosGenerales.append(
    campo('Nombre', nombre, 'ancho'), campo('Referencia (única)', referencia), campo('Marca', marca),
    campo('Categoría', categoria), campo('Precio (COP)', precio), campo('Precio anterior (opcional, para oferta)', precioAnterior),
    campo('Estado', estado), campo('Descripción', descripcion, 'ancho'),
  );

  const proveedoresBox = crear('div', 'adm-checks');
  proveedoresBox.append(crear('span', 'adm-etiqueta', 'Proveedores'), ...checksProv.map((x) => x.l));

  // Cada fila de variante guarda sus campos y el id si ya existía
  const filasVariantes = [];
  const cuerpoVariantes = crear('div', 'adm-variantes');
  function agregarFila(v) {
    const fila = { id: v.id || null, campos: {} };
    const grid = crear('div', 'adm-variante');
    const cols = [['sku', 'SKU', 'text'], ['color', 'Color', 'text'], ['capacidad_almacenamiento', 'Almacenamiento', 'text'],
      ['tamano_pulgadas', 'Pulgadas', 'text'], ['precio_adicional', 'Precio adicional', 'number'], ['stock', 'Stock', 'number'],
      ['codigo_siigo', 'Código Siigo', 'text']];
    cols.forEach(([clave, etiqueta, tipo]) => {
      const i = entrada(v[clave], tipo, tipo === 'number' ? { min: 0 } : {});
      fila.campos[clave] = i;
      grid.append(campo(etiqueta, i));
    });
    const quitar = crear('button', 'adm-accion', 'Quitar');
    quitar.type = 'button';
    quitar.addEventListener('click', () => {
      filasVariantes.splice(filasVariantes.indexOf(fila), 1);
      grid.remove();
    });
    grid.append(quitar);
    filasVariantes.push(fila);
    cuerpoVariantes.append(grid);
  }
  (d.variantes || []).forEach(agregarFila);
  const agregar = crear('button', 'boton-secundario', '+ Agregar variante');
  agregar.type = 'button';
  agregar.addEventListener('click', () => agregarFila({ stock: 0, precio_adicional: 0 }));

  const guardar = crear('button', 'boton-principal', 'Guardar producto');
  guardar.type = 'submit';
  const cancelar = crear('button', 'boton-secundario', 'Cancelar');
  cancelar.type = 'button';
  cancelar.addEventListener('click', () => render());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cuerpo = {
      nombre: nombre.value, referencia: referencia.value, marca: marca.value, id_categoria: categoria.value,
      precio_base: precio.value, precio_anterior: precioAnterior.value, estado: estado.value, descripcion: descripcion.value,
      proveedores: checksProv.filter((x) => x.c.checked).map((x) => x.c.value),
      variantes: filasVariantes.map((f) => ({
        id: f.id, sku: f.campos.sku.value, color: f.campos.color.value,
        capacidad_almacenamiento: f.campos.capacidad_almacenamiento.value, tamano_pulgadas: f.campos.tamano_pulgadas.value,
        precio_adicional: f.campos.precio_adicional.value, stock: f.campos.stock.value, codigo_siigo: f.campos.codigo_siigo.value,
      })),
    };
    guardar.disabled = true;
    try {
      if (idProducto) await admin(`/admin/productos/${idProducto}`, { metodo: 'PUT', cuerpo });
      else await admin('/admin/productos', { metodo: 'POST', cuerpo });
      render();
    } catch (err) {
      mensaje(aviso, err.message);
      guardar.disabled = false;
    }
  });

  // Fotos: se guardan en la base de datos; el navegador las reduce antes de subirlas
  const seccionFotos = crear('div', 'adm-fotos');
  seccionFotos.append(crear('h3', '', 'Fotos del producto'));
  if (!idProducto) {
    seccionFotos.append(crear('p', 'sku', 'Guarda el producto primero. Después podrás agregar sus fotos desde Editar.'));
  } else {
    const galeria = crear('div', 'adm-galeria');
    (d.imagenes || []).forEach((img) => {
      const caja = crear('div', 'adm-foto-caja');
      const im = crear('img'); im.src = '/api/imagenes/' + img.id; im.alt = '';
      const acciones = crear('div', 'adm-acciones');
      const ppal = crear('button', 'adm-accion', img.principal ? 'Principal' : 'Marcar principal');
      ppal.type = 'button'; ppal.disabled = img.principal;
      ppal.addEventListener('click', async () => {
        try { await admin(`/admin/imagenes/${img.id}/principal`, { metodo: 'PATCH' }); pintarEn(app, await formularioProducto(idProducto)); }
        catch (err) { mensaje(aviso, err.message); }
      });
      const borrar = crear('button', 'adm-accion', 'Eliminar');
      borrar.type = 'button';
      borrar.addEventListener('click', async () => {
        if (!confirm('¿Eliminar esta foto?')) return;
        try { await admin(`/admin/imagenes/${img.id}`, { metodo: 'DELETE' }); pintarEn(app, await formularioProducto(idProducto)); }
        catch (err) { mensaje(aviso, err.message); }
      });
      acciones.append(ppal, borrar);
      caja.append(im, acciones);
      galeria.append(caja);
    });
    const entrada = crear('input'); entrada.type = 'file'; entrada.accept = 'image/jpeg,image/png,image/webp';
    entrada.addEventListener('change', async () => {
      const archivo = entrada.files[0];
      if (!archivo) return;
      try {
        const imagen = await comprimirImagen(archivo);
        await admin(`/admin/productos/${idProducto}/imagenes`, { metodo: 'POST', cuerpo: { imagen } });
        pintarEn(app, await formularioProducto(idProducto));
      } catch (err) { mensaje(aviso, err.message); }
    });
    seccionFotos.append(galeria, crear('span', 'adm-etiqueta', 'Agregar foto (JPG, PNG o WebP)'), entrada);
  }

  const botonera = crear('div', 'adm-barra');
  botonera.append(guardar, cancelar);
  form.append(titulo, datosGenerales, proveedoresBox,
    crear('h3', '', 'Variantes (color, almacenamiento y stock)'), cuerpoVariantes, agregar, seccionFotos, aviso, botonera);
  return [form];
}

// Formulario de alta o edición: uno por sección, se reutiliza para crear y para editar
function formularioAlta(nombreEntidad, campos, ruta) {
  const form = crear('form', 'adm-form adm-form-alta');
  form.style.display = 'none';
  const titulo_ = crear('h2', '');
  const entradas = {};
  const grid = crear('div', 'adm-form-grid');
  campos.forEach(([clave, etiqueta, requerido]) => {
    const l = crear('label', 'adm-campo', etiqueta);
    const i = crear('input'); i.type = 'text'; i.required = !!requerido;
    entradas[clave] = i;
    l.append(i);
    grid.append(l);
  });
  let idActual = null;
  const aviso = crear('div');
  const guardar = crear('button', 'boton-principal', 'Guardar');
  guardar.type = 'submit';
  const cancelar = crear('button', 'boton-secundario', 'Cancelar');
  cancelar.type = 'button';
  cancelar.addEventListener('click', () => { form.style.display = 'none'; });
  const botonera = crear('div', 'adm-barra');
  botonera.append(guardar, cancelar);
  form.append(titulo_, grid, aviso, botonera);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const cuerpo = {};
    Object.entries(entradas).forEach(([k, i]) => { cuerpo[k] = i.value.trim(); });
    guardar.disabled = true;
    try {
      await admin(idActual ? `${ruta}/${idActual}` : ruta, { metodo: idActual ? 'PUT' : 'POST', cuerpo });
      render();
    } catch (err) {
      mensaje(aviso, err.message);
      guardar.disabled = false;
    }
  });

  return {
    form,
    nuevo() {
      idActual = null;
      titulo_.textContent = 'Nueva ' + nombreEntidad;
      Object.values(entradas).forEach((i) => { i.value = ''; });
      aviso.replaceChildren();
      guardar.disabled = false;
      form.style.display = '';
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    editar(id, valores) {
      idActual = id;
      titulo_.textContent = 'Editar ' + nombreEntidad;
      Object.entries(entradas).forEach(([k, i]) => { i.value = valores[k] ?? ''; });
      aviso.replaceChildren();
      guardar.disabled = false;
      form.style.display = '';
      form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
  };
}

function botonNuevo(texto, alAbrir) {
  const boton = crear('button', 'boton-principal', texto);
  boton.type = 'button';
  boton.addEventListener('click', alAbrir);
  return boton;
}

async function vistaCategorias() {
  const datos = await admin('/admin/categorias');
  const alta = formularioAlta('categoría', [['nombre', 'Nombre', true], ['descripcion', 'Descripción', false]], '/admin/categorias');
  const filas = datos.map((c) => {
    const editar = crear('button', 'adm-accion', 'Editar');
    editar.addEventListener('click', () => alta.editar(c.id, { nombre: c.nombre, descripcion: c.descripcion || '' }));
    return [c.nombre, c.descripcion || '—', String(c.productos), badge('activo'), editar];
  });
  return [botonNuevo('+ Nueva categoría', () => alta.nuevo()), alta.form,
    tabla(['Nombre', 'Descripción', 'Productos', 'Estado', 'Acción'], filas)];
}

async function vistaProveedores() {
  const datos = await admin('/admin/proveedores');
  const alta = formularioAlta('proveedor', [
    ['nombre', 'Nombre', true], ['contacto', 'Persona de contacto', false],
    ['telefono', 'Teléfono', false], ['correo', 'Correo', false],
  ], '/admin/proveedores');
  const filas = datos.map((p) => {
    const editar = crear('button', 'adm-accion', 'Editar');
    editar.addEventListener('click', () => alta.editar(p.id, {
      nombre: p.nombre, contacto: p.contacto || '', telefono: p.telefono || '', correo: p.correo || '' }));
    return [p.nombre, p.contacto || '—', p.telefono || '—', p.correo || '—', String(p.productos), badge(p.estado), editar];
  });
  return [botonNuevo('+ Nuevo proveedor', () => alta.nuevo()), alta.form,
    tabla(['Nombre', 'Contacto', 'Teléfono', 'Correo', 'Productos', 'Estado', 'Acción'], filas)];
}

// Imágenes de la página principal: banner y bloques de categoría
const SLOTS_SITIO = [
  ['banner-principal', 'Banner principal', 'Se ve a la derecha del texto de la portada.'],
  ['banner-celulares', 'Bloque Celulares', 'Imagen del botón de la categoría Celulares.'],
  ['banner-televisores', 'Bloque Televisores', 'Imagen del botón de la categoría Televisores.'],
];

async function vistaSitio() {
  const existentes = await admin('/admin/sitio/imagenes');
  const grilla = crear('div', 'adm-sitio-grid');
  SLOTS_SITIO.forEach(([clave, titulo_, ayuda]) => {
    const tiene = existentes.includes(clave);
    const tarjeta = crear('section', 'adm-panel');
    tarjeta.append(crear('h2', '', titulo_), crear('p', 'adm-vacio', ayuda));
    const vista = crear('div', 'adm-sitio-vista');
    if (tiene) {
      const img = crear('img'); img.src = `/api/sitio/imagenes/${clave}?v=${Date.now()}`; img.alt = titulo_;
      vista.append(img);
    } else {
      vista.append(crear('div', 'adm-sitio-vacio', 'Sin imagen. La página muestra el color de fondo.'));
    }
    const acciones = crear('div', 'adm-barra');
    const entrada = crear('input'); entrada.type = 'file'; entrada.accept = 'image/jpeg,image/png,image/webp'; entrada.hidden = true;
    const subir = crear('button', 'boton-principal', tiene ? 'Cambiar imagen' : 'Subir imagen');
    subir.type = 'button';
    subir.addEventListener('click', () => entrada.click());
    entrada.addEventListener('change', async () => {
      const archivo = entrada.files[0];
      if (!archivo) return;
      try {
        const imagen = await comprimirImagen(archivo, 1400);
        await admin(`/admin/sitio/imagenes/${clave}`, { metodo: 'PUT', cuerpo: { imagen } });
        render();
      } catch (err) { alert(err.message); }
    });
    acciones.append(subir, entrada);
    if (tiene) {
      const quitar = crear('button', 'adm-accion adm-peligro', 'Quitar');
      quitar.type = 'button';
      quitar.addEventListener('click', async () => {
        if (!confirm('¿Quitar esta imagen de la página principal?')) return;
        try { await admin(`/admin/sitio/imagenes/${clave}`, { metodo: 'DELETE' }); render(); }
        catch (err) { alert(err.message); }
      });
      acciones.append(quitar);
    }
    tarjeta.append(vista, acciones);
    grilla.append(tarjeta);
  });
  return [crear('p', 'sku', 'Usa fotos reales de la tienda o de los equipos, en formato horizontal (por ejemplo, 1600 × 900).'), grilla];
}

async function vistaPedidos() {
  const barra = crear('div', 'adm-barra');
  const filtro = crear('select');
  [['', 'Todos los estados'], ['pendiente', 'Pendiente de pago'], ['pagado', 'Pagado'], ['en_proceso', 'En proceso'], ['enviado', 'Enviado'], ['entregado', 'Entregado']]
    .forEach(([v, t]) => { const o = crear('option', '', t); o.value = v; filtro.append(o); });
  barra.append(filtro);
  const contenedor = crear('div');

  async function cargar() {
    const datos = await admin('/admin/pedidos' + (filtro.value ? '?estado=' + filtro.value : ''));
    const filas = datos.map((p) => {
      const celda = crear('div');
      const siguiente = SIGUIENTE[p.estado];
      if (p.estado === 'pendiente') {
        const confirmar = crear('button', 'adm-accion', 'Confirmar pago');
        confirmar.addEventListener('click', async () => {
          if (!confirm('¿Confirmas que recibiste el pago de este pedido? Se descontará el stock.')) return;
          try {
            await admin(`/admin/pedidos/${p.id}/confirmar-pago`, { metodo: 'PATCH' });
            cargar();
          } catch (err) { alert(err.message); }
        });
        celda.append(confirmar);
      } else if (siguiente) {
        const accion = crear('button', 'adm-accion', 'Marcar como ' + ETIQUETA_ESTADO[siguiente].toLowerCase());
        accion.addEventListener('click', async () => {
          try {
            await admin(`/admin/pedidos/${p.id}/estado`, { metodo: 'PATCH', cuerpo: { estado: siguiente } });
            cargar();
          } catch (err) { alert(err.message); }
        });
        celda.append(accion);
      } else {
        celda.append(crear('span', 'adm-vacio', 'Sin acciones'));
      }
      const guia = crear('div', 'adm-guia');
      const campoGuia = crear('input'); campoGuia.type = 'text'; campoGuia.maxLength = 40; campoGuia.placeholder = 'Ej: IR-00000123';
      campoGuia.value = p.numero_guia || '';
      const guardarGuia = crear('button', 'adm-accion', 'Guardar');
      const pendiente = p.estado === 'pendiente';
      campoGuia.disabled = pendiente; guardarGuia.disabled = pendiente;
      guardarGuia.addEventListener('click', async () => {
        try {
          await admin(`/admin/pedidos/${p.id}/guia`, { metodo: 'PATCH', cuerpo: { numero_guia: campoGuia.value.trim() } });
          cargar();
        } catch (err) { alert(err.message); }
      });
      guia.append(campoGuia, guardarGuia);
      const eliminarPedido = crear('button', 'adm-accion adm-peligro', 'Eliminar');
      eliminarPedido.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar el pedido #${p.id}? Si ya descontó stock, se devuelve al inventario.`)) return;
        try { await admin(`/admin/pedidos/${p.id}`, { metodo: 'DELETE' }); cargar(); }
        catch (err) { alert(err.message); }
      });
      celda.append(eliminarPedido);
      return ['#' + p.id, new Date(p.fecha_pedido).toLocaleDateString('es-CO'), p.cliente, formatoCop.format(p.total),
        p.medio_pago || '—', badge(p.estado), guia, celda];
    });
    pintarEn(contenedor, [datos.length
      ? tabla(['Pedido', 'Fecha', 'Cliente', 'Total', 'Pago', 'Estado', 'Guía', 'Acción'], filas)
      : crear('p', 'adm-vacio', 'No hay pedidos con ese estado.')]);
  }
  filtro.addEventListener('change', cargar);
  await cargar();
  return [barra, contenedor];
}

async function vistaClientes() {
  const datos = await admin('/admin/clientes');
  return [tabla(['Cliente', 'Correo', 'Teléfono', 'Pedidos', 'Total comprado', 'Registro', 'Estado'],
    datos.map((c) => [c.nombre, enmascarar(c.correo), c.telefono || '—', String(c.pedidos),
      formatoCop.format(c.total_comprado), new Date(c.fecha_registro).toLocaleDateString('es-CO'), badge(c.estado)]))];
}

async function vistaReportes() {
  const controles = crear('div', 'adm-barra');
  const dias = crear('select');
  [['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días']].forEach(([v, t]) => {
    const o = crear('option', '', t); o.value = v; dias.append(o);
  });
  dias.value = '30';
  controles.append(dias);
  const contenedor = crear('div');

  async function cargar() {
    const d = await admin('/admin/reportes?dias=' + dias.value);
    const kpis = crear('div', 'adm-kpis');
    kpis.append(kpi('Pedidos confirmados', String(d.totales.pedidos), 'Pagados o en curso'),
      kpi('Valor vendido', formatoCop.format(d.totales.valor), 'Total de pedidos confirmados'));
    const porDia = panel('Ventas por día', d.por_dia.length
      ? columnas(d.por_dia, 'dia', 'valor')
      : crear('p', 'adm-vacio', 'No hay ventas en este periodo.'));
    const porMedio = panel('Ventas por medio de pago', d.por_medio.length
      ? tabla(['Medio de pago', 'Pedidos', 'Valor'], d.por_medio.map((m) => [m.medio_pago, String(m.pedidos), formatoCop.format(m.valor)]))
      : crear('p', 'adm-vacio', 'Sin ventas registradas.'));
    pintarEn(contenedor, [kpis, porDia, porMedio]);
  }
  dias.addEventListener('change', cargar);
  await cargar();
  return [controles, contenedor];
}

async function vistaUsuarios() {
  const datos = await admin('/admin/usuarios');
  const nuevo = crear('button', 'boton-principal', '+ Nuevo usuario');
  nuevo.disabled = true; nuevo.title = 'Próximamente';
  return [nuevo, tabla(['Nombre', 'Correo', 'Rol', 'Estado', 'Creado'],
    datos.map((u) => [u.nombre, u.correo, u.rol, badge(u.estado), new Date(u.fecha_creacion).toLocaleDateString('es-CO')]))];
}

const VISTAS = {
  dashboard: vistaDashboard, productos: vistaProductos, categorias: vistaCategorias,
  proveedores: vistaProveedores, pedidos: vistaPedidos, clientes: vistaClientes,
  reportes: vistaReportes, usuarios: vistaUsuarios, sitio: vistaSitio,
};

// ---------- Sesión y navegación ----------
function pantallaLogin() {
  document.body.classList.add('sin-sesion');
  salirBtn.classList.add('oculto');
  titulo.textContent = 'Acceso administrativo';
  menu.replaceChildren();
  const form = crear('form', 'adm-login');
  const logo = crear('img', 'adm-logo-img adm-logo-login'); logo.src = 'img/logo.png'; logo.alt = 'Cellmy';
  form.append(logo, crear('p', 'sku', 'Acceso restringido a personal autorizado.'));
  const correo = crear('input'); correo.type = 'email'; correo.required = true; correo.placeholder = 'correo@cellmy.com';
  const clave = crear('input'); clave.type = 'password'; clave.required = true;
  const etiquetaCorreo = crear('label', '', 'Correo electrónico'); etiquetaCorreo.append(correo);
  const etiquetaClave = crear('label', '', 'Contraseña'); etiquetaClave.append(clave);
  const boton = crear('button', 'boton-principal', 'Ingresar'); boton.type = 'submit';
  const aviso = crear('div');
  form.append(etiquetaCorreo, etiquetaClave, boton, aviso);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('/admin/login', { metodo: 'POST', cuerpo: { correo: correo.value, password: clave.value }, clave: TOKEN_ADMIN });
      localStorage.setItem(TOKEN_ADMIN, r.token);
      localStorage.setItem('cellmy_admin_nombre', r.usuario.nombre);
      location.hash = '#dashboard';
      render();
    } catch (err) { mensaje(aviso, err.message); }
  });
  app.replaceChildren(form);
}

async function render() {
  if (!tokenDe(TOKEN_ADMIN)) return pantallaLogin();
  document.body.classList.remove('sin-sesion');
  salirBtn.classList.remove('oculto');
  document.getElementById('nombre-usuario').textContent = localStorage.getItem('cellmy_admin_nombre') || 'Administrador';

  const clave = location.hash.slice(1) || 'dashboard';
  const seccion = SECCIONES.find(([c]) => c === clave) || SECCIONES[0];
  titulo.textContent = seccion[1];
  menu.replaceChildren(...SECCIONES.map(([c, t]) => {
    const a = crear('a', c === seccion[0] ? 'activo' : '', t);
    a.href = '#' + c;
    return a;
  }));

  app.replaceChildren(crear('p', 'mensaje', 'Cargando…'));
  try {
    const nodos = await VISTAS[seccion[0]]();
    app.replaceChildren(...nodos);
  } catch (err) {
    if (esAcceso(err)) return pantallaLogin();
    app.replaceChildren(crear('p', 'mensaje-error', err.message));
  }
}

salirBtn.addEventListener('click', () => {
  localStorage.removeItem(TOKEN_ADMIN);
  pantallaLogin();
});
window.addEventListener('hashchange', render);
render();


// Reduce la foto a un máximo de 900 px y la convierte a JPG para que pese poco
function comprimirImagen(archivo, maxLado = 900) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(img.width * escala);
      lienzo.height = Math.round(img.height * escala);
      lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
      URL.revokeObjectURL(url);
      resolve(lienzo.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer la imagen.')); };
    img.src = url;
  });
}

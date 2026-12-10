const contenido = document.getElementById('contenido');
const WHATSAPP = '573203157945';
let direcciones = [];
let carrito = null;

const MEDIOS = {
  transferencia: { titulo: 'Transferencia bancaria', texto: 'Un asesor te envía la cuenta por WhatsApp.' },
  addi: { titulo: 'Addi', texto: 'Financia tu compra a cuotas. Un asesor te guía por WhatsApp.' },
  tarjeta_pse: { titulo: 'Tarjeta o PSE', texto: 'Un asesor te envía el enlace de pago por WhatsApp.' },
};

function nombreItem(i) {
  return [i.nombre, i.almacenamiento, i.pulgadas].filter(Boolean).join(' · ');
}

function pintarResumen() {
  const resumen = crear('aside', 'resumen-box');
  resumen.append(crear('h2', '', 'Resumen del pedido'));
  carrito.items.forEach((i) => resumen.append(crear('p', '', `${i.cantidad} × ${nombreItem(i)}`)));
  resumen.append(crear('p', '', 'Subtotal: ' + formatoCop.format(carrito.total)));
  resumen.append(crear('p', 'sku', 'El envío lo pagas al recibir tu paquete y no se incluye en este pago.'));
  return resumen;
}

function formularioDireccion() {
  const box = crear('div', 'formulario');
  const campos = [['Dirección', 'direccion'], ['Ciudad', 'ciudad'], ['Departamento', 'departamento'], ['Teléfono de contacto', 'telefono_contacto']];
  campos.forEach(([etiqueta, nombre]) => {
    const label = crear('label', '', etiqueta + ' ');
    const input = crear('input');
    input.name = nombre;
    label.append(input);
    box.append(label);
  });
  const boton = crear('button', 'boton-secundario', 'Guardar dirección');
  boton.type = 'button';
  boton.addEventListener('click', async () => {
    const datos = {};
    box.querySelectorAll('input[name]').forEach((i) => { datos[i.name] = i.value.trim(); });
    try {
      await api('/cuenta/direcciones', { metodo: 'POST', cuerpo: datos });
      cargar();
    } catch (err) { mensaje(contenido, err.message); }
  });
  box.append(boton);
  return box;
}

function pintarFormulario() {
  const form = crear('form', 'formulario');

  const bloqueDir = crear('fieldset');
  bloqueDir.append(crear('legend', '', 'Dirección de envío'));
  direcciones.forEach((d, i) => {
    const label = crear('label', 'opcion');
    const radio = crear('input');
    radio.type = 'radio'; radio.name = 'id_direccion'; radio.value = d.id; radio.required = true;
    radio.checked = i === 0;
    label.append(radio, crear('span', '', `${d.direccion}, ${d.ciudad}, ${d.departamento} · ${d.telefono_contacto}`));
    bloqueDir.append(label);
  });
  bloqueDir.append(crear('p', 'sku', 'Agregar otra dirección:'), formularioDireccion());

  const bloqueDoc = crear('fieldset');
  bloqueDoc.append(crear('legend', '', 'Datos de facturación'));
  const tipo = crear('select'); tipo.name = 'tipo_documento';
  ['Cédula de ciudadanía', 'Cédula de extranjería', 'NIT', 'Pasaporte'].forEach((t) => {
    const o = crear('option', '', t); o.value = t; tipo.append(o);
  });
  const numero = crear('input'); numero.name = 'numero_documento'; numero.required = true;
  numero.inputMode = 'numeric'; numero.placeholder = 'Solo números';
  bloqueDoc.append(crear('label', '', 'Tipo de documento '), tipo, crear('label', '', 'Número de documento '), numero);

  const bloquePago = crear('fieldset');
  bloquePago.append(crear('legend', '', 'Medio de pago'));
  Object.entries(MEDIOS).forEach(([valor, info], i) => {
    const label = crear('label', 'opcion');
    const radio = crear('input'); radio.type = 'radio'; radio.name = 'medio_pago'; radio.value = valor; radio.required = true; radio.checked = i === 0;
    label.append(radio, crear('strong', '', info.titulo + ' · '), crear('span', '', info.texto));
    bloquePago.append(label);
  });
  bloquePago.append(crear('p', 'sku', 'El pago se confirma con un asesor de la tienda por WhatsApp. Tu pedido queda reservado mientras se confirma.'));

  const enviar = crear('button', 'boton-principal', 'Confirmar pedido');
  enviar.type = 'submit';
  form.append(bloqueDir, bloqueDoc, bloquePago, enviar);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(form));
    enviar.disabled = true;
    try {
      const pedido = await api('/pedidos', { metodo: 'POST', cuerpo: datos });
      confirmacion(pedido, datos.medio_pago);
    } catch (err) {
      enviar.disabled = false;
      if (err.status === 401) return location.href = '/login.html?volver=checkout.html';
      mensaje(contenido, err.message);
    }
  });

  const grid = crear('div', 'carrito-grid');
  grid.append(form, pintarResumen());
  contenido.replaceChildren(grid);
}

function enlaceWhatsApp(pedido, medio) {
  const lineas = carrito.items.map((i) => `- ${i.cantidad} x ${nombreItem(i)}`).join('\n');
  const texto = `Hola, quiero confirmar mi pedido #${pedido.id_pedido} en Cellmy.\n${lineas}\n` +
    `Total de productos: ${formatoCop.format(pedido.total)} (el envío lo pago al recibir).\n` +
    `Medio de pago: ${MEDIOS[medio] ? MEDIOS[medio].titulo : medio}.\n` +
    `¿Me muestran los colores disponibles de cada producto?`;
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`;
}

function confirmacion(pedido, medio) {
  const url = enlaceWhatsApp(pedido, medio);
  const bloque = crear('div', 'confirmacion');
  bloque.append(
    crear('h2', '', `¡Pedido #${pedido.id_pedido} registrado!`),
    crear('p', '', 'Tu pedido quedó pendiente de pago. Te llevamos a WhatsApp para que un asesor te muestre los colores disponibles y te indique cómo pagar.'),
  );
  const enlace = crear('a', 'boton-principal', 'Continuar en WhatsApp');
  enlace.href = url;
  const seguimiento = crear('a', 'boton-secundario', 'Ver mis pedidos');
  seguimiento.href = '/pedidos.html';
  contenido.replaceChildren(bloque, enlace, crear('p', ''), seguimiento);
  actualizarCabecera();
  setTimeout(() => { location.href = url; }, 2500);
}

async function cargar() {
  try {
    [direcciones, carrito] = await Promise.all([api('/cuenta/direcciones'), api('/carrito')]);
    if (!carrito.items.length) {
      contenido.replaceChildren(crear('p', 'mensaje', 'Tu carrito está vacío.'));
      return;
    }
    if (!direcciones.length) {
      const grid = crear('div', 'carrito-grid');
      const bloque = crear('div', 'formulario');
      bloque.append(crear('h2', '', 'Primero agrega una dirección de envío'), formularioDireccion());
      grid.append(bloque, pintarResumen());
      contenido.replaceChildren(grid);
      return;
    }
    pintarFormulario();
    actualizarCabecera();
  } catch (err) {
    if (err.status === 401) return location.href = '/login.html?volver=checkout.html';
    mensaje(contenido, 'No fue posible cargar la página de compra.');
  }
}

if (!tokenDe()) location.href = '/login.html?volver=checkout.html';
else cargar();

// Adaptadores de servicios externos.
// Hoy solo existe el modo simulado (PAGO_MODO=simulado). Cuando lleguen las
// credenciales de Wompi, Addi y Siigo se agrega la implementación real aquí,
// sin cambiar las rutas que usan estas funciones.

const modo = process.env.PAGO_MODO || 'simulado';

function crearTransaccionPago({ idPedido, monto }) {
  if (modo !== 'simulado') {
    throw new Error('Proveedor de pago no implementado: ' + modo);
  }
  return { referencia: `SIM-${idPedido}-${Date.now()}`, estado: 'pendiente', monto };
}

function solicitarFinanciacionAddi({ idPedido, monto }) {
  return { referencia: `ADDI-SIM-${idPedido}`, estado: 'pendiente', monto };
}

// SIIGO_MODO=simulado (por defecto): no se llama a Siigo ni se emite ninguna factura real.
// El modo real se activará cuando exista un ambiente de pruebas confirmado.
function emitirFacturaSiigo({ idPedido }) {
  if ((process.env.SIIGO_MODO || 'simulado') !== 'simulado') {
    throw new Error('La facturación real con Siigo aún no está habilitada. Usa SIIGO_MODO=simulado.');
  }
  return { numeroFactura: `SIM-FV-${idPedido}`, estado: 'pendiente_envio' };
}

module.exports = { crearTransaccionPago, solicitarFinanciacionAddi, emitirFacturaSiigo };

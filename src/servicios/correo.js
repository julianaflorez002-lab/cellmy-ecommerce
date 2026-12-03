// Envío de correos. Usa un servidor SMTP configurado con variables de entorno:
// SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS y SMTP_FROM.
const nodemailer = require('nodemailer');

let transporte = null;
function obtenerTransporte() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!transporte) {
    transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: Number(process.env.SMTP_PORT || 465) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporte;
}

async function enviarCorreo({ para, asunto, html }) {
  const t = obtenerTransporte();
  if (!t) {
    console.error('Correo no enviado: falta configurar SMTP_HOST, SMTP_USER y SMTP_PASS.');
    return false;
  }
  await t.sendMail({ from: process.env.SMTP_FROM || process.env.SMTP_USER, to: para, subject: asunto, html });
  return true;
}

module.exports = { enviarCorreo };

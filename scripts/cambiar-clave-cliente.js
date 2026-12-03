// Cambia la contraseña de una cuenta de cliente. Uso:
//   node scripts/cambiar-clave-cliente.js correo@ejemplo.com NuevaClave123
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../src/db');

(async () => {
  const [correo, password] = process.argv.slice(2);
  if (!correo || !password || password.length < 8) {
    console.log('Uso: node scripts/cambiar-clave-cliente.js correo contraseña (mínimo 8 caracteres)');
    process.exit(1);
  }
  const hash = await bcrypt.hash(password, 10);
  const { rowCount } = await pool.query('UPDATE cliente SET password_hash = $2 WHERE correo = $1', [correo.toLowerCase(), hash]);
  console.log(rowCount ? `Contraseña actualizada para ${correo}` : `No existe una cuenta con el correo ${correo}`);
  await pool.end();
})().catch((err) => { console.error(err.message); process.exit(1); });

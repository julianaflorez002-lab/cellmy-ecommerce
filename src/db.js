const { Pool } = require('pg');

// La conexión se toma de DATABASE_URL en el archivo .env
// En Vercel cada función abre sus propias conexiones; un límite pequeño evita agotar las de Neon.
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 });

module.exports = pool;

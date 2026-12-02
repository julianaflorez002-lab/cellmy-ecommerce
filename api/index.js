// Punto de entrada para Vercel: exporta la aplicación de Express.
// Vercel la ejecuta como función por solicitud; no se usa app.listen aquí.
require('dotenv').config();
module.exports = require('../src/app');

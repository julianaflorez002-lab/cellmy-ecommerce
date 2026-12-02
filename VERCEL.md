# Despliegue en Vercel (región São Paulo)

Este proyecto se puede publicar en Vercel sin cambiar el código. Render puede seguir activo hasta confirmar que Vercel funciona.

## Archivos añadidos para Vercel
- `api/index.js`: exporta la aplicación de Express como función.
- `vercel.json`: define la región `gru1` (São Paulo) y las rutas: `/api/*` va a la función y el resto sale de `public/`.
- `.vercelignore`: evita subir `.env`, `.git` y `node_modules`.
- `src/db.js`: limita a 3 conexiones por función, para no agotar las de Neon.

## Pasos
1. Sube los cambios a GitHub (repositorio `cellmy-ecommerce`) con GitHub Desktop.
2. En https://vercel.com, pulsa **Add New > Project** e importa el repositorio.
3. Antes de desplegar, en **Environment Variables** agrega:
   - `DATABASE_URL`: la misma cadena de Neon que usa Render.
   - `JWT_SECRET`: la misma frase que usas en Render.
   - `COSTO_ENVIO`: `18000`
   - `PAGO_MODO`: `simulado`
4. Pulsa **Deploy**. Cuando termine, Vercel dará una dirección del tipo `https://cellmy-xxxx.vercel.app`.
5. Prueba: `/api/salud`, el catálogo, el detalle de producto, el carrito, la compra y el panel `/admin.html`.

Mientras no se hayan probado todas las rutas en Vercel, no cambies los enlaces del informe.

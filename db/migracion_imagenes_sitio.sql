-- Migración: imágenes de la página principal administradas desde el panel.
-- Ejecútalo una sola vez. No borra datos.
CREATE TABLE IF NOT EXISTS imagen_sitio (
  clave        VARCHAR(60) PRIMARY KEY,
  tipo         VARCHAR(30) NOT NULL,
  contenido    BYTEA NOT NULL,
  actualizado  TIMESTAMP NOT NULL DEFAULT NOW()
);

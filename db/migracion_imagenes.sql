-- Migración: fotos de producto guardadas en la base de datos.
-- Ejecútalo una sola vez. No borra datos.
ALTER TABLE imagen_producto ALTER COLUMN url DROP NOT NULL;
ALTER TABLE imagen_producto ADD COLUMN IF NOT EXISTS tipo VARCHAR(30);
ALTER TABLE imagen_producto ADD COLUMN IF NOT EXISTS contenido BYTEA;

-- Migración: recuperación de contraseña de clientes.
-- Ejecútalo una sola vez en la base de datos. No borra datos.
CREATE TABLE IF NOT EXISTS recuperacion_clave (
  id_recuperacion SERIAL PRIMARY KEY,
  id_cliente      INT NOT NULL REFERENCES cliente(id_cliente) ON DELETE CASCADE,
  token_hash      VARCHAR(64) NOT NULL UNIQUE,
  expira          TIMESTAMP NOT NULL,
  usado           BOOLEAN NOT NULL DEFAULT FALSE,
  fecha           TIMESTAMP NOT NULL DEFAULT NOW()
);

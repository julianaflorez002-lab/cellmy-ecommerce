-- Migración: pago por asesor de WhatsApp (transferencia, Addi, tarjeta/PSE).
-- Ejecútalo una sola vez en la base de datos. No borra datos.
ALTER TABLE pedido DROP CONSTRAINT IF EXISTS pedido_medio_pago_check;
ALTER TABLE pedido ADD CONSTRAINT pedido_medio_pago_check
  CHECK (medio_pago IN ('transferencia', 'addi', 'tarjeta_pse', 'wompi'));

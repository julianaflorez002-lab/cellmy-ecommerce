-- Datos base para una base nueva: roles, permisos y categorías. Sin productos de ejemplo.
-- Ejecútalo después de schema.sql.
INSERT INTO rol (nombre, descripcion) VALUES
  ('Administrador', 'Acceso completo al panel'),
  ('Representante legal', 'Consulta y reportes'),
  ('Administrador de local', 'Productos y pedidos');

INSERT INTO permiso (modulo, accion) VALUES
  ('productos', 'ver'), ('productos', 'editar'),
  ('categorias', 'ver'), ('categorias', 'editar'),
  ('proveedores', 'ver'), ('proveedores', 'editar'),
  ('pedidos', 'ver'), ('pedidos', 'editar'),
  ('clientes', 'ver'), ('reportes', 'ver'),
  ('usuarios', 'ver'), ('usuarios', 'editar');

INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso FROM rol r, permiso p WHERE r.nombre = 'Administrador';

INSERT INTO categoria (nombre, descripcion) VALUES
  ('Celulares', 'Equipos de telefonía móvil'),
  ('Televisores', 'Televisores de distintas pulgadas');

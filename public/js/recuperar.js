// Recuperación de contraseña: solicitud por correo y cambio con el enlace recibido.
const aviso = document.getElementById('aviso');
const esRestablecer = location.pathname.endsWith('restablecer.html');

if (esRestablecer) {
  document.getElementById('form-restablecer').addEventListener('submit', async (e) => {
    e.preventDefault();
    const clave = document.getElementById('clave').value;
    if (clave !== document.getElementById('clave2').value) {
      return mensaje(aviso, 'Las contraseñas no coinciden.');
    }
    const token = new URLSearchParams(location.search).get('token');
    try {
      const r = await api('/auth/restablecer', { metodo: 'POST', cuerpo: { token, password: clave } });
      mensaje(aviso, r.mensaje, 'ok');
      setTimeout(() => { location.href = '/login.html'; }, 2000);
    } catch (err) { mensaje(aviso, err.message); }
  });
} else {
  document.getElementById('form-olvide').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('/auth/olvide', { metodo: 'POST', cuerpo: { correo: document.getElementById('correo').value } });
      mensaje(aviso, r.mensaje, 'ok');
    } catch (err) { mensaje(aviso, err.message); }
  });
}

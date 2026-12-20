import { useState } from 'react';
import Cabecera from '../componentes/Cabecera';
import { Externos, Suscripcion } from '../componentes/Calendarios';
import Icono from '../componentes/Icono';
import { CALENDARIOS_CONECTADOS_HABILITADOS } from '../config/features';
import { useApp, useSesion } from '../estado/contextos';
import { TEMAS, useTema } from '../estado/tema';
import { useApi } from '../estado/useApi';
import { descargar } from '../lib/api';
import { dinero } from '../lib/formato';

/** En escritorio el tema y la cuenta están al pie de la barra lateral. */
function Apariencia() {
  const [tema, setTema] = useTema();
  return (
    <section className="tarjeta solo-celular">
      <h2 className="tarjeta__titulo">Apariencia</h2>
      <div className="segmentado" role="group" aria-label="Tema">
        {TEMAS.map((t) => (
          <button key={t.valor} type="button" aria-pressed={tema === t.valor} onClick={() => setTema(t.valor)} aria-label={t.nombre} title={t.nombre}>
            <Icono nombre={t.icono} tamano={20} />
          </button>
        ))}
      </div>
      <p className="tenue">La primera opción sigue el modo claro u oscuro del dispositivo.</p>
    </section>
  );
}

function Dolar() {
  const { datos, error } = useApi('/cotizacion');
  return (
    <section className="tarjeta">
      <h2 className="tarjeta__titulo">Dólar blue</h2>
      {error && <p className="tenue">{error.message}</p>}
      {datos && (
        <p>
          Compra <strong className="importe">{dinero(datos.compra)}</strong> · Venta{' '}
          <strong className="importe">{dinero(datos.venta)}</strong>
          <br />
          <span className="tenue">
            Se usa la venta para pasar a pesos lo que se carga en dólares. Actualizada{' '}
            {new Date(`${datos.obtenida_en}Z`).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', hour12: false })}.
          </span>
        </p>
      )}
    </section>
  );
}

function Respaldo() {
  const { avisar } = useApp();
  const [error, setError] = useState(null);
  const bajar = (ruta) =>
    descargar(ruta).then(
      () => {
        setError(null);
        avisar('Copia descargada');
      },
      (err) => setError(err.message),
    );

  return (
    <section className="tarjeta">
      <h2 className="tarjeta__titulo">Copia de seguridad</h2>
      <p className="tenue">
        Todo vive en un solo archivo en el servidor. Bajen una copia cada tanto: la base completa sirve para restaurar la app; el CSV abre los
        movimientos en una planilla.
      </p>
      <div className="acciones acciones--inicio">
        <button type="button" className="boton boton--chico" onClick={() => bajar('/respaldo/base')}>
          <Icono nombre="descargar" tamano={18} /> Base completa
        </button>
        <button type="button" className="boton boton--chico" onClick={() => bajar('/respaldo/movimientos.csv')}>
          <Icono nombre="descargar" tamano={18} /> Movimientos (CSV)
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export default function Ajustes() {
  const { usuario, salir } = useSesion();

  return (
    <>
      <Cabecera titulo="Ajustes" accesos />
      <div className="dos-columnas dos-columnas--parejas pantalla">
        <div className="pila">
          <Apariencia />
          {CALENDARIOS_CONECTADOS_HABILITADOS && <Suscripcion />}
          <Dolar />
        </div>
        <div className="pila">
          {CALENDARIOS_CONECTADOS_HABILITADOS && <Externos />}
          <Respaldo />
          <section className="tarjeta solo-celular">
            <h2 className="tarjeta__titulo">Cuenta</h2>
            <p>
              {usuario.nombre} <span className="tenue">· {usuario.email}</span>
            </p>
            <button type="button" className="boton" onClick={salir}>
              <Icono nombre="salir" tamano={18} /> Cerrar sesión
            </button>
            <p className="tenue">Las categorías se editan en Movimientos → Categorías; los topes y el objetivo de ahorro, en Plan.</p>
          </section>
        </div>
      </div>
    </>
  );
}

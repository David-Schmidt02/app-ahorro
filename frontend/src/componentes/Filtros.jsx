import { useState } from 'react';
import Hoja from './Hoja';
import Icono from './Icono';

/**
 * Filtros de una vista en pantallas angostas: un botón con lo elegido que abre una hoja desde abajo.
 * Cada vista decide con `usePantallaAngosta` cuándo usarlo y cuándo dejar los controles a la vista.
 * Con `soloIcono` el botón muestra solo el ícono y la cuenta, para compartir la fila con un buscador.
 */
export default function Filtros({ titulo = 'Filtros', resumen, soloIcono = false, activos = 0, onLimpiar, textoListo = 'Listo', children }) {
  const [abierta, setAbierta] = useState(false);

  return (
    <>
      <button
        type="button"
        className={`boton-filtros${soloIcono ? ' boton-filtros--icono' : ''}`}
        aria-haspopup="dialog"
        aria-label={soloIcono ? titulo : undefined}
        title={soloIcono ? titulo : undefined}
        onClick={() => setAbierta(true)}
      >
        <Icono nombre="filtros" tamano={18} />
        {!soloIcono && <span className="boton-filtros__texto">{resumen}</span>}
        {activos > 0 && (
          <span className="boton-filtros__cuenta" aria-label={`${activos} activo${activos > 1 ? 's' : ''}`}>
            {activos}
          </span>
        )}
      </button>
      <Hoja titulo={titulo} abierta={abierta} onCerrar={() => setAbierta(false)}>
        <div className="filtros-hoja">{children}</div>
        <div className="acciones filtros-hoja__acciones">
          {onLimpiar && activos > 0 && (
            <button type="button" className="boton" onClick={onLimpiar}>
              Limpiar
            </button>
          )}
          <button type="button" className="boton boton--principal" onClick={() => setAbierta(false)}>
            {textoListo}
          </button>
        </div>
      </Hoja>
    </>
  );
}

/** Un grupo de opciones dentro de los filtros, con su título. */
export function GrupoFiltro({ titulo, children }) {
  return (
    <fieldset className="grupo-filtro">
      <legend className="grupo-filtro__titulo">{titulo}</legend>
      {children}
    </fieldset>
  );
}

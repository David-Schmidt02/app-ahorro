import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePantallaAngosta } from '../estado/usePantallaAngosta';
import Hoja from './Hoja';

const titulo = (sobre) => sobre.charAt(0).toUpperCase() + sobre.slice(1);

/**
 * Un «?» que explica una cifra o un concepto. En escritorio abre un globo que se cierra al tocar afuera;
 * en el celular, una hoja desde abajo: el globo se saldría del ancho de la pantalla.
 */
export default function Ayuda({ sobre, children }) {
  const [abierta, setAbierta] = useState(false);
  const angosta = usePantallaAngosta();
  const id = useId();
  const enGlobo = abierta && !angosta;
  return (
    <span className="ayuda">
      <button
        type="button"
        className="ayuda__boton"
        aria-label={`Qué es ${sobre}`}
        aria-expanded={abierta}
        aria-haspopup={angosta ? 'dialog' : undefined}
        aria-describedby={enGlobo ? id : undefined}
        onClick={() => setAbierta((x) => !x)}
        onBlur={() => !angosta && setAbierta(false)}
      >
        ?
      </button>
      {enGlobo && (
        <span id={id} className="ayuda__globo" role="tooltip">
          {children}
        </span>
      )}
      {/* Fuera del renglón: puede estar dentro de un <p> o un título, y los toques en la hoja no llegan a la tarjeta */}
      {angosta &&
        createPortal(
          <div onClick={(e) => e.stopPropagation()}>
            <Hoja titulo={titulo(sobre)} abierta={abierta} onCerrar={() => setAbierta(false)}>
              <p className="ayuda__texto">{children}</p>
            </Hoja>
          </div>,
          document.body,
        )}
    </span>
  );
}

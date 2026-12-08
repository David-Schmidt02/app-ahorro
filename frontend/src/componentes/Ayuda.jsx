import { useId, useState } from 'react';

/** Un «?» que explica una cifra o un concepto. Se abre al tocarlo y se cierra al tocar afuera. */
export default function Ayuda({ sobre, children }) {
  const [abierta, setAbierta] = useState(false);
  const id = useId();
  return (
    <span className="ayuda">
      <button
        type="button"
        className="ayuda__boton"
        aria-label={`Qué es ${sobre}`}
        aria-expanded={abierta}
        aria-describedby={abierta ? id : undefined}
        onClick={() => setAbierta((x) => !x)}
        onBlur={() => setAbierta(false)}
      >
        ?
      </button>
      {abierta && (
        <span id={id} className="ayuda__globo" role="tooltip">
          {children}
        </span>
      )}
    </span>
  );
}

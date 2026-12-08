import { useEffect, useRef, useState } from 'react';
import Icono from './Icono';

// Lo que hay que arrastrar la agarradera para que cuente como gesto y no como toque
const DESPLAZAMIENTO_GESTO = 40;

/**
 * Panel modal: hoja que sube desde abajo en el celular, diálogo centrado en pantallas grandes (más ancho con `ancha`).
 * En el celular, la agarradera de arriba la agranda a toda la pantalla con un toque o arrastrando hacia arriba;
 * otro toque la vuelve a su tamaño y arrastrar hacia abajo la achica o la cierra.
 */
export default function Hoja({ titulo, abierta, onCerrar, ancha = false, children }) {
  const ref = useRef(null);
  const inicioGesto = useRef(null);
  const [maximizada, setMaximizada] = useState(false);

  useEffect(() => {
    const dialogo = ref.current;
    if (abierta && !dialogo.open) dialogo.showModal();
    if (!abierta && dialogo.open) dialogo.close();
  }, [abierta]);

  const cerrar = () => {
    setMaximizada(false);
    onCerrar();
  };

  const soltar = (e) => {
    if (inicioGesto.current === null) return;
    const desplazamiento = e.clientY - inicioGesto.current;
    inicioGesto.current = null;
    if (desplazamiento < -DESPLAZAMIENTO_GESTO) setMaximizada(true);
    else if (desplazamiento > DESPLAZAMIENTO_GESTO) {
      if (maximizada) setMaximizada(false);
      else cerrar();
    } else setMaximizada((x) => !x);
  };

  return (
    <dialog
      ref={ref}
      className={`hoja${ancha ? ' hoja--ancha' : ''}${maximizada ? ' es-maximizada' : ''}`}
      onClose={cerrar}
      onClick={(e) => e.target === ref.current && cerrar()}
      aria-label={titulo}
    >
      <div className="hoja__cuerpo">
        <div className="hoja__tope">
          <button
            type="button"
            className="hoja__agarradera"
            aria-label={maximizada ? 'Achicar' : 'Agrandar a toda la pantalla'}
            aria-expanded={maximizada}
            onPointerDown={(e) => {
              inicioGesto.current = e.clientY;
            }}
            onPointerUp={soltar}
            onPointerCancel={() => {
              inicioGesto.current = null;
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' && e.key !== ' ') return;
              e.preventDefault();
              setMaximizada((x) => !x);
            }}
          />
          <header className="hoja__cabecera">
            <h2>{titulo}</h2>
            <button type="button" className="boton-icono" onClick={cerrar} aria-label="Cerrar">
              <Icono nombre="cerrar" />
            </button>
          </header>
        </div>
        {abierta && children}
      </div>
    </dialog>
  );
}

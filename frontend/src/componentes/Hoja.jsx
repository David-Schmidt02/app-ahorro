import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePantallaAngosta } from '../estado/usePantallaAngosta';
import Icono from './Icono';

// Lo que hay que arrastrar para que el gesto cambie el tamaño de la hoja; menos, vuelve a como estaba
const DESPLAZAMIENTO_GESTO = 40;
// Lo que se mueve el dedo antes de decidir si es un gesto vertical o un toque
const UMBRAL_DECISION = 8;
// Lo que dura la vuelta a su lugar (igual que la transición del CSS)
const DURACION_VUELTA = 200;
// Un toque en esto no agranda la hoja: es para usarlo
const CONTROLES = 'button, a, input, select, textarea, label, summary, [role="button"], [contenteditable]';

/** Si algo de adentro (una lista con su propio scroll) puede desplazarse en esa dirección antes que la hoja. */
function desplazaAdentro(desde, hoja, haciaAbajo) {
  for (let el = desde; el && el !== hoja; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight) {
      if (haciaAbajo ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight) return true;
    }
  }
  return false;
}

/**
 * Panel modal: hoja que sube desde abajo en el celular, diálogo centrado en pantallas grandes (más ancho con `ancha`).
 * En el celular sigue al dedo: hacia arriba crece hasta toda la pantalla, hacia abajo se achica o se cierra.
 * Un toque fuera de los controles la agranda; la agarradera alterna entre los dos tamaños.
 */
export default function Hoja({ titulo, abierta, onCerrar, ancha = false, children }) {
  const ref = useRef(null);
  const gesto = useRef(null);
  const recienArrastrada = useRef(false);
  const [maximizada, setMaximizada] = useState(false);
  const deslizable = usePantallaAngosta(640);

  useEffect(() => {
    const dialogo = ref.current;
    if (abierta && !dialogo.open) dialogo.showModal();
    if (!abierta && dialogo.open) dialogo.close();
  }, [abierta]);

  // Al agrandarse con el dedo, el alto del gesto pasa al de la clase sin salto: la transición termina el recorrido
  useLayoutEffect(() => {
    if (!maximizada) return;
    ref.current.style.height = '';
    ref.current.style.maxHeight = '';
  }, [maximizada]);

  const cerrar = () => {
    setMaximizada(false);
    onCerrar();
  };
  // Los gestos se registran una vez: cierran con la versión de cerrar del último render
  const cerrarActual = useRef(cerrar);
  useLayoutEffect(() => {
    cerrarActual.current = cerrar;
  });

  // Gestos con touch events y no pointer: hay que poder cancelar el scroll del contenido mientras se arrastra
  useEffect(() => {
    const dialogo = ref.current;
    if (!deslizable) return undefined;

    const volver = (estilos) => {
      dialogo.classList.remove('es-arrastrada');
      Object.assign(dialogo.style, estilos);
      setTimeout(() => {
        dialogo.style.height = '';
        dialogo.style.maxHeight = '';
        dialogo.style.transform = '';
      }, DURACION_VUELTA);
    };

    const empezar = (e) => {
      if (e.touches.length !== 1) return;
      const toque = e.touches[0];
      gesto.current = {
        x: toque.clientX,
        y: toque.clientY,
        alto: dialogo.getBoundingClientRect().height,
        enTope: Boolean(e.target.closest('.hoja__tope')) && !e.target.closest('.hoja__cabecera button'),
        origen: e.target,
        modo: null,
        dy: 0,
      };
    };

    const mover = (e) => {
      const g = gesto.current;
      if (!g || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - g.x;
      const dy = e.touches[0].clientY - g.y;
      if (g.modo === null) {
        if (Math.abs(dy) < UMBRAL_DECISION && Math.abs(dx) < UMBRAL_DECISION) return;
        const vertical = Math.abs(dy) > Math.abs(dx);
        const haciaAbajo = dy > 0;
        const maxi = dialogo.classList.contains('es-maximizada');
        // Arriba de todo, o sin agrandar todavía: el gesto es de la hoja; si no, el contenido se desplaza como siempre
        const mueveLaHoja = haciaAbajo ? dialogo.scrollTop <= 0 || g.enTope : !maxi;
        g.modo = vertical && mueveLaHoja && (g.enTope || !desplazaAdentro(g.origen, dialogo, haciaAbajo)) ? 'hoja' : 'nada';
        if (g.modo === 'hoja') dialogo.classList.add('es-arrastrada');
      }
      if (g.modo !== 'hoja') return;
      e.preventDefault();
      g.dy = dy;
      if (dy < 0 && !dialogo.classList.contains('es-maximizada')) {
        dialogo.style.maxHeight = 'none';
        dialogo.style.height = `${Math.min(g.alto - dy, window.innerHeight)}px`;
        dialogo.style.transform = '';
      } else {
        dialogo.style.height = '';
        dialogo.style.maxHeight = '';
        dialogo.style.transform = `translateY(${Math.max(dy, 0)}px)`;
      }
    };

    const soltar = () => {
      const g = gesto.current;
      gesto.current = null;
      if (!g || g.modo !== 'hoja') return;
      recienArrastrada.current = true;
      setTimeout(() => {
        recienArrastrada.current = false;
      }, 350);
      const maxi = dialogo.classList.contains('es-maximizada');
      if (g.dy < -DESPLAZAMIENTO_GESTO && !maxi) {
        dialogo.classList.remove('es-arrastrada');
        setMaximizada(true);
      } else if (g.dy > DESPLAZAMIENTO_GESTO) {
        dialogo.classList.remove('es-arrastrada');
        dialogo.style.transform = '';
        if (maxi) setMaximizada(false);
        else cerrarActual.current();
      } else if (g.dy < 0) {
        volver({ height: `${g.alto}px` });
      } else {
        volver({ transform: '' });
      }
    };

    dialogo.addEventListener('touchstart', empezar, { passive: true });
    dialogo.addEventListener('touchmove', mover, { passive: false });
    dialogo.addEventListener('touchend', soltar);
    dialogo.addEventListener('touchcancel', soltar);
    return () => {
      dialogo.removeEventListener('touchstart', empezar);
      dialogo.removeEventListener('touchmove', mover);
      dialogo.removeEventListener('touchend', soltar);
      dialogo.removeEventListener('touchcancel', soltar);
    };
  }, [deslizable]);

  const tocar = (e) => {
    if (e.target === ref.current) return cerrar();
    if (deslizable && !maximizada && !recienArrastrada.current && !e.target.closest(CONTROLES)) setMaximizada(true);
  };

  return (
    <dialog
      ref={ref}
      className={`hoja${ancha ? ' hoja--ancha' : ''}${maximizada ? ' es-maximizada' : ''}`}
      onClose={cerrar}
      onClick={tocar}
      aria-label={titulo}
    >
      <div className="hoja__cuerpo">
        <div className="hoja__tope">
          <button
            type="button"
            className="hoja__agarradera"
            aria-label={maximizada ? 'Achicar' : 'Agrandar a toda la pantalla'}
            aria-expanded={maximizada}
            onClick={() => !recienArrastrada.current && setMaximizada((x) => !x)}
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

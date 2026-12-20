import { useRef } from 'react';

const ANGOSTA = '(max-width: 879px)';
const SIN_MOVIMIENTO = '(prefers-reduced-motion: reduce)';
// Lo que se mueve el dedo antes de decidir si el gesto es horizontal
const UMBRAL_DECISION = 10;
// Lo que hay que deslizar para pasar de sección: lento, o con un movimiento corto y rápido (px y px por ms)
const DISTANCIA = 80;
const DISTANCIA_RAPIDA = 30;
const VELOCIDAD_RAPIDA = 0.5;

const seDesplaza = (e) => ['auto', 'scroll'].includes(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1;

/** Si el dedo se apoya en algo que ya usa el gesto horizontal (gráficos, hojas, campos, filas con scroll), es suyo. */
function tieneGestoPropio(elemento, limite) {
  for (let e = elemento; e && e !== limite; e = e.parentElement) {
    if (e.matches('dialog, input, select, textarea')) return true;
    if (getComputedStyle(e).touchAction !== 'auto' || seDesplaza(e)) return true;
  }
  return false;
}

/**
 * Deslizar con el dedo para pasar a la sección de al lado, en pantallas angostas.
 * `hayVecina(1 | -1)` dice si hay una a la derecha o a la izquierda y `alPasar` navega.
 * Devuelve la ref de lo que acompaña al dedo y los manejadores.
 */
export function useDeslizar(hayVecina, alPasar) {
  const contenido = useRef(null);
  const gesto = useRef(null);

  const soltar = (desde) => {
    const main = contenido.current;
    gesto.current = null;
    main.style.transform = '';
    if (desde && !window.matchMedia(SIN_MOVIMIENTO).matches) {
      main.animate([desde, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
  };
  const volver = () => soltar({ transform: contenido.current.style.transform, opacity: 1 });

  const gestos = {
    onPointerDown: (e) => {
      // Un segundo dedo cancela el gesto: es un zoom
      if (gesto.current?.moviendo) soltar();
      gesto.current = null;
      if (e.pointerType !== 'touch' || !e.isPrimary || !window.matchMedia(ANGOSTA).matches) return;
      if (tieneGestoPropio(e.target, e.currentTarget)) return;
      gesto.current = { x: e.clientX, y: e.clientY, inicio: e.timeStamp, moviendo: false };
    },
    onPointerMove: (e) => {
      const g = gesto.current;
      if (!g || !e.isPrimary) return;
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      if (!g.moviendo) {
        if (Math.hypot(dx, dy) < UMBRAL_DECISION) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.5) {
          gesto.current = null;
          return;
        }
        g.moviendo = true;
      }
      // Sin sección de ese lado apenas se mueve: avisa que no hay más
      contenido.current.style.transform = `translateX(${dx * (hayVecina(dx < 0 ? 1 : -1) ? 0.5 : 0.12)}px)`;
    },
    onPointerUp: (e) => {
      const g = gesto.current;
      if (!g?.moviendo || !e.isPrimary) return;
      const dx = e.clientX - g.x;
      const lado = dx < 0 ? 1 : -1;
      const rapido = Math.abs(dx) > DISTANCIA_RAPIDA && Math.abs(dx) / (e.timeStamp - g.inicio) > VELOCIDAD_RAPIDA;
      if (!hayVecina(lado) || !(rapido || Math.abs(dx) > DISTANCIA)) return volver();
      alPasar(lado);
      soltar({ transform: `translateX(${lado * 56}px)`, opacity: 0 });
    },
    onPointerCancel: () => {
      if (gesto.current?.moviendo) volver();
      gesto.current = null;
    },
  };
  return [contenido, gestos];
}

import { useCallback, useSyncExternalStore } from 'react';

/**
 * Si la pantalla es más angosta que `corte` px; se actualiza al girar o redimensionar.
 * El corte por defecto es el del CSS: desde 880px la app pasa a escritorio.
 */
export function usePantallaAngosta(corte = 880) {
  const consulta = `(max-width: ${corte - 1}px)`;
  const suscribir = useCallback(
    (avisar) => {
      const lista = window.matchMedia(consulta);
      lista.addEventListener('change', avisar);
      return () => lista.removeEventListener('change', avisar);
    },
    [consulta],
  );
  return useSyncExternalStore(suscribir, () => window.matchMedia(consulta).matches);
}

import { dinero } from '../lib/formato';
import Icono from './Icono';

// Una zona angosta no tiene lugar para su nombre
const ANCHO_MINIMO_ROTULO = 22;

/** En qué zona cae un ahorro respecto del objetivo. */
function estadoDe(valor, objetivo) {
  if (valor < 0) return { clave: 'sin-ahorro', nombre: 'Sin ahorro', icono: 'baja' };
  if (valor < objetivo) return { clave: 'abajo', nombre: 'Abajo del objetivo', icono: 'baja' };
  return { clave: 'cumplen', nombre: 'Cumplen el objetivo', icono: 'sube' };
}

/**
 * Un ahorro sobre tres zonas (sin ahorro, abajo del objetivo, cumplen), con la marca donde cae
 * y cuánto le falta o le sobra respecto del objetivo.
 */
export default function Medidor({ valor, objetivo }) {
  // Un margen a cada lado para que la marca no quede pegada al borde
  const minimo = Math.min(valor - objetivo * 0.1, -objetivo * 0.3);
  const maximo = Math.max(valor + objetivo * 0.1, objetivo * 1.6);
  const posicion = (monto) => ((monto - minimo) / (maximo - minimo)) * 100;
  const zonas = [
    { clave: 'sin-ahorro', nombre: 'Sin ahorro', desde: minimo, hasta: 0 },
    { clave: 'abajo', nombre: 'Abajo', desde: 0, hasta: objetivo },
    { clave: 'cumplen', nombre: 'Cumplen', desde: objetivo, hasta: maximo },
  ].map((z) => ({ ...z, ancho: posicion(z.hasta) - posicion(z.desde) }));
  const estado = estadoDe(valor, objetivo);
  const diferencia = valor - objetivo;

  return (
    <div className={`medidor medidor--${estado.clave}`}>
      <div className="medidor__cabecera">
        <span className="medidor__icono" aria-hidden="true">
          <Icono nombre={estado.icono} tamano={20} />
        </span>
        <div className="medidor__texto">
          <p className="medidor__estado">{estado.nombre}</p>
          <p className="medidor__valor">
            <strong className={valor < 0 ? 'es-negativo' : ''}>{dinero(valor)}</strong>
            <span className="medidor__chip" title={`Contra el objetivo de ${dinero(objetivo)}`}>
              {dinero(Math.abs(diferencia))} {diferencia < 0 ? 'bajo' : 'sobre'} el objetivo
            </span>
          </p>
        </div>
      </div>
      <div className="medidor__pista" role="img" aria-label={`${estado.nombre}: ${dinero(valor)} contra un objetivo de ${dinero(objetivo)}`}>
        {zonas.map((z) => (
          <span key={z.clave} className={`medidor__zona medidor__zona--${z.clave}`} style={{ width: `${z.ancho}%` }}>
            {z.ancho >= ANCHO_MINIMO_ROTULO && z.nombre}
          </span>
        ))}
        <span className="medidor__marca" style={{ left: `${posicion(valor)}%` }} />
      </div>
    </div>
  );
}

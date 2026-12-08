import { dinero } from '../lib/formato';
import Icono from './Icono';

/**
 * Cifras en tarjetitas con ícono: título, monto y una nota con su parte.
 * Cada item: clave, tono (ingreso, gasto, ahorro, prescindible, neutro o alerta), icono, titulo, monto (o texto, si no
 * es plata), parte y nota.
 */
export default function Indicadores({ items }) {
  return (
    <div className="indicadores-caja">
      <dl className="indicadores" data-cantidad={items.length}>
        {items.map((i) => (
          <div key={i.clave} className={`indicador indicador--${i.tono}`}>
            <span className="indicador__icono" aria-hidden="true">
              <Icono nombre={i.icono} tamano={16} />
            </span>
            <div className="indicador__texto">
              <dt>{i.titulo}</dt>
              <dd className={i.monto < 0 ? 'es-alerta' : ''}>{i.texto ?? dinero(i.monto)}</dd>
              {(i.parte || i.nota) && (
                <dd className="indicador__nota">
                  {i.parte && <strong>{i.parte}</strong>} {i.nota}
                </dd>
              )}
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}

import { dinero } from '../lib/formato';

const pct = (valor, total) => `${Math.max(0, Math.min(100, (valor / total) * 100))}%`;

/** Una parte de la barra en la leyenda: el nombre con su muestra arriba y el monto abajo. */
function Parte({ clase, nombre, monto, detalle }) {
  return (
    <span className="barra-mes__parte" title={detalle}>
      <span className={`leyenda leyenda--${clase}`}>{nombre}</span>
      <span className="barra-mes__monto">{dinero(monto)}</span>
    </span>
  );
}

/**
 * El mes en una barra: el renglón es la plata del mes (lo cobrado, y punteado lo que falta cobrar);
 * encima, lo gastado en tinta, lo comprometido sin pagar rayado, lo que queda de los cupos semanales
 * con un rayado más suave y, punteado, lo que se estima gastar en el resto. La marca es el objetivo de ahorro:
 * a su derecha está lo que hay que dejar sin tocar.
 */
export default function BarraMes({ resumen }) {
  const { ingresos, pendiente_ingresos: porCobrar, gastos, pendiente_gastos: porPagar, objetivo_ars: objetivo } = resumen;
  const cupos = resumen.reservado_cupos;
  const resto = resumen.estimado_resto;
  const disponible = ingresos + porCobrar;
  const comprometido = gastos + porPagar + cupos + resto;
  const total = Math.max(disponible, comprometido, 1);
  const libre = disponible - comprometido;

  const limite = objetivo && disponible > 0 ? Math.max(0, disponible - objetivo) : null;
  const enRiesgo = limite !== null && comprometido > limite;

  const descripcion = `Ingresos ${dinero(disponible)}, gastado ${dinero(gastos)}, por pagar ${dinero(porPagar)}${
    cupos > 0 ? `, por gastar de los cupos ${dinero(cupos)}` : ''
  }${resto > 0 ? `, estimado en el resto ${dinero(resto)}` : ''}, libre ${dinero(libre)}`;

  return (
    <figure className="barra-mes">
      <div className="barra-mes__pista" role="img" aria-label={descripcion}>
        <div className="barra-mes__cobrado" style={{ width: pct(ingresos, total) }} />
        {porCobrar > 0 && <div className="barra-mes__por-cobrar" style={{ left: pct(ingresos, total), width: pct(porCobrar, total) }} />}
        <div className="barra-mes__gastado" style={{ width: pct(gastos, total) }} />
        {porPagar > 0 && <div className="barra-mes__por-pagar" style={{ left: pct(gastos, total), width: pct(porPagar, total) }} />}
        {cupos > 0 && <div className="barra-mes__cupos" style={{ left: pct(gastos + porPagar, total), width: pct(cupos, total) }} />}
        {resto > 0 && <div className="barra-mes__resto" style={{ left: pct(gastos + porPagar + cupos, total), width: pct(resto, total) }} />}
        {limite !== null && (
          <div className={`barra-mes__objetivo${enRiesgo ? ' es-riesgo' : ''}`} style={{ left: pct(limite, total) }}>
            <span>ahorro</span>
          </div>
        )}
      </div>
      <figcaption className="barra-mes__leyenda">
        <Parte clase="gastado" nombre="Gastado" monto={gastos} />
        <Parte clase="por-pagar" nombre="Por pagar" monto={porPagar} />
        {cupos > 0 && <Parte clase="cupos" nombre="Cupos" monto={cupos} />}
        {resto > 0 && (
          <Parte
            clase="resto"
            nombre="Resto estimado"
            monto={resto}
            detalle="Lo que queda de los presupuestos y, en las categorías sin tope, lo que gastan en una semana típica"
          />
        )}
      </figcaption>
    </figure>
  );
}

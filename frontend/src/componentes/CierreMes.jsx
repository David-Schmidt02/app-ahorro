import { useState } from 'react';
import { Link } from 'react-router-dom';
import FormAporte from './FormAporte';
import Hoja from './Hoja';
import Icono from './Icono';
import { useApp } from '../estado/contextos';
import { useApi } from '../estado/useApi';
import { avanceDelMes, mesActual, nombreMesSolo, sumarMeses } from '../lib/fechas';
import { dinero } from '../lib/formato';

// Pasada la primera quincena el cierre ya no es noticia
const ULTIMO_DIA_VISIBLE = 15;
const porcentaje = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 0 });

const claveDescarte = (mes) => `ahorro.cierre.${mes}`;

function descartado(mes) {
  try {
    return Boolean(localStorage.getItem(claveDescarte(mes)));
  } catch {
    return false;
  }
}

/** La categoría cuyo gasto más subió respecto del mes anterior, o null si ninguna subió. */
function laQueMasCrecio(actual, anterior) {
  const antes = new Map(anterior.map((c) => [c.categoria.id, c.gastado]));
  const subas = actual.map((c) => ({ nombre: c.categoria.nombre, suba: c.gastado - (antes.get(c.categoria.id) ?? 0) }));
  const mayor = subas.sort((a, b) => b.suba - a.suba)[0];
  return mayor?.suba > 0 ? mayor : null;
}

function Datos({ cerrado, mes }) {
  const anterior = sumarMeses(mes, -1);
  const { datos: previo } = useApi(`/resumen?mes=${anterior}`);
  const numeroMes = Number(mes.slice(5));
  const { datos: evolucion } = useApi(`/evolucion?hasta=${mes}&meses=${Math.max(numeroMes, 2)}`);
  const anio = mes.slice(0, 4);
  const delAnio = evolucion?.meses.filter((m) => m.mes.startsWith(anio)).reduce((suma, m) => suma + m.ahorro, 0);
  const variacion = cerrado.gastos_mes_anterior ? cerrado.gastos / cerrado.gastos_mes_anterior - 1 : null;
  const crecio = previo && laQueMasCrecio(cerrado.categorias, previo.categorias);

  return (
    <ul className="cierre__datos">
      <li>
        Gastaron {dinero(cerrado.gastos)}
        {variacion !== null && Math.abs(variacion) >= 0.01
          ? `, ${porcentaje.format(Math.abs(variacion))} ${variacion > 0 ? 'más' : 'menos'} que en ${nombreMesSolo(anterior)}.`
          : '.'}
      </li>
      {crecio && (
        <li>
          Lo que más subió: {crecio.nombre}, {dinero(crecio.suba)} más que en {nombreMesSolo(anterior)}.
        </li>
      )}
      {delAnio !== undefined && numeroMes > 1 && (
        <li>
          En {anio} llevan ahorrado {dinero(delAnio)}.
        </li>
      )}
    </ul>
  );
}

/** Cuánto de lo ahorrado en el mes ya guardaron. */
function Guardado({ delMes }) {
  const { guardado, sin_guardar: falta } = delMes;
  if (guardado === 0) return null;
  return (
    <p className="cierre__guardado">
      {falta > 0 ? `Ya guardaron ${dinero(guardado)}: quedan ${dinero(falta)} sin guardar. ` : `Guardaron ${dinero(guardado)}. `}
      <Link to="/ahorro">Ver el ahorro</Link>
    </p>
  );
}

/** En la primera quincena, el resumen del mes que terminó: ahorro contra el objetivo, qué cambió y el botón para guardarlo. */
export default function CierreMes() {
  const { mes, setMes } = useApp();
  const cerradoMes = sumarMeses(mesActual(), -1);
  const [oculto, setOculto] = useState(() => descartado(cerradoMes));
  const visible = mes === mesActual() && avanceDelMes(mes).dia <= ULTIMO_DIA_VISIBLE && !oculto;
  const { datos: cerrado } = useApi(visible ? `/resumen?mes=${cerradoMes}` : null);
  const { datos: ahorro } = useApi(visible ? '/ahorro' : null);
  const [guardando, setGuardando] = useState(false);

  if (!visible || !cerrado || cerrado.ingresos + cerrado.gastos === 0) return null;

  const descartar = () => {
    try {
      localStorage.setItem(claveDescarte(cerradoMes), '1');
    } catch {
      // Sin almacenamiento vuelve a aparecer al recargar; no es grave
    }
    setOculto(true);
  };

  const objetivo = cerrado.objetivo_ars;
  const diferencia = objetivo ? cerrado.ahorro - objetivo : null;
  const delMes = ahorro?.meses.find((m) => m.mes === cerradoMes);
  const falta = delMes?.sin_guardar ?? 0;

  return (
    <>
      <section className="tarjeta tarjeta--cierre" aria-labelledby="cierre-titulo">
        <div className="tarjeta__cabecera">
          <h2 id="cierre-titulo" className="tarjeta__titulo">
            Así cerró {nombreMesSolo(cerradoMes)}
          </h2>
          <button
            type="button"
            className="boton-icono cierre__cerrar"
            onClick={descartar}
            aria-label={`Listo, ocultar el cierre de ${nombreMesSolo(cerradoMes)}`}
            title="Listo"
          >
            <Icono nombre="cerrar" tamano={18} />
          </button>
        </div>
        <div className="cierre__ahorro">
          <p>
            {cerrado.ahorro < 0 ? 'Gastaron más de lo que entró: ' : 'Ahorraron '}
            <strong className={`cierre__monto${cerrado.ahorro < 0 ? ' es-negativo' : ''}`}>{dinero(Math.abs(cerrado.ahorro))}</strong>
          </p>
          {diferencia !== null && (
            <p className={diferencia >= 0 ? 'es-bien' : 'es-alerta'}>
              {diferencia >= 0
                ? `Cumplieron el objetivo de ${dinero(objetivo)}${diferencia > 0 ? ` y sobraron ${dinero(diferencia)}` : ''}.`
                : `Faltaron ${dinero(-diferencia)} para el objetivo de ${dinero(objetivo)}.`}
            </p>
          )}
        </div>
        <Datos cerrado={cerrado} mes={cerradoMes} />
        {delMes && <Guardado delMes={delMes} />}
        <div className="acciones acciones--inicio">
          {falta > 0 && (
            <button type="button" className="boton boton--principal boton--chico" onClick={() => setGuardando(true)}>
              {delMes.guardado > 0 ? 'Guardar el resto' : 'Guardarlo'}
            </button>
          )}
          <button type="button" className="boton boton--chico" onClick={() => setMes(cerradoMes)}>
            Ver {nombreMesSolo(cerradoMes)}
          </button>
        </div>
      </section>
      <Hoja titulo={`Guardar lo de ${nombreMesSolo(cerradoMes)}`} abierta={guardando} onCerrar={() => setGuardando(false)}>
        {guardando && <FormAporte cuentas={ahorro.cuentas} mes={cerradoMes} sugerido={falta} onListo={() => setGuardando(false)} />}
      </Hoja>
    </>
  );
}

import { Link } from 'react-router-dom';
import CabeceraPlan from '../componentes/CabeceraPlan';
import Estado from '../componentes/Estado';
import Grafico, { Leyenda, SelectorTipo, Tabla } from '../componentes/Grafico';
import { IconoCategoria } from '../componentes/Icono';
import Medidor from '../componentes/Medidor';
import SelectorRitmo from '../componentes/SelectorRitmo';
import { useApp } from '../estado/contextos';
import { useApi } from '../estado/useApi';
import { useRitmo } from '../estado/useRitmo';
import { useRecordado } from '../estado/useRecordado';
import { deISO, diaLargo, hoy, mesActual, nombreMes, nombreMesSolo, sumarMeses } from '../lib/fechas';
import { dinero } from '../lib/formato';

const SERIES = [
  { clave: 'gastado', nombre: 'Gastado', nombreEstimado: 'Proyectado' },
  { clave: 'plan', nombre: 'Plan', forma: 'linea' },
];
const SERIES_TIPO = [
  { clave: 'necesario', nombre: 'Necesario' },
  { clave: 'prescindible', nombre: 'Prescindible' },
];
const MESES_TENDENCIA = 6;
const MAXIMO_CAMBIOS = 6;
const capitalizar = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
const porcentaje = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 0 });

/** Un ahorro del mes: con objetivo, sobre el medidor de zonas; sin objetivo, el monto solo. */
function Kpi({ titulo, monto, objetivo, notas, accion = null }) {
  return (
    <section className="tarjeta kpi">
      <header className="kpi__cabecera">
        <h2 className="kpi__titulo">{titulo}</h2>
        {accion}
      </header>
      {objetivo && monto !== null ? (
        <Medidor valor={monto} objetivo={objetivo} />
      ) : (
        <p className={`kpi__monto${monto < 0 ? ' es-negativo' : ''}`}>{monto === null ? '—' : dinero(monto)}</p>
      )}
      {notas.filter(Boolean).map((n) => (
        <p key={n.texto} className={`kpi__nota ${n.clase ?? 'tenue'}`}>
          {n.texto}
        </p>
      ))}
    </section>
  );
}

function Kpis({ datos, ritmo, onRitmo }) {
  const { ahorro_plan: plan, ahorro_proyectado: proyectado, objetivo_ars: objetivo } = datos;
  const diferencia = proyectado === null ? null : proyectado - plan;
  const enCurso = datos.dias.some((d) => d.estimado) && proyectado !== null;
  return (
    <div className="kpis">
      <Kpi
        titulo="Ahorro según el plan"
        monto={plan}
        objetivo={objetivo}
        notas={[{ texto: `Ingresos ${dinero(datos.ingresos)} menos el plan de ${dinero(datos.gasto_plan)}.` }]}
      />
      <Kpi
        titulo={enCurso ? 'Ahorro proyectado' : 'Ahorro logrado'}
        monto={proyectado}
        objetivo={objetivo}
        accion={enCurso && <SelectorRitmo ritmo={ritmo} onElegir={onRitmo} />}
        notas={
          proyectado === null
            ? [{ texto: 'Cuando empiece el mes se ve lo que van logrando.' }]
            : [
                { texto: `${enCurso ? 'A este ritmo gastan' : 'Gastaron'} ${dinero(datos.gasto_proyectado)}.` },
                diferencia !== 0 && {
                  texto: `${enCurso ? 'Ahorrarían' : 'Ahorraron'} ${dinero(Math.abs(diferencia))} ${diferencia < 0 ? 'menos' : 'más'} que con el plan.`,
                  clase: diferencia < 0 ? 'es-alerta' : 'es-bien',
                },
              ]
        }
      />
    </div>
  );
}

function PlanContraGastado({ datos, ritmo }) {
  const [tipo, setTipo] = useRecordado('ahorro.plan.tipo', 'lineas');
  const hoyISO = hoy();
  const puntos = datos.dias.map((d) => ({
    clave: d.fecha,
    eje: String(deISO(d.fecha).getDate()),
    titulo: capitalizar(`${diaLargo(d.fecha)} de ${nombreMesSolo(d.fecha.slice(0, 7))}`),
    valores: { gastado: d.gastado, plan: d.plan },
    estimado: d.estimado,
    resaltado: d.fecha === hoyISO,
  }));
  const conProyeccion = datos.dias.some((d) => d.estimado && d.gastado !== null);
  const conGasto = datos.dias.some((d) => d.gastado !== null);

  return (
    <section className="tarjeta">
      <header className="tarjeta__cabecera">
        <h2 className="tarjeta__titulo">El plan contra lo gastado</h2>
        <SelectorTipo tipo={tipo} onCambio={setTipo} />
      </header>
      <Leyenda
        items={[
          ...(conGasto ? [{ clave: 'gastado', nombre: 'Gastado' }] : []),
          ...(conProyeccion ? [{ clave: 'proyeccion', clase: 'serie--gastado clave-linea--punteada', nombre: 'Proyección' }] : []),
          { clave: 'plan', nombre: 'Plan' },
          ...(conGasto ? [{ clave: 'exceso', nombre: 'Por encima del plan' }] : []),
        ]}
      />
      <Grafico
        puntos={puntos}
        series={SERIES}
        tipo={tipo}
        exceso={{ serie: 'gastado', limite: 'plan' }}
        descripcion={`Lo gastado en ${nombreMesSolo(datos.mes)}, acumulado día a día, contra el plan${conProyeccion ? ', con la proyección desde hoy' : ''}.`}
      />
      <p className="tenue pie-grafico">Acumulado del mes{conProyeccion
          ? `; desde mañana, la proyección: los fijos que faltan, lo que queda de los cupos y, en el resto, el ritmo de gasto de ${ritmo === 'meses' ? 'los últimos 3 meses' : 'las últimas 4 semanas'}`
          : ''}.</p>
      <Tabla puntos={puntos} series={SERIES} rotulo="Día" />
    </section>
  );
}

/** Lo gastado de cada mes partido en necesario y prescindible, para ver si lo evitable crece o baja. */
function NecesarioYPrescindible({ mes }) {
  const { datos } = useApi(`/evolucion?hasta=${mes}&meses=${MESES_TENDENCIA}`);
  if (!datos) return null;
  const conMarcas = datos.meses.some((m) => m.prescindibles > 0);
  const puntos = datos.meses.map((m) => ({
    clave: m.mes,
    eje: capitalizar(nombreMesSolo(m.mes).slice(0, 3)),
    titulo: capitalizar(nombreMes(m.mes)),
    valores: { necesario: m.gastos - m.prescindibles, prescindible: m.prescindibles },
    resaltado: m.mes === mes,
  }));
  const [antes, elegido] = datos.meses.slice(-2);
  const parte = (m) => porcentaje.format(m.prescindibles / m.gastos);
  const enCurso = mes === mesActual();

  return (
    <section className="tarjeta">
      <h2 className="tarjeta__titulo">Necesario y prescindible, mes a mes</h2>
      {!conMarcas ? (
        <p className="tenue">
          Marquen en <Link to="/movimientos?vista=categorias">Movimientos › Categorías</Link> cuáles son prescindibles (salidas, ropa, gustos) para ver acá cuánto pesan.
        </p>
      ) : (
        <>
          {antes.gastos > 0 && elegido.gastos > 0 && (
            <p className="tenue">
              Lo prescindible fue el {parte(antes)} del gasto en {nombreMesSolo(antes.mes)} y {enCurso ? 'es' : 'fue'} el {parte(elegido)} en{' '}
              {enCurso ? 'lo que va de ' : ''}
              {nombreMesSolo(elegido.mes)}.
            </p>
          )}
          <Leyenda items={SERIES_TIPO} />
          <Grafico
            puntos={puntos}
            series={SERIES_TIPO}
            tipo="barras"
            apilado
            conPorcentaje
            descripcion={`Gasto de los últimos ${MESES_TENDENCIA} meses, partido en necesario y prescindible.`}
          />
          <Tabla puntos={puntos} series={SERIES_TIPO} rotulo="Mes" />
        </>
      )}
    </section>
  );
}

/** Suma lo gastado por categoría sin los fijos, hasta el día `tope` del mes (todo el mes si es null). */
function porCategoria(movimientos, tope) {
  const suma = new Map();
  for (const m of movimientos) {
    if (m.programado_id || (tope !== null && Number(m.fecha.slice(8)) > tope)) continue;
    const previo = suma.get(m.categoria.id) ?? { categoria: m.categoria, monto: 0 };
    suma.set(m.categoria.id, { ...previo, monto: previo.monto + m.monto_ars });
  }
  return suma;
}

/** Las categorías cuyo gasto variable más cambió contra el mes anterior; en el mes en curso, hasta el mismo día. */
function QueCambio({ mes }) {
  const anterior = sumarMeses(mes, -1);
  const { datos: ahora } = useApi(`/movimientos?mes=${mes}&tipo=gasto`);
  const { datos: antes } = useApi(`/movimientos?mes=${anterior}&tipo=gasto`);
  if (!ahora || !antes) return null;
  const enCurso = mes === mesActual();
  const tope = enCurso ? Number(hoy().slice(8)) : null;
  const [deAhora, deAntes] = [porCategoria(ahora, tope), porCategoria(antes, tope)];
  const cambios = [...new Set([...deAhora.keys(), ...deAntes.keys()])]
    .map((id) => {
      const [a, b] = [deAhora.get(id), deAntes.get(id)];
      return { categoria: (a ?? b).categoria, ahora: a?.monto ?? 0, antes: b?.monto ?? 0 };
    })
    .map((c) => ({ ...c, diferencia: c.ahora - c.antes }))
    .filter((c) => Math.abs(c.diferencia) >= 1)
    .sort((x, y) => Math.abs(y.diferencia) - Math.abs(x.diferencia))
    .slice(0, MAXIMO_CAMBIOS);
  const mayor = Math.max(...cambios.map((c) => Math.abs(c.diferencia)), 1);

  return (
    <section className="tarjeta">
      <header className="tarjeta__cabecera">
        <h2 className="tarjeta__titulo">Qué cambió contra {nombreMesSolo(anterior)}</h2>
        <span className="tenue">{enCurso ? `Del 1 al ${tope}, sin fijos` : 'Sin fijos'}</span>
      </header>
      {cambios.length === 0 ? (
        <p className="tenue">Gastaron lo mismo en cada categoría.</p>
      ) : (
        <ul className="cambios">
          {cambios.map((c) => (
            <li key={c.categoria.id} className="cambio">
              <IconoCategoria icono={c.categoria.icono} color={c.categoria.color} />
              <span className="cambio__texto">
                <span>{c.categoria.nombre}</span>
                <span className="tenue">
                  {dinero(c.antes)} → {dinero(c.ahora)}
                </span>
              </span>
              <span className="cambio__pista" aria-hidden="true">
                <span
                  className={`cambio__barra ${c.diferencia > 0 ? 'es-suba' : 'es-baja'}`}
                  style={{ width: `${(Math.abs(c.diferencia) / mayor) * 50}%` }}
                />
              </span>
              <span className={`importe ${c.diferencia > 0 ? 'es-alerta' : 'es-bien'}`}>{dinero(c.diferencia, 'ARS', { signo: true })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Plan › Resumen: cuánto ahorrarían con el plan del mes y cuánto van logrando, con el plan contra lo gastado día a día. */
export default function PlanResumen() {
  const { mes } = useApp();
  const [ritmo, setRitmo] = useRitmo();
  const { datos, error, reintentar } = useApi(`/plan?mes=${mes}&ritmo=${ritmo}`);

  return (
    <>
      <CabeceraPlan />
      <Estado datos={datos} error={error} reintentar={reintentar}>
        {datos && (
          <div className="pila pantalla plan-resumen">
            <Kpis datos={datos} ritmo={ritmo} onRitmo={setRitmo} />
            <PlanContraGastado datos={datos} ritmo={ritmo} />
            <div className="dos-columnas dos-columnas--parejas">
              <NecesarioYPrescindible mes={mes} />
              <QueCambio mes={mes} />
            </div>
          </div>
        )}
      </Estado>
    </>
  );
}

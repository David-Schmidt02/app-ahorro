import { useState } from 'react';
import { useApp } from '../estado/contextos';
import { avanceDelMes } from '../lib/fechas';
import { dinero } from '../lib/formato';
import Icono, { IconoCategoria } from './Icono';

const MAX_PORCIONES = 6;
const LADO = 176;
const RADIO = 80;
const GROSOR = 24;
// El anillo de afuera reparte lo gastado entre necesario y prescindible
const RADIO_ANILLO = 88;
const GROSOR_ANILLO = 4;
// Antes de este día el ritmo del mes todavía no dice nada
const DIA_MINIMO_RITMO = 5;
const porcentaje = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 0 });

const fila = (c) => ({
  clave: c.categoria.id,
  ids: [c.categoria.id],
  categoria: c.categoria,
  valor: c.gastado,
  programado: c.gastado_programado,
  pendiente: c.pendiente,
  presupuesto: c.presupuesto,
  cupo: c.cupo_semanal,
  prescindible: c.prescindible,
});

/** Lo que se agrupa en una sola fila; si mezcla necesario y prescindible, una fila por cada lado. */
function filasResto(resto) {
  const grupos = [resto.filter((c) => !c.prescindible), resto.filter((c) => c.prescindible)].filter((g) => g.length);
  return grupos.map((grupo) => ({
    clave: `resto-${grupo[0].prescindible ? 'prescindible' : 'necesario'}`,
    ids: grupo.map((c) => c.categoria.id),
    categoria: null,
    nombre: grupos.length > 1 ? `+${grupo.length} ${grupo[0].prescindible ? 'prescindibles' : 'necesarias'}` : `Resto (${grupo.length})`,
    valor: grupo.reduce((suma, c) => suma + c.gastado, 0),
    programado: 0,
    pendiente: 0,
    presupuesto: null,
    prescindible: grupo[0].prescindible,
  }));
}

/** Con categorías prescindibles, primero lo necesario y después lo prescindible, así el anillo de afuera coincide. */
const agrupar = (filas) =>
  filas.some((f) => f.prescindible) ? [...filas.filter((f) => !f.prescindible), ...filas.filter((f) => f.prescindible)] : filas;

/**
 * Resumido: las 5 con más gasto y el resto agrupado (más de 6 porciones ya no se leen).
 * Todas: cada categoría con gasto es una porción, y en la lista también las que solo tienen presupuesto o pendientes.
 */
function armarFilas(categorias, todas) {
  const conGasto = categorias.filter((c) => c.gastado > 0).sort((a, b) => b.gastado - a.gastado);
  if (todas) {
    const sinGasto = categorias.filter((c) => c.gastado === 0 && (c.presupuesto || c.pendiente));
    return { porciones: agrupar(conGasto.map(fila)), filas: agrupar([...conGasto.map(fila), ...sinGasto.map(fila)]), agrupadas: 0 };
  }
  if (conGasto.length <= MAX_PORCIONES) return { porciones: agrupar(conGasto.map(fila)), filas: agrupar(conGasto.map(fila)), agrupadas: 0 };
  const resto = conGasto.slice(MAX_PORCIONES - 1);
  const filas = agrupar([...conGasto.slice(0, MAX_PORCIONES - 1).map(fila), ...filasResto(resto)]);
  return { porciones: filas, filas, agrupadas: resto.length };
}

function arco(desde, hasta, radio = RADIO, grosor = GROSOR) {
  const centro = LADO / 2;
  const radioInterno = radio - grosor;
  const punto = (radio, angulo) => [centro + radio * Math.sin(angulo), centro - radio * Math.cos(angulo)];
  const grande = hasta - desde > Math.PI ? 1 : 0;
  const [x1, y1] = punto(radio, desde);
  const [x2, y2] = punto(radio, hasta);
  const [x3, y3] = punto(radioInterno, hasta);
  const [x4, y4] = punto(radioInterno, desde);
  return `M${x1} ${y1}A${radio} ${radio} 0 ${grande} 1 ${x2} ${y2}L${x3} ${y3}A${radioInterno} ${radioInterno} 0 ${grande} 0 ${x4} ${y4}Z`;
}

const colorDe = (f) => f.categoria?.color ?? 'var(--tinta-3)';
const nombreDe = (f) => f.categoria?.nombre ?? f.nombre;

/** Cierre estimado: los pagos programados cuentan una vez; el resto sigue el ritmo de los días que pasaron. */
function proyectar(f, avance) {
  if (!avance || !f.presupuesto || avance.dia < DIA_MINIMO_RITMO) return null;
  const variable = f.valor - f.programado;
  return f.programado + f.pendiente + (variable / avance.dia) * avance.dias;
}

/** Tope y pendientes de la categoría. Las de cupo semanal no lo repiten: lo muestran Cupos de la semana y Plan › Cupos. */
function Presupuesto({ f, avance }) {
  if (f.cupo || (!f.presupuesto && !f.pendiente)) return null;
  const usado = f.valor + f.pendiente;
  const tope = Math.max(f.presupuesto || 0, usado, 1);
  const pasado = f.presupuesto && usado > f.presupuesto;
  const proyectado = proyectar(f, avance);
  const seVaAPasar = !pasado && proyectado > f.presupuesto;
  return (
    <div className="torta-fila__presupuesto">
      {f.presupuesto ? (
        <div className={`mini-barra${pasado ? ' es-pasada' : ''}`} style={{ '--color': colorDe(f) }} aria-hidden="true">
          <span style={{ width: `${(f.valor / tope) * 100}%` }} />
          <span className="mini-barra__pendiente" style={{ width: `${(f.pendiente / tope) * 100}%` }} />
        </div>
      ) : null}
      <span className={`renglon__detalle${pasado ? ' es-alerta' : ''}`}>
        {[
          f.presupuesto && `de ${dinero(f.presupuesto)}`,
          f.pendiente > 0 && `${dinero(f.pendiente)} por pagar`,
          pasado && `se pasa por ${dinero(usado - f.presupuesto)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {seVaAPasar && <span className="renglon__detalle es-aviso">A este ritmo llegan a {dinero(Math.round(proyectado / 100) * 100)}</span>}
    </div>
  );
}

/** Lo gastado partido en necesario y prescindible, con la parte de cada uno. */
function Reparto({ total, prescindible }) {
  const filas = [
    { clave: 'necesario', nombre: 'Necesario', monto: total - prescindible },
    { clave: 'prescindible', nombre: 'Prescindible', monto: prescindible },
  ];
  return (
    <ul className="reparto">
      {filas.map((f) => (
        <li key={f.clave} className={`reparto__fila reparto__fila--${f.clave}`}>
          <span className="reparto__punto" aria-hidden="true" />
          <span>{f.nombre}</span>
          <strong className="importe">{dinero(f.monto)}</strong>
          <span className="reparto__parte">{porcentaje.format(f.monto / total)}</span>
          <span className="reparto__barra" aria-hidden="true">
            <span style={{ width: `${(f.monto / total) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Reparto del gasto del mes por categoría, con presupuesto y pendientes de cada una.
 */
export default function Torta({ categorias, titulo = 'En qué se va la plata', elegidas = [], onElegir = null }) {
  const [activa, setActiva] = useState(null);
  const [todas, setTodas] = useState(false);
  const avance = avanceDelMes(useApp().mes);
  const { porciones, filas, agrupadas } = armarFilas(categorias, todas);
  const total = porciones.reduce((suma, p) => suma + p.valor, 0);
  if (!filas.length) return null;

  // 2px de separación medidos sobre el radio medio
  const separacion = porciones.length > 1 ? 2 / (RADIO - GROSOR / 2) : 0;
  const acumulados = porciones.map((_, i) => porciones.slice(0, i).reduce((suma, p) => suma + p.valor, 0));
  const segmentos = porciones.map((p, i) => ({
    ...p,
    desde: (acumulados[i] / total) * 2 * Math.PI + separacion / 2,
    hasta: ((acumulados[i] + p.valor) / total) * 2 * Math.PI - separacion / 2,
  }));
  const enFoco = filas.find((f) => f.clave === activa);
  const prescindible = porciones.filter((p) => p.prescindible).reduce((suma, p) => suma + p.valor, 0);
  const conAnillo = total > 0 && prescindible > 0;
  // Las porciones van agrupadas: lo necesario ocupa el principio del círculo y lo prescindible el final
  const corte = conAnillo ? ((total - prescindible) / total) * 2 * Math.PI : 0;
  const anillo = conAnillo
    ? [
        { clave: 'necesario', desde: 0, hasta: corte },
        { clave: 'prescindible', desde: corte, hasta: 2 * Math.PI },
      ].filter((t) => t.hasta - t.desde > 0.001)
    : [];
  // Una fila agrupada filtra por todas sus categorías; tocar la elegida de nuevo saca el filtro
  const esElegida = (f) => elegidas.length > 0 && f.ids.every((id) => elegidas.includes(id));
  const elegir = (f) => onElegir && onElegir(esElegida(f) && f.ids.length === elegidas.length ? null : f.ids);
  const puedeExpandir = todas || agrupadas > 0 || categorias.some((c) => c.gastado === 0 && (c.presupuesto || c.pendiente));

  return (
    <section className="tarjeta grafico-torta">
      <header className="tarjeta__cabecera">
        <h2 className="tarjeta__titulo">{titulo}</h2>
        {puedeExpandir && (
          <div className="segmentado segmentado--chico" role="group" aria-label="Qué categorías mostrar">
            <button type="button" aria-pressed={!todas} onClick={() => setTodas(false)}>
              Principales
            </button>
            <button type="button" aria-pressed={todas} onClick={() => setTodas(true)}>
              Todas
            </button>
          </div>
        )}
      </header>
      <div className="grafico-torta__cuerpo">
        {total > 0 && (
          <div className="grafico-torta__figura">
            <svg
              viewBox={`0 0 ${LADO} ${LADO}`}
              width={LADO}
              height={LADO}
              className="grafico-torta__svg"
              role="img"
              aria-label="Gasto por categoría (detalle en la lista)"
            >
              {segmentos.length === 1 ? (
                <circle cx={LADO / 2} cy={LADO / 2} r={RADIO - GROSOR / 2} fill="none" stroke={colorDe(segmentos[0])} strokeWidth={GROSOR} />
              ) : (
                segmentos.map((s) => (
                  <path
                    key={s.clave}
                    d={arco(s.desde, s.hasta)}
                    fill={colorDe(s)}
                    className={activa && activa !== s.clave ? 'es-tenue' : ''}
                    style={onElegir ? { cursor: 'pointer' } : undefined}
                    onClick={() => elegir(s)}
                    onPointerEnter={() => setActiva(s.clave)}
                    onPointerLeave={() => setActiva(null)}
                  />
                ))
              )}
              {anillo.map((t) =>
                anillo.length === 1 ? (
                  <circle
                    key={t.clave}
                    cx={LADO / 2}
                    cy={LADO / 2}
                    r={RADIO_ANILLO - GROSOR_ANILLO / 2}
                    fill="none"
                    strokeWidth={GROSOR_ANILLO}
                    className={`anillo anillo--${t.clave}`}
                  />
                ) : (
                  <path
                    key={t.clave}
                    d={arco(t.desde + separacion / 2, t.hasta - separacion / 2, RADIO_ANILLO, GROSOR_ANILLO)}
                    className={`anillo anillo--${t.clave}`}
                  />
                ),
              )}
              <text x={LADO / 2} y={LADO / 2 - 4} textAnchor="middle" className="grafico-torta__total">
                {dinero(enFoco ? enFoco.valor : total)}
              </text>
              <text x={LADO / 2} y={LADO / 2 + 16} textAnchor="middle" className="grafico-torta__rotulo">
                {enFoco ? nombreDe(enFoco) : 'gastado'}
              </text>
            </svg>
          </div>
        )}
        <ul className="torta-filas">
          {filas.map((f) => (
            <li
              key={f.clave}
              className={`torta-fila${activa === f.clave || esElegida(f) ? ' es-activa' : ''}`}
              onPointerEnter={() => setActiva(f.clave)}
              onPointerLeave={() => setActiva(null)}
            >
              {f.categoria ? (
                <IconoCategoria icono={f.categoria.icono} color={f.categoria.color} tamano="chico" />
              ) : (
                <span className="icono-categoria icono-categoria--chico" aria-hidden="true">
                  <Icono nombre="resto" tamano={14} />
                </span>
              )}
              {onElegir ? (
                <button type="button" className="torta-fila__nombre torta-fila__filtro" aria-pressed={esElegida(f)} onClick={() => elegir(f)}>
                  {nombreDe(f)}
                </button>
              ) : (
                <span className="torta-fila__nombre">{nombreDe(f)}</span>
              )}
              <span className="torta-fila__parte">{total ? porcentaje.format(f.valor / total) : '—'}</span>
              <span className="importe">{dinero(f.valor)}</span>
              {!f.presupuesto && total > 0 && (
                <span className="torta-fila__barra" aria-hidden="true">
                  <span style={{ width: `${(f.valor / total) * 100}%`, background: colorDe(f) }} />
                </span>
              )}
              <Presupuesto f={f} avance={avance} />
            </li>
          ))}
        </ul>
      </div>
      {conAnillo && <Reparto total={total} prescindible={prescindible} />}
    </section>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import BarraMes from '../componentes/BarraMes';
import CierreMes from '../componentes/CierreMes';
import Cupos from '../componentes/Cupos';
import Estado from '../componentes/Estado';
import Evolucion from '../componentes/Evolucion';
import Icono, { IconoCategoria } from '../componentes/Icono';
import SelectorMes from '../componentes/SelectorMes';
import Torta from '../componentes/Torta';
import { useApp } from '../estado/contextos';
import { useApi } from '../estado/useApi';
import { api } from '../lib/api';
import { cuandoVence, diaCorto, diasHasta, mesActual, nombreMesSolo, sumarMeses } from '../lib/fechas';
import { dinero, tituloVencimiento } from '../lib/formato';

function rotuloTitular(resumen, esActual) {
  if (!esActual && !resumen.reservado_cupos) return 'Al cierre del mes quedan';
  return resumen.reservado_cupos > 0
    ? 'Si pagan lo programado y gastan lo que queda de los cupos, les quedan'
    : 'Si se paga todo lo programado, les quedan';
}

function Titular({ resumen, esActual }) {
  const { proyeccion, objetivo_ars: objetivo, ingresos, pendiente_ingresos: porCobrar } = resumen;
  if (ingresos + porCobrar === 0) {
    return (
      <div className="titular">
        <p className="titular__rotulo">Todavía no hay ingresos este mes</p>
        <p className="titular__nota">Cargá el sueldo (o programalo en Fijos) para ver cuánto les queda.</p>
      </div>
    );
  }
  const faltante = objetivo ? objetivo - proyeccion : null;
  const textoObjetivo = resumen.objetivo_moneda === 'USD' ? `${dinero(resumen.objetivo, 'USD')} (${dinero(objetivo)})` : dinero(objetivo);
  return (
    <div className="titular">
      <p className="titular__rotulo">{rotuloTitular(resumen, esActual)}</p>
      <p className={`titular__monto${proyeccion < 0 ? ' es-negativo' : ''}`}>{dinero(proyeccion)}</p>
      {objetivo ? (
        <p className={`titular__nota ${faltante > 0 ? 'es-alerta' : 'es-bien'}`}>
          {faltante > 0
            ? `Faltan ${dinero(faltante)} para el objetivo de ahorro de ${textoObjetivo}.`
            : `Cumplen el objetivo de ahorro de ${textoObjetivo}${faltante < 0 ? ` y sobran ${dinero(-faltante)}` : ''}.`}
        </p>
      ) : (
        <p className="titular__nota">
          <Link to="/ajustes">Definí un objetivo de ahorro mensual</Link> para seguirlo acá.
        </p>
      )}
    </div>
  );
}

const porcentaje = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 0 });

/** Cuánto del gasto del mes fue prescindible (salidas, ropa, gustos), contra el mes anterior. */
function Prescindible({ resumen, mes }) {
  const { gastos, gastos_prescindibles: monto, gastos_mes_anterior: gastosAntes, gastos_prescindibles_mes_anterior: montoAntes } = resumen;
  const hayMarcadas = resumen.categorias.some((c) => c.prescindible) || montoAntes > 0;
  if (!hayMarcadas || gastos === 0) return null;
  const parte = monto / gastos;
  const parteAntes = gastosAntes ? montoAntes / gastosAntes : null;
  return (
    <div className="prescindible">
      <p className="prescindible__cifra">
        <span>Prescindible</span> <strong>{dinero(monto)}</strong> <span className="tenue">· {porcentaje.format(parte)} de lo gastado</span>
      </p>
      <div className="prescindible__barra" role="img" aria-label={`${porcentaje.format(parte)} de lo gastado fue prescindible`}>
        <span style={{ width: `${Math.min(parte, 1) * 100}%` }} />
      </div>
      {parteAntes !== null && montoAntes > 0 && (
        <p className="tenue prescindible__nota">
          En {nombreMesSolo(sumarMeses(mes, -1))} fue {porcentaje.format(parteAntes)} ({dinero(montoAntes)}).
        </p>
      )}
    </div>
  );
}

const textoVencimiento = (v) =>
  v.tipo === 'ingreso' ? cuandoVence(v.fecha).replace('vence', 'se cobra').replace('venció', 'se cobraba') : cuandoVence(v.fecha);

function Vencimiento({ v }) {
  const { abrirPago, abrirCarga, avisar } = useApp();
  const vencido = !v.pagado && v.tipo === 'gasto' && diasHasta(v.fecha) < 0;
  // Los vencimientos no traen el fijo entero: se busca al abrirlo
  const editar = async () => {
    try {
      const programado = (await api('/programados')).find((p) => p.id === v.programado_id);
      if (programado) abrirCarga({ programado });
    } catch (err) {
      avisar(err.message);
    }
  };
  return (
    <li className="renglon renglon--tabla renglon--abrible">
      {v.pagado ? (
        <span className="marca-pago es-hecha" aria-hidden="true">
          <Icono nombre="check" tamano={16} grosor={2.6} />
        </span>
      ) : (
        <button
          type="button"
          className={`marca-pago${v.tipo === 'ingreso' ? ' es-ingreso' : ''}`}
          onClick={() => abrirPago(v)}
          aria-label={`${v.tipo === 'ingreso' ? 'Registrar cobro de' : 'Registrar pago de'} ${v.nombre}`}
        />
      )}
      <span className="renglon__texto">
        <button type="button" className="renglon__titulo renglon__abrir" title={`Editar ${tituloVencimiento(v)}`} onClick={editar}>
          {tituloVencimiento(v)}
        </button>
        <span className={`renglon__detalle${vencido ? ' es-alerta' : ''}`}>{v.pagado ? 'Registrado' : textoVencimiento(v)}</span>
      </span>
      <span className="renglon__columna">
        <IconoCategoria icono={v.categoria.icono} color={v.categoria.color} tamano="chico" />
        {v.categoria.nombre}
      </span>
      <span className="renglon__columna">{diaCorto(v.fecha)}</span>
      <span className={`importe${v.moneda === 'USD' ? ' es-usd' : ''}${v.tipo === 'ingreso' && !v.pagado ? ' es-ingreso' : ''}`}>
        {dinero(v.monto, v.moneda, { signo: v.tipo === 'ingreso' })}
      </span>
    </li>
  );
}

function Pendientes({ vencimientos }) {
  const [verPagados, setVerPagados] = useState(false);
  const pendientes = vencimientos.filter((v) => !v.pagado);
  const pagados = vencimientos.filter((v) => v.pagado);
  if (!vencimientos.length) return null;

  return (
    <section className="tarjeta">
      <header className="tarjeta__cabecera">
        <h2 className="tarjeta__titulo">
          Pagos y cobros del mes{' '}
          {pendientes.length > 0 && (
            <span className="tenue">
              · {pendientes.length} pendiente{pendientes.length > 1 ? 's' : ''}
            </span>
          )}
        </h2>
        {pagados.length > 0 && (
          <button type="button" className="enlace-boton" onClick={() => setVerPagados((x) => !x)} aria-expanded={verPagados}>
            {verPagados ? 'Ocultar' : 'Ver'} {pagados.length} ya registrado
            {pagados.length > 1 ? 's' : ''}
          </button>
        )}
      </header>
      {pendientes.length === 0 && <p className="tenue">Todo lo programado para este mes ya está registrado.</p>}
      <ul className="renglones">
        {pendientes.map((v) => (
          <Vencimiento key={v.programado_id} v={v} />
        ))}
      </ul>
      {verPagados && (
        <ul className="renglones es-hecho">
          {pagados.map((v) => (
            <Vencimiento key={v.programado_id} v={v} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** Tira confeti la primera vez que se ve el objetivo cumplido en un mes. */
function useFestejo(resumen) {
  const festejado = useRef(new Set());
  useEffect(() => {
    if (!resumen?.objetivo_ars || resumen.ahorro < resumen.objetivo_ars) return;
    const clave = `ahorro.festejo.${resumen.mes}`;
    try {
      if (festejado.current.has(clave) || localStorage.getItem(clave)) return;
      localStorage.setItem(clave, '1');
    } catch {
      if (festejado.current.has(clave)) return;
    }
    festejado.current.add(clave);
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      confetti({ particleCount: 120, spread: 70, origin: { y: 0.3 }, colors: ['#2443C4', '#16865A', '#D9434B', '#F0B04A'] });
    }
  }, [resumen]);
}

export default function Inicio() {
  const { mes } = useApp();
  const navegar = useNavigate();
  const { datos: resumen, error, reintentar } = useApi(`/resumen?mes=${mes}`);
  const esActual = mes === mesActual();
  useFestejo(resumen);
  // Con uno o dos cupos, en escritorio la tarjeta va a media columna en lugar de estirarse a lo ancho
  const pocosCupos = (resumen?.cupos?.cupos.length ?? 0) <= 2;

  return (
    <>
      <header className="cabecera">
        <SelectorMes />
        <Link to="/ajustes" className="boton-icono solo-celular" aria-label="Ajustes">
          <Icono nombre="ajustes" />
        </Link>
      </header>
      <Estado datos={resumen} error={error} reintentar={reintentar}>
        {resumen && (
          <div className="tablero tablero--parejo pantalla">
            <div className="tablero__columna">
              <section className="tarjeta tarjeta--mes" style={{ '--orden': 1, '--orden-escritorio': 1 }}>
                <Titular resumen={resumen} esActual={esActual} />
                <BarraMes resumen={resumen} />
                <Prescindible resumen={resumen} mes={mes} />
                <dl className="cifras">
                  <div>
                    <dt>Entró</dt>
                    <dd className="es-ingreso">{dinero(resumen.ingresos)}</dd>
                  </div>
                  <div>
                    <dt>Salió</dt>
                    <dd>{dinero(resumen.gastos)}</dd>
                  </div>
                  <div>
                    <dt>Ahorrado</dt>
                    <dd className={resumen.ahorro < 0 ? 'es-alerta' : ''}>{dinero(resumen.ahorro)}</dd>
                  </div>
                </dl>
              </section>
              <div
                className={`tablero__celda celda-cupos ${pocosCupos ? 'tablero__celda--media' : 'tablero__celda--ancho'}`}
                style={{ '--orden': 3, '--orden-escritorio': 4 }}
              >
                <Cupos cupos={resumen.cupos} conEnlace />
              </div>
              <div className="tablero__celda tablero__celda--ancho" style={{ '--orden': 6, '--orden-escritorio': 5 }}>
                <Evolucion />
              </div>
            </div>
            <div className="tablero__columna">
              <div className="tablero__celda celda-cierre tablero__celda--media" style={{ '--orden': 0, '--orden-escritorio': 3 }}>
                <CierreMes />
              </div>
              <div className="tablero__celda celda-torta" style={{ '--orden': 5, '--orden-escritorio': 2 }}>
                <Torta categorias={resumen.categorias} onElegir={(id) => id && navegar(`/movimientos?categoria=${id}`)} />
              </div>
              <div className="tablero__celda celda-pendientes tablero__celda--ancho" style={{ '--orden': 4, '--orden-escritorio': 6 }}>
                <Pendientes vencimientos={resumen.vencimientos} />
              </div>
              {resumen.gastos_mes_anterior > 0 && (
                <p className="pie tablero__celda--ancho" style={{ '--orden': 7, '--orden-escritorio': 7 }}>
                  En {nombreMesSolo(sumarMeses(mes, -1))} gastaron {dinero(resumen.gastos_mes_anterior)}.
                </p>
              )}
            </div>
          </div>
        )}
      </Estado>
    </>
  );
}

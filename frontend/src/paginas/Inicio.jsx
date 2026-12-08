import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import confetti from 'canvas-confetti';
import Ayuda from '../componentes/Ayuda';
import BarraMes from '../componentes/BarraMes';
import CierreMes from '../componentes/CierreMes';
import Cupos from '../componentes/Cupos';
import Estado from '../componentes/Estado';
import FormMesFijo from '../componentes/FormMesFijo';
import Hoja from '../componentes/Hoja';
import Evolucion from '../componentes/Evolucion';
import Icono, { IconoCategoria } from '../componentes/Icono';
import Indicadores from '../componentes/Indicadores';
import SelectorMes from '../componentes/SelectorMes';
import SelectorRitmo from '../componentes/SelectorRitmo';
import Torta from '../componentes/Torta';
import { useApp } from '../estado/contextos';
import { useApi } from '../estado/useApi';
import { useRitmo } from '../estado/useRitmo';
import { api } from '../lib/api';
import { cuandoVence, diaCorto, diasHasta, mesActual, mesDe } from '../lib/fechas';
import { dinero, tituloVencimiento } from '../lib/formato';
import { indicadoresDelMes } from '../lib/indicadores';

function rotuloTitular(resumen, esActual) {
  if (!esActual && !resumen.reservado_cupos && !resumen.estimado_resto) return 'Al cierre del mes quedan';
  return 'A este ritmo, a fin de mes les quedan';
}

function Titular({ resumen, esActual, ritmo, onRitmo }) {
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
      <div className="titular__cabecera">
        <p className="titular__rotulo">
          {rotuloTitular(resumen, esActual)}
          <Ayuda sobre="lo que les queda">
            Lo cobrado y por cobrar, menos lo gastado, los fijos que faltan, lo que queda de los cupos y presupuestos, y la semana típica de lo que no
            tiene tope. Es el mismo número que el «Ahorro proyectado» de Plan › Resumen.
          </Ayuda>
        </p>
        {resumen.estimado_resto > 0 && <SelectorRitmo ritmo={ritmo} onElegir={onRitmo} />}
      </div>
      <p className={`titular__monto${proyeccion < 0 ? ' es-negativo' : ''}`}>{dinero(proyeccion)}</p>
      {objetivo ? (
        <p className={`titular__nota ${faltante > 0 ? 'es-alerta' : 'es-bien'}`}>
          {faltante > 0
            ? `Faltan ${dinero(faltante)} para el objetivo de ahorro de ${textoObjetivo}.`
            : `Cumplen el objetivo de ahorro de ${textoObjetivo}${faltante < 0 ? ` y sobran ${dinero(-faltante)}` : ''}.`}
        </p>
      ) : (
        <p className="titular__nota">
          <Link to="/plan/resumen?objetivo=1">Definí un objetivo de ahorro mensual</Link> para seguirlo acá.
        </p>
      )}
    </div>
  );
}

const textoVencimiento = (v) =>
  v.tipo === 'ingreso' ? cuandoVence(v.fecha).replace('vence', 'se cobra').replace('venció', 'se cobraba') : cuandoVence(v.fecha);

/** Abre el fijo entero para editarlo: los vencimientos no lo traen, se busca al abrirlo. */
function useEditarFijo() {
  const { abrirCarga, avisar } = useApp();
  return async (programadoId) => {
    try {
      const programado = (await api('/programados')).find((p) => p.id === programadoId);
      if (programado) abrirCarga({ programado });
    } catch (err) {
      avisar(err.message);
    }
  };
}

function Vencimiento({ v, onAjustar }) {
  const { abrirPago } = useApp();
  const editarFijo = useEditarFijo();
  const vencido = !v.pagado && v.tipo === 'gasto' && diasHasta(v.fecha) < 0;
  // Pendiente: se cambia solo este mes (o se edita el fijo desde ahí); registrado: se edita el fijo
  const abrir = () => (v.pagado ? editarFijo(v.programado_id) : onAjustar(v));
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
        <button
          type="button"
          className="renglon__titulo renglon__abrir"
          title={v.pagado ? `Editar ${tituloVencimiento(v)}` : `Cambiar ${tituloVencimiento(v)} este mes`}
          onClick={abrir}
        >
          {tituloVencimiento(v)}
        </button>
        <span className={`renglon__detalle${vencido ? ' es-alerta' : ''}`}>
          {v.pagado ? 'Registrado' : textoVencimiento(v)}
          {!v.pagado && v.ajustado ? ' · cambiado este mes' : ''}
        </span>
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

// En el mes en curso se ve lo vencido y lo de los próximos días; el resto del mes queda a un toque (y en Calendario)
const DIAS_CERCANOS = 7;

function Pendientes({ vencimientos, salteados, esActual }) {
  const { refrescar, avisar } = useApp();
  const editarFijo = useEditarFijo();
  const [verPagados, setVerPagados] = useState(false);
  const [verTodos, setVerTodos] = useState(false);
  const [verSalteados, setVerSalteados] = useState(false);
  const [ajustando, setAjustando] = useState(null);
  const pendientes = vencimientos.filter((v) => !v.pagado);
  const pagados = vencimientos.filter((v) => v.pagado);
  const masAdelante = esActual ? pendientes.filter((v) => diasHasta(v.fecha) > DIAS_CERCANOS) : [];
  const visibles = verTodos ? pendientes : pendientes.filter((v) => !masAdelante.includes(v));
  if (!vencimientos.length && !salteados.length) return null;

  const incluir = async (v) => {
    try {
      await api(`/programados/${v.programado_id}/meses/${mesDe(v.fecha)}`, { method: 'PUT', body: {} });
      refrescar();
      avisar(`${v.nombre}: vuelve a este mes`);
    } catch (err) {
      avisar(err.message);
    }
  };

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
          <button type="button" className="boton boton--chico" onClick={() => setVerPagados((x) => !x)} aria-expanded={verPagados}>
            {verPagados ? 'Ocultar' : 'Ver'} {pagados.length} ya registrado
            {pagados.length > 1 ? 's' : ''}
          </button>
        )}
      </header>
      {pendientes.length === 0 && <p className="tenue">Todo lo programado para este mes ya está registrado.</p>}
      {pendientes.length > 0 && visibles.length === 0 && <p className="tenue">Nada vencido ni para los próximos {DIAS_CERCANOS} días.</p>}
      <ul className="renglones">
        {visibles.map((v) => (
          <Vencimiento key={v.programado_id} v={v} onAjustar={setAjustando} />
        ))}
      </ul>
      {masAdelante.length > 0 && (
        <button type="button" className="boton boton--chico boton--suelto" onClick={() => setVerTodos((x) => !x)} aria-expanded={verTodos}>
          {verTodos ? 'Ver solo los próximos días' : `Ver ${masAdelante.length} más adelante en el mes`}
        </button>
      )}
      {verPagados && (
        <ul className="renglones es-hecho">
          {pagados.map((v) => (
            <Vencimiento key={v.programado_id} v={v} onAjustar={setAjustando} />
          ))}
        </ul>
      )}
      {salteados.length > 0 && (
        <button type="button" className="boton boton--chico boton--suelto" onClick={() => setVerSalteados((x) => !x)} aria-expanded={verSalteados}>
          {salteados.length} no se paga{salteados.length > 1 ? 'n' : ''} este mes
        </button>
      )}
      {verSalteados && (
        <ul className="renglones es-hecho">
          {salteados.map((v) => (
            <li key={v.programado_id} className="renglon">
              <span className="renglon__texto">
                <span className="renglon__titulo">{tituloVencimiento(v)}</span>
                <span className="renglon__detalle">No se paga este mes</span>
              </span>
              <button type="button" className="boton boton--chico" onClick={() => incluir(v)}>
                Volver a incluir
              </button>
            </li>
          ))}
        </ul>
      )}
      <Hoja titulo={ajustando ? `${tituloVencimiento(ajustando)} este mes` : ''} abierta={Boolean(ajustando)} onCerrar={() => setAjustando(null)}>
        {ajustando && (
          <FormMesFijo
            key={ajustando.programado_id}
            vencimiento={ajustando}
            onListo={() => setAjustando(null)}
            onEditarFijo={() => {
              setAjustando(null);
              editarFijo(ajustando.programado_id);
            }}
          />
        )}
      </Hoja>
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
  const [ritmo, setRitmo] = useRitmo();
  const { datos: resumen, error, reintentar } = useApi(`/resumen?mes=${mes}&ritmo=${ritmo}`, { conserva: mes });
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
                <Titular resumen={resumen} esActual={esActual} ritmo={ritmo} onRitmo={setRitmo} />
                <BarraMes resumen={resumen} />
                <Indicadores items={indicadoresDelMes(resumen, mes)} />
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
                <Torta categorias={resumen.categorias} onElegir={(ids) => ids && navegar(`/movimientos?categoria=${ids.join(',')}`)} />
              </div>
              <div className="tablero__celda celda-pendientes tablero__celda--ancho" style={{ '--orden': 4, '--orden-escritorio': 6 }}>
                <Pendientes vencimientos={resumen.vencimientos} salteados={resumen.salteados} esActual={esActual} />
              </div>
            </div>
          </div>
        )}
      </Estado>
    </>
  );
}

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CampoMonto from '../componentes/CampoMonto';
import Estado from '../componentes/Estado';
import Filtros, { GrupoFiltro } from '../componentes/Filtros';
import Hoja from '../componentes/Hoja';
import Icono, { IconoCategoria } from '../componentes/Icono';
import Indicadores from '../componentes/Indicadores';
import Ayuda from '../componentes/Ayuda';
import CabeceraPlan from '../componentes/CabeceraPlan';
import { SelectorCategoria } from '../componentes/Selectores';
import { useApp } from '../estado/contextos';
import { useApi } from '../estado/useApi';
import { usePantallaAngosta } from '../estado/usePantallaAngosta';
import { api } from '../lib/api';
import { diaCorto, nombreMesSolo } from '../lib/fechas';
import { dinero, montoATexto, parsearMonto } from '../lib/formato';
import { parteDe } from '../lib/indicadores';

const porcentaje = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 0 });
const sumar = (lista, campo) => lista.reduce((suma, x) => suma + x[campo], 0);

/** Lo de todas las categorías elegidas sumado semana por semana. */
function totalesPorSemana(datos, elegida) {
  const cupos = datos.cupos.filter((c) => elegida === null || c.categoria.id === elegida);
  return datos.semanas.map((semana, i) => {
    const deLaSemana = cupos.map((c) => c.semanas[i]);
    return { ...semana, cupo: sumar(deLaSemana, 'cupo'), disponible: sumar(deLaSemana, 'disponible'), gastado: sumar(deLaSemana, 'gastado') };
  });
}

const rango = (s) => (s.desde === s.hasta ? diaCorto(s.desde) : `${Number(s.desde.slice(8))} al ${diaCorto(s.hasta)}`);

function Aporte({ datos }) {
  const { aporte, objetivo_ars: objetivo } = datos;
  const semanas = totalesPorSemana(datos, null);
  const cupoMes = sumar(semanas, 'cupo');
  const gastado = sumar(semanas, 'gastado');
  const terminadas = datos.semanas.filter((s) => s.estado === 'pasada').length;

  return (
    <section className="tarjeta">
      <h2 className="tarjeta__titulo">
        Lo que aportan al ahorro en {nombreMesSolo(datos.mes)}
        <Ayuda sobre="lo que aportan los cupos">
          Lo que sobró de los cupos en las semanas que ya terminaron: va al ahorro. Si se pasaron, resta. Los presupuestos por mes no aportan semana a
          semana.
        </Ayuda>
      </h2>
      {terminadas === 0 ? (
        <p className="tenue">Cuando termine la primera semana se ve acá lo que aportan.</p>
      ) : (
        <>
          <p className={`titular__monto${aporte < 0 ? ' es-negativo' : ''}`}>{dinero(aporte, 'ARS', { signo: aporte > 0 })}</p>
          <p className={`titular__nota ${aporte < 0 ? 'es-alerta' : 'es-bien'}`}>
            {aporte < 0
              ? 'Se pasaron en las semanas que terminaron: sale del ahorro.'
              : objetivo
                ? `${porcentaje.format(aporte / objetivo)} del objetivo de ahorro de ${dinero(objetivo)}.`
                : 'Es lo que les sobró en las semanas que terminaron.'}
          </p>
        </>
      )}
      <Indicadores
        items={[
          { clave: 'cupo', tono: 'neutro', icono: 'calendario', titulo: 'Cupo del mes', monto: cupoMes },
          { clave: 'gastado', tono: 'gasto', icono: 'salio', titulo: 'Gastado', monto: gastado, parte: parteDe(gastado, cupoMes), nota: 'del cupo' },
          cupoMes >= gastado
            ? { clave: 'queda', tono: 'ahorro', icono: 'ahorro', titulo: 'Queda', monto: cupoMes - gastado }
            : { clave: 'queda', tono: 'alerta', icono: 'baja', titulo: 'Pasados', monto: gastado - cupoMes },
        ]}
      />
    </section>
  );
}

function Semanas({ datos }) {
  const [elegida, setElegida] = useState(null);
  const semanas = totalesPorSemana(datos, elegida);
  const tope = Math.max(...semanas.map((s) => Math.max(s.disponible, s.gastado, s.cupo)), 1);
  const ancho = (monto) => `${(Math.max(monto, 0) / tope) * 100}%`;
  const enHoja = usePantallaAngosta();
  const chips = (
    <div className={`chips${enHoja ? '' : ' chips--libreta'}`} role="group" aria-label="Ver una categoría">
      <button type="button" className="chip chip--chico" aria-pressed={elegida === null} onClick={() => setElegida(null)}>
        Todos
      </button>
      {datos.cupos.map(({ categoria: c }) => (
        <button
          key={c.id}
          type="button"
          className="chip chip--chico"
          style={{ '--chip': c.color }}
          aria-pressed={elegida === c.id}
          onClick={() => setElegida(elegida === c.id ? null : c.id)}
        >
          <IconoCategoria icono={c.icono} color={c.color} tamano="chico" />
          {c.nombre}
        </button>
      ))}
    </div>
  );

  return (
    <section className="tarjeta">
      <h2 className="tarjeta__titulo">Semana a semana</h2>
      {datos.cupos.length > 1 &&
        (enHoja ? (
          <Filtros
            titulo="Qué cupo ver"
            resumen={datos.cupos.find((c) => c.categoria.id === elegida)?.categoria.nombre ?? 'Todos los cupos'}
            activos={Number(elegida !== null)}
            onLimpiar={() => setElegida(null)}
          >
            <GrupoFiltro titulo="Cupo">{chips}</GrupoFiltro>
          </Filtros>
        ) : (
          chips
        ))}
      <ul className="semanas-cupo">
        {semanas.map((s) => {
          const resto = s.disponible - s.gastado;
          const futura = s.estado === 'futura';
          return (
            <li key={s.desde} className={`semana-cupo${s.estado === 'actual' ? ' es-actual' : ''}${futura ? ' es-futura' : ''}`}>
              <span className="semana-cupo__fecha">
                {rango(s)}
                {s.estado === 'actual' && <span className="semana-cupo__marca">esta semana</span>}
              </span>
              <span className={`semana-cupo__resultado ${futura ? 'tenue' : resto < 0 ? 'es-alerta' : 'es-bien'}`}>
                {futura
                  ? `le tocan ${dinero(s.disponible)}`
                  : resto < 0
                    ? `se pasaron ${dinero(-resto)}`
                    : `${s.estado === 'actual' ? 'quedan' : 'sobraron'} ${dinero(resto)}`}
              </span>
              <span className="semana-cupo__pista" aria-hidden="true">
                <span className="semana-cupo__cupo" style={{ width: ancho(s.disponible) }} />
                {!futura && <span className={`semana-cupo__gastado${resto < 0 ? ' es-pasada' : ''}`} style={{ width: ancho(s.gastado) }} />}
              </span>
              {!futura && (
                <span className="renglon__detalle semana-cupo__detalle">
                  Gastaron {dinero(s.gastado)} de {dinero(s.disponible)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const PERIODOS = [
  { valor: 'semana', nombre: 'Cupo por semana', etiqueta: 'Por semana', campo: 'cupo_semanal' },
  { valor: 'mes', nombre: 'Presupuesto por mes', etiqueta: 'Por mes', campo: 'presupuesto' },
];

const topeDe = (c) =>
  c.cupo_semanal != null ? { periodo: 'semana', monto: c.cupo_semanal } : c.presupuesto ? { periodo: 'mes', monto: c.presupuesto } : null;

/** El tope de una categoría: un cupo por semana (lo que sobra va al ahorro) o un presupuesto por mes. */
function FormTope({ categoria, categorias, onListo }) {
  const { refrescar, avisar } = useApp();
  const actual = categoria && topeDe(categoria);
  const [categoriaId, setCategoriaId] = useState(categoria?.id ?? null);
  const [periodo, setPeriodo] = useState(actual?.periodo ?? 'semana');
  const [monto, setMonto] = useState(montoATexto(actual?.monto));
  const [error, setError] = useState(null);
  const elegida = categoria ?? categorias.find((c) => c.id === categoriaId);
  const datosPeriodo = PERIODOS.find((p) => p.valor === periodo);

  const guardar = async (valor, mensaje) => {
    // El presupuesto va primero: el backend no deja que una categoría tenga los dos topes
    const cuerpo = { presupuesto: periodo === 'mes' ? valor : null, cupo_semanal: periodo === 'semana' ? valor : null };
    try {
      await api(`/categorias/${elegida.id}`, { method: 'PATCH', body: cuerpo });
      refrescar();
      avisar(mensaje);
      onListo();
    } catch (err) {
      setError(err.message);
    }
  };

  const enviar = (e) => {
    e.preventDefault();
    if (!elegida) return setError('Elegí una categoría');
    const valor = parsearMonto(monto);
    if (!valor) return setError(`Poné cuánto ${periodo === 'semana' ? 'por semana' : 'por mes'}`);
    return guardar(valor, 'Tope guardado');
  };

  return (
    <form className="formulario" onSubmit={enviar}>
      {!categoria && <SelectorCategoria categorias={categorias} valor={categoriaId} onCambio={setCategoriaId} />}
      <div className="segmentado segmentado--chico segmentado--ancho" role="group" aria-label="Tipo de tope">
        {PERIODOS.map((p) => (
          <button key={p.valor} type="button" aria-pressed={periodo === p.valor} onClick={() => setPeriodo(p.valor)}>
            {p.nombre}
          </button>
        ))}
      </div>
      <CampoMonto id="tope" etiqueta={datosPeriodo.etiqueta} valor={monto} onCambio={setMonto} moneda="ARS" autoFocus={Boolean(categoria)} />
      <p className="tenue">
        {periodo === 'semana'
          ? 'Si se pasan, se descuenta de la semana siguiente. Lo que sobra de cada semana va al ahorro.'
          : 'Un tope para todo el mes, con los fijos de la categoría incluidos.'}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="acciones">
        {actual && (
          <button type="button" className="boton boton--peligro" onClick={() => guardar(null, 'Tope quitado')}>
            <Icono nombre="borrar" tamano={18} /> Quitar tope
          </button>
        )}
        <button type="submit" className="boton boton--principal">
          {actual ? 'Guardar' : 'Agregar tope'}
        </button>
      </div>
    </form>
  );
}

/** Lo gastado en el mes contra el tope del mes: los cupos suman sus semanas; los presupuestos, lo de la categoría. */
function usoDelMes(datos, resumen) {
  const uso = new Map();
  for (const c of datos.cupos) {
    uso.set(c.categoria.id, {
      gastado: c.semanas.reduce((suma, s) => suma + s.gastado, 0),
      tope: c.semanas.reduce((suma, s) => suma + s.cupo, 0),
    });
  }
  for (const c of resumen?.categorias ?? []) {
    if (c.presupuesto) uso.set(c.categoria.id, { gastado: c.gastado, tope: c.presupuesto });
  }
  return uso;
}

function ListaTopes({ categorias, uso, mes, onEditar, onNuevo }) {
  return (
    <section className="tarjeta">
      <header className="tarjeta__cabecera">
        <h2 className="tarjeta__titulo">
          Topes
          <Ayuda sobre="un tope">
            Lo máximo que quieren gastar en una categoría, de una de dos formas. <strong>Cupo por semana</strong>: plata para cada semana; si se
            pasan, se descuenta de la siguiente y lo que sobra va al ahorro. <strong>Presupuesto por mes</strong>: un máximo para todo el mes, con los
            fijos de la categoría incluidos. Lo que no tiene tope se estima con la semana típica.
          </Ayuda>
        </h2>
        <button type="button" className="boton boton--chico" onClick={onNuevo}>
          <Icono nombre="mas" tamano={16} grosor={2.4} /> Agregar
        </button>
      </header>
      <ul className="renglones">
        {categorias.map((c) => {
          const tope = topeDe(c);
          const usado = uso.get(c.id);
          const pasado = usado && usado.gastado > usado.tope;
          return (
            <li key={c.id}>
              <button type="button" className="renglon renglon--boton" onClick={() => onEditar(c)}>
                <IconoCategoria icono={c.icono} color={c.color} />
                <span className="renglon__texto">
                  <span className="renglon__titulo">{c.nombre}</span>
                  <span className={`renglon__detalle${pasado ? ' es-alerta' : ''}`}>
                    {tope.periodo === 'semana' ? 'Cupo semanal' : 'Presupuesto mensual'}
                    {usado && ` · en ${nombreMesSolo(mes)}, ${dinero(usado.gastado)} de ${dinero(usado.tope)}`}
                  </span>
                  {usado && (
                    <span className={`mini-barra${pasado ? ' es-pasada' : ''}`} style={{ '--color': c.color }} aria-hidden="true">
                      <span style={{ width: `${Math.min(usado.gastado / Math.max(usado.tope, 1), 1) * 100}%` }} />
                    </span>
                  )}
                </span>
                <span className="importe">
                  {dinero(tope.monto)} por {tope.periodo}
                </span>
                <Icono nombre="editar" tamano={18} className="renglon__accion" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Plan › Topes: los cupos por semana y los presupuestos por mes, cómo viene cada semana del mes y lo que aportan
 * al ahorro. Es el único lugar donde se ponen los topes; `?agregar=<id>` abre el formulario con esa categoría.
 */
export default function PlanCupos() {
  const { mes } = useApp();
  const { datos, error, reintentar } = useApi(`/cupos?mes=${mes}`);
  const { datos: categorias } = useApi('/categorias');
  const { datos: resumen } = useApi(`/resumen?mes=${mes}`);
  const [parametros, setParametros] = useSearchParams();
  const [hoja, setHoja] = useState(null);
  const deGasto = (categorias ?? []).filter((c) => c.tipo === 'gasto' && c.activa);
  const conTope = deGasto.filter((c) => topeDe(c));
  const sinTope = deGasto.filter((c) => !topeDe(c));
  const nuevo = () => setHoja({ id: Date.now() });
  const editar = (c) => setHoja({ id: c.id, categoria: c });

  // Desde «Fuera del plan» se llega con la categoría elegida: la hoja queda abierta hasta que se cierre
  const pedida = categorias?.find((c) => c.id === Number(parametros.get('agregar')));
  const abierta = hoja ?? (pedida ? { id: pedida.id, categoria: pedida } : null);
  const cerrar = () => {
    setHoja(null);
    if (pedida) setParametros({}, { replace: true });
  };

  return (
    <>
      <CabeceraPlan />
      <Estado datos={datos} error={error} reintentar={reintentar}>
        {datos && conTope.length === 0 ? (
          <div className="tarjeta vacio">
            <p>Pongan un tope a lo que compran seguido: un cupo por semana, como el súper o las salidas, o un presupuesto por mes.</p>
            <button type="button" className="boton boton--principal" onClick={nuevo}>
              Agregar un tope
            </button>
          </div>
        ) : (
          datos && (
            <div className="dos-columnas dos-columnas--parejas pantalla">
              <div className="pila">
                {datos.cupos.length > 0 && <Aporte datos={datos} />}
                <ListaTopes categorias={conTope} uso={usoDelMes(datos, resumen)} mes={mes} onEditar={editar} onNuevo={nuevo} />
              </div>
              {datos.cupos.length > 0 && (
                <div className="pila">
                  <Semanas datos={datos} />
                </div>
              )}
            </div>
          )
        )}
      </Estado>
      <Hoja titulo={abierta?.categoria ? `Tope de ${abierta.categoria.nombre}` : 'Nuevo tope'} abierta={Boolean(abierta)} onCerrar={cerrar}>
        {abierta && <FormTope key={abierta.id} categoria={abierta.categoria} categorias={sinTope} onListo={cerrar} />}
      </Hoja>
    </>
  );
}

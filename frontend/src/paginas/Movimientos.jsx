import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminCategorias from '../componentes/AdminCategorias';
import Estado from '../componentes/Estado';
import Filtros, { GrupoFiltro } from '../componentes/Filtros';
import Icono, { IconoCategoria } from '../componentes/Icono';
import Indicadores from '../componentes/Indicadores';
import SelectorMes from '../componentes/SelectorMes';
import Torta from '../componentes/Torta';
import { useApp } from '../estado/contextos';
import { useApi } from '../estado/useApi';
import { usePantallaAngosta } from '../estado/usePantallaAngosta';
import { conParams } from '../lib/api';
import { diaLargo, hoy, mesActual, sumarMeses } from '../lib/fechas';
import { dinero } from '../lib/formato';
import { indicadoresDeLaLista } from '../lib/indicadores';

const FILTROS = [
  { valor: '', nombre: 'Todo' },
  { valor: 'gasto', nombre: 'Gastos' },
  { valor: 'ingreso', nombre: 'Ingresos' },
];

// Desde este ancho se ve la columna del costado, con la torta para filtrar por categoría (como en el CSS)
const ANCHO_CON_LATERAL = 1100;

function agruparPorDia(movimientos) {
  const grupos = new Map();
  for (const m of movimientos) {
    if (!grupos.has(m.fecha)) grupos.set(m.fecha, []);
    grupos.get(m.fecha).push(m);
  }
  return [...grupos.entries()];
}

const enDolares = (m) => (m.moneda === 'USD' ? `${dinero(m.monto_ars)} a ${dinero(m.cotizacion)}` : null);

function Renglon({ m, onEditar }) {
  const origen = m.programado_id ? 'Pago programado' : enDolares(m);
  return (
    <li>
      <button type="button" className="renglon renglon--boton renglon--tabla" onClick={() => onEditar(m)}>
        <IconoCategoria icono={m.categoria.icono} color={m.categoria.color} />
        <span className="renglon__texto">
          <span className="renglon__titulo">{m.descripcion || m.categoria.nombre}</span>
          <span className="renglon__detalle renglon__detalle--compacto">
            {[m.descripcion && m.categoria.nombre, enDolares(m)].filter(Boolean).join(' · ')}
          </span>
        </span>
        <span className="renglon__columna">{m.categoria.nombre}</span>
        <span className="renglon__columna">
          {m.programado_id && <Icono nombre="repetir" tamano={14} />} {origen ?? ''}
        </span>
        <span className={`importe${m.moneda === 'USD' ? ' es-usd' : ''}${m.tipo === 'ingreso' ? ' es-ingreso' : ''}`}>
          {dinero(m.monto, m.moneda, { signo: m.tipo === 'ingreso' })}
        </span>
      </button>
    </li>
  );
}

/** Todo, solo gastos o solo ingresos. */
function SelectorTipo({ tipo, onElegir }) {
  return (
    <div className="segmentado segmentado--filtro" role="group" aria-label="Filtrar">
      {FILTROS.map((f) => (
        <button key={f.valor} type="button" aria-pressed={tipo === f.valor} onClick={() => onElegir(f.valor)}>
          {f.nombre}
        </button>
      ))}
    </div>
  );
}

function Libreta() {
  const { mes, abrirCarga } = useApp();
  // Los filtros van en una hoja hasta que hay lugar para la torta del costado
  const enHoja = usePantallaAngosta(ANCHO_CON_LATERAL);
  const [parametros, setParametros] = useSearchParams();
  const [tipo, setTipo] = useState('');
  const [busqueda, setBusqueda] = useState('');
  // Una o varias categorías: ?categoria=7 o ?categoria=7,8,9 (un grupo de la torta)
  const categoriaIds = (parametros.get('categoria') ?? '').split(',').map(Number).filter(Boolean);

  const setCategoriaIds = (ids) => {
    setParametros(
      (prev) => {
        const siguiente = new URLSearchParams(prev);
        if (ids?.length) siguiente.set('categoria', ids.join(','));
        else siguiente.delete('categoria');
        return siguiente;
      },
      { replace: true },
    );
  };

  const { datos: todos, error, reintentar } = useApi(conParams('/movimientos', { mes, tipo }));
  const anterior = sumarMeses(mes, -1);
  const hastaDia = mes === mesActual() ? Number(hoy().slice(8, 10)) : null;
  const { datos: todosAntes } = useApi(conParams('/movimientos', { mes: anterior, tipo }));
  const { datos: resumen } = useApi(`/resumen?mes=${mes}`);
  // El mes trae pocos movimientos: el filtro por categorías se aplica acá y no en la consulta
  const movimientos = todos && (categoriaIds.length ? todos.filter((m) => categoriaIds.includes(m.categoria.id)) : todos);
  const filtradas = (resumen?.categorias ?? []).map((c) => c.categoria).filter((c) => categoriaIds.includes(c.id));
  const nombresFiltradas = filtradas
    .map((c) => c.nombre)
    .join(', ')
    .replace(/, ([^,]*)$/, ' y $1');
  const categorias = [...(resumen?.categorias ?? [])].sort((a, b) => b.gastado - a.gastado);
  const nombreTipo = tipo === 'ingreso' ? 'ingresos' : tipo === 'gasto' ? 'gastos' : 'movimientos';
  const termino = busqueda.trim().toLowerCase();
  const coincideBusqueda = (m) =>
    !termino || (m.descripcion ?? '').toLowerCase().includes(termino) || m.categoria.nombre.toLowerCase().includes(termino);
  // Las categorías y la búsqueda; el tipo ya viene filtrado en la consulta
  const coincide = (m) => (!categoriaIds.length || categoriaIds.includes(m.categoria.id)) && coincideBusqueda(m);
  const visibles = (movimientos ?? []).filter(coincideBusqueda);

  const elegirTipo = (valor) => {
    setTipo(valor);
    if (valor === 'ingreso') setCategoriaIds(null);
  };

  const elegirCategorias = (ids) => {
    setCategoriaIds(ids);
    if (ids?.length && tipo === 'ingreso') setTipo('');
  };

  // En la hoja cada chip suma o saca su categoría del filtro
  const alternarCategoria = (id) => elegirCategorias(categoriaIds.includes(id) ? categoriaIds.filter((x) => x !== id) : [...categoriaIds, id]);

  return (
    <div className="dos-columnas pantalla">
      <div className="pila">
        <div className={`libreta-controles${enHoja ? ' libreta-controles--fila' : ''}`}>
          {!enHoja && <SelectorTipo tipo={tipo} onElegir={elegirTipo} />}
          <div className="buscador">
            <Icono nombre="buscar" tamano={18} className="buscador__icono" />
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar movimiento…"
              aria-label="Buscar movimientos"
            />
            {busqueda && (
              <button type="button" className="boton-icono buscador__limpiar" onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda">
                <Icono nombre="cerrar" tamano={16} />
              </button>
            )}
          </div>
          {enHoja && (
            <Filtros
              soloIcono
              activos={Number(Boolean(tipo)) + categoriaIds.length}
              onLimpiar={() => {
                setTipo('');
                setCategoriaIds(null);
              }}
              textoListo={movimientos ? `Ver ${visibles.length} ${visibles.length === 1 ? 'movimiento' : 'movimientos'}` : 'Listo'}
            >
              <GrupoFiltro titulo="Mostrar">
                <SelectorTipo tipo={tipo} onElegir={elegirTipo} />
              </GrupoFiltro>
              {tipo !== 'ingreso' && categorias.length > 0 && (
                <GrupoFiltro titulo="Categoría">
                  <div className="chips chips--grilla">
                    {categorias.map(({ categoria: c, gastado }) => (
                      <button
                        key={c.id}
                        type="button"
                        className="chip"
                        style={{ '--chip': c.color }}
                        aria-pressed={categoriaIds.includes(c.id)}
                        onClick={() => alternarCategoria(c.id)}
                      >
                        <IconoCategoria icono={c.icono} color={c.color} tamano="chico" />
                        <span className="chip__texto">
                          <span className="chip__nombre">{c.nombre}</span>
                          <span className="chip__detalle">{gastado > 0 ? dinero(gastado) : 'Sin gastos'}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </GrupoFiltro>
              )}
            </Filtros>
          )}
        </div>
        {/* Cada categoría elegida es un chip que se saca sola; en escritorio el tipo ya se ve en su selector */}
        {((enHoja && tipo) || filtradas.length > 0) && (
          <div className="filtros-activos" aria-label="Filtros elegidos">
            {enHoja && tipo && (
              <button
                type="button"
                className="chip"
                aria-pressed="true"
                onClick={() => elegirTipo('')}
                aria-label={`Quitar filtro: solo ${nombreTipo}`}
              >
                Solo {nombreTipo}
                <Icono nombre="cerrar" tamano={14} />
              </button>
            )}
            {filtradas.map((c) => (
              <button
                key={c.id}
                type="button"
                className="chip"
                style={{ '--chip': c.color }}
                aria-pressed="true"
                onClick={() => alternarCategoria(c.id)}
                aria-label={`Quitar filtro: ${c.nombre}`}
              >
                <IconoCategoria icono={c.icono} color={c.color} tamano="chico" />
                {c.nombre}
                <Icono nombre="cerrar" tamano={14} />
              </button>
            ))}
            {filtradas.length > 1 && (
              <button type="button" className="boton boton--mini" onClick={() => setCategoriaIds(null)}>
                Ver todo
              </button>
            )}
          </div>
        )}
        <Estado datos={movimientos} error={error} reintentar={reintentar}>
          {movimientos?.length === 0 ? (
            <div className="tarjeta vacio">
              <p>{filtradas.length ? `No hay movimientos de ${nombresFiltradas} en este mes.` : `No hay ${nombreTipo} cargados en este mes.`}</p>
              <button type="button" className="boton boton--principal" onClick={() => abrirCarga({ tipo: tipo || 'gasto' })}>
                Cargar {tipo === 'ingreso' ? 'un ingreso' : 'un gasto'}
              </button>
            </div>
          ) : visibles.length === 0 ? (
            <div className="tarjeta vacio">
              <p>No hay movimientos que coincidan con «{busqueda.trim()}».</p>
              <button type="button" className="boton boton--chico" onClick={() => setBusqueda('')}>
                Limpiar búsqueda
              </button>
            </div>
          ) : (
            <div className="libreta">
              {agruparPorDia(visibles).map(([fecha, delDia]) => {
                const gastadoDia = delDia.filter((m) => m.tipo === 'gasto').reduce((total, m) => total + m.monto_ars, 0);
                return (
                  <section key={fecha} className="libreta__dia">
                    <h2 className="libreta__fecha">
                      <span>{diaLargo(fecha)}</span>
                      {gastadoDia > 0 && delDia.length > 1 && <span className="importe tenue">{dinero(gastadoDia)}</span>}
                    </h2>
                    <ul className="renglones">
                      {delDia.map((m) => (
                        <Renglon key={m.id} m={m} onEditar={(movimiento) => abrirCarga({ movimiento })} />
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
        </Estado>
      </div>
      {resumen && (
        <aside className="lateral pila">
          <Indicadores
            items={indicadoresDeLaLista({
              movimientos: visibles,
              // En el mes en curso, el anterior hasta el mismo día
              anteriores: todosAntes && todosAntes.filter((m) => coincide(m) && (!hastaDia || Number(m.fecha.slice(8, 10)) <= hastaDia)),
              hastaDia,
              filtrado: categoriaIds.length > 0 || Boolean(termino) || Boolean(tipo),
              gastosDelMes: resumen.gastos,
              mesAnterior: anterior,
            })}
          />
          <Torta categorias={resumen.categorias} titulo="Filtrar por categoría" elegidas={categoriaIds} onElegir={elegirCategorias} />
        </aside>
      )}
    </div>
  );
}

export default function Movimientos() {
  const [parametros] = useSearchParams();
  const [vista, setVista] = useState(parametros.get('vista') === 'categorias' ? 'categorias' : 'libreta');

  return (
    <>
      <header className="cabecera">
        <SelectorMes />
        <div className="segmentado segmentado--pestanas" role="tablist" aria-label="Vista">
          <button type="button" role="tab" aria-selected={vista === 'libreta'} onClick={() => setVista('libreta')}>
            <Icono nombre="lista" tamano={18} /> Libreta
          </button>
          <button type="button" role="tab" aria-selected={vista === 'categorias'} onClick={() => setVista('categorias')}>
            <Icono nombre="categorias" tamano={18} /> Categorías
          </button>
        </div>
      </header>
      {vista === 'libreta' ? <Libreta /> : <AdminCategorias />}
    </>
  );
}

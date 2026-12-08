import Estado from '../componentes/Estado';
import Icono, { IconoCategoria } from '../componentes/Icono';
import CabeceraPlan from '../componentes/CabeceraPlan';
import { useApp } from '../estado/contextos';
import { useApi } from '../estado/useApi';
import { describirMeses, diaCorto, diasHasta, nombreMes, nombreMesSolo } from '../lib/fechas';
import { dinero } from '../lib/formato';

const ESTADOS = {
  pagado: { texto: 'Registrado', clase: 'es-bien' },
  pendiente: { texto: 'Pendiente', clase: '' },
  vencido: { texto: 'Vencido', clase: 'es-alerta' },
  salteado: { texto: 'No se paga este mes', clase: 'tenue' },
};

/** Estado de este mes según los vencimientos: registrado, pendiente, vencido o sin vencimiento. */
function estadoDelMes(programado, vencimientos, salteados) {
  if (salteados.has(programado.id)) return ESTADOS.salteado;
  const v = vencimientos.get(programado.id);
  if (!v) return null;
  if (v.pagado) return ESTADOS.pagado;
  return programado.tipo === 'gasto' && diasHasta(v.fecha) < 0 ? ESTADOS.vencido : { ...ESTADOS.pendiente, texto: `Pendiente · ${diaCorto(v.fecha)}` };
}

/** Estado de este mes; en las cuotas, con el número de cuota. */
function textoEstado(estado, v) {
  if (!v) return estado.texto;
  const texto = `${estado.texto}${!v.pagado && v.ajustado ? ' · cambiado este mes' : ''}`;
  return v.cuotas ? `Cuota ${v.cuota}/${v.cuotas} · ${texto}` : texto;
}

function Lista({ titulo, programados, vencimientos, salteados, mes, onElegir, onNuevo, cuando, llena = false }) {
  if (!programados.length && !onNuevo) return null;
  const total = programados.filter((p) => p.moneda === 'ARS').reduce((suma, p) => suma + p.monto, 0);
  return (
    <section className={`tarjeta${llena ? ' tarjeta--llena' : ''}`}>
      <header className="tarjeta__cabecera">
        <h2 className="tarjeta__titulo">{titulo}</h2>
        <div className="tarjeta__extremo">
          {total > 0 && <span className="importe tenue">{dinero(total)}</span>}
          {onNuevo && (
            <button type="button" className="boton boton--chico" onClick={onNuevo}>
              <Icono nombre="mas" tamano={16} grosor={2.4} /> Nuevo
            </button>
          )}
        </div>
      </header>
      {programados.length === 0 && <p className="tenue">Todavía no hay ninguno.</p>}
      <ul className={`renglones${llena ? ' desplazable' : ''}`}>
        {programados.map((p) => {
          const estado = estadoDelMes(p, vencimientos, salteados);
          return (
            <li key={p.id}>
              <button type="button" className="renglon renglon--boton renglon--tabla" onClick={() => onElegir(p)}>
                <IconoCategoria icono={p.categoria.icono} color={p.categoria.color} />
                <span className="renglon__texto">
                  <span className="renglon__titulo">{p.nombre}</span>
                  <span className="renglon__detalle">
                    {cuando(p)}
                    {/* Con columnas, la categoría tiene la suya */}
                    <span className="renglon__detalle--compacto"> · {p.categoria.nombre}</span>
                  </span>
                </span>
                <span className="renglon__columna">{p.categoria.nombre}</span>
                <span className={`renglon__columna ${estado?.clase ?? ''}`} title={estado ? `${nombreMesSolo(mes)}: ${estado.texto}` : undefined}>
                  {estado ? textoEstado(estado, vencimientos.get(p.id)) : '—'}
                </span>
                <span className={`importe${p.moneda === 'USD' ? ' es-usd' : ''}${p.tipo === 'ingreso' ? ' es-ingreso' : ''}`}>
                  {dinero(p.monto, p.moneda)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function Fijos() {
  const { datos: programados, error, reintentar } = useApi('/programados');
  const { mes, abrirCarga } = useApp();

  const vigente = (p) => !p.hasta || p.hasta >= mes;
  const mensuales = (programados ?? []).filter((p) => p.frecuencia === 'mensual' && !p.cuotas && vigente(p));
  const enCuotas = (programados ?? []).filter((p) => p.cuotas && vigente(p));
  const unicos = (programados ?? []).filter((p) => p.frecuencia === 'unica' && diasHasta(p.fecha) >= -31);
  const terminados = (programados ?? []).filter((p) => p.frecuencia === 'mensual' && !vigente(p));
  const { datos: delMes } = useApi(`/programados/vencimientos?mes=${mes}`);
  const vencimientos = new Map((delMes ?? []).map((v) => [v.programado_id, v]));
  const { datos: deLado } = useApi(`/programados/salteados?mes=${mes}`);
  const salteados = new Set((deLado ?? []).map((v) => v.programado_id));
  const elegir = (programado) => abrirCarga({ programado });
  const nuevo = (tipo = 'gasto') => abrirCarga({ modo: 'mensual', tipo });
  const comunes = { vencimientos, salteados, mes, onElegir: elegir };
  const mensual = (p) => `${p.meses ? describirMeses(p.meses) : 'Todos los meses'}, día ${p.dia}`;

  return (
    <>
      <CabeceraPlan />
      <p className="intro">
        Lo que se paga o se cobra todos los meses, las compras en cuotas y los pagos únicos que ya saben que vienen. Aparecen en Inicio y en el Calendario para
        marcarlos cuando se pagan.
      </p>
      <Estado datos={programados} error={error} reintentar={reintentar}>
        {programados?.length === 0 ? (
          <div className="tarjeta vacio">
            <p>Empiecen por el alquiler, las expensas, los servicios y el sueldo.</p>
            <button type="button" className="boton boton--principal" onClick={() => nuevo()}>
              Programar el primero
            </button>
          </div>
        ) : (
          <div className="dos-columnas dos-columnas--parejas pantalla">
            <div className="pila">
              <Lista titulo="Pagos mensuales" programados={mensuales.filter((p) => p.tipo === 'gasto')}
                cuando={mensual}
                onNuevo={() => nuevo('gasto')}
                llena
                {...comunes}
              />
            </div>
            <div className="pila">
              <Lista titulo="Cobros mensuales" programados={mensuales.filter((p) => p.tipo === 'ingreso')}
                cuando={mensual}
                onNuevo={() => nuevo('ingreso')}
                {...comunes}
              />
              <Lista titulo="En cuotas" programados={enCuotas} cuando={(p) => `${p.cuotas} cuotas, hasta ${nombreMes(p.hasta)}`} {...comunes} />
              <Lista titulo="Una sola vez" programados={unicos} cuando={(p) => `El ${diaCorto(p.fecha)}`} {...comunes} />
              <Lista titulo="Terminados" programados={terminados} cuando={(p) => `Terminó en ${nombreMes(p.hasta)}`} {...comunes} />
            </div>
          </div>
        )}
      </Estado>
    </>
  );
}

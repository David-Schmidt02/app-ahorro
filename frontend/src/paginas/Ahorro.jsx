import { useState } from 'react';
import Ayuda from '../componentes/Ayuda';
import Cabecera from '../componentes/Cabecera';
import Estado from '../componentes/Estado';
import FormAporte from '../componentes/FormAporte';
import Grafico, { Leyenda, SelectorTipo, Tabla } from '../componentes/Grafico';
import Hoja from '../componentes/Hoja';
import Icono, { IconoCategoria } from '../componentes/Icono';
import { useApi } from '../estado/useApi';
import { useRecordado } from '../estado/useRecordado';
import { diaCorto, mesActual, nombreMes, nombreMesSolo, sumarMeses } from '../lib/fechas';
import { dinero, dineroPorMoneda } from '../lib/formato';

const SERIES_POR_MES = [
  { clave: 'ahorro', nombre: 'Ahorraron' },
  { clave: 'guardado', nombre: 'Guardaron' },
];
const SERIES_ACUMULADO = [{ clave: 'guardado', nombre: 'Guardado' }];
const COLORES = ['var(--serie-gastos)', 'var(--serie-prescindible)'];
const capitalizar = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);

/** Cada persona con su color; el pozo común, con el del ahorro. */
function IconoCuenta({ cuentas, usuarioId }) {
  if (usuarioId === null) return <IconoCategoria icono="piggy-bank" color="var(--serie-ahorro)" />;
  const indice = cuentas.findIndex((c) => c.usuario_id === usuarioId);
  return <IconoCategoria icono="user" color={COLORES[indice % COLORES.length]} />;
}

function Guardado({ datos, onNuevo }) {
  const { total, cotizacion, cuentas } = datos;
  return (
    <section className="tarjeta">
      <header className="tarjeta__cabecera">
        <h2 className="tarjeta__titulo">
          Lo guardado
          <Ayuda sobre="lo guardado">
            Lo que cargaron como guardado, menos los retiros. Los dólares se suman al blue de hoy. Guardar no es un gasto: no cambia el mes ni los topes.
          </Ayuda>
        </h2>
        <button type="button" className="boton boton--chico" onClick={onNuevo}>
          <Icono nombre="mas" tamano={16} grosor={2.4} /> Nuevo
        </button>
      </header>
      <div>
        <p className="kpi__monto">{total.total_ars === null ? dineroPorMoneda(total) : dinero(total.total_ars)}</p>
        {total.usd !== 0 && (
          <p className="tenue kpi__nota">
            {cotizacion ? `${dineroPorMoneda(total)}, con el blue a ${dinero(cotizacion)}.` : 'No se pudo obtener el blue para sumar todo en pesos.'}
          </p>
        )}
      </div>
      <ul className="renglones">
        {cuentas.map((c) => (
          <li key={c.usuario_id ?? 'pozo'} className="renglon">
            <IconoCuenta cuentas={cuentas} usuarioId={c.usuario_id} />
            <span className="renglon__texto">
              <span className="renglon__titulo">{c.nombre}</span>
              {c.usd !== 0 && c.total_ars !== null && <span className="renglon__detalle">{dineroPorMoneda(c)}</span>}
            </span>
            <span className="importe">{c.total_ars === null ? dineroPorMoneda(c) : dinero(c.total_ars)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Qué falta guardar de un mes, en palabras. */
function situacion({ mes, ahorrado, guardado, sin_guardar: falta }) {
  if (falta > 0) return { texto: `${mes === mesActual() ? 'Hasta hoy quedan' : 'Quedan'} ${dinero(falta)} sin guardar`, clase: '' };
  if (guardado === 0) return { texto: ahorrado < 0 ? 'Gastaron más de lo que entró' : 'No quedó nada para guardar', clase: '' };
  if (falta === 0) return { texto: 'Todo guardado', clase: 'es-bien' };
  return { texto: `Guardaron ${dinero(-falta)} más de lo que ahorraron`, clase: '' };
}

/** Una fila por mes: lo que ahorraron, lo que guardaron y, si falta, el botón para guardarlo. */
function MesAMes({ meses, onGuardar }) {
  return (
    <section className="tarjeta">
      <h2 className="tarjeta__titulo">
        Mes a mes
        <Ayuda sobre="mes a mes">
          Ahorraron es lo que entró menos lo que gastaron. Guardaron es lo que apartaron de ese mes, en pesos al blue del día en que lo cargaron.
        </Ayuda>
      </h2>
      <ul className="renglones">
        <li className="mes-ahorro mes-ahorro--encabezado" aria-hidden="true">
          <span />
          <span>Ahorraron</span>
          <span>Guardaron</span>
        </li>
        {meses.map((m) => {
          const { texto, clase } = situacion(m);
          return (
            <li key={m.mes} className="mes-ahorro">
              <span className="mes-ahorro__mes">{capitalizar(nombreMes(m.mes))}</span>
              <span className={`importe${m.ahorrado < 0 ? ' es-alerta' : ''}`}>
                <span className="sr-solo">Ahorraron </span>
                {dinero(m.ahorrado)}
              </span>
              <span className="importe">
                <span className="sr-solo">Guardaron </span>
                {dinero(m.guardado)}
              </span>
              <span className={`mes-ahorro__falta ${clase}`}>{texto}</span>
              {m.sin_guardar > 0 && (
                <button type="button" className="boton boton--mini" onClick={() => onGuardar(m)} aria-label={`Guardar lo de ${nombreMes(m.mes)}`}>
                  Guardar
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Los meses del más viejo al más nuevo, sin saltear los que no tienen nada: el eje es tiempo. */
function mesesSeguidos(meses) {
  const porMes = new Map(meses.map((m) => [m.mes, m]));
  const seguidos = [];
  for (let mes = meses.at(-1)?.mes; mes && mes <= meses[0].mes; mes = sumarMeses(mes, 1)) {
    seguidos.push({ mes, valores: { ahorro: porMes.get(mes)?.ahorrado ?? 0, guardado: porMes.get(mes)?.guardado ?? 0 } });
  }
  return seguidos;
}

/**
 * El ahorro en el tiempo: lo ahorrado contra lo guardado de cada mes, o el total guardado al fin de cada mes (con los
 * dólares siempre al blue de hoy). Cada vista necesita dos meses con datos; si falta una, se muestra la otra.
 */
function Evolucion({ meses, evolucion }) {
  const [elegida, setElegida] = useRecordado('ahorro.guardado.vista', 'mes');
  const [tipo, setTipo] = useRecordado('ahorro.guardado.tipo', 'barras');
  const porMes = mesesSeguidos(meses);
  const hayPorMes = porMes.length > 1;
  const hayAcumulado = evolucion.length > 1 && evolucion.every((m) => m.total_ars !== null);
  if (!hayPorMes && !hayAcumulado) return null;

  const acumulado = hayAcumulado && (elegida === 'acumulado' || !hayPorMes);
  const series = acumulado ? SERIES_ACUMULADO : SERIES_POR_MES;
  const datos = acumulado ? evolucion.map((m) => ({ mes: m.mes, valores: { guardado: m.total_ars } })) : porMes;
  const puntos = datos.map(({ mes, valores }) => ({
    clave: mes,
    eje: nombreMesSolo(mes).slice(0, 3),
    titulo: capitalizar(nombreMes(mes)),
    valores,
    resaltado: mes === mesActual(),
  }));
  return (
    <section className="tarjeta">
      <header className="tarjeta__cabecera">
        <h2 className="tarjeta__titulo">
          Evolución
          <Ayuda sobre="la evolución">
            «Por mes» compara lo que ahorraron con lo que guardaron de cada mes. «Acumulado» es todo lo guardado al terminar cada mes, con los dólares al blue de
            hoy: así una suba del dólar no parece ahorro nuevo.
          </Ayuda>
        </h2>
        <div className="grafico-controles">
          {hayPorMes && hayAcumulado && (
            <div className="segmentado segmentado--chico" role="group" aria-label="Qué mostrar">
              <button type="button" aria-pressed={!acumulado} onClick={() => setElegida('mes')}>
                Por mes
              </button>
              <button type="button" aria-pressed={acumulado} onClick={() => setElegida('acumulado')}>
                Acumulado
              </button>
            </div>
          )}
          <SelectorTipo tipo={tipo} onCambio={setTipo} />
        </div>
      </header>
      {series.length > 1 && <Leyenda items={series} />}
      <Grafico
        puntos={puntos}
        series={series}
        tipo={tipo}
        descripcion={acumulado ? 'Total guardado al fin de cada mes.' : 'Lo ahorrado y lo guardado de cada mes.'}
      />
      <Tabla puntos={puntos} series={series} rotulo="Mes" />
    </section>
  );
}

const claseDe = (a) => (a.monto < 0 ? 'Retiro' : a.periodo ? `Lo de ${nombreMes(a.periodo)}` : 'Ya estaba guardado');

function Historial({ datos, onEditar }) {
  const nombres = new Map(datos.cuentas.map((c) => [c.usuario_id, c.nombre]));
  return (
    <section className="tarjeta tarjeta--llena tarjeta--al-final">
      <h2 className="tarjeta__titulo">Aportes y retiros</h2>
      <ul className="renglones desplazable">
        {datos.aportes.map((a) => (
          <li key={a.id}>
            <button type="button" className="renglon renglon--boton renglon--tabla" onClick={() => onEditar(a)}>
              <IconoCuenta cuentas={datos.cuentas} usuarioId={a.usuario_id} />
              <span className="renglon__texto">
                <span className="renglon__titulo">{a.nota || claseDe(a)}</span>
                <span className="renglon__detalle">
                  {a.nota && claseDe(a)}
                  {/* Con columnas, de quién es y la fecha tienen las suyas */}
                  <span className="renglon__detalle--compacto">
                    {a.nota && ' · '}
                    {nombres.get(a.usuario_id)} · {diaCorto(a.fecha)}
                  </span>
                </span>
              </span>
              <span className="renglon__columna">{nombres.get(a.usuario_id)}</span>
              <span className="renglon__columna">{diaCorto(a.fecha)}</span>
              <span className={`importe${a.moneda === 'USD' ? ' es-usd' : ''}${a.monto > 0 ? ' es-ingreso' : ''}`}>
                {dinero(a.monto, a.moneda, { signo: true })}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Lo que cada uno y el pozo común tienen guardado, lo que falta guardar de cada mes y cómo fue creciendo. */
export default function Ahorro() {
  const { datos, error, reintentar } = useApi('/ahorro');
  const [hoja, setHoja] = useState(null);
  const abrir = (opciones = {}) => setHoja({ id: Date.now(), mes: mesActual(), ...opciones });
  const cerrar = () => setHoja(null);
  // Del mes en curso no se sugiere un monto: lo ahorrado todavía puede cambiar
  const guardarDe = (m) => abrir({ mes: m.mes, sugerido: m.mes < mesActual() ? m.sin_guardar : null });

  return (
    <>
      <Cabecera titulo="Ahorro" />
      <Estado datos={datos} error={error} reintentar={reintentar}>
        {datos && (
          <div className="dos-columnas dos-columnas--parejas dos-columnas--fundidas pantalla">
            <div className="pila">
              {datos.aportes.length > 0 ? (
                <Guardado datos={datos} onNuevo={() => abrir()} />
              ) : (
                <div className="tarjeta vacio">
                  <p>Acá se acumula lo que guarda cada uno y lo que es de los dos. Empiecen por lo que ya tienen ahorrado.</p>
                  <button type="button" className="boton boton--principal" onClick={() => abrir({ modo: 'previo' })}>
                    Cargar lo que ya tenemos
                  </button>
                </div>
              )}
              {datos.aportes.length > 0 && <Historial datos={datos} onEditar={(aporte) => abrir({ aporte })} />}
            </div>
            <div className="pila">
              <Evolucion meses={datos.meses} evolucion={datos.evolucion} />
              {datos.meses.length > 0 && <MesAMes meses={datos.meses} onGuardar={guardarDe} />}
            </div>
          </div>
        )}
      </Estado>
      <Hoja titulo={hoja?.aporte ? 'Editar' : 'Cargar ahorro'} abierta={Boolean(hoja && datos)} onCerrar={cerrar}>
        {hoja && datos && (
          <FormAporte
            key={hoja.id}
            aporte={hoja.aporte}
            cuentas={datos.cuentas}
            mes={hoja.mes}
            sugerido={hoja.sugerido}
            modoInicial={hoja.modo}
            onListo={cerrar}
          />
        )}
      </Hoja>
    </>
  );
}

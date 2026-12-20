import { useState } from 'react';
import { useApp, useSesion } from '../estado/contextos';
import { api } from '../lib/api';
import { hoy, nombreMes } from '../lib/fechas';
import { montoATexto, parsearMonto } from '../lib/formato';
import CampoMonto from './CampoMonto';
import Icono from './Icono';
import { SelectorFecha } from './Selectores';

/** Qué se hace con la plata: guardar lo ahorrado en un mes, retirar, o cargar lo que ya tenían de antes. */
const MODOS = [
  { valor: 'guardar', nombre: 'Guardar' },
  { valor: 'retirar', nombre: 'Retirar' },
  { valor: 'previo', nombre: 'Ya lo tenía' },
];

const modoDe = (aporte) => (aporte.monto < 0 ? 'retirar' : aporte.periodo ? 'guardar' : 'previo');

/**
 * Alta y edición de un aporte o retiro del ahorro de una persona o del pozo común. `mes` es el mes del que sale lo que
 * se guarda; `sugerido`, los pesos que faltan guardar de ese mes.
 */
export default function FormAporte({ aporte, cuentas, mes, sugerido = null, modoInicial = 'guardar', onListo }) {
  const { refrescar, avisar } = useApp();
  const { usuario } = useSesion();
  const textoSugerido = sugerido > 0 && modoInicial === 'guardar' ? montoATexto(sugerido) : '';
  const [modo, setModo] = useState(aporte ? modoDe(aporte) : modoInicial);
  const [usuarioId, setUsuarioId] = useState(aporte ? aporte.usuario_id : usuario.id);
  const [monto, setMonto] = useState(aporte ? montoATexto(Math.abs(aporte.monto)) : textoSugerido);
  const [moneda, setMoneda] = useState(aporte?.moneda ?? 'ARS');
  const [fecha, setFecha] = useState(aporte?.fecha ?? hoy());
  const [nota, setNota] = useState(aporte?.nota ?? '');
  const [error, setError] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const periodo = aporte?.periodo ?? mes;

  // El monto sugerido son los pesos ahorrados en el mes: no vale en dólares ni para un retiro
  const quitarSugerido = () => !aporte && textoSugerido && monto === textoSugerido && setMonto('');
  const cambiarModo = (nuevo) => {
    if (nuevo !== 'guardar') quitarSugerido();
    setModo(nuevo);
  };
  const cambiarMoneda = (nueva) => {
    if (nueva !== 'ARS') quitarSugerido();
    setMoneda(nueva);
  };

  const enviar = async (metodo, ruta, cuerpo, mensaje) => {
    setGuardando(true);
    setError(null);
    try {
      await api(ruta, { method: metodo, body: cuerpo });
      refrescar();
      avisar(mensaje);
      onListo();
    } catch (err) {
      setError(err.message);
      setGuardando(false);
    }
  };

  const guardar = (e) => {
    e.preventDefault();
    const valor = parsearMonto(monto);
    if (!valor) return setError('Ingresá un monto mayor a cero');
    const cuerpo = {
      usuario_id: usuarioId,
      monto: modo === 'retirar' ? -valor : valor,
      moneda,
      fecha,
      periodo: modo === 'guardar' ? periodo : null,
      nota: nota.trim() || null,
    };
    if (aporte) return enviar('PUT', `/ahorro/aportes/${aporte.id}`, cuerpo, 'Cambios guardados');
    return enviar('POST', '/ahorro/aportes', cuerpo, modo === 'retirar' ? 'Retiro registrado' : 'Ahorro guardado');
  };

  const ayuda = {
    guardar: `Sale de lo que ahorraron en ${nombreMes(periodo)}. No cuenta como un gasto.`,
    retirar: 'Baja lo guardado. Si lo usan para pagar algo, carguen también el gasto.',
    previo: 'Plata que ya estaba guardada de antes: suma al total y no sale de ningún mes.',
  }[modo];

  return (
    <form className="formulario" onSubmit={guardar}>
      <div className="segmentado" role="group" aria-label="Qué hacer">
        {MODOS.map((m) => (
          <button key={m.valor} type="button" aria-pressed={modo === m.valor} onClick={() => cambiarModo(m.valor)}>
            {m.nombre}
          </button>
        ))}
      </div>
      <p className="tenue">{ayuda}</p>

      <CampoMonto id="monto-aporte" valor={monto} onCambio={setMonto} moneda={moneda} onMoneda={cambiarMoneda} autoFocus={!aporte} />

      <fieldset className="campo">
        <legend>De quién</legend>
        <div className="chips">
          {cuentas.map((c) => (
            <button key={c.usuario_id ?? 'pozo'} type="button" className="chip" aria-pressed={usuarioId === c.usuario_id} onClick={() => setUsuarioId(c.usuario_id)}>
              {c.nombre}
            </button>
          ))}
        </div>
      </fieldset>

      <SelectorFecha valor={fecha} onCambio={setFecha} atajos />

      <label className="campo">
        <span>Nota (opcional)</span>
        <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={120} placeholder="Ej.: dólares en casa" />
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="acciones">
        {aporte && (
          <button
            type="button"
            className="boton boton--peligro"
            onClick={() => enviar('DELETE', `/ahorro/aportes/${aporte.id}`, undefined, 'Borrado')}
            disabled={guardando}
          >
            <Icono nombre="borrar" tamano={18} /> Borrar
          </button>
        )}
        <button type="submit" className="boton boton--principal" disabled={guardando}>
          {guardando ? 'Guardando…' : aporte ? 'Guardar cambios' : modo === 'retirar' ? 'Retirar' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

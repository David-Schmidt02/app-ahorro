import { useState } from 'react';
import { useApp } from '../estado/contextos';
import { api } from '../lib/api';
import { montoATexto, parsearMonto } from '../lib/formato';
import CampoMonto from './CampoMonto';

/** El objetivo de ahorro mensual, en pesos o dólares; vacío lo quita. */
export default function FormObjetivo({ preferencias, onListo }) {
  const { refrescar, avisar } = useApp();
  const [monto, setMonto] = useState(montoATexto(preferencias.objetivo));
  const [moneda, setMoneda] = useState(preferencias.objetivo_moneda);
  const [error, setError] = useState(null);

  const guardar = async (e) => {
    e.preventDefault();
    const valor = monto.trim() ? parsearMonto(monto) : null;
    if (monto.trim() && !valor) return setError('Ingresá un monto válido, o dejalo vacío para no tener objetivo');
    try {
      await api('/preferencias', { method: 'PUT', body: { objetivo: valor, objetivo_moneda: moneda } });
      refrescar();
      avisar(valor ? 'Objetivo de ahorro guardado' : 'Objetivo de ahorro quitado');
      onListo();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <form className="formulario" onSubmit={guardar}>
      <p className="tenue">Lo que quieren que quede sin gastar cada mes. Inicio y Plan muestran si llegan.</p>
      <CampoMonto id="objetivo" etiqueta="Por mes" valor={monto} onCambio={setMonto} moneda={moneda} onMoneda={setMoneda} autoFocus />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="acciones">
        <button type="submit" className="boton boton--principal">
          Guardar objetivo
        </button>
      </div>
    </form>
  );
}

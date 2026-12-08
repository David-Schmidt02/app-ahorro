import { useState } from 'react';
import { useApp } from '../estado/contextos';
import { api } from '../lib/api';
import { mesDe, nombreMesSolo } from '../lib/fechas';
import { dinero, montoATexto, parsearMonto } from '../lib/formato';
import CampoMonto from './CampoMonto';
import { SelectorFecha } from './Selectores';

/**
 * Un fijo distinto solo en el mes del vencimiento: otra fecha (se lo cobran otro día), otro monto (este mes viene
 * con descuento) o que ese mes no se paga. Los demás meses siguen como el fijo.
 */
export default function FormMesFijo({ vencimiento, onListo, onEditarFijo }) {
  const { refrescar, avisar } = useApp();
  const fechaHabitual = vencimiento.fecha_habitual ?? vencimiento.fecha;
  const montoHabitual = vencimiento.monto_habitual ?? vencimiento.monto;
  const [fecha, setFecha] = useState(vencimiento.fecha);
  const [monto, setMonto] = useState(montoATexto(vencimiento.monto));
  const [error, setError] = useState(null);
  const mes = mesDe(vencimiento.fecha);

  const ajustar = async (cuerpo, mensaje) => {
    try {
      await api(`/programados/${vencimiento.programado_id}/meses/${mes}`, { method: 'PUT', body: cuerpo });
      refrescar();
      avisar(mensaje);
      onListo();
    } catch (err) {
      setError(err.message);
    }
  };

  const guardar = (e) => {
    e.preventDefault();
    const valor = parsearMonto(monto);
    if (!valor) return setError('Ingresá un monto mayor a cero');
    const cuerpo = {
      fecha: fecha !== fechaHabitual ? fecha : null,
      monto: valor !== montoHabitual ? valor : null,
    };
    return ajustar(
      cuerpo,
      cuerpo.fecha || cuerpo.monto ? `${vencimiento.nombre}: cambiado en ${nombreMesSolo(mes)}` : `${vencimiento.nombre}: como siempre`,
    );
  };

  return (
    <form className="formulario" onSubmit={guardar}>
      <p className="tenue">
        Solo cambia {nombreMesSolo(mes)}. Los demás meses siguen siendo {dinero(montoHabitual, vencimiento.moneda)} el día{' '}
        {Number(fechaHabitual.slice(8, 10))}.
      </p>
      <SelectorFecha etiqueta={`Fecha en ${nombreMesSolo(mes)}`} valor={fecha} onCambio={setFecha} />
      <CampoMonto id="monto-mes" etiqueta={`Monto en ${nombreMesSolo(mes)}`} valor={monto} onCambio={setMonto} moneda={vencimiento.moneda} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="acciones">
        <button
          type="button"
          className="boton"
          onClick={() => ajustar({ omitido: true }, `${vencimiento.nombre}: no se paga en ${nombreMesSolo(mes)}`)}
        >
          No se paga este mes
        </button>
        <button type="submit" className="boton boton--principal">
          Guardar solo este mes
        </button>
      </div>
      <p className="acciones-secundarias">
        {vencimiento.ajustado && (
          <button type="button" className="boton boton--chico" onClick={() => ajustar({}, `${vencimiento.nombre}: como siempre`)}>
            Volver a lo de siempre
          </button>
        )}
        <button type="button" className="boton boton--chico" onClick={onEditarFijo}>
          Editar el fijo para todos los meses
        </button>
      </p>
    </form>
  );
}

import { NavLink } from 'react-router-dom';
import Icono from './Icono';
import SelectorMes from './SelectorMes';

/** Cabecera de Plan, igual en las tres pestañas: el mes a la izquierda y las pestañas a la derecha. */
export default function CabeceraPlan() {
  return (
    <header className="cabecera">
      <SelectorMes />
      <nav className="segmentado segmentado--pestanas" aria-label="Plan">
        <NavLink to="/plan/resumen" className="pestana">
          <Icono nombre="lineas" tamano={18} /> Resumen
        </NavLink>
        <NavLink to="/plan/fijos" className="pestana">
          <Icono nombre="repetir" tamano={18} /> Fijos
        </NavLink>
        <NavLink to="/plan/cupos" className="pestana">
          <Icono nombre="calendario" tamano={18} /> Topes
        </NavLink>
      </nav>
    </header>
  );
}

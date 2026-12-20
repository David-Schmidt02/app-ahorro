import { Link, useLocation } from 'react-router-dom';
import Icono from './Icono';

const INICIO = { a: '/', icono: 'inicio', nombre: 'Inicio' };
const ACCESOS = [
  { a: '/calendario', icono: 'calendario', nombre: 'Calendario' },
  { a: '/ajustes', icono: 'ajustes', nombre: 'Ajustes' },
];

/**
 * Las secciones que en el celular no están en la barra de abajo, arriba a la derecha. Dentro de una de ellas,
 * su lugar lo ocupa Inicio: los íconos no cambian de posición.
 */
export default function AccesosCelular() {
  const { pathname } = useLocation();
  return (
    <nav className="cabecera__accesos solo-celular" aria-label="Más secciones">
      {ACCESOS.map((acceso) => {
        const { a, icono, nombre } = acceso.a === pathname ? INICIO : acceso;
        return (
          <Link key={acceso.a} to={a} className="boton-icono" aria-label={nombre}>
            <Icono nombre={icono} />
          </Link>
        );
      })}
    </nav>
  );
}

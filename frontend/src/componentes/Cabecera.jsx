import AccesosCelular from './AccesosCelular';
import SelectorMes from './SelectorMes';

/**
 * El encabezado de todas las pantallas: el selector de mes, o un título si la pantalla no depende del mes. Con `accesos`
 * suma los íconos del celular; `children` son las pestañas, al costado en escritorio y debajo en el celular.
 */
export default function Cabecera({ titulo, accesos = false, children }) {
  return (
    <header className="cabecera">
      <div className="cabecera__fila">
        {titulo ? <h1 className="cabecera__titulo">{titulo}</h1> : <SelectorMes />}
        {accesos && <AccesosCelular />}
      </div>
      {children}
    </header>
  );
}

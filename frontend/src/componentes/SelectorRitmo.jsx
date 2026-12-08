const OPCIONES = [
  { valor: 'semanas', nombre: '4 semanas', detalle: 'la semana típica (la mediana) de las últimas 4 semanas' },
  { valor: 'meses', nombre: '3 meses', detalle: 'la semana típica (la mediana) de los últimos 3 meses' },
];

/** Elige de dónde sale el ritmo con que se proyecta el gasto de las categorías sin tope. */
export default function SelectorRitmo({ ritmo, onElegir }) {
  return (
    <div className="segmentado segmentado--chico" role="group" aria-label="Ritmo de gasto para proyectar">
      {OPCIONES.map((o) => (
        <button key={o.valor} type="button" aria-pressed={ritmo === o.valor} title={`Proyecta con ${o.detalle}`} onClick={() => onElegir(o.valor)}>
          {o.nombre}
        </button>
      ))}
    </div>
  );
}

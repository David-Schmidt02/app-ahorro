import { nombreMesSolo, sumarMeses } from './fechas';
import { dinero } from './formato';

const porcentaje = new Intl.NumberFormat('es-AR', { style: 'percent', maximumFractionDigits: 0 });

/** La parte de un monto sobre otro, o null si no hay sobre qué calcularla. */
export const parteDe = (monto, de) => (de > 0 ? porcentaje.format(monto / de) : null);

/** Lo que entró, salió, se ahorró y (si hay categorías marcadas) fue prescindible en el mes. */
export function indicadoresDelMes(resumen, mes) {
  const { ingresos, gastos, ahorro, gastos_prescindibles: prescindible, gastos_prescindibles_mes_anterior: prescindibleAntes } = resumen;
  const hayMarcadas = resumen.categorias.some((c) => c.prescindible) || prescindibleAntes > 0;
  const antes = parteDe(prescindibleAntes, resumen.gastos_mes_anterior);
  return [
    {
      clave: 'entro',
      tono: 'ingreso',
      icono: 'entro',
      titulo: 'Entró',
      monto: ingresos,
      nota: resumen.pendiente_ingresos > 0 ? `${dinero(resumen.pendiente_ingresos)} por cobrar` : null,
    },
    { clave: 'salio', tono: 'gasto', icono: 'salio', titulo: 'Salió', monto: gastos, parte: parteDe(gastos, ingresos), nota: 'de lo que entró' },
    {
      clave: 'ahorro',
      tono: ahorro < 0 ? 'alerta' : 'ahorro',
      icono: 'ahorro',
      titulo: 'Ahorrado',
      monto: ahorro,
      parte: ahorro > 0 ? parteDe(ahorro, ingresos) : null,
      nota: ahorro > 0 ? 'de lo que entró' : null,
    },
    hayMarcadas && {
      clave: 'prescindible',
      tono: 'prescindible',
      icono: 'prescindible',
      titulo: 'Prescindible',
      monto: prescindible,
      parte: parteDe(prescindible, gastos),
      nota: `del gasto${antes ? ` (${antes} en ${nombreMesSolo(sumarMeses(mes, -1))})` : ''}`,
    },
  ].filter(Boolean);
}

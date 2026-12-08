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
      titulo: 'Neto a hoy',
      monto: ahorro,
      nota: 'entró menos salió',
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

const suma = (movimientos, tipo) => movimientos.filter((m) => m.tipo === tipo).reduce((total, m) => total + m.monto_ars, 0);

/**
 * Lo que está en la lista de Movimientos, con el mismo filtro aplicado al mes anterior: cuánto salió y entró, cuántos
 * movimientos son y cómo fue el mes anterior. `gastosDelMes` da la parte del gasto cuando hay un filtro.
 */
export function indicadoresDeLaLista({ movimientos, anteriores, filtrado, gastosDelMes, mesAnterior, hastaDia }) {
  const salio = suma(movimientos, 'gasto');
  const entro = suma(movimientos, 'ingreso');
  const antes = anteriores && suma(anteriores, 'gasto');
  const diferencia = antes === null ? null : salio - antes;
  return [
    {
      clave: 'salio',
      tono: 'gasto',
      icono: 'salio',
      titulo: 'Salió',
      monto: salio,
      parte: filtrado ? parteDe(salio, gastosDelMes) : null,
      nota: filtrado ? 'del gasto del mes' : null,
    },
    (entro > 0 || !filtrado) && { clave: 'entro', tono: 'ingreso', icono: 'entro', titulo: 'Entró', monto: entro },
    {
      clave: 'cantidad',
      tono: 'neutro',
      icono: 'lista',
      titulo: 'Movimientos',
      texto: String(movimientos.length),
      nota: filtrado ? 'con el filtro' : 'en el mes',
    },
    antes !== null && {
      clave: 'antes',
      tono: diferencia > 0 ? 'alerta' : 'ahorro',
      icono: diferencia > 0 ? 'sube' : 'baja',
      titulo: `Salió en ${nombreMesSolo(mesAnterior)}`,
      monto: antes,
      nota: `${hastaDia ? `Del 1 al ${hastaDia}: ` : ''}${
        diferencia === 0 ? 'ahora va lo mismo' : `ahora van ${dinero(Math.abs(diferencia))} ${diferencia > 0 ? 'más' : 'menos'}`
      }`,
    },
  ].filter(Boolean);
}

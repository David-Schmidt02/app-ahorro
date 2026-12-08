import { useRecordado } from './useRecordado';

/** De dónde sale el ritmo de gasto de lo proyectado: 'semanas' (últimas 4) o 'meses' (últimos 3). Queda en el dispositivo. */
export const useRitmo = () => useRecordado('ahorro.ritmo', 'semanas');

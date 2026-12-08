"""El plan del mes (fijos, cupos y presupuestos) contra lo gastado, con la proyección a fin de mes."""
from collections import defaultdict
from datetime import date, timedelta
from statistics import median

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dinero import a_centavos
from app.core.fechas import siguiente_mes
from app.models import Categoria, Movimiento, TipoMovimiento
from app.schemas.programados import VencimientoOut
from app.schemas.resumen import Ritmo

# El ritmo del día a día sale de las últimas 4 semanas o de los últimos 3 meses, crucen o no de mes: un gasto
# grande a principio de mes no se multiplica por los días que faltan. Con 3 meses un gasto único pesa menos
DIAS_DEL_RITMO = {Ritmo.SEMANAS: 28, Ritmo.MESES: 91}
# Con menos días cargados el ritmo todavía no dice nada: se proyecta con el plan
DIAS_MINIMOS_RITMO = 5


def _a_pesos_enteros(centavos: float) -> int:
    return round(centavos / 100) * 100


class PlanDelMes:
    """Montos en centavos por día del mes. Se arma con los vencimientos del mes ya calculados."""

    def __init__(
        self, db: Session, inicio: date, hoy: date, vencimientos: list[VencimientoOut], ritmo: Ritmo = Ritmo.SEMANAS
    ) -> None:
        self.db = db
        self.ritmo = ritmo
        self.inicio = inicio
        self.fin = siguiente_mes(inicio)
        self.hoy = hoy
        self.dias = [inicio + timedelta(days=n) for n in range((self.fin - inicio).days)]
        self.vencimientos = [v for v in vencimientos if v.tipo == TipoMovimiento.GASTO]
        self.ingresos_por_cobrar = sum(a_centavos(v.monto_ars) for v in vencimientos if v.tipo == TipoMovimiento.INGRESO and not v.pagado)

    def plan_por_dia(self) -> dict[date, int]:
        """Los fijos en el día que se pagaron (o vencen) y los topes (cupo o presupuesto) repartidos por día.
        En una categoría con tope y fijos, el tope ya incluye a los fijos."""
        fechas_de_pago = self._fechas_de_pago()
        fijos: dict[int, list[tuple[date, int]]] = defaultdict(list)
        for v in self.vencimientos:
            fijos[v.categoria.id].append((fechas_de_pago.get(v.movimiento_id, v.fecha), a_centavos(v.monto_ars)))
        plan: dict[date, int] = defaultdict(int)
        for lista in fijos.values():
            for fecha, monto in lista:
                plan[fecha] += monto
        for c in self.db.scalars(select(Categoria).where(Categoria.tipo == TipoMovimiento.GASTO, Categoria.activa)):
            por_dia = self._tope_por_dia(c)
            if not por_dia:
                continue
            extra = max(0, sum(por_dia) - sum(monto for _, monto in fijos.get(c.id, [])))
            for dia, parte in zip(self.dias, por_dia):
                plan[dia] += _a_pesos_enteros(extra * parte / sum(por_dia))
        return plan

    def gastado_por_dia(self) -> dict[date, int]:
        """Lo gastado cada día del mes."""
        filas = self.db.execute(
            select(Movimiento.fecha, func.sum(Movimiento.monto_ars_centavos))
            .where(Movimiento.tipo == TipoMovimiento.GASTO, Movimiento.fecha >= self.inicio, Movimiento.fecha < self.fin)
            .group_by(Movimiento.fecha)
        )
        return dict(filas.all())

    def ingresos_cobrados(self) -> int:
        return self.db.scalar(
            select(func.coalesce(func.sum(Movimiento.monto_ars_centavos), 0)).where(
                Movimiento.tipo == TipoMovimiento.INGRESO, Movimiento.fecha >= self.inicio, Movimiento.fecha < self.fin
            )
        )

    def gasto_por_venir(self, reservado_cupos: int) -> dict[date, int]:
        """Lo que se espera gastar desde mañana, la misma cuenta para Inicio y Plan: los fijos pendientes, lo que
        queda de los cupos y de los presupuestos, y el ritmo de las últimas 4 semanas en las categorías sin tope."""
        manana = max(self.hoy + timedelta(days=1), self.inicio)
        restantes = [dia for dia in self.dias if dia >= manana]
        por_venir: dict[date, int] = defaultdict(int)
        for v in self.vencimientos:
            if not v.pagado:
                por_venir[max(v.fecha, manana)] += a_centavos(v.monto_ars)
        if not restantes:
            return por_venir
        total = reservado_cupos + self._presupuestos_restantes() + (self._ritmo_fuera_del_plan() or 0) * len(restantes)
        # Repartido en pesos enteros con el redondeo acumulado: la suma de los días da el total exacto
        for n, dia in enumerate(restantes):
            por_venir[dia] += _a_pesos_enteros(total * (n + 1) / len(restantes)) - _a_pesos_enteros(total * n / len(restantes))
        return por_venir

    def _categorias_de_gasto(self) -> list[Categoria]:
        return list(self.db.scalars(select(Categoria).where(Categoria.tipo == TipoMovimiento.GASTO, Categoria.activa)))

    def _presupuestos_restantes(self) -> int:
        """Lo que queda de los presupuestos mensuales (las categorías con cupo van por la reserva de cupos).
        El presupuesto incluye los fijos de la categoría: lo pendiente ya se cuenta aparte."""
        categorias = [c for c in self._categorias_de_gasto() if c.presupuesto_centavos and not c.cupo]
        if not categorias:
            return 0
        gastado = dict(
            self.db.execute(
                select(Movimiento.categoria_id, func.sum(Movimiento.monto_ars_centavos))
                .where(
                    Movimiento.categoria_id.in_([c.id for c in categorias]),
                    Movimiento.fecha >= self.inicio, Movimiento.fecha < self.fin,
                )
                .group_by(Movimiento.categoria_id)
            ).all()
        )
        pendiente: dict[int, int] = defaultdict(int)
        for v in self.vencimientos:
            if not v.pagado:
                pendiente[v.categoria.id] += a_centavos(v.monto_ars)
        return sum(max(0, c.presupuesto_centavos - gastado.get(c.id, 0) - pendiente[c.id]) for c in categorias)

    def _ritmo_fuera_del_plan(self) -> float | None:
        """Lo gastado por día en las categorías sin cupo ni presupuesto, fuera de los pagos programados: la mediana
        de las semanas completas de las últimas 4 semanas o 3 meses (o desde que usan la app, si hace menos), así un
        gasto único no cambia el ritmo. Con menos de una semana, el promedio. None con menos de DIAS_MINIMOS_RITMO días."""
        primero = self.db.scalar(select(func.min(Movimiento.fecha)))
        if primero is None:
            return None
        desde = max(self.hoy - timedelta(days=DIAS_DEL_RITMO[self.ritmo] - 1), primero)
        dias = (self.hoy - desde).days + 1
        if dias < DIAS_MINIMOS_RITMO:
            return None
        con_tope = [c.id for c in self._categorias_de_gasto() if c.cupo or c.presupuesto_centavos]
        por_dia = dict(
            self.db.execute(
                select(Movimiento.fecha, func.sum(Movimiento.monto_ars_centavos))
                .where(
                    Movimiento.tipo == TipoMovimiento.GASTO,
                    Movimiento.programado_id.is_(None),
                    Movimiento.categoria_id.not_in(con_tope),
                    Movimiento.fecha >= desde,
                    Movimiento.fecha <= self.hoy,
                )
                .group_by(Movimiento.fecha)
            ).all()
        )
        if dias < 7:
            return sum(por_dia.values()) / dias
        semanas = [
            sum(monto for fecha, monto in por_dia.items() if 0 <= (self.hoy - fecha).days - 7 * n < 7) for n in range(dias // 7)
        ]
        return median(semanas) / 7

    def _tope_por_dia(self, c: Categoria) -> list[float]:
        if c.cupo:
            return [c.cupo.monto_centavos / 7] * len(self.dias)
        if c.presupuesto_centavos:
            return [c.presupuesto_centavos / len(self.dias)] * len(self.dias)
        return []

    def _fechas_de_pago(self) -> dict[int, date]:
        ids = [v.movimiento_id for v in self.vencimientos if v.movimiento_id]
        if not ids:
            return {}
        return dict(self.db.execute(select(Movimiento.id, Movimiento.fecha).where(Movimiento.id.in_(ids))).all())

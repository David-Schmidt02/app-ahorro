"""Cómo viene el mes: lo que entró, lo que salió, lo que falta y el objetivo de ahorro."""
from collections import defaultdict
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.dinero import a_centavos, a_pesos, convertir_a_ars
from app.core.exceptions import ServicioExternoNoDisponible
from app.core.fechas import mes_anterior, parsear_mes, siguiente_mes
from app.models import Categoria, CategoriaPrescindible, Moneda, Movimiento, TipoMovimiento
from app.schemas.categorias import CategoriaBreve
from app.schemas.resumen import (
    CategoriaDelMes,
    CuposDelMesOut,
    DiaDelPlan,
    DiaGasto,
    DiarioOut,
    EvolucionOut,
    MesEvolucion,
    PlanOut,
    ResumenOut,
    Ritmo,
)
from app.services.cupo_service import CupoService, cupo_por_dias
from app.services.plan_service import PlanDelMes
from app.services.preferencias_service import PreferenciasService
from app.services.programado_service import ProgramadoService


class ResumenService:
    def __init__(self, db: Session, programados: ProgramadoService, hoy: date) -> None:
        self.db = db
        self.programados = programados
        self.cupos = CupoService(db, hoy)
        self.hoy = hoy

    def del_mes(self, mes: str, ritmo: Ritmo = Ritmo.SEMANAS) -> ResumenOut:
        inicio = parsear_mes(mes)
        totales = self._totales_por_tipo(inicio)
        ingresos = totales[TipoMovimiento.INGRESO]
        gastos = totales[TipoMovimiento.GASTO]

        vencimientos = self.programados.vencimientos(mes)
        pendientes = [v for v in vencimientos if not v.pagado]
        pendiente_ingresos = sum(v.monto_ars for v in pendientes if v.tipo == TipoMovimiento.INGRESO)
        pendiente_gastos = sum(v.monto_ars for v in pendientes if v.tipo == TipoMovimiento.GASTO)

        pendiente_por_categoria: dict[int, float] = defaultdict(float)
        for v in pendientes:
            if v.tipo == TipoMovimiento.GASTO:
                pendiente_por_categoria[v.categoria.id] += v.monto_ars

        preferencias = PreferenciasService(self.db).obtener()
        ahorro = a_pesos(ingresos - gastos)
        reservado = self.cupos.reservado(inicio)
        # La misma cuenta que el ahorro proyectado de Plan: lo cobrado y por cobrar menos lo gastado y lo por venir
        por_venir = sum(PlanDelMes(self.db, inicio, self.hoy, vencimientos, ritmo).gasto_por_venir(reservado).values())
        es_el_mes_en_curso = inicio == self.hoy.replace(day=1)
        anterior = mes_anterior(inicio)
        prescindibles = self._prescindibles_por_mes(anterior, siguiente_mes(inicio))
        return ResumenOut(
            mes=mes,
            ingresos=a_pesos(ingresos),
            gastos=a_pesos(gastos),
            ahorro=ahorro,
            pendiente_ingresos=round(pendiente_ingresos, 2),
            pendiente_gastos=round(pendiente_gastos, 2),
            reservado_cupos=a_pesos(reservado),
            estimado_resto=a_pesos(por_venir - a_centavos(pendiente_gastos) - reservado),
            proyeccion=a_pesos(ingresos + a_centavos(pendiente_ingresos) - gastos - por_venir),
            objetivo=a_pesos(preferencias.objetivo_centavos),
            objetivo_moneda=preferencias.objetivo_moneda,
            objetivo_ars=self._objetivo_en_pesos(preferencias.objetivo_centavos, preferencias.objetivo_moneda),
            gastos_mes_anterior=a_pesos(self._totales_por_tipo(anterior)[TipoMovimiento.GASTO]),
            gastos_prescindibles=a_pesos(prescindibles.get(inicio.strftime("%Y-%m"), 0)),
            gastos_prescindibles_mes_anterior=a_pesos(prescindibles.get(anterior.strftime("%Y-%m"), 0)),
            categorias=self._categorias(inicio, pendiente_por_categoria),
            vencimientos=vencimientos,
            salteados=self.programados.salteados(mes),
            cupos=self.cupos.de_la_semana() if es_el_mes_en_curso else None,
        )

    def evolucion(self, hasta: str, meses: int) -> EvolucionOut:
        """Ingresos, gastos y ahorro de los `meses` meses que terminan en `hasta` (incluido)."""
        fin = siguiente_mes(parsear_mes(hasta))
        inicios = [mes_anterior(fin)]
        while len(inicios) < meses:
            inicios.append(mes_anterior(inicios[-1]))
        inicios.reverse()
        mes_de = func.strftime("%Y-%m", Movimiento.fecha)
        filas = self.db.execute(
            select(mes_de, Movimiento.tipo, func.sum(Movimiento.monto_ars_centavos))
            .where(Movimiento.fecha >= inicios[0], Movimiento.fecha < fin)
            .group_by(mes_de, Movimiento.tipo)
        )
        totales: dict[tuple[str, TipoMovimiento], int] = {(mes, tipo): total for mes, tipo, total in filas}
        prescindibles = self._prescindibles_por_mes(inicios[0], fin)
        resultado = []
        for inicio in inicios:
            clave = inicio.strftime("%Y-%m")
            ingresos = totales.get((clave, TipoMovimiento.INGRESO), 0)
            gastos = totales.get((clave, TipoMovimiento.GASTO), 0)
            resultado.append(
                MesEvolucion(
                    mes=clave, ingresos=a_pesos(ingresos), gastos=a_pesos(gastos),
                    prescindibles=a_pesos(prescindibles.get(clave, 0)), ahorro=a_pesos(ingresos - gastos),
                )
            )
        preferencias = PreferenciasService(self.db).obtener()
        return EvolucionOut(
            meses=resultado,
            objetivo_ars=self._objetivo_en_pesos(preferencias.objetivo_centavos, preferencias.objetivo_moneda),
        )

    def cupos_del_mes(self, mes: str) -> CuposDelMesOut:
        semanas, cupos, aporte = self.cupos.del_mes(parsear_mes(mes))
        preferencias = PreferenciasService(self.db).obtener()
        return CuposDelMesOut(
            mes=mes, semanas=semanas, cupos=cupos, aporte=a_pesos(aporte),
            objetivo_ars=self._objetivo_en_pesos(preferencias.objetivo_centavos, preferencias.objetivo_moneda),
        )

    def plan(self, mes: str, ritmo: Ritmo = Ritmo.SEMANAS) -> PlanOut:
        """El plan del mes acumulado día a día contra lo gastado (y lo proyectado desde hoy), con el ahorro de cada uno."""
        inicio = parsear_mes(mes)
        datos = PlanDelMes(self.db, inicio, self.hoy, self.programados.vencimientos(mes), ritmo)
        plan = datos.plan_por_dia()
        gastado = datos.gastado_por_dia()
        futuro = self.hoy < inicio
        proyeccion = datos.gasto_por_venir(self.cupos.reservado(inicio)) if not futuro and self.hoy < datos.fin else {}
        dias = []
        plan_acumulado = gastado_acumulado = 0
        for dia in datos.dias:
            plan_acumulado += plan.get(dia, 0)
            estimado = dia > self.hoy
            gastado_acumulado += proyeccion.get(dia, 0) if estimado else gastado.get(dia, 0)
            dias.append(
                DiaDelPlan(
                    fecha=dia, plan=a_pesos(plan_acumulado), gastado=None if futuro else a_pesos(gastado_acumulado),
                    estimado=estimado,
                )
            )
        ingresos = datos.ingresos_cobrados() + datos.ingresos_por_cobrar
        gasto_proyectado = None if futuro else gastado_acumulado
        preferencias = PreferenciasService(self.db).obtener()
        return PlanOut(
            mes=mes,
            dias=dias,
            ingresos=a_pesos(ingresos),
            gasto_plan=a_pesos(plan_acumulado),
            gasto_proyectado=a_pesos(gasto_proyectado),
            ahorro_plan=a_pesos(ingresos - plan_acumulado),
            ahorro_proyectado=None if gasto_proyectado is None else a_pesos(ingresos - gasto_proyectado),
            objetivo_ars=self._objetivo_en_pesos(preferencias.objetivo_centavos, preferencias.objetivo_moneda),
        )

    def diario(self, desde: date, hasta: date) -> DiarioOut:
        """Lo gastado cada día entre `desde` y `hasta` (incluidos), con la parte que salda pagos programados."""
        filas = self.db.execute(
            select(Movimiento.fecha, Movimiento.programado_id.is_not(None), func.sum(Movimiento.monto_ars_centavos))
            .where(Movimiento.tipo == TipoMovimiento.GASTO, Movimiento.fecha >= desde, Movimiento.fecha <= hasta)
            .group_by(Movimiento.fecha, Movimiento.programado_id.is_not(None))
        )
        gastos: dict[date, int] = defaultdict(int)
        fijos: dict[date, int] = defaultdict(int)
        for fecha, es_programado, total in filas:
            gastos[fecha] += total
            if es_programado:
                fijos[fecha] += total
        dias = [desde + timedelta(days=n) for n in range((hasta - desde).days + 1)]
        return DiarioOut(dias=[DiaGasto(fecha=d, gastos=a_pesos(gastos[d]), fijos=a_pesos(fijos[d])) for d in dias])

    def _rango(self, inicio: date) -> tuple:
        return Movimiento.fecha >= inicio, Movimiento.fecha < siguiente_mes(inicio)

    def _totales_por_tipo(self, inicio: date) -> dict[TipoMovimiento, int]:
        filas = self.db.execute(
            select(Movimiento.tipo, func.sum(Movimiento.monto_ars_centavos))
            .where(*self._rango(inicio))
            .group_by(Movimiento.tipo)
        )
        totales = {tipo: 0 for tipo in TipoMovimiento}
        totales.update({tipo: total or 0 for tipo, total in filas})
        return totales

    def _prescindibles_por_mes(self, desde: date, hasta: date) -> dict[str, int]:
        """Lo gastado en categorías prescindibles por mes ('YYYY-MM'), entre `desde` (incluido) y `hasta` (excluido)."""
        mes_de = func.strftime("%Y-%m", Movimiento.fecha)
        filas = self.db.execute(
            select(mes_de, func.sum(Movimiento.monto_ars_centavos))
            .join(CategoriaPrescindible, CategoriaPrescindible.categoria_id == Movimiento.categoria_id)
            .where(Movimiento.tipo == TipoMovimiento.GASTO, Movimiento.fecha >= desde, Movimiento.fecha < hasta)
            .group_by(mes_de)
        )
        return dict(filas.all())

    def _categorias(self, inicio: date, pendiente_por_categoria: dict[int, float]) -> list[CategoriaDelMes]:
        gastado: dict[int, int] = defaultdict(int)
        gastado_programado: dict[int, int] = defaultdict(int)
        filas_gasto = self.db.execute(
            select(Movimiento.categoria_id, Movimiento.programado_id.is_not(None), func.sum(Movimiento.monto_ars_centavos))
            .where(*self._rango(inicio), Movimiento.tipo == TipoMovimiento.GASTO)
            .group_by(Movimiento.categoria_id, Movimiento.programado_id.is_not(None))
        )
        for categoria_id, es_programado, total in filas_gasto:
            gastado[categoria_id] += total
            if es_programado:
                gastado_programado[categoria_id] += total
        categorias = self.db.scalars(select(Categoria).where(Categoria.tipo == TipoMovimiento.GASTO)).all()
        dias_del_mes = (siguiente_mes(inicio) - inicio).days
        filas = [
            CategoriaDelMes(
                categoria=CategoriaBreve.desde(c),
                gastado=a_pesos(gastado.get(c.id, 0)),
                gastado_programado=a_pesos(gastado_programado.get(c.id, 0)),
                pendiente=round(pendiente_por_categoria.get(c.id, 0), 2),
                presupuesto=a_pesos(
                    cupo_por_dias(c.cupo.monto_centavos, dias_del_mes) if c.cupo else c.presupuesto_centavos
                ),
                cupo_semanal=a_pesos(c.cupo.monto_centavos) if c.cupo else None,
                prescindible=c.prescindible,
            )
            for c in categorias
            if c.id in gastado or c.id in pendiente_por_categoria or (c.activa and (c.presupuesto_centavos or c.cupo))
        ]
        return sorted(filas, key=lambda f: (-(f.gastado + f.pendiente), f.categoria.nombre))

    def _objetivo_en_pesos(self, centavos: int | None, moneda: Moneda) -> float | None:
        if centavos is None or moneda == Moneda.ARS:
            return a_pesos(centavos)
        try:
            return a_pesos(convertir_a_ars(centavos, self.programados.movimientos.cotizaciones.venta()))
        except ServicioExternoNoDisponible:
            return None

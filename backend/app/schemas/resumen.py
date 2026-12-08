from datetime import date
from enum import StrEnum
from typing import Literal

from pydantic import BaseModel, Field

from app.models import Moneda
from app.schemas.categorias import CategoriaBreve
from app.schemas.programados import VencimientoOut


class Ritmo(StrEnum):
    """De dónde sale el ritmo de gasto de las categorías sin tope: las últimas 4 semanas o los últimos 3 meses."""

    SEMANAS = "semanas"
    MESES = "meses"


class CategoriaDelMes(BaseModel):
    categoria: CategoriaBreve
    gastado: float
    gastado_programado: float = Field(description="Parte de lo gastado que salda pagos programados")
    pendiente: float
    presupuesto: float | None = Field(description="Tope del mes; en las categorías con cupo, el cupo semanal llevado al mes")
    cupo_semanal: float | None
    prescindible: bool


class SemanaDeCupo(BaseModel):
    """Una categoría con cupo en una semana del mes."""

    cupo: float = Field(description="Lo que corresponde a esta semana (menos si la semana está partida entre dos meses)")
    arrastre: float = Field(description="Lo que sobró (+) o se pasaron (−) la semana anterior; vuelve a cero cada mes")
    disponible: float = Field(description="Cupo de la semana menos lo que se pasaron la anterior; lo que sobró no se suma: va al ahorro")
    gastado: float
    restante: float = Field(description="Negativo si se pasaron")


class CupoDeLaSemana(SemanaDeCupo):
    categoria: CategoriaBreve
    cupo_semanal: float


class CuposOut(BaseModel):
    desde: date
    hasta: date
    cupos: list[CupoDeLaSemana]


class ResumenOut(BaseModel):
    """Todo en pesos; los movimientos en dólares ya vienen convertidos."""

    mes: str
    ingresos: float
    gastos: float
    ahorro: float
    pendiente_ingresos: float
    pendiente_gastos: float
    reservado_cupos: float = Field(description="Lo que falta gastar de los cupos semanales hasta fin de mes")
    estimado_resto: float = Field(
        description="Lo que se estima gastar hasta fin de mes en el resto: lo que queda de los presupuestos y, en las "
        "categorías sin tope, el ritmo de las últimas 4 semanas"
    )
    proyeccion: float = Field(description="Cómo cierran: lo cobrado y por cobrar menos lo gastado, lo pendiente, los cupos y el resto")
    objetivo: float | None
    objetivo_moneda: Moneda
    objetivo_ars: float | None
    gastos_mes_anterior: float
    gastos_prescindibles: float = Field(description="Lo gastado en categorías marcadas como prescindibles")
    gastos_prescindibles_mes_anterior: float
    categorias: list[CategoriaDelMes]
    vencimientos: list[VencimientoOut]
    salteados: list[VencimientoOut] = Field(description="Fijos que ese mes no se pagan")
    cupos: CuposOut | None = Field(description="Solo en el mes en curso y si hay categorías con cupo")


class MesEvolucion(BaseModel):
    mes: str
    ingresos: float
    gastos: float
    prescindibles: float = Field(description="Parte de los gastos en categorías prescindibles")
    ahorro: float


class EvolucionOut(BaseModel):
    meses: list[MesEvolucion]
    objetivo_ars: float | None


class DiaDelPlan(BaseModel):
    fecha: date
    plan: float = Field(description="Lo planeado acumulado hasta este día")
    gastado: float | None = Field(description="Lo gastado acumulado; después de hoy, lo proyectado. None en meses futuros")
    estimado: bool = Field(description="True si `gastado` es proyección")


class PlanOut(BaseModel):
    mes: str
    dias: list[DiaDelPlan]
    ingresos: float = Field(description="Lo cobrado más lo que falta cobrar del mes")
    gasto_plan: float
    gasto_proyectado: float | None = Field(description="Lo gastado más lo que se espera gastar a este ritmo; None en meses futuros")
    ahorro_plan: float
    ahorro_proyectado: float | None
    objetivo_ars: float | None


class DiaGasto(BaseModel):
    fecha: date
    gastos: float
    fijos: float = Field(description="Parte de lo gastado que salda pagos programados (alquiler, servicios, cuotas…)")


class DiarioOut(BaseModel):
    dias: list[DiaGasto]


class SemanaDelMes(BaseModel):
    desde: date
    hasta: date
    estado: Literal["pasada", "actual", "futura"]


class CupoDelMes(BaseModel):
    categoria: CategoriaBreve
    cupo_semanal: float
    semanas: list[SemanaDeCupo] = Field(description="Una por cada semana del mes, en el mismo orden")


class CuposDelMesOut(BaseModel):
    mes: str
    semanas: list[SemanaDelMes]
    cupos: list[CupoDelMes]
    aporte: float = Field(description="Lo que sobró (+) o se pasaron (−) en las semanas ya terminadas: va o sale del ahorro")
    objetivo_ars: float | None

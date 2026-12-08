"""Vistas del mes: resumen, evolución, calendario y próximos días."""
from datetime import date, timedelta
from typing import Annotated

from fastapi import APIRouter, Query

from app.core.fechas import parsear_mes, siguiente_mes
from app.dependencies import CalendariosExternosDep, DbDep, ProgramadosDep, ResumenDep
from app.schemas.comunes import Mes
from app.schemas.eventos import CalendarioOut, ProximosOut
from app.core.exceptions import ReglaDeNegocio
from app.schemas.resumen import CuposDelMesOut, DiarioOut, EvolucionOut, PlanOut, ResumenOut, Ritmo
from app.services.evento_service import EventoService

router = APIRouter(tags=["Mes"])


@router.get("/resumen", response_model=ResumenOut)
def resumen(mes: Mes, servicio: ResumenDep, ritmo: Ritmo = Ritmo.SEMANAS) -> ResumenOut:
    """El mes y cómo cierra; `ritmo` elige de dónde sale el gasto estimado de las categorías sin tope."""
    return servicio.del_mes(mes, ritmo)


@router.get("/evolucion", response_model=EvolucionOut)
def evolucion(hasta: Mes, servicio: ResumenDep, meses: Annotated[int, Query(ge=2, le=24)] = 6) -> EvolucionOut:
    return servicio.evolucion(hasta, meses)


@router.get("/cupos", response_model=CuposDelMesOut)
def cupos(mes: Mes, servicio: ResumenDep) -> CuposDelMesOut:
    """Cada cupo semana por semana y lo que aportaron al ahorro las semanas ya terminadas."""
    return servicio.cupos_del_mes(mes)


@router.get("/plan", response_model=PlanOut)
def plan(mes: Mes, servicio: ResumenDep, ritmo: Ritmo = Ritmo.SEMANAS) -> PlanOut:
    """El plan del mes (fijos, cupos y presupuestos) contra lo gastado y lo proyectado, día a día."""
    return servicio.plan(mes, ritmo)


@router.get("/diario", response_model=DiarioOut)
def diario(desde: date, hasta: date, servicio: ResumenDep) -> DiarioOut:
    """Gasto de cada día, para comparar los gastos chicos del día a día (hasta 62 días)."""
    if not 0 <= (hasta - desde).days < 62:
        raise ReglaDeNegocio("El rango tiene que ir de 1 a 62 días")
    return servicio.diario(desde, hasta)


@router.get("/calendario", response_model=CalendarioOut)
def calendario(mes: Mes, db: DbDep, programados: ProgramadosDep, externos: CalendariosExternosDep) -> CalendarioOut:
    inicio = parsear_mes(mes)
    de_afuera = externos.eventos(inicio, siguiente_mes(inicio) - timedelta(days=1))
    return CalendarioOut(
        mes=mes, vencimientos=programados.vencimientos(mes), eventos=EventoService(db).del_mes(mes),
        externos=de_afuera.eventos, externos_con_error=de_afuera.con_error,
    )


@router.get("/proximos", response_model=ProximosOut)
def proximos(
    desde: date, db: DbDep, programados: ProgramadosDep, externos: CalendariosExternosDep,
    dias: Annotated[int, Query(ge=1, le=31)] = 7,
) -> ProximosOut:
    """Pagos pendientes y eventos de `dias` días a partir de `desde` (incluido), aunque cambie el mes."""
    hasta = desde + timedelta(days=dias - 1)
    meses = sorted({(desde + timedelta(days=n)).strftime("%Y-%m") for n in range(dias)})
    eventos_servicio = EventoService(db)
    vencimientos = [
        v for mes in meses for v in programados.vencimientos(mes) if not v.pagado and desde <= v.fecha <= hasta
    ]
    eventos = [e for mes in meses for e in eventos_servicio.del_mes(mes) if desde <= e.dia <= hasta]
    return ProximosOut(
        desde=desde, hasta=hasta, vencimientos=vencimientos, eventos=eventos, externos=externos.eventos(desde, hasta).eventos
    )

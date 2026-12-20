"""El ahorro acumulado de cada uno y del pozo común."""
from fastapi import APIRouter, status

from app.dependencies import AhorroDep, UsuarioDep
from app.schemas.ahorro import AhorroOut, AporteIn, AporteOut

router = APIRouter(prefix="/ahorro", tags=["Ahorro"])


@router.get("", response_model=AhorroOut)
def ver(servicio: AhorroDep) -> AhorroOut:
    """Los saldos de hoy y, de cada mes, cuánto ahorraron y cuánto falta guardar."""
    return servicio.ver()


@router.post("/aportes", response_model=AporteOut, status_code=status.HTTP_201_CREATED)
def crear(datos: AporteIn, servicio: AhorroDep, usuario: UsuarioDep) -> AporteOut:
    return AporteOut.desde(servicio.crear(datos, usuario))


@router.put("/aportes/{aporte_id}", response_model=AporteOut)
def actualizar(aporte_id: int, datos: AporteIn, servicio: AhorroDep) -> AporteOut:
    return AporteOut.desde(servicio.actualizar(aporte_id, datos))


@router.delete("/aportes/{aporte_id}", status_code=status.HTTP_204_NO_CONTENT)
def eliminar(aporte_id: int, servicio: AhorroDep) -> None:
    servicio.eliminar(aporte_id)

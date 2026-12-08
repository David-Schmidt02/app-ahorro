from pydantic import BaseModel, Field

from app.core.dinero import a_pesos
from app.models import Categoria, TipoMovimiento
from app.schemas.comunes import MontoNoNegativo

_COLOR = r"^#[0-9a-fA-F]{6}$"
_ICONO = r"^[a-z0-9-]{1,30}$"


class CategoriaIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=40)
    icono: str = Field(pattern=_ICONO, examples=["shopping-cart"])
    color: str = Field(pattern=_COLOR)
    tipo: TipoMovimiento
    presupuesto: MontoNoNegativo | None = Field(None, description="Tope mensual")
    cupo_semanal: MontoNoNegativo | None = Field(None, description="Plata por semana; excluye al presupuesto mensual")
    prescindible: bool = Field(False, description="Gasto que se puede evitar (salidas, ropa…); solo en categorías de gastos")


class CategoriaUpdate(BaseModel):
    nombre: str | None = Field(None, min_length=1, max_length=40)
    icono: str | None = Field(None, pattern=_ICONO)
    color: str | None = Field(None, pattern=_COLOR)
    presupuesto: MontoNoNegativo | None = None
    cupo_semanal: MontoNoNegativo | None = None
    prescindible: bool | None = None
    orden: int | None = None
    activa: bool | None = None


class CategoriaBreve(BaseModel):
    id: int
    nombre: str
    icono: str
    color: str

    @classmethod
    def desde(cls, c: Categoria) -> "CategoriaBreve":
        return cls(id=c.id, nombre=c.nombre, icono=c.icono, color=c.color)


class CategoriaOut(CategoriaBreve):
    tipo: TipoMovimiento
    presupuesto: float | None
    cupo_semanal: float | None
    prescindible: bool
    orden: int
    activa: bool

    @classmethod
    def desde(cls, c: Categoria) -> "CategoriaOut":
        return cls(
            id=c.id, nombre=c.nombre, icono=c.icono, color=c.color, tipo=c.tipo,
            presupuesto=a_pesos(c.presupuesto_centavos), cupo_semanal=a_pesos(c.cupo.monto_centavos) if c.cupo else None,
            prescindible=c.prescindible, orden=c.orden, activa=c.activa,
        )

from datetime import date
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, model_validator

from app.core.dinero import a_pesos
from app.models import Frecuencia, Moneda, Programado, TipoMovimiento
from app.schemas.categorias import CategoriaBreve
from app.schemas.comunes import Mes, MontoPositivo


def _normalizar_meses(meses: list[int] | None) -> list[int] | None:
    """Ordenados y sin repetir; todos o ninguno es lo mismo que no elegir."""
    if not meses:
        return None
    unicos = sorted(set(meses))
    return None if len(unicos) == 12 else unicos


Meses = Annotated[list[Annotated[int, Field(ge=1, le=12)]] | None, AfterValidator(_normalizar_meses)]


class ProgramadoIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=60)
    tipo: TipoMovimiento
    categoria_id: int
    monto: MontoPositivo
    moneda: Moneda = Moneda.ARS
    frecuencia: Frecuencia
    dia: int | None = Field(None, ge=1, le=31, description="Día del mes, solo para mensuales")
    fecha: date | None = Field(None, description="Fecha del pago, solo para únicos")
    desde: Mes | None = Field(None, description="Primer mes en que aplica; por defecto el actual")
    cuotas: int | None = Field(None, ge=2, le=72, description="Compra en cuotas: termina sola después de la última")
    meses: Meses = Field(None, description="Meses del año (1 a 12) en que se paga; vacío o null, todos")

    @model_validator(mode="after")
    def _segun_frecuencia(self) -> "ProgramadoIn":
        if self.frecuencia is Frecuencia.MENSUAL and self.dia is None:
            raise ValueError("Un pago mensual necesita el día de vencimiento")
        if self.frecuencia is Frecuencia.UNICA and self.fecha is None:
            raise ValueError("Un pago único necesita la fecha")
        if self.cuotas and (self.frecuencia is not Frecuencia.MENSUAL or self.tipo is not TipoMovimiento.GASTO):
            raise ValueError("Solo un pago mensual puede ser en cuotas")
        if self.meses and (self.frecuencia is not Frecuencia.MENSUAL or self.cuotas):
            raise ValueError("Solo un mensual que no es en cuotas puede pagarse algunos meses del año")
        return self


class ProgramadoUpdate(BaseModel):
    nombre: str | None = Field(None, min_length=1, max_length=60)
    categoria_id: int | None = None
    monto: MontoPositivo | None = None
    moneda: Moneda | None = None
    dia: int | None = Field(None, ge=1, le=31)
    fecha: date | None = None
    hasta: Mes | None = Field(None, description="Último mes en que aplica; null lo deja vigente")
    meses: Meses = Field(None, description="Meses del año en que se paga; vacío o null, todos")
    cuotas: int | None = Field(None, ge=2, le=72, description="Otra cantidad de cuotas, solo en una compra en cuotas")
    desde: Mes | None = Field(None, description="Otro mes de la primera cuota, solo en una compra en cuotas")


class ProgramadoOut(BaseModel):
    id: int
    nombre: str
    tipo: TipoMovimiento
    categoria: CategoriaBreve
    monto: float
    moneda: Moneda
    frecuencia: Frecuencia
    dia: int | None
    fecha: date | None
    desde: str
    hasta: str | None
    cuotas: int | None
    meses: list[int] | None

    @classmethod
    def desde_modelo(cls, p: Programado) -> "ProgramadoOut":
        return cls(
            id=p.id, nombre=p.nombre, tipo=p.tipo, categoria=CategoriaBreve.desde(p.categoria),
            monto=a_pesos(p.monto_centavos), moneda=p.moneda, frecuencia=p.frecuencia,
            dia=p.dia, fecha=p.fecha, desde=p.desde.strftime("%Y-%m"),
            hasta=p.hasta.strftime("%Y-%m") if p.hasta else None, cuotas=p.cuotas, meses=p.meses,
        )


class AjusteIn(BaseModel):
    """Un fijo distinto solo en un mes. Sin fecha, monto ni omitido, el mes vuelve a ser como el fijo."""

    fecha: date | None = Field(None, description="Otra fecha, dentro del mismo mes")
    monto: MontoPositivo | None = Field(None, description="Otro monto, en la moneda del fijo")
    omitido: bool = Field(False, description="Ese mes no se paga")


class PagarIn(BaseModel):
    mes: Mes
    monto: MontoPositivo | None = Field(None, description="Monto real; por defecto el estimado")
    fecha: date | None = Field(None, description="Por defecto la fecha de vencimiento")
    cotizacion: float | None = Field(None, gt=0)


class VencimientoOut(BaseModel):
    """Un programado en un mes concreto, pagado o no."""

    programado_id: int
    nombre: str
    tipo: TipoMovimiento
    categoria: CategoriaBreve
    fecha: date
    monto: float
    moneda: Moneda
    monto_ars: float
    pagado: bool
    movimiento_id: int | None
    cuota: int | None = Field(None, description="Número de cuota de ese mes, si es en cuotas")
    cuotas: int | None
    ajustado: bool = Field(False, description="Ese mes tiene otra fecha u otro monto que el fijo")
    monto_habitual: float | None = Field(None, description="El monto del fijo, si ese mes es otro")
    fecha_habitual: date | None = Field(None, description="La fecha de siempre, si ese mes es otra")

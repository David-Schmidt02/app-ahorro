from datetime import date
from typing import Self

from pydantic import BaseModel, Field, model_validator

from app.core.dinero import a_pesos
from app.models import AporteAhorro, Moneda
from app.schemas.comunes import Mes, MontoConSigno


class AporteIn(BaseModel):
    usuario_id: int | None = Field(description="De quién es; null es el pozo común")
    monto: MontoConSigno = Field(description="Positivo guarda, negativo retira")
    moneda: Moneda = Moneda.ARS
    fecha: date
    periodo: Mes | None = Field(None, description="Mes de cuyo ahorro sale; sin mes, ya lo tenían o es un retiro")
    nota: str | None = Field(None, max_length=120)

    @model_validator(mode="after")
    def _coherente(self) -> Self:
        if self.monto == 0:
            raise ValueError("El monto no puede ser cero")
        if self.monto < 0 and self.periodo:
            raise ValueError("Un retiro no sale del ahorro de un mes")
        return self


class AporteOut(BaseModel):
    id: int
    usuario_id: int | None
    monto: float
    moneda: Moneda
    fecha: date
    periodo: str | None
    nota: str | None

    @classmethod
    def desde(cls, a: AporteAhorro) -> Self:
        return cls(
            id=a.id, usuario_id=a.usuario_id, monto=a_pesos(a.monto_centavos), moneda=a.moneda, fecha=a.fecha,
            periodo=a.periodo.strftime("%Y-%m") if a.periodo else None, nota=a.nota,
        )


class Saldo(BaseModel):
    ars: float
    usd: float
    total_ars: float | None = Field(description="Todo en pesos al blue de hoy; null si hay dólares y no hay cotización")


class CuentaAhorro(Saldo):
    usuario_id: int | None = Field(description="null es el pozo común")
    nombre: str


class AhorroDelMes(BaseModel):
    mes: str
    ahorrado: float = Field(description="Ingresos menos gastos del mes")
    guardado: float = Field(description="Lo que guardaron de ese mes, en pesos")
    sin_guardar: float = Field(description="Negativo si guardaron más de lo que ahorraron")


class SaldoDelMes(BaseModel):
    mes: str
    total_ars: float | None = Field(description="Saldo al fin del mes, con los dólares al blue de hoy")


class AhorroOut(BaseModel):
    cuentas: list[CuentaAhorro]
    total: Saldo
    cotizacion: float | None
    meses: list[AhorroDelMes] = Field(description="Los últimos 12 con movimientos o aportes, el más nuevo primero")
    evolucion: list[SaldoDelMes]
    aportes: list[AporteOut]

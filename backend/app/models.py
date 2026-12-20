"""Modelos ORM. Los montos se guardan en centavos para evitar errores de redondeo."""
from datetime import date, datetime
from enum import StrEnum

from sqlalchemy import Enum, ForeignKey, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class TipoMovimiento(StrEnum):
    GASTO = "gasto"
    INGRESO = "ingreso"


class Moneda(StrEnum):
    ARS = "ARS"
    USD = "USD"


class Frecuencia(StrEnum):
    MENSUAL = "mensual"
    UNICA = "unica"


class TipoEvento(StrEnum):
    CUMPLEANOS = "cumpleanos"
    ANIVERSARIO = "aniversario"
    SALIDA = "salida"
    RECORDATORIO = "recordatorio"
    OTRO = "otro"


def _enum(tipo: type[StrEnum]) -> Enum:
    """Guarda el valor del enum (ej. 'gasto') como texto, sin tipo nativo."""
    return Enum(tipo, native_enum=False, values_callable=lambda e: [m.value for m in e], length=20)


class Usuario(Base):
    __tablename__ = "usuarios"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(60))
    email: Mapped[str] = mapped_column(String(120), unique=True)
    password_hash: Mapped[str] = mapped_column(String(100))
    creado_en: Mapped[datetime] = mapped_column(server_default=func.now())


class Categoria(Base):
    __tablename__ = "categorias"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(40))
    icono: Mapped[str] = mapped_column(String(30), comment="Nombre del ícono (lo dibuja el frontend)")
    color: Mapped[str] = mapped_column(String(7))
    tipo: Mapped[TipoMovimiento] = mapped_column(_enum(TipoMovimiento))
    presupuesto_centavos: Mapped[int | None]
    orden: Mapped[int] = mapped_column(default=0)
    activa: Mapped[bool] = mapped_column(default=True)

    cupo: Mapped["CupoSemanal | None"] = relationship(lazy="joined", cascade="all, delete-orphan")
    marca_prescindible: Mapped["CategoriaPrescindible | None"] = relationship(lazy="joined", cascade="all, delete-orphan")

    @property
    def prescindible(self) -> bool:
        return self.marca_prescindible is not None


class CupoSemanal(Base):
    """Plata por semana para una categoría de gasto (ej. el súper). Va en su propia tabla porque
    `create_all` crea tablas nuevas pero no agrega columnas: así una base ya desplegada no necesita ALTER."""

    __tablename__ = "cupos_semanales"

    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id", ondelete="CASCADE"), primary_key=True)
    monto_centavos: Mapped[int]


class CategoriaPrescindible(Base):
    """Marca una categoría de gasto como prescindible (salidas, ropa, hobbies…). En su propia tabla por lo
    mismo que el cupo semanal: una base ya desplegada no necesita ALTER."""

    __tablename__ = "categorias_prescindibles"

    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id", ondelete="CASCADE"), primary_key=True)


class Programado(Base):
    """Pago o cobro que se espera: todos los meses un día dado, o una única vez en una fecha."""

    __tablename__ = "programados"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(60))
    tipo: Mapped[TipoMovimiento] = mapped_column(_enum(TipoMovimiento))
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id", ondelete="RESTRICT"))
    monto_centavos: Mapped[int]
    moneda: Mapped[Moneda] = mapped_column(_enum(Moneda), default=Moneda.ARS)
    frecuencia: Mapped[Frecuencia] = mapped_column(_enum(Frecuencia))
    dia: Mapped[int | None]
    fecha: Mapped[date | None]
    desde: Mapped[date]
    hasta: Mapped[date | None]
    cuotas: Mapped[int | None] = mapped_column(comment="Cantidad de cuotas si es una compra en cuotas")
    creado_en: Mapped[datetime] = mapped_column(server_default=func.now())

    categoria: Mapped[Categoria] = relationship(lazy="joined")
    fila_meses: Mapped["MesesProgramado | None"] = relationship(lazy="joined", cascade="all, delete-orphan")
    ajustes: Mapped[list["AjusteProgramado"]] = relationship(cascade="all, delete-orphan")

    @property
    def meses(self) -> list[int] | None:
        """Los meses del año (1 a 12) en que se paga; None es todos."""
        return [int(m) for m in self.fila_meses.meses.split(",")] if self.fila_meses else None


class MesesProgramado(Base):
    """Los meses del año en que se paga un fijo mensual (una cuota escolar de marzo a noviembre). En su propia
    tabla, como el cupo semanal: una base ya desplegada no necesita ALTER."""

    __tablename__ = "meses_programados"

    programado_id: Mapped[int] = mapped_column(ForeignKey("programados.id", ondelete="CASCADE"), primary_key=True)
    meses: Mapped[str] = mapped_column(String(40), comment="Números de mes separados por coma, por ejemplo 3,4,5")


class AjusteProgramado(Base):
    """Un fijo distinto en un solo mes: otra fecha, otro monto, o que ese mes no se paga."""

    __tablename__ = "ajustes_programados"
    __table_args__ = (UniqueConstraint("programado_id", "periodo"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    programado_id: Mapped[int] = mapped_column(ForeignKey("programados.id", ondelete="CASCADE"))
    periodo: Mapped[date] = mapped_column(comment="Primer día del mes ajustado")
    fecha: Mapped[date | None]
    monto_centavos: Mapped[int | None]
    omitido: Mapped[bool] = mapped_column(default=False)


class Movimiento(Base):
    __tablename__ = "movimientos"

    id: Mapped[int] = mapped_column(primary_key=True)
    tipo: Mapped[TipoMovimiento] = mapped_column(_enum(TipoMovimiento))
    monto_centavos: Mapped[int]
    moneda: Mapped[Moneda] = mapped_column(_enum(Moneda), default=Moneda.ARS)
    cotizacion: Mapped[float | None]
    monto_ars_centavos: Mapped[int]
    categoria_id: Mapped[int] = mapped_column(ForeignKey("categorias.id", ondelete="RESTRICT"))
    descripcion: Mapped[str | None] = mapped_column(String(120))
    fecha: Mapped[date] = mapped_column(index=True)
    programado_id: Mapped[int | None] = mapped_column(
        ForeignKey("programados.id", ondelete="SET NULL"), index=True
    )
    periodo: Mapped[date | None] = mapped_column(comment="Mes del programado que salda (día 1)")
    creado_por_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    creado_en: Mapped[datetime] = mapped_column(server_default=func.now())

    categoria: Mapped[Categoria] = relationship(lazy="joined")
    creado_por: Mapped[Usuario | None] = relationship(lazy="joined")


class AporteAhorro(Base):
    """Plata que se guarda (monto positivo) o se retira (negativo) del ahorro de una persona o del pozo común.
    No es un movimiento: guardar no es gastar, así que no toca el mes ni los topes."""

    __tablename__ = "aportes_ahorro"

    id: Mapped[int] = mapped_column(primary_key=True)
    usuario_id: Mapped[int | None] = mapped_column(
        ForeignKey("usuarios.id", ondelete="RESTRICT"), comment="De quién es; nulo es el pozo común"
    )
    monto_centavos: Mapped[int]
    moneda: Mapped[Moneda] = mapped_column(_enum(Moneda), default=Moneda.ARS)
    monto_ars_centavos: Mapped[int] = mapped_column(comment="Al blue del día en que se cargó")
    fecha: Mapped[date]
    periodo: Mapped[date | None] = mapped_column(
        comment="Mes de cuyo ahorro sale (día 1); nulo si ya lo tenían o es un retiro"
    )
    nota: Mapped[str | None] = mapped_column(String(120))
    creado_por_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))
    creado_en: Mapped[datetime] = mapped_column(server_default=func.now())

    usuario: Mapped[Usuario | None] = relationship(foreign_keys=[usuario_id], lazy="joined")


class Evento(Base):
    __tablename__ = "eventos"

    id: Mapped[int] = mapped_column(primary_key=True)
    titulo: Mapped[str] = mapped_column(String(80))
    tipo: Mapped[TipoEvento] = mapped_column(_enum(TipoEvento))
    fecha: Mapped[date]
    hora: Mapped[str | None] = mapped_column(String(5))
    anual: Mapped[bool] = mapped_column(default=False)
    creado_por_id: Mapped[int | None] = mapped_column(ForeignKey("usuarios.id", ondelete="SET NULL"))


class CalendarioExterno(Base):
    """Calendario de afuera (ej. la dirección secreta iCal de Google Calendar) cuyos eventos se muestran en el de la app."""

    __tablename__ = "calendarios_externos"

    id: Mapped[int] = mapped_column(primary_key=True)
    nombre: Mapped[str] = mapped_column(String(40))
    url: Mapped[str] = mapped_column(String(500))
    creado_en: Mapped[datetime] = mapped_column(server_default=func.now())


class Preferencias(Base):
    """Fila única con la configuración compartida de la casa."""

    __tablename__ = "preferencias"

    id: Mapped[int] = mapped_column(primary_key=True)
    objetivo_centavos: Mapped[int | None]
    objetivo_moneda: Mapped[Moneda] = mapped_column(_enum(Moneda), default=Moneda.ARS)


class Cotizacion(Base):
    __tablename__ = "cotizaciones"

    id: Mapped[int] = mapped_column(primary_key=True)
    compra: Mapped[float]
    venta: Mapped[float]
    fuente: Mapped[str] = mapped_column(String(40))
    obtenida_en: Mapped[datetime] = mapped_column(index=True)

from decimal import Decimal

from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session

from app.core.dinero import a_centavos
from app.core.exceptions import Conflicto, NoEncontrado, ReglaDeNegocio
from app.models import Categoria, CategoriaPrescindible, CupoSemanal, Movimiento, Programado, TipoMovimiento
from app.schemas.categorias import CategoriaIn, CategoriaUpdate

_PRESUPUESTO_O_CUPO = "Elegí presupuesto mensual o cupo semanal, no los dos"

CATEGORIAS_INICIALES: list[tuple[str, str, str, TipoMovimiento]] = [
    ("Súper", "shopping-cart", "#1BAF7A", TipoMovimiento.GASTO),
    ("Casa", "house", "#2A78D6", TipoMovimiento.GASTO),
    ("Servicios", "lightbulb", "#EDA100", TipoMovimiento.GASTO),
    ("Transporte", "bus", "#6250D6", TipoMovimiento.GASTO),
    ("Salud", "stethoscope", "#E34948", TipoMovimiento.GASTO),
    ("Salidas", "utensils", "#EB6834", TipoMovimiento.GASTO),
    ("Ropa", "shirt", "#E87BA4", TipoMovimiento.GASTO),
    ("Suscripciones", "tv", "#008300", TipoMovimiento.GASTO),
    ("Regalos", "gift", "#B0478A", TipoMovimiento.GASTO),
    ("Otros", "package", "#7A7F8A", TipoMovimiento.GASTO),
    ("Sueldo", "briefcase", "#008300", TipoMovimiento.INGRESO),
    ("Extra", "sparkles", "#2A78D6", TipoMovimiento.INGRESO),
]


def sembrar_categorias(db: Session) -> None:
    """Crea las categorías iniciales si la base está vacía."""
    if db.scalar(select(func.count(Categoria.id))):
        return
    db.add_all(
        Categoria(nombre=nombre, icono=icono, color=color, tipo=tipo, orden=orden)
        for orden, (nombre, icono, color, tipo) in enumerate(CATEGORIAS_INICIALES)
    )
    db.commit()


class CategoriaService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def listar(self, incluir_archivadas: bool = False) -> list[Categoria]:
        consulta = select(Categoria).order_by(Categoria.tipo, Categoria.orden, Categoria.id)
        if not incluir_archivadas:
            consulta = consulta.where(Categoria.activa)
        return list(self.db.scalars(consulta))

    def obtener(self, categoria_id: int) -> Categoria:
        categoria = self.db.get(Categoria, categoria_id)
        if categoria is None:
            raise NoEncontrado("La categoría no existe")
        return categoria

    def para_movimiento(self, categoria_id: int, tipo: TipoMovimiento) -> Categoria:
        """La categoría, validando que sea del mismo tipo (gasto/ingreso) y que no esté archivada."""
        categoria = self.obtener(categoria_id)
        if categoria.tipo != tipo:
            raise ReglaDeNegocio(f"«{categoria.nombre}» es una categoría de {categoria.tipo.value}s")
        if not categoria.activa:
            raise ReglaDeNegocio(f"«{categoria.nombre}» está archivada")
        return categoria

    def crear(self, datos: CategoriaIn) -> Categoria:
        ultimo_orden = self.db.scalar(select(func.max(Categoria.orden))) or 0
        categoria = Categoria(
            nombre=datos.nombre.strip(), icono=datos.icono, color=datos.color, tipo=datos.tipo,
            presupuesto_centavos=a_centavos(datos.presupuesto) if datos.presupuesto is not None else None,
            orden=ultimo_orden + 1,
        )
        self._fijar_cupo(categoria, datos.cupo_semanal)
        self._marcar_prescindible(categoria, datos.prescindible)
        self.db.add(categoria)
        self.db.commit()
        return categoria

    def actualizar(self, categoria_id: int, datos: CategoriaUpdate) -> Categoria:
        categoria = self.obtener(categoria_id)
        cambios = datos.model_dump(exclude_unset=True)
        if "presupuesto" in cambios:
            presupuesto = cambios.pop("presupuesto")
            categoria.presupuesto_centavos = a_centavos(presupuesto) if presupuesto is not None else None
        if "cupo_semanal" in cambios:
            self._fijar_cupo(categoria, cambios.pop("cupo_semanal"))
        if "prescindible" in cambios:
            self._marcar_prescindible(categoria, bool(cambios.pop("prescindible")))
        if categoria.presupuesto_centavos is not None and categoria.cupo is not None:
            raise ReglaDeNegocio(_PRESUPUESTO_O_CUPO)
        for campo, valor in cambios.items():
            if valor is not None:
                setattr(categoria, campo, valor)
        self.db.commit()
        return categoria

    @staticmethod
    def _fijar_cupo(categoria: Categoria, monto: Decimal | None) -> None:
        """Pone, cambia o saca el cupo semanal. Una categoría tiene presupuesto mensual o cupo semanal, no los dos."""
        if monto is None:
            categoria.cupo = None
            return
        if categoria.tipo != TipoMovimiento.GASTO:
            raise ReglaDeNegocio("El cupo semanal es solo para categorías de gastos")
        if categoria.presupuesto_centavos is not None:
            raise ReglaDeNegocio(_PRESUPUESTO_O_CUPO)
        if categoria.cupo is None:
            categoria.cupo = CupoSemanal(monto_centavos=a_centavos(monto))
        else:
            categoria.cupo.monto_centavos = a_centavos(monto)

    @staticmethod
    def _marcar_prescindible(categoria: Categoria, prescindible: bool) -> None:
        if prescindible and categoria.tipo != TipoMovimiento.GASTO:
            raise ReglaDeNegocio("Solo una categoría de gastos puede ser prescindible")
        if prescindible and categoria.marca_prescindible is None:
            categoria.marca_prescindible = CategoriaPrescindible()
        elif not prescindible:
            categoria.marca_prescindible = None

    def eliminar(self, categoria_id: int) -> None:
        categoria = self.obtener(categoria_id)
        en_uso = self.db.scalar(
            select(
                exists().where(Movimiento.categoria_id == categoria_id)
                | exists().where(Programado.categoria_id == categoria_id)
            )
        )
        if en_uso:
            raise Conflicto("La categoría tiene movimientos o pagos programados: archivala en lugar de borrarla")
        self.db.delete(categoria)
        self.db.commit()

"""Pagos y cobros programados, y su estado (pagado o pendiente) en cada mes."""
from datetime import date

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.dinero import a_centavos, a_pesos, convertir_a_ars
from app.core.exceptions import Conflicto, NoEncontrado, ReglaDeNegocio
from app.core.fechas import dia_en_mes, meses_entre, parsear_mes, siguiente_mes, sumar_meses
from app.models import AjusteProgramado, Frecuencia, MesesProgramado, Moneda, Movimiento, Programado, Usuario
from app.schemas.categorias import CategoriaBreve
from app.schemas.movimientos import MovimientoIn
from app.schemas.programados import AjusteIn, PagarIn, ProgramadoIn, ProgramadoUpdate, VencimientoOut
from app.services.movimiento_service import MovimientoService


def _orden(v: VencimientoOut) -> tuple[date, str]:
    return v.fecha, v.nombre


class ProgramadoService:
    def __init__(self, db: Session, movimientos: MovimientoService) -> None:
        self.db = db
        self.movimientos = movimientos

    def listar(self) -> list[Programado]:
        return list(self.db.scalars(select(Programado).order_by(Programado.tipo, Programado.dia, Programado.fecha)))

    def obtener(self, programado_id: int) -> Programado:
        programado = self.db.get(Programado, programado_id)
        if programado is None:
            raise NoEncontrado("El pago programado no existe")
        return programado

    def crear(self, datos: ProgramadoIn) -> Programado:
        self.movimientos.categorias.para_movimiento(datos.categoria_id, datos.tipo)
        es_mensual = datos.frecuencia == Frecuencia.MENSUAL
        if es_mensual:
            desde = parsear_mes(datos.desde) if datos.desde else date.today().replace(day=1)
        else:
            desde = datos.fecha.replace(day=1)
        programado = Programado(
            nombre=datos.nombre.strip(), tipo=datos.tipo, categoria_id=datos.categoria_id,
            monto_centavos=a_centavos(datos.monto), moneda=datos.moneda, frecuencia=datos.frecuencia,
            dia=datos.dia if es_mensual else None, fecha=None if es_mensual else datos.fecha, desde=desde,
            cuotas=datos.cuotas, hasta=sumar_meses(desde, datos.cuotas - 1) if datos.cuotas else None,
        )
        self._fijar_meses(programado, datos.meses)
        self.db.add(programado)
        self.db.commit()
        return self.obtener(programado.id)

    def actualizar(self, programado_id: int, datos: ProgramadoUpdate) -> Programado:
        programado = self.obtener(programado_id)
        cambios = datos.model_dump(exclude_unset=True)
        if cambios.get("categoria_id") is not None:
            self.movimientos.categorias.para_movimiento(cambios["categoria_id"], programado.tipo)
            programado.categoria_id = cambios["categoria_id"]
        if cambios.get("nombre"):
            programado.nombre = cambios["nombre"].strip()
        if cambios.get("monto") is not None:
            programado.monto_centavos = a_centavos(cambios["monto"])
        if cambios.get("moneda") is not None:
            programado.moneda = cambios["moneda"]
        if cambios.get("cuotas") is not None or cambios.get("desde") is not None:
            self._cambiar_cuotas(programado, cambios.get("cuotas"), cambios.get("desde"))
        if programado.frecuencia == Frecuencia.MENSUAL:
            if cambios.get("dia") is not None:
                programado.dia = cambios["dia"]
            if "hasta" in cambios and not programado.cuotas:
                programado.hasta = parsear_mes(cambios["hasta"]) if cambios["hasta"] else None
            if "meses" in cambios:
                if cambios["meses"] and programado.cuotas:
                    raise ReglaDeNegocio("Una compra en cuotas se paga todos los meses hasta la última")
                self._fijar_meses(programado, cambios["meses"])
        elif cambios.get("fecha") is not None:
            programado.fecha = cambios["fecha"]
            programado.desde = cambios["fecha"].replace(day=1)
        self.db.commit()
        return self.obtener(programado_id)

    def _cambiar_cuotas(self, programado: Programado, cuotas: int | None, desde: str | None) -> None:
        """Otra cantidad de cuotas o mes de la primera: la última se recalcula. Una cuota pagada no puede quedar
        afuera; los ajustes de meses que quedan afuera se descartan."""
        if not programado.cuotas:
            raise ReglaDeNegocio("Solo una compra en cuotas cambia la cantidad de cuotas o el mes de la primera")
        nuevo_desde = parsear_mes(desde) if desde else programado.desde
        nuevo_hasta = sumar_meses(nuevo_desde, (cuotas or programado.cuotas) - 1)
        afuera = (Movimiento.periodo < nuevo_desde) | (Movimiento.periodo > nuevo_hasta)
        pagadas = self.db.scalars(
            select(Movimiento.periodo).where(Movimiento.programado_id == programado.id, afuera).order_by(Movimiento.periodo)
        ).all()
        if pagadas:
            meses = ", ".join(p.strftime("%Y-%m") for p in pagadas)
            raise ReglaDeNegocio(f"Ya hay cuotas pagadas en {meses}: quedarían afuera. Borrá esos pagos o elegí otras fechas")
        for ajuste in programado.ajustes:
            if not nuevo_desde <= ajuste.periodo <= nuevo_hasta:
                self.db.delete(ajuste)
        programado.cuotas = cuotas or programado.cuotas
        programado.desde, programado.hasta = nuevo_desde, nuevo_hasta

    def eliminar(self, programado_id: int) -> None:
        """Los movimientos ya pagados quedan, solo pierden el vínculo."""
        self.db.delete(self.obtener(programado_id))
        self.db.commit()

    def vencimientos(self, mes: str) -> list[VencimientoOut]:
        """Lo que se paga o cobra en el mes, con los ajustes de ese mes; sin los que ese mes no se pagan."""
        return self._del_mes(mes)[0]

    def salteados(self, mes: str) -> list[VencimientoOut]:
        """Los fijos que ese mes no se pagan, para poder volver atrás."""
        return self._del_mes(mes)[1]

    def ajustar(self, programado_id: int, mes: str, datos: AjusteIn) -> None:
        """Cambia un fijo solo en un mes (fecha, monto o que no se paga); sin nada, el mes vuelve a ser el de siempre."""
        programado = self.obtener(programado_id)
        inicio = parsear_mes(mes)
        vigentes, salteados = self._del_mes(mes)
        del_mes = next((v for v in [*vigentes, *salteados] if v.programado_id == programado_id), None)
        if del_mes is None:
            raise ReglaDeNegocio(f"«{programado.nombre}» no corresponde a {mes}")
        if del_mes.pagado:
            raise Conflicto(f"«{programado.nombre}» ya está registrado en {mes}: cambiá el movimiento")
        if datos.fecha and not inicio <= datos.fecha < siguiente_mes(inicio):
            raise ReglaDeNegocio("La fecha tiene que ser del mismo mes")
        ajuste = self.db.scalar(
            select(AjusteProgramado).where(AjusteProgramado.programado_id == programado_id, AjusteProgramado.periodo == inicio)
        )
        if not (datos.fecha or datos.monto or datos.omitido):
            if ajuste:
                self.db.delete(ajuste)
            self.db.commit()
            return
        if ajuste is None:
            ajuste = AjusteProgramado(programado_id=programado_id, periodo=inicio)
            self.db.add(ajuste)
        ajuste.fecha = datos.fecha
        ajuste.monto_centavos = a_centavos(datos.monto) if datos.monto else None
        ajuste.omitido = datos.omitido
        self.db.commit()

    def _del_mes(self, mes: str) -> tuple[list[VencimientoOut], list[VencimientoOut]]:
        """Los vencimientos del mes y, aparte, los que ese mes no se pagan."""
        inicio = parsear_mes(mes)
        fin = siguiente_mes(inicio)
        programados = [
            p
            for p in self.db.scalars(
                select(Programado).where(
                    or_(
                        (Programado.frecuencia == Frecuencia.MENSUAL)
                        & (Programado.desde <= inicio)
                        & (Programado.hasta.is_(None) | (Programado.hasta >= inicio)),
                        (Programado.frecuencia == Frecuencia.UNICA)
                        & (Programado.fecha >= inicio)
                        & (Programado.fecha < fin),
                    )
                )
            ).unique()
            if p.meses is None or inicio.month in p.meses
        ]
        if not programados:
            return [], []
        ids = [p.id for p in programados]
        pagos = {
            m.programado_id: m
            for m in self.db.scalars(select(Movimiento).where(Movimiento.programado_id.in_(ids), Movimiento.periodo == inicio))
        }
        ajustes = {
            a.programado_id: a
            for a in self.db.scalars(
                select(AjusteProgramado).where(AjusteProgramado.programado_id.in_(ids), AjusteProgramado.periodo == inicio)
            )
        }
        cotizacion: float | None = None
        vigentes, salteados = [], []
        for p in programados:
            pago = pagos.get(p.id)
            # Un ajuste cuenta mientras no se registre: después vale lo que se pagó
            ajuste = None if pago else ajustes.get(p.id)
            habitual = self._fecha_en(p, inicio)
            fecha = ajuste.fecha if ajuste and ajuste.fecha else habitual
            if pago:
                monto, moneda, monto_ars = pago.monto_centavos, pago.moneda, pago.monto_ars_centavos
            else:
                monto = ajuste.monto_centavos if ajuste and ajuste.monto_centavos else p.monto_centavos
                moneda, monto_ars = p.moneda, monto
                if moneda == Moneda.USD:
                    cotizacion = cotizacion or self.movimientos.cotizaciones.venta()
                    monto_ars = convertir_a_ars(monto, cotizacion)
            otro_monto = monto != p.monto_centavos and not pago
            vencimiento = VencimientoOut(
                programado_id=p.id, nombre=p.nombre, tipo=p.tipo, categoria=CategoriaBreve.desde(p.categoria),
                fecha=fecha, monto=a_pesos(monto), moneda=moneda,
                monto_ars=a_pesos(monto_ars), pagado=pago is not None, movimiento_id=pago.id if pago else None,
                cuota=meses_entre(p.desde, inicio) + 1 if p.cuotas else None, cuotas=p.cuotas,
                ajustado=fecha != habitual or otro_monto,
                monto_habitual=a_pesos(p.monto_centavos) if otro_monto else None,
                fecha_habitual=habitual if fecha != habitual else None,
            )
            (salteados if ajuste and ajuste.omitido else vigentes).append(vencimiento)
        return sorted(vigentes, key=_orden), sorted(salteados, key=_orden)

    def pagar(self, programado_id: int, datos: PagarIn, usuario: Usuario) -> Movimiento:
        """Registra el pago (o cobro) de un programado en un mes, con el monto real."""
        programado = self.obtener(programado_id)
        inicio = parsear_mes(datos.mes)
        del_mes = next((v for v in self.vencimientos(datos.mes) if v.programado_id == programado_id), None)
        if del_mes is None:
            raise ReglaDeNegocio(f"«{programado.nombre}» no corresponde a {datos.mes} o ese mes no se paga")
        ya_pagado = self.db.scalar(
            select(Movimiento.id).where(Movimiento.programado_id == programado_id, Movimiento.periodo == inicio)
        )
        if ya_pagado:
            raise Conflicto(f"«{programado.nombre}» ya está registrado en {datos.mes}")
        movimiento = MovimientoIn(
            tipo=programado.tipo,
            monto=datos.monto or del_mes.monto,
            moneda=programado.moneda,
            cotizacion=datos.cotizacion,
            categoria_id=programado.categoria_id,
            descripcion=programado.nombre,
            fecha=datos.fecha or del_mes.fecha,
        )
        return self.movimientos.crear(movimiento, usuario, programado_id=programado_id, periodo=inicio)

    @staticmethod
    def _fijar_meses(programado: Programado, meses: list[int] | None) -> None:
        """Pone o saca los meses del año en que se paga; None es todos."""
        if meses is None:
            programado.fila_meses = None
        elif programado.fila_meses is None:
            programado.fila_meses = MesesProgramado(meses=",".join(map(str, meses)))
        else:
            programado.fila_meses.meses = ",".join(map(str, meses))

    @staticmethod
    def _fecha_en(programado: Programado, inicio: date) -> date:
        if programado.frecuencia == Frecuencia.UNICA:
            return programado.fecha
        return dia_en_mes(inicio, programado.dia)

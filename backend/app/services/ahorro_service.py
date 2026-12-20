"""El ahorro acumulado: lo que cada uno y el pozo común tienen guardado, y lo que falta guardar de cada mes."""
from collections import defaultdict
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.dinero import a_centavos, a_pesos, convertir_a_ars
from app.core.exceptions import NoEncontrado, ReglaDeNegocio, ServicioExternoNoDisponible
from app.core.fechas import meses_entre, parsear_mes, siguiente_mes, sumar_meses
from app.models import AporteAhorro, Moneda, Usuario
from app.schemas.ahorro import AhorroDelMes, AhorroOut, AporteIn, AporteOut, CuentaAhorro, Saldo, SaldoDelMes
from app.services.cotizacion_service import CotizacionService
from app.services.resumen_service import ResumenService

POZO_COMUN = "Pozo común"
_MESES = 12


class AhorroService:
    def __init__(self, db: Session, cotizaciones: CotizacionService, resumen: ResumenService, hoy: date) -> None:
        self.db = db
        self.cotizaciones = cotizaciones
        self.resumen = resumen
        self.hoy = hoy

    def ver(self) -> AhorroOut:
        aportes = list(self.db.scalars(select(AporteAhorro).order_by(AporteAhorro.fecha.desc(), AporteAhorro.id.desc())))
        cotizacion = self._cotizacion(aportes)
        titulares = [(u.id, u.nombre) for u in self.db.scalars(select(Usuario).order_by(Usuario.id))] + [(None, POZO_COMUN)]
        return AhorroOut(
            cuentas=[
                CuentaAhorro(
                    usuario_id=usuario_id, nombre=nombre,
                    **self._saldo([a for a in aportes if a.usuario_id == usuario_id], cotizacion).model_dump(),
                )
                for usuario_id, nombre in titulares
            ],
            total=self._saldo(aportes, cotizacion),
            cotizacion=cotizacion,
            meses=self._meses(aportes),
            evolucion=self._evolucion(aportes, cotizacion),
            aportes=[AporteOut.desde(a) for a in aportes],
        )

    def crear(self, datos: AporteIn, usuario: Usuario) -> AporteAhorro:
        aporte = AporteAhorro(creado_por_id=usuario.id)
        self._asignar(aporte, datos)
        self.db.add(aporte)
        self._confirmar((aporte.usuario_id, aporte.moneda))
        return aporte

    def actualizar(self, aporte_id: int, datos: AporteIn) -> AporteAhorro:
        aporte = self._obtener(aporte_id)
        antes = (aporte.usuario_id, aporte.moneda)
        self._asignar(aporte, datos)
        self._confirmar(antes, (aporte.usuario_id, aporte.moneda))
        return aporte

    def eliminar(self, aporte_id: int) -> None:
        aporte = self._obtener(aporte_id)
        self.db.delete(aporte)
        self._confirmar((aporte.usuario_id, aporte.moneda))

    def _obtener(self, aporte_id: int) -> AporteAhorro:
        aporte = self.db.get(AporteAhorro, aporte_id)
        if aporte is None:
            raise NoEncontrado("El aporte no existe")
        return aporte

    def _asignar(self, aporte: AporteAhorro, datos: AporteIn) -> None:
        if datos.usuario_id is not None and self.db.get(Usuario, datos.usuario_id) is None:
            raise NoEncontrado("Esa persona no existe")
        if datos.fecha > self.hoy:
            raise ReglaDeNegocio("La fecha no puede ser futura")
        centavos = a_centavos(datos.monto)
        # Si no cambia la plata se conserva lo que valía al cargarla
        if (aporte.monto_centavos, aporte.moneda) != (centavos, datos.moneda):
            aporte.monto_ars_centavos = (
                centavos if datos.moneda == Moneda.ARS else convertir_a_ars(centavos, self.cotizaciones.venta())
            )
        aporte.monto_centavos = centavos
        aporte.moneda = datos.moneda
        aporte.usuario_id = datos.usuario_id
        aporte.fecha = datos.fecha
        aporte.periodo = parsear_mes(datos.periodo) if datos.periodo else None
        aporte.nota = (datos.nota or "").strip() or None

    def _confirmar(self, *tocados: tuple[int | None, Moneda]) -> None:
        """Guarda el cambio, salvo que deje en negativo el saldo de alguna de las cuentas tocadas."""
        self.db.flush()
        for usuario_id, moneda in tocados:
            montos = self.db.scalars(
                select(AporteAhorro.monto_centavos).where(
                    AporteAhorro.usuario_id == usuario_id, AporteAhorro.moneda == moneda
                )
            )
            if sum(montos) < 0:
                self.db.rollback()
                plata = "dólares" if moneda == Moneda.USD else "pesos"
                raise ReglaDeNegocio(f"No hay tantos {plata} guardados: el saldo quedaría en negativo")
        self.db.commit()

    def _cotizacion(self, aportes: list[AporteAhorro]) -> float | None:
        """El blue de hoy, solo si hay dólares guardados; sin cotización los saldos se ven igual, sin el total."""
        if all(a.moneda == Moneda.ARS for a in aportes):
            return None
        try:
            return self.cotizaciones.venta()
        except ServicioExternoNoDisponible:
            return None

    def _saldo(self, aportes: list[AporteAhorro], cotizacion: float | None) -> Saldo:
        ars = sum(a.monto_centavos for a in aportes if a.moneda == Moneda.ARS)
        usd = sum(a.monto_centavos for a in aportes if a.moneda == Moneda.USD)
        if usd == 0:
            total = ars
        else:
            total = None if cotizacion is None else ars + convertir_a_ars(usd, cotizacion)
        return Saldo(ars=a_pesos(ars), usd=a_pesos(usd), total_ars=a_pesos(total))

    def _meses(self, aportes: list[AporteAhorro]) -> list[AhorroDelMes]:
        guardado: dict[str, int] = defaultdict(int)
        for a in aportes:
            if a.periodo:
                guardado[a.periodo.strftime("%Y-%m")] += a.monto_ars_centavos
        meses = self.resumen.evolucion(self.hoy.strftime("%Y-%m"), _MESES).meses
        return [
            AhorroDelMes(
                mes=m.mes, ahorrado=m.ahorro, guardado=a_pesos(guardado[m.mes]),
                sin_guardar=a_pesos(a_centavos(m.ahorro) - guardado[m.mes]),
            )
            for m in reversed(meses)
            if m.ingresos or m.gastos or guardado[m.mes]
        ]

    def _evolucion(self, aportes: list[AporteAhorro], cotizacion: float | None) -> list[SaldoDelMes]:
        """El saldo al fin de cada mes desde el primer aporte (hasta 12). Con el blue de hoy en todos: que suba
        el dólar no se ve como plata guardada."""
        if not aportes:
            return []
        actual = self.hoy.replace(day=1)
        cantidad = min(meses_entre(aportes[-1].fecha, actual) + 1, _MESES)
        inicios = [sumar_meses(actual, n - cantidad + 1) for n in range(cantidad)]
        return [
            SaldoDelMes(
                mes=inicio.strftime("%Y-%m"),
                total_ars=self._saldo([a for a in aportes if a.fecha < siguiente_mes(inicio)], cotizacion).total_ars,
            )
            for inicio in inicios
        ]

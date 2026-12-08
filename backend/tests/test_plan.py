from datetime import date

import pytest

from app.dependencies import hoy
from app.main import app
from tests.conftest import categoria_id


@pytest.fixture
def mes_armado(api):
    """Noviembre de 2026: sueldo, alquiler pagado el 2, luz pendiente el 20, cupo del súper y presupuesto de salidas."""
    def mov(tipo, categoria, monto, fecha):
        cuerpo = {"tipo": tipo, "monto": monto, "categoria_id": categoria_id(api, categoria), "fecha": fecha}
        assert api.post("/api/movimientos", json=cuerpo).status_code == 201

    def programado(nombre, categoria, monto, dia):
        return api.post(
            "/api/programados",
            json={"nombre": nombre, "tipo": "gasto", "categoria_id": categoria_id(api, categoria),
                  "monto": monto, "frecuencia": "mensual", "dia": dia, "desde": "2026-10"},
        ).json()

    mov("ingreso", "Sueldo", 1_000_000, "2026-11-01")
    alquiler = programado("Alquiler", "Casa", 300_000, 3)
    programado("Luz", "Servicios", 30_000, 20)
    api.post(f"/api/programados/{alquiler['id']}/pagar", json={"mes": "2026-11", "fecha": "2026-11-02"})
    api.patch(f"/api/categorias/{categoria_id(api, 'Súper')}", json={"cupo_semanal": 70_000})
    api.patch(f"/api/categorias/{categoria_id(api, 'Salidas')}", json={"presupuesto": 60_000})
    mov("gasto", "Súper", 50_000, "2026-11-05")
    mov("gasto", "Salidas", 20_000, "2026-11-06")
    mov("gasto", "Ropa", 30_000, "2026-11-08")
    return api


def _plan(api, dia: date, mes: str = "2026-11", ritmo: str = "semanas") -> dict:
    app.dependency_overrides[hoy] = lambda: dia
    return api.get("/api/plan", params={"mes": mes, "ritmo": ritmo}).json()


def _resumen(api, dia: date, mes: str = "2026-11", ritmo: str = "semanas") -> dict:
    app.dependency_overrides[hoy] = lambda: dia
    return api.get("/api/resumen", params={"mes": mes, "ritmo": ritmo}).json()


def test_plan_contra_lo_gastado_y_proyectado(mes_armado):
    r = _plan(mes_armado, date(2026, 11, 11))
    dias = {d["fecha"]: d for d in r["dias"]}

    # Plan: alquiler el día que se pagó, luz el 20, súper 10.000 por día, salidas 2.000 por día
    assert dias["2026-11-01"]["plan"] == 12_000
    assert dias["2026-11-02"]["plan"] == 24_000 + 300_000
    assert (r["gasto_plan"], r["ahorro_plan"]) == (690_000, 310_000)

    assert dias["2026-11-11"] == {"fecha": "2026-11-11", "plan": 11 * 12_000 + 300_000, "gastado": 400_000, "estimado": False}
    assert dias["2026-11-12"]["estimado"] is True

    # Desde mañana: la luz pendiente, lo que queda del cupo del súper, lo que queda del presupuesto de salidas
    # (60.000 − 20.000) y el ritmo de las categorías sin tope (la única semana completa: la ropa, 30.000) por los
    # 19 días que faltan
    resumen = _resumen(mes_armado, date(2026, 11, 11))
    assert resumen["estimado_resto"] == pytest.approx(40_000 + 30_000 / 7 * 19, abs=1)
    assert r["gasto_proyectado"] == pytest.approx(400_000 + 30_000 + resumen["reservado_cupos"] + resumen["estimado_resto"], abs=1)
    assert r["ahorro_proyectado"] == pytest.approx(1_000_000 - r["gasto_proyectado"])


def test_inicio_y_plan_proyectan_el_mismo_ahorro(mes_armado):
    # Después del último gasto cargado: Plan suma cada gasto recién el día de su fecha
    for dia in (date(2026, 11, 11), date(2026, 11, 20), date(2026, 11, 29)):
        for ritmo in ("semanas", "meses"):
            assert _resumen(mes_armado, dia, ritmo=ritmo)["proyeccion"] == _plan(mes_armado, dia, ritmo=ritmo)["ahorro_proyectado"]


def test_los_primeros_dias_solo_cuentan_los_topes(mes_armado):
    # Con 3 días cargados el ritmo todavía no dice nada: del resto solo queda el presupuesto de salidas
    assert _resumen(mes_armado, date(2026, 11, 3))["estimado_resto"] == 40_000


def test_plan_de_un_mes_pasado_y_uno_futuro(mes_armado):
    pasado = _plan(mes_armado, date(2026, 12, 15))
    assert not any(d["estimado"] for d in pasado["dias"])
    assert pasado["gasto_proyectado"] == 400_000

    futuro = _plan(mes_armado, date(2026, 10, 15))
    assert {d["gastado"] for d in futuro["dias"]} == {None}
    assert (futuro["gasto_proyectado"], futuro["ahorro_proyectado"]) == (None, None)
    assert futuro["gasto_plan"] == 690_000


def test_el_ritmo_sale_de_las_ultimas_cuatro_semanas(mes_armado):
    gasto = {"tipo": "gasto", "monto": 200_000, "categoria_id": categoria_id(mes_armado, "Regalos"), "fecha": "2026-12-02"}
    assert mes_armado.post("/api/movimientos", json=gasto).status_code == 201
    resumen = _resumen(mes_armado, date(2026, 12, 3), mes="2026-12")

    # Las 4 semanas hasta el 3/12, en las categorías sin tope: el regalo (200.000), dos semanas sin nada y la ropa
    # (30.000). La mediana es 15.000 por semana: el regalo no se multiplica por los días que faltan. El súper (cupo)
    # y las salidas (presupuesto: entra entero, 60.000) van por su tope
    assert resumen["estimado_resto"] == pytest.approx(60_000 + 15_000 / 7 * 28, abs=1)


def test_el_ritmo_de_tres_meses_mira_mas_semanas(mes_armado):
    def gasto(monto, fecha):
        cuerpo = {"tipo": "gasto", "monto": monto, "categoria_id": categoria_id(mes_armado, "Ropa"), "fecha": fecha}
        assert mes_armado.post("/api/movimientos", json=cuerpo).status_code == 201

    # Un gasto de ropa por semana desde octubre y, el 2/12, uno grande
    for dia in ("2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02", "2026-11-16", "2026-11-23"):
        gasto(10_000, dia)
    gasto(500_000, "2026-12-02")
    semanas = _resumen(mes_armado, date(2026, 12, 3), mes="2026-12")
    meses = _resumen(mes_armado, date(2026, 12, 3), mes="2026-12", ritmo="meses")

    # 4 semanas: 500.000, 10.000, 10.000 y 30.000 (la ropa del 8/11); la mediana, 20.000.
    # 3 meses (desde el primer gasto, el 5/10: 8 semanas completas): casi todas de 10.000; la mediana, 10.000
    assert semanas["estimado_resto"] == pytest.approx(60_000 + 20_000 / 7 * 28, abs=1)
    assert meses["estimado_resto"] == pytest.approx(60_000 + 10_000 / 7 * 28, abs=1)


def test_la_proyeccion_usa_los_ajustes_del_mes(mes_armado):
    antes = _plan(mes_armado, date(2026, 11, 11))["gasto_proyectado"]
    luz = next(p for p in mes_armado.get("/api/programados").json() if p["nombre"] == "Luz")

    # La luz pendiente (30.000) baja a 20.000 este mes, y después no se paga
    mes_armado.put(f"/api/programados/{luz['id']}/meses/2026-11", json={"monto": 20_000})
    assert _plan(mes_armado, date(2026, 11, 11))["gasto_proyectado"] == antes - 10_000
    mes_armado.put(f"/api/programados/{luz['id']}/meses/2026-11", json={"omitido": True})
    assert _plan(mes_armado, date(2026, 11, 11))["gasto_proyectado"] == antes - 30_000
    assert _resumen(mes_armado, date(2026, 11, 11))["pendiente_gastos"] == 0

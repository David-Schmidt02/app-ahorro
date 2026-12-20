from datetime import date

import pytest

from app.dependencies import hoy
from app.main import app
from tests.conftest import COTIZACION_VENTA, categoria_id, registrar


@pytest.fixture
def casa(api):
    """Ana y Beto, el 3 de diciembre, con 300.000 ahorrados en noviembre."""
    app.dependency_overrides[hoy] = lambda: date(2026, 12, 3)
    api.beto = registrar(api, "beto@casa.com", "Beto")["usuario"]["id"]
    api.ana = api.get("/api/auth/yo").json()["id"]
    for tipo, categoria, monto in (("ingreso", "Sueldo", 2_000_000), ("gasto", "Súper", 1_700_000)):
        api.post(
            "/api/movimientos",
            json={"tipo": tipo, "monto": monto, "categoria_id": categoria_id(api, categoria), "fecha": "2026-11-10"},
        )
    return api


def _aporte(api, usuario_id, monto, estado=201, **extra) -> dict:
    cuerpo = {"usuario_id": usuario_id, "monto": monto, "fecha": "2026-12-03", **extra}
    respuesta = api.post("/api/ahorro/aportes", json=cuerpo)
    assert respuesta.status_code == estado, respuesta.text
    return respuesta.json()


def _ver(api) -> dict:
    return api.get("/api/ahorro").json()


def _noviembre(datos) -> dict:
    return next(m for m in datos["meses"] if m["mes"] == "2026-11")


def _saldos(datos) -> dict:
    return {c["nombre"]: (c["ars"], c["usd"]) for c in datos["cuentas"]}


def test_sin_aportes(casa):
    r = _ver(casa)
    assert _saldos(r) == {"Ana": (0, 0), "Beto": (0, 0), "Pozo común": (0, 0)}
    assert (r["total"]["total_ars"], r["evolucion"], r["aportes"]) == (0, [], [])


def test_guardar_lo_de_un_mes_lo_descuenta_de_lo_que_falta(casa):
    _aporte(casa, casa.ana, 100_000, periodo="2026-11")
    _aporte(casa, casa.beto, 100_000, periodo="2026-11")
    _aporte(casa, None, 50_000, periodo="2026-11")

    r = _ver(casa)

    assert _saldos(r) == {"Ana": (100_000, 0), "Beto": (100_000, 0), "Pozo común": (50_000, 0)}
    assert r["total"]["total_ars"] == 250_000
    assert _noviembre(r) == {"mes": "2026-11", "ahorrado": 300_000, "guardado": 250_000, "sin_guardar": 50_000}


def test_lo_que_ya_tenian_y_los_retiros_no_tocan_el_mes(casa):
    antes = casa.get("/api/resumen", params={"mes": "2026-11"}).json()
    _aporte(casa, casa.ana, 500_000, fecha="2026-11-30")
    _aporte(casa, casa.ana, -200_000, fecha="2026-11-30")

    r = _ver(casa)

    assert _saldos(r)["Ana"] == (300_000, 0)
    assert _noviembre(r)["sin_guardar"] == 300_000
    assert casa.get("/api/resumen", params={"mes": "2026-11"}).json() == antes


def test_los_meses_van_del_mas_nuevo_al_mas_viejo_y_sin_los_vacios(casa):
    casa.post(
        "/api/movimientos",
        json={"tipo": "gasto", "monto": 900, "categoria_id": categoria_id(casa, "Súper"), "fecha": "2026-12-02"},
    )
    _aporte(casa, casa.ana, 70, periodo="2026-08")

    assert [(m["mes"], m["ahorrado"], m["guardado"], m["sin_guardar"]) for m in _ver(casa)["meses"]] == [
        ("2026-12", -900, 0, -900), ("2026-11", 300_000, 0, 300_000), ("2026-08", 0, 70, -70),
    ]


def test_pesos_y_dolares_van_aparte(casa):
    _aporte(casa, casa.ana, 100, moneda="USD", periodo="2026-11")
    _aporte(casa, casa.ana, 10_000)

    r = _ver(casa)

    assert _saldos(r)["Ana"] == (10_000, 100)
    assert r["total"]["total_ars"] == 10_000 + 100 * COTIZACION_VENTA
    assert _noviembre(r)["guardado"] == 100 * COTIZACION_VENTA


def test_el_saldo_no_queda_en_negativo(casa):
    aporte = _aporte(casa, casa.ana, 100)
    _aporte(casa, casa.beto, 500)
    _aporte(casa, casa.ana, -101, estado=422)
    _aporte(casa, casa.ana, -1, estado=422, moneda="USD")
    _aporte(casa, None, -1, estado=422)
    _aporte(casa, casa.ana, -60)

    ruta = f"/api/ahorro/aportes/{aporte['id']}"
    assert casa.delete(ruta).status_code == 422
    # Pasarlo a otra persona también dejaría a Ana en negativo
    assert casa.put(ruta, json={"usuario_id": casa.beto, "monto": 100, "fecha": "2026-12-03"}).status_code == 422
    assert _saldos(_ver(casa)) == {"Ana": (40, 0), "Beto": (500, 0), "Pozo común": (0, 0)}


def test_editar_y_borrar(casa):
    aporte = _aporte(casa, casa.ana, 100, nota="  sobre  ")
    assert aporte["nota"] == "sobre"
    ruta = f"/api/ahorro/aportes/{aporte['id']}"
    r = casa.put(ruta, json={"usuario_id": None, "monto": 250, "fecha": "2026-12-01", "periodo": "2026-11"})
    assert r.status_code == 200, r.text
    assert (r.json()["monto"], r.json()["periodo"], r.json()["usuario_id"]) == (250, "2026-11", None)
    assert casa.delete(ruta).status_code == 204
    assert casa.delete(ruta).status_code == 404
    assert _ver(casa)["aportes"] == []


def test_editar_la_nota_conserva_lo_que_valian_los_dolares(casa, monkeypatch):
    aporte = _aporte(casa, casa.ana, 100, moneda="USD", periodo="2026-11")
    monkeypatch.setattr("app.services.cotizacion_service.CotizacionService.venta", lambda self: 2000.0)
    cuerpo = {"usuario_id": casa.ana, "monto": 100, "moneda": "USD", "fecha": "2026-12-03", "periodo": "2026-11"}
    casa.put(f"/api/ahorro/aportes/{aporte['id']}", json={**cuerpo, "nota": "colchón"})

    r = _ver(casa)

    assert _noviembre(r)["guardado"] == 100 * COTIZACION_VENTA
    assert r["total"]["total_ars"] == 200_000


def test_evolucion_acumula_mes_a_mes(casa):
    _aporte(casa, casa.ana, 1_000, fecha="2026-09-15")
    _aporte(casa, None, 500, fecha="2026-11-02")
    _aporte(casa, casa.ana, -200, fecha="2026-12-01")
    assert [(m["mes"], m["total_ars"]) for m in _ver(casa)["evolucion"]] == [
        ("2026-09", 1_000), ("2026-10", 1_000), ("2026-11", 1_500), ("2026-12", 1_300),
    ]


def test_evolucion_muestra_hasta_doce_meses_con_lo_de_antes(casa):
    _aporte(casa, casa.ana, 1_000, fecha="2025-01-15")
    evolucion = _ver(casa)["evolucion"]
    assert (len(evolucion), evolucion[0]) == (12, {"mes": "2026-01", "total_ars": 1_000})


def test_sin_cotizacion_los_saldos_se_ven_igual(casa, monkeypatch):
    from app.core.exceptions import ServicioExternoNoDisponible

    _aporte(casa, casa.ana, 100, moneda="USD")

    def _caida(self):
        raise ServicioExternoNoDisponible("sin cotización")

    monkeypatch.setattr("app.services.cotizacion_service.CotizacionService.venta", _caida)
    r = _ver(casa)
    assert (r["total"]["usd"], r["total"]["total_ars"], r["cotizacion"]) == (100, None, None)


@pytest.mark.parametrize(
    "cambio", [{"monto": 0}, {"monto": -10, "periodo": "2026-11"}, {"fecha": "2026-12-04"}, {"periodo": "2026-13"}]
)
def test_aportes_invalidos(casa, cambio):
    _aporte(casa, casa.ana, 1_000)
    cuerpo = {"usuario_id": casa.ana, "monto": 10, "fecha": "2026-12-03", **cambio}
    assert casa.post("/api/ahorro/aportes", json=cuerpo).status_code == 422


def test_persona_inexistente_o_sin_indicar(casa):
    _aporte(casa, 99, 10, estado=404)
    assert casa.post("/api/ahorro/aportes", json={"monto": 10, "fecha": "2026-12-03"}).status_code == 422


def test_pide_sesion(cliente):
    assert cliente.get("/api/ahorro").status_code == 401

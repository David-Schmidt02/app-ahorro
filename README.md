# Ahorro

> **Versión** 2.15.0 · **Última actualización** 2026-12-19 · [Desarrollo, deploy e historial de versiones](docs/DESARROLLO.md)

Libreta compartida de la casa para dos personas: gastos del día a día, ingresos, pagos fijos y en cuotas, calendario de vencimientos y un objetivo de ahorro mensual. La hice para usarla en pareja: la cargamos desde el celular en el momento y la miramos con calma en la compu.

[![CI](https://github.com/David-Schmidt02/app-ahorro/actions/workflows/ci.yml/badge.svg)](https://github.com/David-Schmidt02/app-ahorro/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?logo=sqlite&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Railway](https://img.shields.io/badge/Railway-0B0D0E?logo=railway&logoColor=white)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/capturas/escritorio-inicio-oscuro.webp">
  <img src="docs/capturas/escritorio-inicio-claro.webp" alt="Inicio en escritorio: lo que queda del mes contra el objetivo de ahorro, el reparto del gasto por categoría y la evolución de los últimos meses" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/capturas/celular-oscuro.webp">
  <img src="docs/capturas/celular-claro.webp" alt="Inicio, la libreta de movimientos, el formulario de carga y el calendario en el celular" width="100%">
</picture>

<sub>Las capturas usan datos inventados. Siguen el tema claro u oscuro de GitHub, igual que la app sigue el del dispositivo.</sub>

## Qué hace

- **Inicio**: cuánto les queda a fin de mes a este ritmo (lo pendiente, lo que queda de los cupos y la semana típica de las últimas 4 semanas o 3 meses en el resto), contra el objetivo de ahorro, y lo que entró, salió, el neto a hoy y lo prescindible. La barra muestra lo gastado, lo comprometido sin pagar (rayado), lo que queda de los cupos, el resto estimado (punteado) y la marca del objetivo. Debajo, los pagos y cobros vencidos y de los próximos 7 días (el resto del mes, a un toque; el círculo los registra; el resto del renglón abre el fijo para cambiarle el monto o el día), los cupos de la semana (cuánto queda o cuánto se pasaron en el súper, las salidas…), la torta con el reparto del gasto contra el tope de cada categoría y un anillo y un bloque con lo necesario y lo prescindible; tocar una fila (o un grupo, como «+3 prescindibles») abre Movimientos filtrado (y el aviso «A este ritmo llegan a…» cuando una va a pasarse) y un gráfico en barras o líneas: el gasto de cada día de los últimos 30 días o del mes, sin los fijos para que no tapen los gastos chicos, o los ingresos, gastos y ahorro de los últimos 6 o 12 meses. En la primera quincena, una tarjeta con el cierre del mes anterior y un botón para guardar lo que ahorraron.
- **Cargar** (botón +): un solo formulario para todo. «Ahora» registra un movimiento; «Mensual», «En cuotas» y «Más adelante» lo programan (un pago en cuotas es un mensual que termina solo). La categoría se elige de un desplegable con su ícono y color, y la fecha o el día del mes de un almanaque. Recuerda la última categoría usada; admite pesos o dólares (se pasan a pesos con el blue del día o con la cotización que se cargue).
- **Movimientos**: la libreta del mes, por día; tocar un renglón lo edita o lo borra. Al costado, lo que salió y entró en la lista, cuántos movimientos son y el mismo filtro en el mes anterior (hasta el mismo día). En escritorio, la torta filtra por una o varias categorías, que quedan como chips; en el celular, el botón «Filtros» abre una hoja desde abajo con el tipo y la categoría (los gráficos y los cupos también llevan sus filtros a una hoja). La pestaña Categorías da de alta, edita (ícono entre más de 200, color, necesaria o prescindible), archiva o borra categorías.
- **Plan › Topes**: el único lugar donde se ponen los topes: un cupo por semana (el súper, las salidas…) o un presupuesto por mes. Lo que se pasan una semana se descuenta de la siguiente; lo que sobra no se suma para gastar, va al ahorro. Vuelve a cero cada mes y lo que queda se resta de lo que les queda. Muestra cada semana del mes y cuánto aportan al objetivo de ahorro.
- **Plan › Resumen**: cuánto ahorrarían si cumplen el plan del mes (fijos, cupos y presupuestos) y cuánto van a ahorrar (la misma cuenta que Inicio, con la semana típica de las últimas 4 semanas o 3 meses), con el plan contra lo gastado día a día y en rojo donde se pasan. Los dos ahorros van sobre un medidor contra el objetivo, que se cambia desde acá. Debajo, lo gastado fuera del plan (categorías sin tope, con un acceso para ponerles uno), las categorías que más cambiaron contra el mes anterior (hasta el mismo día y sin los fijos) y lo necesario y lo prescindible de los últimos 6 meses.
- **Ahorro**: lo que cada uno y el pozo común tienen guardado, en pesos y dólares (el total, al blue de hoy), lo ahorrado y lo guardado de cada mes (con un botón para guardar lo que falta), un gráfico con lo ahorrado contra lo guardado de cada mes o el total acumulado, y la lista de aportes y retiros. Guardar no es un gasto: no cambia el mes, los topes ni la proyección.
- **Plan › Fijos**: alquiler, expensas, servicios, sueldos (todos los meses, un día dado), compras en cuotas y pagos únicos con fecha, con el mismo formulario que la carga y su estado en el mes elegido. Un fijo puede pagarse solo algunos meses del año (una cuota de marzo a noviembre) y, desde su pendiente en Inicio, cambiar solo ese mes la fecha o el monto, o saltearse ese mes. Al registrarlos se carga el monto real.
- **Calendario** (en el celular, desde el ícono de arriba en Inicio): vencimientos del mes (a pagar, vencidos, a cobrar, registrados), eventos propios (cumpleaños y aniversarios anuales, salidas, recordatorios) y los de otros calendarios conectados. En escritorio cada día muestra sus nombres; debajo del día elegido, lo que viene en los próximos 7 días.
- **Ajustes**: cotización del blue y copia de seguridad. El tema (claro, oscuro o el del sistema) y la cuenta están al pie de la barra lateral en escritorio y en Ajustes en el celular.

En el celular se pasa de una sección a la de al lado deslizando, en el orden de la barra de abajo.

En escritorio ninguna sección desplaza la página: cada columna (y la libreta, los pagos del mes y las listas largas) se desplaza por su cuenta.

### Calendarios (desactivados)

Están apagados con `CALENDARIOS_CONECTADOS_HABILITADOS` en `frontend/src/config/features.js`; el backend sigue respondiendo.

- **De la app al teléfono**: `GET /api/calendario.ics?clave=…` publica los vencimientos (del mes anterior a 12 meses adelante, con aviso el día previo a las 9) y los eventos. No pide sesión porque los calendarios no mandan tokens: lo protege la clave, derivada de `SECRET_KEY` (cambiarla invalida el enlace). En Ajustes están «Suscribirme» (`webcal://`, para iPhone) y «Copiar enlace» (Google Calendar → Otros calendarios → Desde URL).
- **De Google (u otro) a la app**: en Ajustes se agrega la «Dirección secreta en formato iCal» del calendario. El backend la descarga, la guarda en memoria `CALENDARIO_EXTERNO_MINUTOS` y suma sus eventos (con las repeticiones, en la `ZONA_HORARIA`) al Calendario de la app. Si no responde, el mes se ve igual y avisa qué calendario faltó. La dirección completa no vuelve a mostrarse, solo su dominio.

Las dos cuentas comparten todos los datos. El registro queda abierto hasta que existen 2 cuentas (`MAX_USUARIOS`) y después se cierra solo.

<details>
<summary><strong>Más pantallas de escritorio</strong></summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/capturas/escritorio-movimientos-oscuro.webp">
  <img src="docs/capturas/escritorio-movimientos-claro.webp" alt="Movimientos: la libreta del mes por día, con buscador, filtros por categoría y la torta al costado" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/capturas/escritorio-fijos-oscuro.webp">
  <img src="docs/capturas/escritorio-fijos-claro.webp" alt="Fijos: alquiler, servicios, sueldos y compras en cuotas con su estado del mes" width="100%">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/capturas/escritorio-calendario-oscuro.webp">
  <img src="docs/capturas/escritorio-calendario-claro.webp" alt="Calendario: vencimientos y eventos del mes y lo que viene en los próximos 7 días" width="100%">
</picture>

</details>

## Decisiones técnicas

- **Un solo servicio.** FastAPI sirve la API bajo `/api` y el build de React en el resto de las rutas: un deploy, un dominio y sin CORS.
- **SQLite en un volumen**, sin servidor de base de datos ni migraciones: para dos personas alcanza y sobra, y la copia de seguridad es un archivo (`VACUUM INTO`, consistente aunque haya escrituras en curso).
- **Montos en centavos enteros** para no arrastrar errores de punto flotante. Los gastos en dólares guardan la cotización usada; el blue se consulta en [dolarapi.com](https://dolarapi.com) y se guarda 6 h, así la app sigue andando si la API externa se cae.
- **Backend en capas:** routers delgados, servicios con las reglas y excepciones de dominio que se traducen a HTTP en un solo lugar. Los servicios externos se inyectan, así los tests los reemplazan por dobles.
- **Pagos programados como reglas, no como filas por mes:** un fijo mensual o en cuotas genera sus vencimientos al consultar cada mes, y al pagarlo se registra el monto real.
- **Interfaz sin librería de componentes:** CSS propio con una escala de espacios y tokens de color para el tema claro y el oscuro, gráficos en SVG a mano (torta, barras y líneas, con su tabla alternativa), atajos de teclado y diálogos nativos (`<dialog>`). Se instala como app en el teléfono.

## Stack

FastAPI, SQLAlchemy 2, Pydantic 2 y SQLite con `uv` en el backend; React 19 y Vite en el frontend; un solo contenedor en Railway. Cómo levantarla en local, configurarla y desplegarla está en [docs/DESARROLLO.md](docs/DESARROLLO.md).

## Licencia

[MIT](LICENSE).

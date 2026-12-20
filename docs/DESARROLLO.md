# Ahorro · desarrollo

> **Versión** 2.7.0 · **Última actualización** 2026-11-05

La presentación y las capturas están en el [README](../README.md).

## Stack

| Parte | Tecnología |
|---|---|
| Backend | FastAPI, SQLAlchemy 2, Pydantic 2, SQLite, `uv` |
| Frontend | React 19 + Vite, CSS propio (sin librería de componentes), instalable como app (manifest) |
| Cotización | [dolarapi.com](https://dolarapi.com) (blue), guardada en la base y renovada cada 6 h |
| Deploy | Railway, un servicio con `Dockerfile` en la raíz y un volumen para la base |

No hay migraciones: las tablas se crean al iniciar (`Base.metadata.create_all`). Si cambia el modelo hay que adaptar la base a mano o empezar una nueva.

## Desarrollo local

```bash
# API en :8000 (crea backend/app_ahorro.db)
cd backend && uv sync && uv run uvicorn app.main:app --reload --port 8000

# Frontend en :5173, con proxy de /api a :8000
cd frontend && npm install && npm run dev
```

Abrir http://localhost:5173 y crear la cuenta. Para empezar de cero, borrar `backend/app_ahorro.db*`.

```bash
cd backend && uv run pytest -q     # tests de la API
cd frontend && npm run lint        # lint del frontend
```

## Configuración

Variables de entorno (o `backend/.env` en local):

| Variable | Default | Uso |
|---|---|---|
| `DATABASE_URL` | `sqlite:///backend/app_ahorro.db` | En Railway: `sqlite:////data/app_ahorro.db` |
| `SECRET_KEY` | clave de desarrollo | **Obligatoria en producción**; firma las sesiones |
| `TOKEN_DIAS` | `30` | Duración de la sesión |
| `MAX_USUARIOS` | `2` | Cuentas permitidas |
| `ZONA_HORARIA` | `America/Argentina/Buenos_Aires` | Hora de los eventos de calendarios externos y del .ics |
| `CALENDARIO_EXTERNO_MINUTOS` | `30` | Cada cuánto se vuelve a descargar un calendario externo |

## Deploy en Railway

1. Un solo servicio apuntando a la raíz del repo; usa `Dockerfile` y `railway.json`. Railway despliega cada push a `main`; con «Wait for CI» activado, espera a que el CI pase.
2. Volumen montado en `/data`.
3. Variables `DATABASE_URL=sqlite:////data/app_ahorro.db` y `SECRET_KEY` (una cadena larga al azar).
4. Healthcheck en `/health`.

## Copia de seguridad

En Ajustes, «Base completa» baja una copia consistente del SQLite (`VACUUM INTO`, aunque haya escrituras en curso) y «Movimientos (CSV)» los movimientos separados por `;`, para Excel o Google Sheets. Para restaurar, detener el servicio, reemplazar `/data/app_ahorro.db` del volumen por la copia (y borrar los `app_ahorro.db-wal` / `-shm` si quedaron) y volver a iniciarlo.

## Estructura

```
backend/app/
  main.py            app, routers bajo /api y servido del build del frontend
  models.py          tablas (montos en centavos)
  schemas/           entrada y salida de la API
  services/          reglas: movimientos, programados, resumen, cotización…
  routers/           endpoints delgados
  core/              excepciones de dominio, seguridad, dinero y fechas
frontend/src/
  paginas/           Inicio, Movimientos, Plan (Resumen, Fijos y Cupos), Ahorro, Calendario, Ajustes, Ingreso
  componentes/       barra del mes, hojas de carga y pago, torta, cierre del mes, calendarios…
  estado/            sesión, mes elegido, refresco de datos
  lib/               cliente de la API, formato de montos y fechas
```

La mascota (easter egg) sigue en el código, desactivada con `MASCOTA_HABILITADA` en `frontend/src/config/features.js`.

## Historial de versiones

| Versión | Fecha | Cambios |
|---|---|---|
| 2.15.0 | 2026-12-19 | En el celular se pasa de sección deslizando, en el orden de la barra de abajo (`useDeslizar`, adaptado de app-gym). Gráficos, hojas y campos conservan su gesto. Calendario y Ajustes no entran en el recorrido. Se vuelve atrás con 2.14.0. |
| 2.14.0 | 2026-12-19 | Sección Ahorro: aportes y retiros por persona y del pozo común, en pesos o dólares, y lo que falta guardar de cada mes (tabla nueva, sin ALTER). El cierre del mes suma un botón para guardarlo. En el celular ocupa el lugar de Calendario, que pasa a un ícono en Inicio. Se vuelve atrás con 2.13.0. |
| 2.13.0 | 2026-12-10 | Hojas del celular: siguen al dedo desde cualquier parte (agarradera, título o contenido); hacia arriba crecen hasta toda la pantalla y hacia abajo se achican o se cierran. Un toque fuera de los controles (botones, chips, campos) las agranda. Ya agrandadas, el contenido se desplaza normal. Se vuelve atrás con 2.12.1. |
| 2.12.1 | 2026-12-10 | Las ayudas («?») en el celular se abren en una hoja desde abajo en lugar del globo, que se salía de la pantalla y la ensanchaba. En escritorio siguen como globo. Se vuelve atrás con 2.12.0. |
| 2.12.0 | 2026-12-10 | Editar una compra en cuotas cambia también la cantidad de cuotas y el mes de la primera (cualquier mes, con flechas); la última se recalcula y el formulario dice qué cuota va este mes. Una cuota ya pagada no puede quedar afuera; los cambios de un solo mes que quedan afuera se descartan. Se vuelve atrás con 2.11.4. |
| 2.11.4 | 2026-12-10 | Movimientos en el celular: el buscador y el botón de filtros comparten la fila, y el botón muestra solo el ícono (con nombre accesible y título); la cantidad de filtros activos va en un globito en la esquina. Se vuelve atrás con 2.11.3. |
| 2.11.3 | 2026-12-10 | Ajustes › Apariencia en el celular: el selector de tema muestra solo los íconos de Sistema, Claro y Oscuro (con nombre accesible y título), como en la barra lateral de escritorio, para que no se desborde. Se vuelve atrás con 2.11.2. |
| 2.11.2 | 2026-12-08 | Plan › Topes en el celular: en una tarjeta angosta el monto del tope sube al renglón del nombre y el detalle y la barra de avance usan todo el ancho, en lugar de apretarse en una columna. El detalle queda más corto («Cupo · $ X de $ Y») y el período del monto va más chico. Se vuelve atrás con 2.11.1. |
| 2.11.1 | 2026-12-08 | Cambiar el ritmo (4 semanas o 3 meses) ya no hace parpadear toda la pantalla: `useApi` conserva los datos mientras no cambia el mes (`conserva`). Los botones con aspecto de enlace (`enlace-boton`) pasan a botones de la app: «Principales / Todas» en la torta es un selector, y las acciones («Ver noviembre», «Ver el mes», «Ponerle tope», «Ver todo», mostrar registrados o salteados) son `boton--chico` o `boton--mini`. Se vuelve atrás con 2.11.0. |
| 2.11.0 | 2026-12-08 | Fijos distintos en un mes: desde un pendiente de Inicio se cambia solo ese mes la fecha o el monto, o se marca que ese mes no se paga (tabla nueva `ajustes_programados`; `PUT /programados/{id}/meses/{mes}`, vacío vuelve a lo de siempre). Los fijos mensuales pueden pagarse solo algunos meses del año, como una cuota de marzo a noviembre (tabla nueva `meses_programados`; `meses` en el fijo). Las dos tablas las crea `create_all`: sin ALTER. Los vencimientos ya traen los ajustes, así que Inicio, Calendario, Fijos, Plan y la proyección los usan; al registrar el pago se proponen la fecha y el monto del mes. Los salteados se ven aparte en Inicio para volver a incluirlos (`/programados/salteados`, `salteados` en `/resumen`). Plan › Topes muestra lo gastado en el mes contra cada tope, con su barra. Ayudas «?» explican el cupo, el presupuesto, los ahorros del plan y proyectado, «Fuera del plan» y lo que aportan los cupos. En Resumen el objetivo se cambia con un botón del mismo alto que el selector del ritmo, así las dos tarjetas quedan parejas. En el celular las hojas tienen una agarradera arriba: un toque o arrastrar hacia arriba las agranda a toda la pantalla; hacia abajo las achica o las cierra. Se vuelve atrás con 2.10.0; las tablas nuevas quedan sin uso. |
| 2.10.0 | 2026-12-08 | Un solo ahorro proyectado: el titular de Inicio y el «Ahorro proyectado» de Plan › Resumen hacen la misma cuenta (`PlanDelMes.gasto_por_venir`): lo cobrado y por cobrar menos lo gastado, los fijos pendientes, lo que queda de los cupos y de los presupuestos y, en las categorías sin tope, la semana típica (mediana de las semanas completas, para que un gasto único no la mueva) de las últimas 4 semanas o de los últimos 3 meses. `/resumen` y `/plan` aceptan `ritmo=semanas\|meses` y el selector queda guardado en el dispositivo. `/resumen` suma `estimado_resto`; la barra del mes lo muestra punteado («Resto estimado») en lugar de «Libre», y su leyenda va en una fila de columnas (de a dos en el celular), y el indicador «Ahorrado» pasa a «Neto a hoy». En la torta se filtra tocando cualquier parte de la fila; en escritorio, como en el celular, cada categoría filtrada es un chip que se saca sola; y sale la columna de la muestra de color, que no se veía y dejaba un margen vacío. Plan › Cupos pasa a Plan › Topes, el único lugar donde se ponen cupos semanales y presupuestos mensuales (`?agregar=<id>` abre el formulario; el de categoría ya no los tiene). Plan › Resumen suma «Fuera del plan» (lo gastado en categorías sin tope, sin fijos, con acceso para ponerles uno) y el objetivo de ahorro se cambia desde ahí (`?objetivo=1`; sale de Ajustes). El costado de Movimientos muestra lo de la lista y el mismo filtro en el mes anterior hasta el mismo día, en lugar de repetir Inicio. Sin repetir: sale «Cupos de la semana» de Plan y el pie de Inicio, y los pendientes de Inicio son los vencidos y de los próximos 7 días. «Pago programado» ya no se corta en la libreta. Se vuelve atrás con 2.9.0. |
| 2.9.0 | 2026-12-08 | Categorías de gastos necesarias o prescindibles (tabla nueva `categorias_prescindibles`, la crea `create_all` al arrancar: sin ALTER). Las cifras sueltas (Entró / Salió / Ahorrado en Inicio y Movimientos, Cupo del mes / Gastado / Queda en Plan › Cupos) pasan a un solo componente de indicadores con ícono y su parte; en Inicio y Movimientos suma Prescindible, con su parte del gasto contra el mes anterior; Plan › Resumen suma «Necesario y prescindible, mes a mes» y «Qué cambió contra ‹mes anterior›». Plan tiene la misma cabecera en las tres pestañas (mes a la izquierda, pestañas a la derecha); Fijos muestra el estado del mes elegido y «Nuevo» va dentro de Pagos y Cobros mensuales. La torta de gastos agrupa lo necesario y lo prescindible, suma un anillo exterior con el reparto, una barrita por categoría y debajo el bloque Necesario / Prescindible con monto y porcentaje; los ahorros de Plan › Resumen van sobre un medidor con tres zonas (sin ahorro, abajo del objetivo, cumplen); las categorías con cupo ya no repiten ahí su detalle. En escritorio, el cierre del mes anterior y los cupos (si son uno o dos) van a media columna: juntos, uno al lado del otro; si hay uno solo, va debajo del mes y la torta ocupa las dos filas. Los cupos ocupan todo el ancho de su tarjeta y el tope semanal va abreviado en la tabla de categorías. El tooltip de «Necesario y prescindible» muestra el porcentaje de cada parte. El formulario de categoría se abre más ancho en escritorio, en dos columnas. Con una hoja abierta la página de atrás no se desplaza. `?vista=categorias` abre Movimientos en Categorías. Movimientos filtra por varias categorías a la vez (`?categoria=7,8,9`): las filas agrupadas de la torta («+3 prescindibles») filtran por todas las suyas y en el celular los chips se suman; el filtro por categoría se aplica en el navegador sobre los movimientos del mes. Se vuelve atrás con 2.8.0 (`6f48c99`); la tabla nueva queda sin uso. |
| 2.8.0 | 2026-12-08 | Celular: los filtros van en una hoja desde abajo (Movimientos, el gráfico de Inicio y los cupos semana a semana; en Movimientos hasta que aparece la torta del costado, 1100px) y las pestañas de la cabecera ocupan todo el ancho en partes iguales. En Inicio, tocar un pago o cobro programado (fuera del círculo) abre el fijo para editarlo. La proyección de Plan › Resumen usa el ritmo del gasto variable de las últimas 4 semanas, crucen o no de mes, en lugar del del mes en curso: un gasto grande a principio de mes ya no se multiplica por los días que faltan. Texto del ahorro proyectado más claro. La tarjeta del cierre del mes anterior es más baja: una cruz para ocultarla y «Ver ‹mes›» como enlace. Sale el modo compacto de la torta. Sin cambios en la base. Se vuelve atrás con 2.7.0 (`b233839`). |
| 2.7.0 | 2026-11-05 | Plan › Resumen (pestaña nueva, la primera de Plan): «Ahorro según el plan» (ingresos esperados menos fijos, cupos y presupuestos) y «Ahorro proyectado» (ingresos menos lo gastado y lo que se espera gastar a este ritmo; los primeros 4 días se proyecta con el plan), y el plan contra lo gastado acumulado día a día en barras o líneas, con la proyección punteada desde hoy y en rojo lo que pasa por encima del plan (endpoint `/api/plan`). El gráfico pasa a un componente compartido (`Grafico.jsx`) con Inicio. Texto más corto cuando sobra cupo. Se vuelve atrás con 2.6.1 (`a875e67`). |
| 2.6.1 | 2026-11-05 | Cupos: lo que se pasan una semana se descuenta entero de la siguiente, aunque antes les haya sobrado (lo que sobró ya fue al ahorro y no tapa excesos). El arrastre es solo el de la semana anterior; si la deuda supera el cupo, la semana queda en $ 0 y lo que falta sigue a la próxima. Los textos dicen siempre «la semana pasada». Se vuelve atrás con 2.6.0 (`039ac5d`). |
| 2.6.0 | 2026-11-04 | Cupos semanales por categoría: una categoría de gasto tiene presupuesto mensual o cupo por semana (de lunes a domingo, recortada al mes). Lo que se pasan una semana se descuenta de la siguiente y lo que sobra va al ahorro (no se suma para gastar); el arrastre vuelve a cero cada mes. Inicio muestra los cupos de la semana y resta lo que queda de ellos de lo que les queda en el mes (`reservado_cupos` en `/api/resumen`). Sección nueva «Plan» en el menú, con dos pestañas: Fijos (antes en el menú; `/fijos` redirige a `/plan/fijos`) y Cupos (`/plan/cupos`: lo que aportan al ahorro contra el objetivo, la semana en curso, cada semana del mes y el alta y edición de cupos; endpoint `/api/cupos`). Gráfico de Inicio en barras (por defecto) o líneas, con períodos de 30 días y del mes (gasto de cada día sin los fijos, con promedio; endpoint `/api/diario`) además de 6 y 12 meses. La torta aparece en Movimientos en el celular (compacta, filtra por categoría) en lugar de los chips. 213 íconos de categoría agrupados por tema. Tabla nueva `cupos_semanales` (se crea sola, sin ALTER). Se vuelve atrás con 2.5.1 (`995de78`); la tabla nueva queda en la base sin molestar. |
| 2.5.1 | 2026-10-27 | Sin cambios en la app. README de presentación con capturas (celular y escritorio, claro y oscuro, con datos inventados en `docs/capturas/`) y decisiones técnicas; lo técnico pasa a `docs/DESARROLLO.md`. Se quita `docs/propuestas.html`. CI en GitHub Actions (tests del backend, lint y build del frontend, build de la imagen) y borrado automático de ramas mergeadas. Licencia MIT. Rama principal: `main` (antes `master`). |
| 2.5.0 | 2026-10-26 | Solo interfaz: buscador y chips de categoría en Movimientos (el filtro de categoría queda en la URL `?categoria=`), la torta de Inicio lleva a Movimientos filtrado, pastilla para los montos en dólares, «Pagos y cobros» con contador de pendientes y los registrados desde el encabezado, nombres en dos renglones en lugar de cortarse, calendario con semanas completas y fin de semana marcado, Inicio en grilla 2×2 pareja y atajos de teclado (C carga, H vuelve a hoy, Alt + ←/→ cambia de mes). Propuestas de diseño en `docs/propuestas.html`. Se vuelve atrás con 2.4.1 (`2811af3`). |
| 2.4.1 | 2026-10-26 | Inicio en escritorio en dos columnas parejas (el mes y la evolución; la torta con su lista al lado y los pagos y cobros debajo). Las tarjetas que llenan la columna miden lo que su contenido en lugar de estirarse. Fijos: columnas de categoría y estado sin repetir el detalle. Los montos de las cifras no se parten. Se vuelve atrás con 2.4.0 (`6d808c7`). |
| 2.4.0 | 2026-10-26 | Solo interfaz: un único formulario para movimientos y fijos («Ahora», «Mensual», «En cuotas», «Más adelante»), categoría en un desplegable con ícono y color, almanaque para fechas y días del mes. En escritorio la página no se desplaza: Inicio en tres columnas (dos hasta 1400px) con Pagos y cobros a la vista, la libreta y las listas largas con su propia barra; las filas tipo tabla se adaptan al ancho de su tarjeta. Tema y cuenta al pie de la barra lateral. Barras de desplazamiento en color. Calendario .ics y calendarios externos desactivados por flag. Se vuelve atrás con 2.3.0 (`e6310a6`). |
| 2.3.0 | 2026-10-26 | Compras en cuotas (carga rápida «En cuotas» y Fijos; cada vencimiento muestra «3/12» y el plan termina solo), ritmo del presupuesto en la torta («A este ritmo llegan a…»), tarjeta de cierre del mes anterior en la primera quincena, calendarios (el de la app como `.ics` para el teléfono y eventos de calendarios iCal externos), copia de seguridad (base completa y CSV) e ícono `savings` de Material Symbols. Columna nueva `programados.cuotas` (en una base existente: `ALTER TABLE programados ADD COLUMN cuotas INTEGER`) y tabla `calendarios_externos` (se crea sola). Dependencias nuevas: `icalendar`, `recurring-ical-events`, `tzdata`. Se vuelve atrás con 2.2.0 (`89eb2a2`). |
| 2.2.0 | 2026-10-26 | Solo interfaz (un commit, se revierte entero): íconos (Lucide) en lugar de emojis, marca nueva, tema claro/oscuro/sistema, alta y edición de categorías dentro de Movimientos, filas con más columnas en escritorio, la torta reemplaza a «En qué se fue» (con presupuestos y «Ver todas»), próximos 7 días en el calendario y escala de espacios única. Las categorías guardan el nombre del ícono (`shopping-cart`) en lugar de un emoji. Se vuelve atrás con `783d2a0`. |
| 2.1.1 | 2026-10-26 | Endpoint `/api/proximos` (pagos pendientes y eventos de los próximos días). |
| 2.1.0 | 2026-10-25 | Gráfico de torta (reparto del gasto por categoría, filtra Movimientos en escritorio) y de líneas (ingresos, gastos y ahorro de 6 o 12 meses, endpoint `/api/evolucion`). Escritorio a dos columnas en todas las secciones; el calendario muestra los nombres en cada día. Nuevos colores por defecto de categorías. Se vuelve atrás con 2.0.0 (`2e30a41`). |
| 2.0.0 | 2026-10-25 | Reescritura completa: hogar compartido, carga rápida, pagos programados (mensuales y únicos), resumen del mes con objetivo de ahorro, calendario, sueldos. Un solo servicio (FastAPI sirve el frontend). Base nueva, sin migrar datos. Se vuelve atrás con 1.1.0 (`c7d5f08`), que es otra base y otro esquema de servicios. |
| 1.1.0 | 2026-10-25 | Solo SQLite (sin Alembic ni Postgres). Mascota desactivada por flag. |
| 1.0.0 | — | Versión con Postgres + Alembic. |

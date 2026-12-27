# Plan: lo del mes en el grupo (crédito, cuotas y fijos)

> Propuesta del 27/12/2026, a validar por Facu. Es solo análisis: no hay código ni migración, y no se escribe ninguna sin su OK.
> Completa la etapa 5 de `docs/plan-multiusuario.md`. La base del daily ya está en producción (migración `grupos`), sin ningún grupo creado todavía.

## En corto

- **Crédito y cuotas** entran en lo que ya hay: el mismo gasto del grupo, con la cantidad de cuotas. A cada uno le queda su compra en Cuotas.
- **Los fijos** necesitan algo nuevo: el fijo se guarda una vez en el grupo, con un renglón por cada cambio de monto, y cada uno tiene el suyo en Fijos.
- Cambiar quién paga un fijo, o cómo se divide, **nunca cambia los meses que ya pasaron**.
- Lo que ya está cargado con Agos pasa al grupo desde el mes de arranque. Lo anterior queda en la cuenta de antes, igual que hoy.
- Son dos migraciones que solo agregan. Hay cinco decisiones para Facu, al final.

## Cómo está hoy

Mirado en el respaldo del 27/12/2026, sobre lo que Facu tiene cargado con Agos:

| Qué | Cuánto | Qué implica |
| --- | --- | --- |
| Compras en cuotas en curso | 4: dos que pagó Agos (todas de Facu), una a medias y una toda de Agos | Entran los tres repartos, no solo «a medias» |
| Gastos sueltos que suman en enero | 3 | **También hay que pasarlos**: el plan hablaba solo de cuotas, y quedarían en la cuenta de antes |
| Fijos compartidos | Ninguno | No hay nada que convertir: los primeros nacen en el grupo |

## 1. Compras con crédito, de una vez

**Cómo queda.** Es un gasto del grupo común (`cantidad` 1) que no va al Daily. Cada uno lo ve en Únicos, en el mismo mes.

**El mes** lo pone quien pagó, con el vencimiento de su tarjeta, y se guarda en el gasto: vale para los dos. La otra persona ve el mes y que fue con
crédito, nunca con qué tarjeta. Si después cambia un cierre, lo ya cargado no se corre.

**Si lo carga quien no pagó**, no puede saber la tarjeta. Queda en el Daily del día; cuando quien pagó abre el gasto y elige su tarjeta, pasa solo al mes
del vencimiento, para los dos, y queda en la actividad (decisión 3).

> Ejemplo. El 20/12 Facu compra regalos por $ 96.000 con la Visa, a medias. En diciembre no se mueve nada. El 1 de enero cada uno suma $ 48.000 en
> Únicos y Agos le debe $ 48.000 más.

**En la base:** una columna nueva, `gastos_de_grupo.con_credito`. No se puede deducir del mes: con la tarjeta de Mercado Pago, una compra puede vencer
el mismo mes, y un hotel en efectivo tampoco va al Daily.

## 2. Cuotas

**Cómo queda.** `gastos_de_grupo.cantidad` pasa a usarse: `total` es la compra entera, `mes` es el de la primera cuota y `partes`, la parte de cada uno del
total. La fila de cada uno es un plan en `planes_de_cuotas`, con `gasto_id` y `mi_parte`, como en `movimientos`.

- **Saldo:** suma solo las cuotas que ya vencieron, de a una por mes. El total nunca entra de golpe.
- **Pasar de una vez a cuotas** (o al revés) mueve la fila de tabla y conserva el id, el medio, la nota y el origen. Así un pago de Mercado Pago «en 6
  cuotas» se divide al confirmarlo y no vuelve a llegar.
- **Quién pagó la primera paga todas:** la compra está en su tarjeta.

**Los centavos.** Si cada uno redondea por su lado su parte de cada cuota, como hace hoy el motor con `mi_parte`, puede no cerrar. En una simulación con
200.000 compras al azar no cerró en casi 3 de cada 10.

> Ejemplo. $ 100.000 en 3 cuotas a medias: la primera es de $ 33.333,34 y las otras dos, de $ 33.333,33. La mitad de $ 33.333,33 redondea a $ 16.666,67
> para los dos, y sumadas dan un centavo de más.

Propuesta: la parte de quien no pagó se divide en cuotas, y quien pagó se queda con lo que falta de cada una. En la misma simulación cerró siempre, cuota por
cuota y en el total. Vale solo para lo del grupo: lo demás no cambia ni un centavo.

## 3. Fijos

Un fijo no tiene un total: tiene un monto que cambia. Por eso no entra en `gastos_de_grupo`.

**Tablas nuevas**

| Tabla | Qué guarda |
| --- | --- |
| `fijos_de_grupo` | Concepto, moneda, día, en qué meses cae, desde y hasta cuándo, `version` y `borrado_at` |
| `montos_de_fijo` | Un renglón por cambio: desde qué mes, si es «solo ese mes», el total, **quién lo paga** y la parte de cada uno |

La fila de cada uno sigue en `fijos` (con `grupo_fijo_id`) y sus montos en `fijo_montos`, con una columna nueva, `mi_parte`. Así Gasto del mes, Fijos y
Dashboard lo leen de donde siempre.

**Quién lo paga y cómo se divide van en cada renglón, no en el fijo.** Hoy están en el fijo, y cambiarlos reescribe todos los meses: para lo personal no se
nota, porque tu parte casi siempre es la misma, pero en el grupo daría vuelta el saldo.

> Ejemplo. Internet sale $ 32.000 a medias y lo paga Agos en enero y febrero: Facu le debe $ 32.000. Desde marzo lo paga Facu. Si el cambio pisara todo,
> enero y febrero quedarían como pagados por Facu y el saldo saltaría $ 64.000. Con un renglón nuevo desde marzo, enero y febrero no se tocan.

Con eso también sale «este mes lo pagó el otro», que va a ser común si quien debe paga lo que sigue: es un renglón de «solo este mes».

**Qué es de los dos y qué es de cada uno**

- De los dos: concepto, monto, moneda, día, meses, quién paga y cómo se divide.
- De cada uno: medio, MODO, «Sumar todos los pagos del mes» y el grupo (Internet puede ser Vivir solo para uno y Recurrentes para el otro).

**El monto que llega solo.** Hoy el Worker escribe directo en `fijo_montos`, y la otra persona no se enteraría. Pasa a hacerlo con una función que cambia
el renglón del grupo y el de los dos a la vez:

- Solo si ese mes lo pagás vos. Si según el grupo lo pagaba la otra persona y el pago salió de tu cuenta, va a Confirmaciones con una nota: puede ser que
  este mes lo hayas pagado vos, y eso lo decidís vos.
- Siguen los controles de hoy: más del doble, menos de la mitad o un segundo pago van a Confirmaciones.
- Los que suman varios pagos (Peaje) suman en la misma transacción, también para la otra persona.
- Sube la versión y queda en la actividad: «Internet de enero quedó en $ 34.000».

**Un fijo tuyo que ya existía** pasa al grupo sin perder sus aumentos ni sus reglas de pago. Los meses anteriores quedan con la parte que tenían.

**Queda afuera por ahora:** un fijo con contrato de alquiler. El contrato es de una sola cuenta y ajusta el monto por su lado. Hoy no hay ninguno compartido.

**Cuándo suma al saldo:** el día 1 de cada mes, se haya pagado o no, como en el canvas.

## 4. Lo que ya está cargado con Agos

Al armar el grupo se elige el mes de arranque. Una lista muestra lo que hay con esa persona de ese mes en adelante (cuotas en curso y gastos sueltos), ya
marcado, y pasa todo junto.

- Tu fila es la misma: conserva id, medio, nota y origen. A Agos se le crea la suya, con el mismo número de cuota.
- **La cuenta de antes** sigue contando las cuotas anteriores al arranque, y el grupo, las que siguen: ninguna cuenta dos veces ni desaparece. Para eso el
  plan guarda hasta qué mes contó allá (`antes_hasta`, vacío si nació en el grupo).
- Desde ese momento, lo que cargues con Agos va siempre al grupo. Si no, habría dos saldos.
- El saldo que tenga la cuenta de antes no pasa: el grupo arranca en cero (ya decidido). Lo que falte se salda ahí.

> Ejemplo. Una heladera de $ 900.000 en 12 cuotas a medias, desde octubre, y el grupo arranca en enero. Octubre, noviembre y diciembre (3 de $ 37.500 que
> te debía Agos) quedan en la cuenta de antes. En enero entra al grupo la 4/12, con otros $ 37.500. Faltan ocho más, una por mes.

## 5. Que cada pantalla sume una sola vez

| Pantalla | De dónde lee | Qué cambia |
| --- | --- | --- |
| Gasto del mes, Dashboard | `movimientos`, `planes_de_cuotas`, `fijos` propios | Solo cómo se saca tu parte de una cuota y de un fijo |
| Cuotas, Fijos | Sus tablas | Lo mismo |
| Daily | `movimientos` con `es_daily` | Nada |
| Grupo | Las tablas del grupo | Cuenta nueva, por mes (abajo) |
| Cuenta de antes | Las tablas propias | Saltea lo del grupo: un plan, solo desde el arranque |

Las pantallas propias nunca leen las tablas del grupo, y el grupo nunca lee las propias. Por eso no hay de dónde sumar dos veces. Tu parte de un fijo se
calcula hoy en seis archivos: pasa a una sola función del motor.

**La cuenta del grupo cambia de forma.** Hoy `cuentaDelGrupo` da el acumulado; la pantalla pide un mes. Para el mes elegido da lo que venía, el daily y lo
del mes (con cuotas, crédito, fijos, pagos entre los dos y lo que venía), y cuánto pagó cada uno. Con el diciembre del canvas tiene que dar:

| | Pagó Facu | Pagó Agos | Mueve el saldo |
| --- | --- | --- | --- |
| Daily | $ 189.000 | $ 241.200 | − $ 26.100 |
| Del mes | $ 217.000 | $ 84.800 | + $ 66.100 |
| **Saldo** | | | **Agos te debe $ 40.000** |

Los dólares siguen con su saldo aparte.

## 6. Editar, borrar, deshacer y permisos

Mismo criterio que el daily: todo por funciones, junto o nada, con control de miembro y de versión.

| Función | Qué hace |
| --- | --- |
| `guardar_gasto` (se rehace) | Suma cantidad de cuotas, crédito y el plan que ya existía. `borrar_gasto`, `sacar_del_grupo`, `restaurar_gasto` y `ligar_pago` aprenden de planes |
| `guardar_fijo` | Alta y cambios. Recibe todos los renglones, como quedan. Para deshacer se mandan los de antes |
| `terminar_fijo` | Borrar un fijo que ya sumó: deja de sumar desde un mes y lo pasado queda, como hoy. Con el mes vacío, vuelve a sumar |
| `borrar_fijo`, `restaurar_fijo` | Solo para uno que nunca sumó. Papelera de los dos, 7 días |
| `sacar_fijo_del_grupo` | Desde un mes queda todo de quien lo paga; lo pasado no se toca |
| `poner_monto_de_fijo` | Solo el Worker |

- **Cambiar una fila del grupo por afuera** se rechaza también en `planes_de_cuotas`, `fijos` y `fijo_montos`; se deja lo que es de cada uno.
- **Cuotas:** cambiar el total o la cantidad recalcula también las que ya pasaron, como hoy, y el saldo se mueve. Queda en la actividad.
- **Pruebas:** intrusos en cada tabla y función nueva, una cuenta que intenta usar el fijo o el plan de otra, el Worker con un fijo del grupo, versión vieja,
  y cada caso visto desde las dos cuentas: alta, cambio, borrar y deshacer. La consulta de control compara también planes y fijos.

## Riesgos

| Riesgo | Qué se hace |
| --- | --- |
| Agos borra un fijo que paga Facu y se pierden sus reglas de pago (se borran en cascada, y la papelera guarda solo lo que borra el dueño) | La función las guarda ella misma. Con su prueba |
| El Worker escribe un monto por el camino viejo y las dos cuentas quedan distintas | La base lo rechaza: el error se ve en Sistema en lugar de quedar mal en silencio. Worker y migración salen juntos, antes de que haya fijos en el grupo |
| Cambia «tu parte» de lo que no es del grupo | Con las columnas nuevas vacías la cuenta es la de hoy. Se compara Gasto del mes de todos los meses, antes y después, sobre el respaldo |
| Lo que pasa al grupo queda en las dos cuentas o en ninguna | Prueba: cuenta de antes más grupo da lo mismo que la cuenta de hoy, mes a mes |
| `restaurar` y `sumar_pago`, que se usan todos los días, se reemplazan | Lo que no es del grupo sigue por el mismo camino, con las pruebas que ya hay |
| Una app guardada de antes llama a `guardar_gasto` como estaba | Los datos nuevos son opcionales. Hoy ninguna pantalla la usa |

**Volver atrás:** las columnas y tablas nuevas quedan vacías sin molestar. Un grupo se puede dejar de usar sacando cada cosa: queda en la cuenta de quien pagó.

## Alternativas

| Para | Opción | Por qué no |
| --- | --- | --- |
| Fijos | Un gasto del grupo nuevo cada mes, que arma el Worker | No se ven los meses que vienen, depende de que la tarea corra, y un cambio de monto no llega a lo ya armado |
| Fijos | Usar `gastos_de_grupo` con «todos los meses» | Tiene un solo total y un solo pagador: es justo lo que cambia |
| Fijos | Cortar el fijo y empezar otro en cada cambio de pagador | Se pierde «Subió 14 %» y hay que mudar reglas y pagos. «Este mes lo pagó el otro» pediría tres fijos |
| Cuotas | Un gasto suelto por cuota | 12 filas para editar o borrar juntas, y Cuotas no las reconocería |
| Lo ya cargado | Cargarlo de nuevo en el grupo | El plan ya lo descarta, y se pierde el vínculo con el pago |

**Recomendado: la opción descripta en cada punto.** Es la que deja las pantallas casi como están y no reescribe meses pasados.

## Etapas

Cada una termina con tests, build y lint. Las que llevan migración frenan antes de producción: respaldo, ensayo y OK de Facu. Todas en Opus.

1. **Motor, sin base.** Tu parte de una cuota y de un fijo en una sola función, y la cuenta del grupo por mes. Hecho: da el diciembre y el enero del canvas, y
   Gasto del mes no cambia en ningún mes del respaldo.
2. **Crédito y cuotas.** Primera migración, funciones y capa de datos. Hecho: los ejemplos de los puntos 1 y 2, desde las dos cuentas.
3. **Fijos.** Segunda migración, funciones, capa de datos y Worker. Hecho: el ejemplo de Internet, y un pago de Mercado Pago que cambia el monto de los dos.
4. **Pasar lo ya cargado.** La lista y el pase. Hecho: sobre una copia del respaldo, las 4 compras y los 3 gastos pasan y las cuentas cierran mes a mes.
5. **Contrato para las pantallas,** en `docs/plan-multiusuario.md`, y recién ahí las pantallas.

La 1 no toca la base. La 2 y la 3 dependen de la 1 y no entre sí, pero van una después de la otra: escriben los mismos archivos. La 4 necesita la 2.

## Falta en el canvas

- La lista para pasar lo que ya está cargado, al armar el grupo.
- En el panel de un fijo: quién lo paga este mes o de acá en adelante. Hoy «Cuándo cambia» aparece solo al cambiar el monto.
- La etiqueta de un gasto que no es daily, ni crédito, ni cuota, ni fijo (decisión 5).

## Decisiones para Facu

1. **¿Desde qué mes arranca el grupo?** Recomiendo el mes en que salga a producción, y no antes. Con enero pasan 4 compras en cuotas y 3 gastos sueltos. Con
   diciembre pasarían además 7 gastos del daily, que ya están en la cuenta de antes.
2. **Si cambia quién paga un fijo, ¿vale solo de ahí en adelante?** Recomiendo que sí, siempre, con la opción «solo este mes». Es el ejemplo de Internet: si no,
   el saldo salta $ 64.000.
3. **Si vos cargás algo que pagó Agos con crédito, ¿adónde va?** Recomiendo que al Daily de hoy, y que pase a su mes cuando ella elija la tarjeta. Por ejemplo, un
   supermercado de $ 80.000 suma $ 40.000 a tu Daily de diciembre y, cuando Agos dice que fue con la Visa, pasa a Únicos de enero. La otra opción es que
   el panel te pregunte «¿Fue con crédito?» y lo mande al mes que viene.
4. **Cuando Mercado Pago cambia el monto de un fijo dividido, ¿le cambia solo también a Agos?** Recomiendo que sí, y que quede en la actividad. Si Internet pasa de
   $ 32.000 a $ 34.000, la parte de cada uno pasa de $ 16.000 a $ 17.000 sin que nadie confirme.
5. **¿Cómo se llama en Del mes un gasto que no es ninguno de los tres?** Un hotel de $ 120.000 en efectivo, por ejemplo. Recomiendo la etiqueta «Único», como en
   Gasto del mes.

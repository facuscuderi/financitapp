# Plan: lo del mes en el grupo (crédito y cuotas)

> Decidido con Facu el 27/12/2026. Completa la etapa 5 de `docs/plan-multiusuario.md`. La base está escrita y probada en local
> (migración `grupo_cuotas`): **falta su OK para aplicarla en producción**.

## Qué decidió Facu

1. **El grupo arranca en diciembre de 2026.** Lo que ya está cargado con Agos lo pasa Claude; el resto lo ajusta él.
2. **«Del mes» lleva solo dos cosas:** únicos del mes (lo que todavía no se pagó, como el crédito) y cuotas. La etiqueta es «Único».
3. **Agos no va a tener sus tarjetas cargadas.** Cuando pagó ella, Facu elige en el panel si va al Daily o a Del mes.
4. **Fijos divididos: después.** Casi no hay. Si cambia quién paga uno, vale de ahí en adelante, y el monto que llega solo cambia para los dos.

## Cómo se carga

Un solo campo nuevo en el panel, «Va a», con dos opciones: **Daily** y **Del mes**.

| Quién pagó | Qué hace el panel |
| --- | --- |
| Vos, con una tarjeta de crédito tuya | No pregunta: va a Del mes, en el mes en que vence tu tarjeta |
| Vos, con saldo o efectivo | No pregunta: igual que hoy |
| Agos | Pregunta «Va a»: arranca en Daily. En Del mes, el mes arranca en el que viene y se puede cambiar |
| Cualquiera, en cuotas | No pregunta: va a Del mes. Si pagó Agos, la primera cuota arranca en el mes que viene y se puede cambiar |

Si Agos carga algo que pagó ella, el panel es el mismo: sin tarjetas cargadas, también le pregunta.

> Ejemplo. El 28/12 Agos paga $ 80.000 del súper con su tarjeta. Facu lo carga, elige Agos y «Del mes»: queda en enero como Único. En diciembre no se
> mueve nada; en enero cada uno suma $ 40.000 y Facu le debe $ 40.000 más.

En la base no hace falta nada para esto: es `es_daily` y `mes` del gasto. La otra persona no ve con qué tarjeta fue.

## Cuotas

`gastos_de_grupo.cantidad` pasa a usarse: `total` es la compra entera, `mes` el de la primera cuota y `partes`, la parte de cada uno del total. La fila de
cada uno está en `planes_de_cuotas`, con `gasto_id` y `mi_parte`, en lugar de `movimientos`.

- El saldo suma una cuota por mes, nunca el total de golpe.
- Si un gasto pasa de una vez a cuotas (o al revés), la fila se muda de tabla con su id, medio, nota y origen.
- Un pago del banco en cuotas que se borra del grupo vuelve a Confirmaciones entero, como llegó.
- Quien pagó la primera paga todas. En cuotas no hay «Solo mío».

**Los centavos.** Si cada uno redondea su parte de cada cuota puede no cerrar: la mitad de $ 33.333,33 da $ 16.666,67 para los dos. Por eso la parte de quien
no pagó se divide en cuotas, y quien pagó se queda con lo que falta de cada una (`parteDeCadaCuota`). Entre dos cierra siempre.

## Lo que ya está cargado con Agos

`npm run arrancar-grupo -- 2026-12 "<nombre>"` arma el grupo y pasa todo junto, o nada. Sin `aplicar` solo lo ensaya sobre el último respaldo.

- Pasan 7 gastos del Daily y 3 únicos de enero, y 4 compras en cuotas. Son las mismas filas; a Agos se le crean las suyas.
- **La cuenta de antes** sigue con las cuotas hasta noviembre (`planes_de_cuotas.antes_hasta`) y el grupo cuenta desde diciembre. En el ensayo, tu gasto y la
  suma de los dos saldos dan lo mismo que hoy en los 30 meses mirados, sin un centavo de diferencia.
- Quedan en la cuenta de antes el saldo que venía y lo que se pasaron, también el pago del 1/12.
- **Se corre recién cuando estén las pantallas del grupo.** Antes, esos gastos dejarían de verse en Compartido y no habría dónde editarlos.

## Que cada pantalla sume una sola vez

Gasto del mes, Cuotas, Dashboard y Daily leen solo las filas propias; el grupo, solo las suyas. No hay de dónde sumar dos veces. Tu parte de una cuota sale
siempre de `miParteDeCuota`.

`cuentaDelGrupo(datos, yo, mes, moneda)` da lo que pide la pantalla: `saldo`, `venia` (con cuánto terminó el mes anterior), `daily` y `delMes` (cada uno con
su efecto y cuánto pagó cada miembro), `pagos` y las `lineas` del mes, con su `cuota` si es una.

## Editar, borrar y permisos

El mismo criterio que el daily: todo por funciones, con control de miembro y de versión, papelera de los dos y actividad. Directo se cambia solo el medio,
MODO y la nota. Probado también con intrusos y desde las dos cuentas. Cambiar el total o la cantidad recalcula las cuotas que ya pasaron.

## Lo que falta, en orden

1. **OK de Facu y aplicar la migración `grupo_cuotas`.** Solo agrega: ninguna fila cambia. El código sale en el mismo momento, porque pide las columnas nuevas.
2. **Pantallas**, con el canvas: «Va a» en el panel, la etiqueta «Único» y sacar Crédito y Fijo de Del mes.
3. **`arrancar-grupo … aplicar`**, con otro OK, cuando las pantallas estén publicadas.

**Volver atrás:** sin grupo creado, las columnas nuevas quedan vacías y no molestan.

## Más adelante: fijos divididos

Hoy no hay ninguno con Agos, así que no se programan ahora. Queda la propuesta, por si aparece uno.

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

**Cuándo suma al saldo:** el día 1 de cada mes, se haya pagado o no.

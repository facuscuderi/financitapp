# Plan: multiusuario y grupos

> Aprobado por Facu el 25/12/2026. Hechas las etapas 1, 2 y 3; la 4 está codeada y le falta lo que se anota ahí. Se trabaja sobre el proyecto de Supabase de siempre, sin uno de pruebas (decisión de Facu).

## Qué queremos

- Agos crea su cuenta y tiene sus finanzas e inversiones, privadas: nadie más las ve.
- Facu y Agos comparten un **grupo**, que reemplaza Splitwise. Al cargar o confirmar un gasto se elige «Dividir con» y pasan tres cosas:
  la parte de cada uno entra en su Daily, el gasto entra en el grupo y se mueve el saldo.
- **Un solo saldo**, con el daily y lo del mes juntos. Casi nunca se pasan plata: el que debe paga lo que sigue.
- Lo compartido es de los dos: cualquiera lo edita o lo borra.
- El grupo arranca en cero. Lo de antes no se convierte.
- Hoy son dos personas, pero el modelo sirve para más personas, más grupos y registro abierto.

Ejemplo que tiene que dar bien (y va como test): Facu paga una cena de $ 100.000 a medias y Agos le debe $ 50.000. Al otro día Agos paga
$ 20.000 a medias: le debe $ 40.000. El Daily de cada uno suma $ 60.000.

## Decisiones de diseño

### El gasto del grupo es la fuente, y cada uno tiene su fila

- **`gastos_de_grupo`** guarda el gasto una sola vez, sin punto de vista: concepto, fecha, total, quién pagó, la parte de cada miembro y
  el mes en que suma.
- **Cada miembro tiene su propia fila en `movimientos`**, ligada a ese gasto. Por eso Daily, Gasto del mes y Movimientos siguen andando
  casi sin cambios, y los permisos de `movimientos` no se abren: cada uno lee solo lo suyo.
- **Compartido** (concepto, fecha, total, quién pagó, partes): lo cambia cualquiera y cambia para todos. **Privado** (medio de pago, MODO,
  nota): queda en la fila de cada uno y el otro no lo ve.
- Descartado: el espejo de una cuenta a la otra (con dos dueños habría que sincronizar en los dos sentidos) y abrir los permisos de
  `movimientos` (las listas no filtran por dueño: lo ajeno aparecería en todas las pantallas).

### Tablas nuevas

| Tabla | Qué guarda |
| --- | --- |
| `grupos` | Nombre, quién lo creó y `desde`, el mes en que arranca: lo anterior no suma |
| `miembros` | Grupo, usuario y nombre. Si alguien borra su cuenta, queda el nombre y el historial del otro no se rompe |
| `gastos_de_grupo` | El gasto, con `cantidad` (1 = una vez; más = cuotas), `mes`, `version` y `borrado_at` |
| `partes` | Cuánto le toca a cada miembro. Las calcula el motor y la base controla que sumen el total |
| `pagos_de_grupo` | Cuando uno le pasa plata al otro. Mueve el saldo, no es gasto |
| `actividad_de_grupo` | Quién cargó, cambió o borró qué: con dos dueños hace falta |
| `invitaciones` | Link de un solo uso, con vencimiento |

En `movimientos`: `gasto_id` (el gasto del grupo) y `mi_parte` (lo que suma a tu gasto; null = la calcula el reparto, como hoy). `mi_parte`
se lee en un solo lugar, `miParteDe` (`src/data/motor.ts`), y lo siguen todas las pantallas. Igual en `planes_de_cuotas`, con lo del mes.

Se guardan las partes, a diferencia del resto de la app: así los dos ven los mismos centavos y más adelante entran porcentajes o montos
exactos sin cambiar la base.

### Cómo se escribe

- Todo cambio compartido va por funciones de la base (`guardar_gasto`, `borrar_gasto`, `restaurar_gasto`): controlan que seas miembro y
  escriben el gasto, las partes, la fila de cada uno y la actividad **todo junto o nada**. Las tablas del grupo no se escriben directo.
- `version`: si Agos lo cambió mientras lo tenías abierto, tu guardado no lo pisa: avisa y trae lo nuevo.
- Sigue siendo instantáneo: la cache cambia en el acto y vuelve atrás si la base rechaza. El otro lo ve al volver a la app o al minuto.

### Saldo

- Lo que pagaste menos tu parte, más o menos los pagos, de todo lo que suma **hasta el mes en curso**. Mismo criterio que hoy usa
  `cuentaAl`.
- Lo del daily suma el día que se paga. Lo de crédito y cada cuota, el mes en que vence: por eso el 1 de cada mes el saldo se mueve solo.
- La pantalla muestra el saldo y, abajo, cuánto viene del daily y cuánto del mes. Pesos y dólares van en una sola cuenta desde el 31/12/2026 (antes, un saldo por moneda).

### Cuotas

- Entran **de a una por mes**: el saldo se mueve solo con la cuota que vence, nunca con el total de la compra.
- En la lista del mes, una fila por cuota con su número (`3/12 Heladera`) y la parte de cada uno. El total, cuánto falta y la última cuota se ven
  al abrirla. «Próximos meses» muestra lo que suma cada mes que viene.
- **Las que ya están en curso con Agos** pasan al grupo con su número de cuota: suman las que vencen desde enero de 2027 y las anteriores
  se dan por saldadas (`gastos_de_grupo.saldado_hasta`): se ven, pero no mueven el saldo. Se editan una sola vez y no hay que cargarlas de nuevo.
- Entran junto con el daily (decisión de Facu, 27/12/2026): no hay un tiempo con dos saldos. La cuenta de antes queda solo como historial.

### Casos que hay que resolver bien

- **Llega de Mercado Pago:** al confirmar con «Con Agos», tu movimiento se liga al grupo y conserva su origen. No se duplica.
- **El pago del otro** entra directo en tu Daily, sin pasar por Confirmaciones.
- **Lo cargan los dos:** si ya hay un gasto del grupo por el mismo monto, con un día de diferencia, avisa antes de guardar.
- **Borrar** lo borra para los dos y queda 7 días en la Papelera de ambos. Si la fila de quien pagó vino del banco, vuelve a sus
  Confirmaciones: la plata salió igual. **Sacar del grupo** lo deja como todo tuyo.
- **«Solo mío»** sigue igual: se aparta y se divide el resto.
- **Repetidos de Mercado Pago** (`worker/salidas.ts`): la fila que te creó la otra persona también cuenta como ya cargada.

### Personas sin cuenta

Agustina y Yami siguen como hoy, en Compartido. Al entrar a un grupo, cada miembro queda ligado a una fila de `personas` del otro, así se lee
«Paga Agos» y «Mitad con Agos». La cuenta vieja con Agos queda como historial y no suma en el grupo: `lineasDe` saltea lo que tiene
`gasto_id`.

### Registro

El registro de Supabase sigue cerrado. Un link de invitación abre «Creá tu cuenta» y el Worker crea el usuario si la invitación vale. Abrirlo a
cualquiera más adelante es sacar ese control, no rehacer nada.

### Mails

- El mail incluido de Supabase solo les escribe a los miembros del equipo del proyecto: a Agos no le llegaría.
- **Ahora: Cloudflare, gratis.** El plan gratis manda solo a direcciones verificadas en la cuenta: Agos y Facu verifican la suya una vez, antes
  del cambio (el SMTP propio reemplaza al de Supabase para todos). Va por SMTP (`smtp.mx.cloudflare.net`, puerto 465). Está en beta y falta
  probar que Supabase lo acepte: si no, Resend.
- **Al abrirlo:** mandar a cualquiera pide el plan pago (US$ 5 por mes, 3.000 mails), que también sube los topes de crons y CPU. Resend gratis
  (3.000 por mes, 100 por día) es la alternativa. Cambiar de uno a otro es cambiar los datos del SMTP.
- Con SMTP propio se puede escribir el mail en español.

## Etapas

Cada una se entrega sola. Opus en las que tocan la base, permisos o producción; las pantallas, Sonnet con la tarea cerrada.

### 1. Respaldo y pruebas ✅ 25/12/2026
- `npm run respaldo` baja toda la base a `datos/respaldos/` y la restaura en una base local para comprobar que sirve. El plan gratis no tiene
  copias: se corre antes de cada migración.
- Los permisos se prueban en una base en memoria armada con las migraciones, con dos usuarios inventados (`scripts/base/`, corre en `npm test`).
- Comprobado: 29 tablas y 26.592 filas volvieron iguales, y la estructura de producción es la de las migraciones.

### 2. Cerrar la seguridad ✅ 25/12/2026
- Toda referencia (medio, persona, fijo, cuenta, plataforma…) es a una fila del mismo dueño: claves compuestas con `owner_id`, y un trigger para
  `reparto_con`. Antes, sabiendo el id, se podía apuntar a la de otra cuenta.
- La papelera es por dueño. La app ya no tiene `truncate` ni los demás permisos que Supabase da solo, tampoco en las tablas que vengan.
- Al catálogo de activos entra solo lo que arma la app. En vez de una función, lo exige la política: no hizo falta tocar el front. Queda para cuando
  se abra el registro: que un ticker inventado no entre (se controla contra el mercado) y un tope de altas por persona.
- Comprobado: 18 pruebas con dos usuarios, ensayo sobre los datos reales sin cambiar ninguna fila y, ya en producción, guardar, borrar y restaurar.

### 3. Sacar lo fijo de Facu ✅ 26/12/2026
- Nombre e inicial del menú desde `perfiles.nombre`; textos del login y de Integraciones.
- La cache guardada lleva el id del usuario. `sesion-dev.mjs` acepta otro mail.
- Binance, Nexo y el atajo siguen siendo solo de `DUENO_ID`, y a los demás no se les muestran.
- Crear plataformas de inversión desde la app. Agos carga sus operaciones a mano.
- **Hecho:** un usuario nuevo recorre todas las pantallas sin errores y sin ver nada de Facu.

Hecho el 26/12/2026: el nombre sale de `perfiles.nombre` («Tu cuenta» si no hay), la cache guardada es de quien la guardó, y Mercado Pago,
Apple Pay, Binance, Nexo y Balanz solo los ve la cuenta del Worker (`src/app/conexiones.ts`). `npm run recorrer` abre todas las pantallas y sus
paneles como un usuario recién creado, sobre una copia local del último respaldo: sin errores y sin nada de Facu.

Las plataformas de inversión se suman desde la carga (`PlataformaNueva` en el canvas); sin ninguna, el modal se abre solo. Donde nunca cargaste un
depósito, una compra trae la plata que le falta: si no, la primera daba cero o no se podía guardar. Una plataforma sumada no se edita ni se borra todavía.

### 4. Cuenta de Agos
- Mails por Cloudflare, invitación, «Creá tu cuenta» y primer uso (nombre y medios de pago). **Canvas antes de codear.**
- Antes de invitarla: `/privacidad` publicada, sin decir que alguien puede ver su plata. La pantalla de aceptación no se le muestra: su plata es
  privada (decisión de Facu, 26/12/2026).
- En `/admin`, sacar de «Necesita atención» el aviso de quien no aceptó: para Agos quedaría para siempre.
- **Hecho:** Agos entra desde su teléfono, crea su passkey y carga un gasto propio.

Validado por Facu en el canvas y codeado el 26/12/2026 (página «Invitar y crear la cuenta»):
- **Se invita desde la ficha de la persona** (Configuración, Personas): su mail y «Mandar invitación». Queda «Con invitación» hasta que la use, y
  se puede copiar el link (para WhatsApp), mandarla de nuevo o cancelarla. Vence a los 7 días. Mientras el registro esté cerrado, invita solo
  quien administra; lo controla el Worker, no la pantalla. La cuenta creada queda ligada a esa ficha: es lo que después usa el grupo.
- **El link crea la cuenta sin otro mail en el medio:** el mail es el de la invitación y no se cambia. El Worker crea el usuario y devuelve la sesión.
  Así, aunque los mails de Cloudflare fallen, Agos entra igual por WhatsApp. El mail sigue haciendo falta para volver a entrar sin passkey.
- **Tres pasos:** nombre (viene de la ficha), passkey (se puede dejar para después) y medios de pago. Una tarjeta pide cierre y vencimiento,
  porque de ahí sale en qué mes suma. Al terminar, el Dashboard en su primer uso.
- **Dos mails en español:** la invitación y el link para entrar.
- Al codear: los tres dibujos nuevos pasan al design system; en los mails, el logo va en PNG (el SVG no se ve en Gmail). En el teléfono va sin el
  dibujo, y en el iPhone la app instalada no comparte la sesión con Safari: por eso conviene que la passkey quede creada en el paso 2.

La cuenta de Agos se creó el 26/12/2026 con el link por WhatsApp, y su passkey quedó registrada en producción. `/privacidad`, publicada el mismo día,
con `privacidad@financitapp.com` redirigida al Gmail de Facu.

**El link para entrar por mail** (activado el 26/12/2026, con el OK de Facu):
- Cuando alguien pide su link, Supabase le avisa al Worker con un pedido firmado (Send Email Hook, `worker/entrada.ts`) y el Worker manda el mail en
  español por el binding `MAILS`, igual que las invitaciones. Está en el plan gratis de los dos y no toca el DNS.
- Se descartó el SMTP de Cloudflare en Supabase: pide dar de alta el dominio en Email Sending (DNS nuevos y DMARC `p=reject`) y un token que puede
  mandar mails a nombre del dominio, y en el plan gratis llega a las mismas direcciones confirmadas.
- `node scripts/mail-de-entrada.mjs` dice cómo está. `activar` pone el secreto, comprueba el Worker y recién ahí cambia Supabase (y sube el tope de 2
  a 10 links por hora). `apagar` vuelve en el acto al mail de fábrica, que solo le llega a Facu. `sumar` agrega en Cloudflare las cuentas que falten.
- Límite: el plan gratis de Cloudflare manda solo a direcciones confirmadas en la cuenta, también las invitaciones. Para abrir el registro hace falta el
  plan pago de Workers, dar de alta el dominio y nada de código nuevo.
- Diseño nuevo de los dos mails, validado por Facu (27/12/2026): el sobre animado arriba y el botón a todo el ancho.
- Las direcciones de Facu y de Agos están confirmadas en Cloudflare (27/12/2026). Facu ya entró con un link; Agos, hasta ahora, solo con su passkey.

Falta:
- Que Agos cargue un gasto propio.

### 5. Grupo: el daily y lo del mes, juntos
**Decisión de Facu (27/12/2026):** lo del mes, que era la etapa 7, se programa con el daily y sale todo junto, porque el saldo suma los dos. En este orden:
1. **Base y motor de lo del mes** (lo que falta de la base): compras con crédito y cuotas, y lo que ya está cargado con Agos desde diciembre.
   Lo que decidió Facu y cómo se carga está en `docs/plan-grupo-del-mes.md`. Los fijos divididos quedan para después.
2. **Pantallas** ✅ 27/12/2026, las del canvas (página «Grupo»). En el celu, Daily y Del mes son dos tabs que se deslizan, el mes va en la barra de arriba y
   Actividad e Historial se abren con la tuerca. Probadas con dos cuentas de muestra (`npm run recorrer -- grupo`); falta el iPhone.

- Tablas, funciones y motor del saldo, con tests. «Dividir con» en Confirmaciones y en la carga.
- Pantalla del grupo: saldo, gastos, actividad, pasarse plata. **Canvas antes de codear.** Va en la pestaña de Agos.
- **Hecho:** el ejemplo de arriba da igual en las dos cuentas, y también editando, borrando y deshaciendo desde las dos. El saldo del 1 de cada mes suma
  lo que vence ese mes, igual para los dos.

**La base del daily y sus funciones.** Aplicada en producción el 27/12/2026 (migración `grupos`), con tests. Se usa por
`src/data/grupo.ts` (cambia la cache en el acto y vuelve atrás si la base rechaza), nunca con `useCambios` ni llamando a la función suelta.

| En el front | En la base | Recibe | Devuelve | Errores propios |
| --- | --- | --- | --- | --- |
| `crearGrupo` | `crear_grupo` | nombre, tu ficha de esa persona, mes de arranque | id del grupo | `sin_cuenta`, `ya_hay_grupo` (cuál) |
| `guardarGasto` | `guardar_gasto` | el gasto (`GastoAGuardar`), tu contexto (`ContextoDelGasto`) y si ya aceptó el aviso de repetido | versión | `repetido` (cuál), `importe`, `mes`, `antes_del_arranque`, `partes`, `cuotas`, `sin_dividir`, `sin_cuenta`, `ya_en_el_grupo` (cuál), `vino_del_banco` |
| `borrarGasto` | `borrar_gasto` | el gasto y tu fila | versión | |
| `sacarDelGrupo` | `sacar_del_grupo` | el gasto y tu fila | versión | `sin_cuenta` |
| `restaurarGasto` | `restaurar_gasto` | id | versión | `vencido`, `pago_ya_usado` |
| `ligarPago` | `ligar_pago` | tu fila del grupo y el pago que llegó | nada | `no_pagaste`, `importe`, `ya_en_el_grupo` |
| `guardarPago` | `guardar_pago` | el pago (`PagoAGuardar`), cómo estaba y lo tuyo de ese pago | versión | `importe`, `partes`, `antes_del_arranque` |
| `borrarPago`, `restaurarPago` | `borrar_pago`, `restaurar_pago` | el pago; el id | versión | `vencido` |

- Cualquiera puede dar `no_encontrado` (no existe o no sos del grupo: no dice cuál), `borrado` y `version`, con la que hay ahora en `detalle`.
  Llegan como `FallaDeGrupo` (`codigo`, `detalle`); lo que no está en la lista, sin red incluido, es `no_se_pudo`. El texto lo pone la pantalla.
- **Deshacer:** lo nuevo se borra, lo borrado o sacado se restaura, y un cambio se guarda otra vez como estaba. Siempre con la versión que devolvió la
  función: la fila de la cache puede tener la anterior hasta que se revalida.
- **Partes:** `dividirEnGrupo(total, quién pagó, entre quiénes, solos)`. Al editar van también los `solo` de los demás (`partes.solo`), o se pierden.
- **Un movimiento o una compra en cuotas que ya existe** (por confirmar o cargado) va en `mia`: se liga y conserva su id y su origen. Si el aviso `repetido` dice que ya
  lo cargó la otra persona y lo pagaste vos, «es el mismo» es `ligarPago`.
- **Lo tuyo** (medio, MODO, nota) va siempre completo en `guardarGasto`; si solo cambia eso, no sube la versión ni deja actividad.
- **Lo tuyo de un pago** (`mis_pagos_de_grupo`, `consultas.misPagosDeGrupo`): en qué cuenta entró o de cuál salió, y tu nota. La otra persona no lo ve, ni
  en la actividad. Va siempre completo en `guardarPago`; si solo cambia eso, no sube la versión ni deja actividad.
- **Crear el grupo desde la app** (`OfrecerGrupo`, en la pestaña de esa persona): solo con alguien que tiene cuenta y con quien no haya nada compartido cargado sin `gasto_id`, porque quedaría en dos
  lugares. El de Agos lo crea `arrancar-grupo`.
- **Leer:** `consultas.grupos`, `miembros`, `fichasDeMiembros`, `gastosDeGrupo`, `partesDeGrupo`, `pagosDeGrupo`, `historialDeGrupo` y `actividadDeGrupo`. Tu miembro sale
  de `miMiembro`; el saldo, de `cuentaDelGrupo` (saldo, lo que venía, daily, del mes, pagos, historial y líneas de un mes), que con `cambio` junta las dos monedas.
- **`enGrupo(fila)`** dice si un movimiento o un plan de cuotas es del grupo. Con `gasto_id` y sin `mi_parte` es una fila suelta: el gasto se borró o se sacó, y es solo tuya.
- **Lo que hay que tocar en las pantallas:** editar y borrar una fila con `enGrupo` va por estas funciones (directo da `del_grupo`; solo medio, MODO y
  nota se pueden cambiar así). `src/app/papelera.ts` suma `pagos_de_grupo`, igual que `pagos_entre_personas`. No dejar borrar la ficha de alguien
  del grupo.
- El grupo lo crea quien invitó, y a la otra persona le aparece sin aceptar nada: alcanza para dos que se conocen, a revisar si se abre el registro.
- **Cuotas** (migración `grupo_cuotas`, en producción desde el 27/12/2026): `cuotas` en `GastoAGuardar`, sin Daily ni «Solo mío». Tu fila es un plan (`esPlan`), y tu
  parte de cada cuota sale de `miParteDeCuota`.

### 6. Arranque real
- **Cargado el 27/12/2026** con el OK de Facu. Falta que los dos lo usen y dejen Splitwise.
- Arranca en diciembre de 2026 con lo que ya está cargado con Agos y el historial de Splitwise hasta noviembre (`npm run arrancar-grupo`, ver
  `docs/plan-grupo-del-mes.md`).
- **Hecho:** los dos saldos coinciden y dejan de usar Splitwise.

### 7. Lo que viene
- La vista de los próximos meses, como la de Compartido hoy. El resto de lo del mes pasó a la etapa 5.

### Más adelante, si se abre a otros
Grupos de tres o más, porcentajes, registro abierto, borrar la cuenta, términos y privacidad, y plan pago. No se construye ahora; el modelo no lo
impide.

## Riesgos y cómo volver atrás

| Riesgo | Qué se hace |
| --- | --- |
| Una migración daña datos | Primero en la base local, cargada con el respaldo del día, y recién después en producción. Las tablas y columnas nuevas solo se agregan |
| Una función escribe en la cuenta equivocada | Es lo más delicado: solo toca filas con ese `gasto_id`, de miembros del grupo, con tests de intrusos |
| La fila de uno se separa del gasto | Se escriben juntas, y una consulta de control compara partes, filas y saldo |
| El Daily de Facu sube | Es esperado: suma su parte de lo que paga Agos, que hoy no entra |
| Hay que apagarlo | Se oculta «Dividir con». Las filas propias quedan como gastos comunes con su `mi_parte`; el grupo se borra sin tocar lo anterior |
| Borrar un usuario de Auth | Borra todos sus datos: nunca a mano sin respaldo |

## Para Mercado Pago y otros bancos

- Pueden arrancar después de la etapa 4. Hasta que Agos conecte lo suyo, carga a mano lo que paga ella.
- Un pago que llega se divide igual venga de donde venga: el grupo no sabe de bancos.

## Cruce con el panel de administración

La plata de Agos es privada: Facu ve solo lo que cargan en el grupo (decisión de Facu, 26/12/2026). La opción de aceptar que un administrador la vea, que
prevé `docs/plan-admin.md`, no aparece en su cuenta. La base ya lo cumple: sin una aceptación, las funciones `admin_*` no dan plata, solo cuánto usa la
app. Las tablas del grupo no abren nada más: el resto de su cuenta sigue cerrado.

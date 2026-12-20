# Atajo de iOS: Apple Pay → «A confirmar»

Cada vez que pagás con Wallet (Apple Pay), una automatización de Atajos manda el pago a Financitapp. Aparece en
**A confirmar** con el comercio, el monto, la tarjeta y el mes en que suma; vos decidís de quién es.

Se arma una sola vez en el iPhone, en 5 minutos.

## 1. Copiá el token

El atajo se identifica con un token personal largo. Es una contraseña: no lo compartas ni lo pegues en otro lado.

En la Mac, en la carpeta del proyecto (`~/Documents/Proyectos/financitapp`):

```bash
grep '^ATAJO_TOKEN=' .dev.vars | cut -d= -f2- | pbcopy
```

Queda copiado. Con el mismo Apple ID en la Mac y el iPhone, el portapapeles universal lo pasa solo: en el iPhone
se pega con «Pegar» (paso 3). El de `.dev.vars` es el mismo que tiene el Worker en producción.

## 2. Creá la automatización

1. Abrí **Atajos** → pestaña **Automatización** → **+** (o «Nueva automatización»).
2. Elegí **Transacción** (la de Wallet).
3. **Tarjetas:** marcá todas las tuyas (Visa Santander, Mastercard MP, Amex…). Dejá **Comercio** y
   **Categoría** en «Cualquiera».
4. Elegí **Ejecutar inmediatamente** (no «Ejecutar tras confirmación») y apagá **Notificar al ejecutar** si no
   querés el aviso de iOS en cada pago. → **Siguiente**.
5. Tocá **Nuevo atajo en blanco**.

## 3. Las acciones del atajo

**Acción 1: Formatear fecha**

- Buscá la acción **Formatear fecha**.
- Fecha: **Fecha actual**.
- Formato de fecha: **ISO 8601**, con **Incluir hora** prendido.

**Acción 2: Obtener contenido de URL**

- Buscá la acción **Obtener contenido de URL**.
- URL: `https://financitapp.facundoscuderi00.workers.dev/api/atajo`
- Tocá la flecha (**Mostrar más**):
  - **Método:** `POST`.
  - **Encabezados** → **Añadir nuevo encabezado**:
    - Clave: `Authorization`
    - Texto: `Bearer ` (con el espacio) y pegá el token. Queda `Bearer abc123…`.
  - **Cuerpo de la solicitud:** **JSON**. Sumá cuatro campos, todos de tipo **Texto**:

    | Clave | Valor (variable) |
    | --- | --- |
    | `comercio` | **Entrada del atajo** → propiedad **Comercio** |
    | `monto` | **Entrada del atajo** → propiedad **Importe** |
    | `tarjeta` | **Entrada del atajo** → propiedad **Tarjeta o pase** |
    | `fecha` | **Fecha formateada** (la de la acción 1) |

    Para elegir la propiedad: insertá la variable «Entrada del atajo», tocala y elegí la propiedad de la lista.
    En inglés se llaman Merchant, Amount y Card or Pass.

Listo: **OK** arriba a la derecha.

**Opcional: ver que llegó.** Sumá **Mostrar notificación** con el **Contenido de URL** como texto. Dice
`"creado":true` con el medio y el mes en que suma, o `"creado":false` si ese pago ya estaba.

## 4. Probalo

Pagá algo con Apple Pay y abrí **A confirmar**: el pago aparece con «Llegó de Apple Pay» y, arriba a la derecha,
Apple Pay dice cuándo llegó lo último.

Sin pagar, desde la Mac (crea un movimiento de prueba; descartalo en A confirmar con la ✕):

```bash
curl -s -X POST https://financitapp.facundoscuderi00.workers.dev/api/atajo -H "content-type: application/json" -H "Authorization: Bearer $(grep '^ATAJO_TOKEN=' .dev.vars | cut -d= -f2-)" -d '{"comercio":"Prueba del atajo","monto":"$ 1.234,56","tarjeta":"Visa Santander"}'
```

## Qué hace Financitapp con el pago

- **Monto:** como lo manda el iPhone (`$ 1.234,56`, `ARS 1.234,56`, `1234.56`). Con `US$` o `USD` queda en dólares.
- **Tarjeta:** la busca entre tus medios por el nombre que le puso Wallet: «Visa Santander», «Mastercard MP»,
  «Amex», «Santander Débito». Si no la reconoce, queda **sin medio** (lo elegís al confirmar con «Personalizar») y
  el nombre que mandó Wallet va en la nota.
- **Mes en que suma:** con el cierre de la tarjeta (una compra con la Visa después del cierre va al mes que viene).
  Al confirmar se recalcula con lo que elijas.
- **Repetidos:** el mismo comercio, monto y minuto es el mismo pago. Si el atajo lo manda dos veces, queda uno.
- **Errores:** sin token o con uno equivocado responde 401; si falta el comercio o no entiende el monto, 400 con
  el motivo. En ningún caso se carga nada.

## Cambiar el token

Si el token se filtra, generá uno nuevo y cambialo en los tres lados (Worker, `.dev.vars` y el atajo):

```bash
set -a; . ./.env.local; set +a; t=$(openssl rand -base64 48 | tr '+/' '-_' | tr -d '=\n'); printf %s "$t" | npx wrangler secret put ATAJO_TOKEN && sed -i '' "s|^ATAJO_TOKEN=.*|ATAJO_TOKEN=$t|" .dev.vars; unset t
```

Después copialo de nuevo (paso 1) y pegalo en el encabezado `Authorization` del atajo.

## Técnico

- Endpoint: `POST /api/atajo` en el Worker (`worker/atajo.ts`, tests en `worker/atajo.test.ts`).
- Crea una fila en `movimientos` con `estado` `a_confirmar`, `origen` `apple_pay` y `origen_ref` = comercio, monto
  y minuto (la unicidad `(owner_id, origen, origen_ref)` evita el duplicado). Dueño: `DUENO_ID` de `wrangler.jsonc`.
- El token es el secreto `ATAJO_TOKEN` del Worker; en local, en `.dev.vars`.

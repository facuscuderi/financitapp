# Connection

La escena de conectar algo de afuera: tres puntas y dos cables que se enchufan a medida que avanza.

**Qué le pasás:** `label` (qué está conectado con qué), `nodes` (tres: `label` y `brand` o `icon`; sin ninguno, el anillo de Financitapp), `cables` (dos: `state` `far`, `near` o `joined`, `active`, `waiting`, `clicks`) y `travel` (`path` `second` o `through` y `content`).

- Se mueve solo cuando pasó algo de verdad: la señal corre mientras se espera, el sobre viaja cuando llegó el mail y el cable destella una vez al enchufarse.
- El cable del paso en curso va en `accent`; el ya enchufado, en `ink`; el que falta, en `line-strong`.
- `travel` va por el segundo cable (760 ms) o de punta a punta (2,2 s), con un `Icon` de 16 o un `Amount` `sm`. Sacalo cuando termina.
- Va sobre `surface-raised` y se achica con el ancho, hasta el teléfono. Con movimiento reducido cambia de estado sin animar.
- Acompaña a `Steps`: la escena muestra cómo viene, los pasos dicen qué hacer.

# Icon

Íconos Solar lineales (trazo 1,5) embebidos en el bundle, que heredan `color`.

**Qué le pasás:** `name` (uno de `Financitapp.icons`), `size` (20 por defecto; 16 en controles chicos, 24 en vacíos), `label` solo si el ícono es lo único que comunica algo.

- En reposo van en `icon`; activos en `ink`; deshabilitados en `ink-disabled`. Nunca en cobalto salvo el check de selección.
- Un ícono acompaña a una palabra; solo, necesita `aria-label` en el botón que lo contiene.
- Si falta un ícono, bajalo de Solar en su versión *linear* y sumalo al bundle; no mezcles otra familia.

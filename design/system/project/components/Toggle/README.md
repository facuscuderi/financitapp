# Toggle

Switch de encendido con perilla de vidrio. Al apretarlo la perilla se estira; al cambiar viaja estirándose y el cobalto la sigue desde atrás como un líquido.

**Qué le pasás:** `label`, `hint`, `checked` o `defaultChecked`, `onChange(valor)`, `disabled`. Sin `label`, pasale `aria-label`.

- 46 × 28 px. Pista `track` apagada, `accent-fill` prendida; perilla `glass-knob` con `shadow-glass`.
- El movimiento usa `ease-press` y dos tiempos (el borde que va adelante sale primero). Sin rebote.
- Para preferencias que se aplican al instante. Si hace falta confirmar, usá un botón.

# Toggle

Switch de encendido con perilla de vidrio, con el gesto del de iOS: al apretar, la perilla crece como una lente casi transparente que deja ver el riel; se puede arrastrar y al soltar va al lado más cercano. Un toque simple cambia de lado.

**Qué le pasás:** `label`, `hint`, `checked` o `defaultChecked`, `onChange(valor)`, `disabled`. Sin `label`, pasale `aria-label`.

- 52 × 32 px, perilla de 26. Riel `track` apagado, `accent-fill` prendido y siguiendo a la perilla mientras la arrastrás; perilla `glass-knob`, que apretada pasa a `glass-lens`.
- Movimiento con `ease-press`, sin rebote. Con movimiento reducido, cambia directo.
- Para preferencias que se aplican al instante. Si hace falta confirmar, usá un botón. Dentro de un formulario, un sí o no va con `CheckTile`.

# Select

Lista desplegable propia, con íconos y un dato a la derecha de cada opción.

**Qué le pasás:** `label`, `options` (`{ value, label, icon?, hint? }`), `value` o `defaultValue`, `onChange(value)`, `placeholder`, `hint`, `error`, `defaultOpen` (para mostrarlo abierto).

- Funciona con teclado: flecha abajo o Enter abre, flechas recorren, Enter elige, Esc cierra.
- `hint` en la opción sirve para el saldo de una cuenta o la moneda; mantenelo corto.
- Más de diez opciones o búsqueda: usá `CommandMenu`.

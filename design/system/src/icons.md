# Icons

Los íconos Solar *linear* que usa la app, trazo 1,5 sobre una grilla de 24, y su versión *bold* (sufijo `-bold`) para lo activo de la navegación.

- En estos archivos la tinta es `#57534C` (`ink-2` claro) para que se vean como muestra. En la interfaz no se usan como imagen: usá `Icon` con el mismo nombre, que hereda `color` y toma `icon` o `ink` según el estado.
- Para sumar uno, bajalo de Solar en la versión *linear*, agregalo al bundle y a esta carpeta con el mismo nombre.
- Nombres: el de Solar sin el sufijo `-linear` (`wallet-2`, `bill-list`, `users-group-rounded`). Las rellenas suman `-bold` y se piden con `Icon filled`.
- Para cerrar o quitar usá `close` (la cruz simple). `close-circle` queda para estados de error.

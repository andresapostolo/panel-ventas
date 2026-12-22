# Panel de ventas

`index.html` junta el guion de llamada, el nicho, el punto de partida y la oferta en una sola página. Se abre con doble clic.

No se edita a mano: sale de los `.md` de la carpeta del emprendimiento. Después de cambiar alguno, desde esa carpeta:

    node panel/generar.mjs

La página se arma con `plantilla.html` (diseño y funciones) y `generar.mjs` (lee los `.md`).

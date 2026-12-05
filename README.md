# Desmoche en línea

Juego de cartas para 2 a 4 personas en navegadores distintos. Servidor Node.js + Express + Socket.IO; interfaz en HTML, CSS y JavaScript sin frameworks. Las salas viven en memoria.

## Estructura

```
package.json      dependencias y comandos (start, dev, test)
render.yaml       configuración lista para Render
backend/          servidor: server.js, salas.js, logica.js (+ pruebas)
frontend/         interfaz que sirve el propio servidor
  musica/         pon aquí tus canciones .mp3
legacy/           versión vieja de un jugador y terminal (no se usa)
```

## Ejecutar en local

```bash
npm install
npm start
```

Abre http://localhost:3000. El servidor sirve la interfaz, así que no hace falta nada más. Pruebas: `npm test`. Con recarga automática: `npm run dev`.

## Deploy en Render

1. Sube el repo a GitHub (`node_modules` ya está ignorado).
2. En Render: New → Web Service → elige el repo. Lee `render.yaml`, o configura a mano: Build Command `npm install`, Start Command `npm start`, Root Directory vacío.
3. Abre la URL que te da Render (por ejemplo https://desmoche-9qqa.onrender.com). La dirección del servidor se rellena sola con ese mismo origen.

Si abres `frontend/index.html` como archivo suelto, usa por defecto el servidor en línea; los botones "En línea" y "Mi equipo" cambian la dirección. En el plan gratuito de Render el servidor se duerme tras un rato sin uso y la primera conexión tarda unos segundos.

## Música y sonidos

- Copia tus archivos `.mp3`, `.ogg`, `.wav` o `.m4a` a `frontend/musica/` y reinicia/redeploya: aparecen solos en el reproductor (abajo a la izquierda).
- Con el botón ＋ cada jugador puede cargar sus propios mp3 desde su equipo; solo los oye esa persona.
- Los efectos de sonido (repartir, elegir carta, turno, error, victoria) se generan en el navegador y se apagan con el botón ♪.
- Usa solo música que tengas derecho a distribuir si la subes al repositorio.

## Reglas implementadas

- Baraja francesa de 52 cartas. Cada participante recibe 9 y pasa una, boca abajo y a la vez, al jugador de su derecha. Empieza quien está a la derecha del repartidor.
- Una combinación es una escalera de 3 a 10 cartas consecutivas del mismo palo o un grupo de 3 o 4 del mismo rango. El as es bajo: A-2-3 es válido, J-Q-K es el máximo.
- Se roba del mazo y se usa la carta en una combinación; mover cartas de tus combinaciones, manteniéndolas válidas, es desmochar. Si no hay jugada directa se descarta la carta robada, que se ofrece a los demás en orden.
- Tras usar una carta nueva, se paga descartando una de la mano. Se gana al reunir exactamente 10 cartas en combinaciones. Si se agota el mazo y nadie reclama el último descarte, la ronda termina sin ganador.

## Seguridad

El código de sala no es contraseña y no hay cuentas ni cifrado propio. Para jugar con amigos va bien; no guardes nada sensible en la partida.

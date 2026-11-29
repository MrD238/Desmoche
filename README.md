# Desmoche en línea

Juego de cartas para 2 a 4 personas en navegadores diferentes, con salas en memoria. El servidor usa Node.js, Express y Socket.IO; la interfaz usa HTML, CSS y JavaScript sin frameworks.

## Archivos

- `frontend/index.html`, `frontend/styles.css` y `frontend/juego.js`: interfaz y conexión al servidor.
- `backend/server.js`: servidor HTTP y WebSockets.
- `backend/salas.js`: salas, jugadores y reconexión.
- `backend/logica.js`: reglas y estado de las partidas.
- `backend/package.json` y `backend/package-lock.json`: dependencias de Node.js.

Los archivos existentes en la raíz son versiones anteriores para un jugador y terminal; se conservan y tienen reglas diferentes. Para el multijugador abre **`frontend/index.html`**, no el `index.html` de la raíz.

## Ejecutar en VS Code

Instala una versión reciente de Node.js que incluya npm. Abre esta carpeta en VS Code.

**Terminal 1: servidor de juego**

```bash
cd backend
npm install
npm start
```

Mantén la terminal abierta. Por defecto, el servidor escucha en el puerto 3000. También sirve la interfaz; para jugar en el mismo equipo puedes abrir `http://localhost:3000`.

**Terminal 2: interfaz con servidor local**

Si tienes Python instalado, abre una segunda terminal integrada:

```bash
cd frontend
python -m http.server 5500 --bind 0.0.0.0
```

Abre `http://localhost:5500`. También puedes abrir `frontend/index.html` directamente o utilizar la extensión Live Server de VS Code. El servidor de juego de la primera terminal debe permanecer activo en todos los casos. Python y Live Server son opcionales: puedes usar directamente el servidor de juego en el puerto 3000.

## Jugar desde varios dispositivos

1. Conecta los dispositivos a la misma red. En Windows, ejecuta `ipconfig` en el equipo que ejecuta el servidor y busca su dirección IPv4 de la red local.
2. En el equipo servidor, abre la interfaz, escribe un nombre y crea una sala. Comparte el código de sala con las demás personas.
3. En los otros dispositivos, abre `http://IP_DEL_SERVIDOR:3000` sustituyendo `IP_DEL_SERVIDOR` por esa dirección IPv4. Si usas el servidor de la segunda terminal, abre en su lugar `http://IP_DEL_SERVIDOR:5500`.
4. En cada navegador, comprueba que la dirección del servidor de juego sea `http://IP_DEL_SERVIDOR:3000`, escribe un nombre y únete con el código. El equipo servidor puede usar `http://localhost:3000` como dirección.
5. Cuando haya entre 2 y 4 participantes, el anfitrión inicia la partida.

Si no se conectan, comprueba que ambos equipos usan la misma red, que el servidor sigue activo y que el firewall permite las conexiones al puerto 3000; permite también el puerto 5500 si usas la segunda terminal. Puedes probar en varias pestañas del mismo equipo.

Las salas se guardan solo en memoria y se pierden al reiniciar el servidor. Si alguien se desconecta, la partida espera hasta que vuelva; al recargar en la misma pestaña, el navegador intenta recuperar su asiento. Puedes salir de una sala antes de iniciar. Si borras tu sesión después de iniciar, la partida quedará pausada y tendrás que crear otra sala. Las salas sin jugadores conectados caducan después de 30 minutos. El código de sala no es una contraseña y esta versión no ofrece cifrado ni cuentas: úsala solo con personas de confianza en una red local, no la expongas directamente a internet.

Para ejecutar las pruebas automáticas, usa `npm test` dentro de `backend`.

## Reglas implementadas

- Se utiliza una baraja francesa de 52 cartas. Cada participante recibe 9 y pasa una, boca abajo y simultáneamente, al jugador de su derecha. Comienza quien está a la derecha del repartidor; los asientos avanzan en el orden de la lista de jugadores.
- Una combinación es una secuencia de 3 a 10 cartas consecutivas del mismo palo o un grupo de 3 o 4 del mismo rango. Las secuencias se ordenan y los grupos alternan colores. El as es **bajo**: A-2-3 es válido, J-Q-K es el máximo, y Q-K-A y K-A-2 no son válidos.
- Roba del mazo y usa la carta para formar o ampliar una combinación. Puedes mover cartas desde tus propias combinaciones a otras, siempre que las combinaciones de origen sigan siendo válidas: eso es desmochar. La interfaz marca una jugada directa sugerida y valida tus acciones en el servidor.
- Si no hay una jugada directa, puedes descartar la carta robada. El descarte se ofrece a las demás personas en orden hacia la derecha. Quien lo toma debe usarlo; si no puede completar su jugada, puede devolverlo y pasar. Tras un descarte no reclamado juega quien está a la derecha de la última persona que descartó.
- Después de usar una carta nueva, paga descartando una carta de la mano: debes volver a tener 9 cartas entre mano y mesa. Ganas en cuanto reúnes exactamente 10 cartas en combinaciones, antes de pagar. Si se agota el mazo y nadie reclama el último descarte, la ronda termina sin ganador.
- **Cuatro Cuerpos:** cuatro cartas del mismo rango. **Peladilla:** nueve rangos distintos y ninguna pareja de cartas consecutivas del mismo palo (con as bajo). Se declaran tras el reparto o el cambio y antes del primer robo. Tras el cambio, cada persona debe revisar su mano y pulsar **Listo para jugar** antes de que se pueda robar. La primera declaración válida termina la ronda. Estas definiciones y el orden de turnos son las variantes elegidas para esta implementación.

## Mejoras opcionales

1. Agregar reglas de desempate cuando varias personas puedan declarar una victoria automática.
2. Añadir modo de práctica contra IA.
3. Permitir varias rondas con marcador acumulado y cambio de repartidor.

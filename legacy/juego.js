"use strict";

const reglas = globalThis.DesmocheReglas;
const simbolos = { corazones: "♥", diamantes: "♦", treboles: "♣", picas: "♠" };
const nombresValor = { 1: "A", 11: "J", 12: "Q", 13: "K" };
const ordenPalos = ["corazones", "diamantes", "treboles", "picas"];
const $ = id => document.getElementById(id);
let partida = null;
let version = 0;

function azarConSemilla(semilla) {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6D2B79F5) | 0;
    let valor = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    valor ^= valor + Math.imul(valor ^ (valor >>> 7), 61 | valor);
    return ((valor ^ (valor >>> 14)) >>> 0) / 4294967296;
  };
}

function ordenarMano(mano) {
  return mano.slice().sort((a, b) => ordenPalos.indexOf(a.palo) - ordenPalos.indexOf(b.palo) || a.valor - b.valor);
}

function nombreCarta(carta) {
  return `${nombresValor[carta.valor] || carta.valor}${simbolos[carta.palo]}`;
}

function mostrarCarta(carta, opciones = {}) {
  const { seleccionable = false, pequena = false, mediana = false, nueva = false } = opciones;
  const seleccionada = partida?.seleccion.has(carta.id);
  const sugerida = seleccionable && partida?.ayuda?.ids.includes(carta.id);
  const clases = ["playing-card", carta.color === "rojo" ? "red" : "", pequena ? "small" : "", mediana ? "medium" : "", seleccionable ? "selectable" : "", seleccionada ? "selected" : "", sugerida ? "suggested" : "", nueva ? "incoming" : ""].filter(Boolean).join(" ");
  const valor = nombresValor[carta.valor] || carta.valor;
  const contenido = `<span class="card-corner">${valor}<span>${simbolos[carta.palo]}</span></span><span class="card-suit" aria-hidden="true">${simbolos[carta.palo]}</span><span class="card-bottom" aria-hidden="true">${valor}</span>`;
  const etiqueta = `${valor} de ${carta.palo}`;
  if (seleccionable) return `<button type="button" class="${clases}" data-card="${carta.id}" aria-label="${etiqueta}" aria-pressed="${seleccionada}">${contenido}</button>`;
  return `<div class="${clases}" role="img" aria-label="${etiqueta}">${contenido}</div>`;
}

function cartasEnMesa(jugador) {
  return jugador.melds.reduce((total, meld) => total + meld.length, 0);
}

function jugadorVisible(indice) {
  return indice === 0 && partida.fase === "jugada" ? partida.borrador : partida.jugadores[indice];
}

function registrar(mensaje) {
  partida.historial.unshift(mensaje);
  partida.historial = partida.historial.slice(0, 6);
}

function avisar(mensaje, error = false) {
  partida.aviso = mensaje;
  partida.error = error;
  renderizar();
}

function boton(accion, texto, estilo = "", deshabilitado = false) {
  return `<button type="button" class="action-button ${estilo}" data-action="${accion}" ${deshabilitado ? "disabled" : ""}>${texto}</button>`;
}

function renderizar() {
  if (!partida) return;
  const humano = jugadorVisible(0);
  const jugando = partida.fase === "jugada";
  const seleccionable = partida.fase === "cambio" || jugando;
  const actual = partida.jugadores[partida.turno];
  $("table-status").textContent = partida.fase === "fin" ? "Ronda finalizada" : partida.fase === "cambio" ? "Cambio inicial" : `En juego · ${actual.nombre}`;
  $("turn-label").textContent = partida.fase === "cambio" ? "EL CAMBIO" : partida.fase === "fin" ? "FIN DE RONDA" : partida.turno === 0 ? "TU TURNO" : `TURNO DE ${actual.nombre.toUpperCase()}`;
  $("deck-count").textContent = partida.mazo.length;
  $("discard-count").textContent = partida.descarte.length;
  $("draw-pile").disabled = partida.fase !== "robar";
  $("draw-pile").setAttribute("aria-label", `Robar del mazo, quedan ${partida.mazo.length} cartas`);

  const descarte = partida.descarte[partida.descarte.length - 1];
  $("discard-pile").innerHTML = descarte ? mostrarCarta(descarte) : '<span class="empty-pile">♧</span>';
  const entrada = jugando ? partida.borrador.entrada : null;
  $("incoming-card").innerHTML = entrada ? mostrarCarta(entrada, { seleccionable: true, nueva: true }) : '<span class="empty-pile">+</span>';

  $("opponents").innerHTML = partida.jugadores.slice(1).map((jugador, i) => {
    const grupos = jugador.melds.length ? jugador.melds.map(meld => `<div class="mini-group">${meld.map(carta => mostrarCarta(carta, { pequena: true })).join("")}</div>`).join("") : '<div class="mini-empty">Sin combinaciones todavía</div>';
    return `<article class="opponent ${partida.turno === i + 1 && partida.fase !== "cambio" && partida.fase !== "fin" ? "active" : ""}"><div class="opponent-header"><span class="opponent-name"><span class="avatar">${i + 1}</span>${jugador.nombre}</span><span class="opponent-count">${jugador.mano.length} en mano</span></div><div class="backs" aria-label="${jugador.mano.length} cartas ocultas">${jugador.mano.map(() => '<span class="mini-back"></span>').join("")}</div><div class="opponent-melds">${grupos}</div></article>`;
  }).join("");

  $("meld-count").textContent = `${cartasEnMesa(humano)} / 10`;
  $("hand-count").textContent = `${humano.mano.length} carta${humano.mano.length === 1 ? "" : "s"}`;
  $("player-hand").innerHTML = humano.mano.map(carta => mostrarCarta(carta, { seleccionable })).join("") || '<span class="mini-empty">No tienes cartas en la mano.</span>';
  $("player-melds").innerHTML = humano.melds.length ? humano.melds.map((meld, indice) => `<div class="meld-group"><div class="meld-cards">${meld.map(carta => mostrarCarta(carta, { seleccionable: jugando, mediana: true })).join("")}</div>${jugando ? `<button type="button" class="add-to-meld" data-meld="${indice}" ${partida.seleccion.size ? "" : "disabled"}>+ Añadir</button>` : ""}</div>`).join("") : '<div class="meld-empty">Tus combinaciones aparecerán aquí.</div>';
  $("scoreboard").innerHTML = partida.jugadores.map((jugador, indice) => `<div class="score-row ${partida.turno === indice && partida.fase !== "cambio" && partida.fase !== "fin" ? "active" : ""}"><span class="score-dot"></span><strong>${jugador.nombre}</strong><span>${cartasEnMesa(jugadorVisible(indice))} / 10 en mesa</span></div>`).join("");
  $("history").innerHTML = partida.historial.map(mensaje => `<div class="history-entry">${mensaje}</div>`).join("");
  $("notice").textContent = partida.aviso;
  $("notice").classList.toggle("error", partida.error);

  let titulo = "", descripcion = "", acciones = "";
  if (partida.fase === "cambio") {
    titulo = "Primero, el cambio";
    descripcion = "Selecciona una carta de tu mano y pásala a quien está a tu derecha. Todos cambian a la vez.";
    acciones = boton("cambio", "Pasar carta →", "", partida.seleccion.size !== 1);
  } else if (partida.fase === "robar") {
    titulo = "Es tu turno";
    descripcion = "Roba del mazo para comenzar. Luego usa la carta nueva o descártala si no encaja.";
    acciones = boton("robar", "Robar del mazo →");
  } else if (jugando) {
    titulo = entrada ? "Juega la carta nueva" : "Haz el pago";
    descripcion = entrada ? "Selecciona cartas de tu mano, de tus combinaciones o la carta nueva. El borde dorado señala una jugada posible. Forma una combinación o añádela a otra; la carta nueva debe acabar en la mesa." : "Selecciona una carta de tu mano y descártala para volver a tener nueve cartas. También puedes seguir reorganizando tus combinaciones.";
    acciones = boton("formar", "Formar combinación", "", partida.seleccion.size === 0);
    if (entrada) acciones += boton("sugerir", "Usar sugerencia", "secondary");
    acciones += boton("reiniciar", "Deshacer jugada", "ghost");
    if (entrada && partida.origen === "mazo") acciones += boton("descartar-entrada", "Descartar robo", "secondary");
    if (partida.origen === "descarte") acciones += boton("devolver", "Devolver y pasar", "ghost");
    if (!entrada) acciones += boton("pagar", "Descartar y terminar →", "secondary", partida.seleccion.size !== 1);
  } else if (partida.fase === "oferta") {
    titulo = "¿Tomas el descarte?";
    descripcion = `Puedes tomar ${nombreCarta(descarte)} si logras usarla en una combinación. Si pasas, tendrán prioridad los siguientes jugadores.`;
    acciones = boton("tomar", "Tomar descarte →") + boton("pasar", "Pasar", "secondary");
  } else if (partida.fase === "fin") {
    titulo = "Fin de la ronda";
    descripcion = "Puedes revisar la mesa o comenzar una partida nueva.";
    acciones = boton("nueva", "Nueva partida →");
  } else {
    titulo = "La mesa está jugando";
    descripcion = "Los rivales buscan combinaciones y deciden si toman el descarte.";
  }
  $("phase-title").textContent = titulo;
  $("phase-description").textContent = descripcion;
  $("action-bar").innerHTML = acciones;
}

function iniciar(cantidad, semilla) {
  version++;
  const azar = semilla === null ? Math.random : azarConSemilla(semilla);
  const mazo = reglas.crearBaraja(azar);
  const jugadores = Array.from({ length: cantidad }, (_, i) => ({ nombre: i === 0 ? "Tú" : `Rival ${i}`, mano: [], melds: [] }));
  for (let vuelta = 0; vuelta < 9; vuelta++) for (const jugador of jugadores) jugador.mano.push(mazo.pop());
  jugadores.forEach(jugador => { jugador.mano = ordenarMano(jugador.mano); });
  const repartidor = Math.floor(azar() * cantidad);
  partida = { jugadores, mazo, descarte: [], repartidor, turno: 0, fase: "cambio", seleccion: new Set(), historial: [], aviso: "", error: false, borrador: null, inicial: null, origen: null, oferta: null };
  registrar(`Reparte ${jugadores[repartidor].nombre}. Cada jugador recibe 9 cartas.`);
  registrar("Pasa una carta al jugador de tu derecha.");
  renderizar();
}

function programar(funcion) {
  const actual = version;
  setTimeout(() => { if (actual === version && partida && partida.fase !== "fin") funcion(); }, 650);
}

function cambiar() {
  if (partida.fase !== "cambio" || partida.seleccion.size !== 1) return;
  const pasadas = partida.jugadores.map((jugador, indice) => {
    const id = indice === 0 ? [...partida.seleccion][0] : reglas.sugerirDescarte(jugador.mano);
    const posicion = jugador.mano.findIndex(carta => carta.id === id);
    return jugador.mano.splice(posicion, 1)[0];
  });
  pasadas.forEach((carta, indice) => partida.jugadores[(indice + 1) % partida.jugadores.length].mano.push(carta));
  partida.jugadores.forEach(jugador => { jugador.mano = ordenarMano(jugador.mano); });
  partida.seleccion.clear();
  registrar(`Cambio completo. Recibiste ${nombreCarta(pasadas[pasadas.length - 1])}.`);
  partida.aviso = `Recibiste ${nombreCarta(pasadas[pasadas.length - 1])} en el cambio.`;
  iniciarTurno((partida.repartidor + 1) % partida.jugadores.length);
}

function iniciarTurno(indice) {
  if (!partida.mazo.length) return terminar(null);
  partida.turno = indice;
  partida.seleccion.clear();
  if (indice === 0) {
    partida.fase = "robar";
    renderizar();
  } else {
    partida.fase = "ia";
    renderizar();
    programar(() => turnoIA(indice));
  }
}

function prepararJugada(indice, carta, origen) {
  const jugador = partida.jugadores[indice];
  return { mano: jugador.mano.slice(), melds: jugador.melds.map(meld => meld.slice()), entrada: carta };
}

function abrirJugada(carta, origen) {
  partida.turno = 0;
  partida.fase = "jugada";
  partida.origen = origen;
  partida.borrador = prepararJugada(0, carta, origen);
  partida.inicial = prepararJugada(0, carta, origen);
  partida.ayuda = reglas.buscarJugada(partida.borrador);
  partida.seleccion.clear();
  partida.aviso = "";
  partida.error = false;
  renderizar();
}

function robar() {
  if (partida.fase !== "robar" || !partida.mazo.length) return;
  const carta = partida.mazo.pop();
  registrar(`Robaste ${nombreCarta(carta)} del mazo.`);
  abrirJugada(carta, "mazo");
}

function guardarBorrador() {
  const jugador = partida.jugadores[0];
  jugador.mano = ordenarMano(partida.borrador.mano);
  jugador.melds = partida.borrador.melds.map(meld => meld.slice());
}

function aplicarMovimiento(movimiento) {
  partida.borrador = movimiento;
  partida.ayuda = reglas.buscarJugada(movimiento);
  partida.seleccion.clear();
  partida.aviso = "Combinación válida. Puedes seguir jugando o hacer el pago.";
  partida.error = false;
  if (cartasEnMesa(partida.borrador) === 10) {
    guardarBorrador();
    registrar("Completaste 10 cartas sobre la mesa.");
    terminar(0);
  } else renderizar();
}

function moverSeleccion(destino) {
  if (partida.fase !== "jugada") return;
  const movimiento = reglas.mover(partida.borrador, [...partida.seleccion], destino);
  if (!movimiento) return avisar("Esa combinación no es válida, o una combinación de origen quedaría incompleta. Selecciona otras cartas.", true);
  aplicarMovimiento(movimiento);
}

function sugerir() {
  if (partida.fase !== "jugada" || !partida.borrador.entrada) return;
  const sugerencia = reglas.buscarJugada(partida.borrador);
  if (!sugerencia) return avisar("No hay una jugada directa con la carta nueva. Puedes reorganizar o deshacer antes de descartar.", true);
  aplicarMovimiento(reglas.mover(partida.borrador, sugerencia.ids, sugerencia.destino));
}

function reiniciarJugada() {
  if (partida.fase !== "jugada") return;
  partida.borrador = { mano: partida.inicial.mano.slice(), melds: partida.inicial.melds.map(meld => meld.slice()), entrada: partida.inicial.entrada };
  partida.ayuda = reglas.buscarJugada(partida.borrador);
  partida.seleccion.clear();
  avisar("Jugada deshecha. Puedes comenzar de nuevo.");
}

function descartarEntrada() {
  if (partida.fase !== "jugada" || partida.origen !== "mazo" || !partida.borrador.entrada) return;
  if (reglas.buscarJugada(partida.inicial) || reglas.buscarJugada(partida.borrador)) return avisar("Puedes usar la carta nueva. Forma una combinación o pulsa «Usar sugerencia».", true);
  const carta = partida.borrador.entrada;
  partida.seleccion.clear();
  registrar(`Descartaste ${nombreCarta(carta)} sin usarla.`);
  descartar(carta, 0);
}

function pagar() {
  if (partida.fase !== "jugada" || partida.borrador.entrada || partida.seleccion.size !== 1) return;
  const id = [...partida.seleccion][0];
  const indice = partida.borrador.mano.findIndex(carta => carta.id === id);
  if (indice < 0) return avisar("El pago debe ser una carta de tu mano, no de una combinación.", true);
  const carta = partida.borrador.mano.splice(indice, 1)[0];
  guardarBorrador();
  partida.seleccion.clear();
  registrar(`Pagaste con ${nombreCarta(carta)}.`);
  descartar(carta, 0);
}

function turnoIA(indice) {
  if (partida.fase !== "ia" || partida.turno !== indice) return;
  const carta = partida.mazo.pop();
  registrar(`${partida.jugadores[indice].nombre} robó del mazo.`);
  jugarIA(indice, carta);
}

function jugarIA(indice, carta) {
  const jugador = partida.jugadores[indice];
  const estado = prepararJugada(indice, carta, "ia");
  const jugada = reglas.buscarJugada(estado);
  if (!jugada) {
    registrar(`${jugador.nombre} descartó ${nombreCarta(carta)}.`);
    return descartar(carta, indice);
  }
  const resultado = reglas.mover(estado, jugada.ids, jugada.destino);
  jugador.mano = ordenarMano(resultado.mano);
  jugador.melds = resultado.melds;
  registrar(`${jugador.nombre} usó ${nombreCarta(carta)} en una combinación.`);
  if (cartasEnMesa(jugador) === 10) return terminar(indice);
  const id = reglas.sugerirDescarte(jugador.mano);
  const pago = jugador.mano.splice(jugador.mano.findIndex(c => c.id === id), 1)[0];
  registrar(`${jugador.nombre} pagó con ${nombreCarta(pago)}.`);
  descartar(pago, indice);
}

function descartar(carta, indice) {
  partida.descarte.push(carta);
  partida.turno = indice;
  partida.fase = "ia";
  partida.aviso = "";
  partida.error = false;
  partida.oferta = { descartador: indice, siguiente: 1 };
  renderizar();
  programar(ofrecerDescarte);
}

function ofrecerDescarte() {
  const oferta = partida.oferta;
  const carta = partida.descarte[partida.descarte.length - 1];
  while (oferta.siguiente < partida.jugadores.length) {
    const indice = (oferta.descartador + oferta.siguiente++) % partida.jugadores.length;
    const estado = prepararJugada(indice, carta, "descarte");
    const jugada = reglas.buscarJugada(estado);
    if (!jugada && (indice !== 0 || !estado.melds.length)) continue;
    if (indice === 0) {
      partida.turno = 0;
      partida.fase = "oferta";
      partida.aviso = "";
      renderizar();
      return;
    }
    partida.turno = indice;
    partida.fase = "ia";
    registrar(`${partida.jugadores[indice].nombre} toma ${nombreCarta(carta)} del descarte.`);
    partida.descarte.pop();
    renderizar();
    programar(() => jugarIA(indice, carta));
    return;
  }
  iniciarTurno((oferta.descartador + 1) % partida.jugadores.length);
}

function tomarDescarte() {
  if (partida.fase !== "oferta") return;
  const carta = partida.descarte.pop();
  registrar(`Tomaste ${nombreCarta(carta)} del descarte.`);
  abrirJugada(carta, "descarte");
}

function pasarDescarte() {
  if (partida.fase !== "oferta") return;
  registrar("Pasaste el descarte.");
  partida.fase = "ia";
  renderizar();
  programar(ofrecerDescarte);
}

function devolverDescarte() {
  if (partida.fase !== "jugada" || partida.origen !== "descarte") return;
  const carta = partida.inicial.entrada;
  partida.descarte.push(carta);
  partida.seleccion.clear();
  partida.fase = "ia";
  partida.aviso = "";
  registrar(`Devolviste ${nombreCarta(carta)} y pasaste.`);
  renderizar();
  programar(ofrecerDescarte);
}

function terminar(ganador) {
  partida.fase = "fin";
  partida.seleccion.clear();
  partida.aviso = "";
  const titulo = ganador === null ? "Una mesa sin ganador" : ganador === 0 ? "¡Ganaste la ronda!" : `Gana ${partida.jugadores[ganador].nombre}`;
  const mensaje = ganador === null ? "Se agotó el mazo y nadie tomó el último descarte." : "Diez cartas en combinaciones. Una buena partida se juega hasta la última carta.";
  registrar(ganador === null ? "Mazo agotado: la ronda termina sin ganador." : `${partida.jugadores[ganador].nombre} llegó a 10 cartas en la mesa.`);
  renderizar();
  $("result-title").textContent = titulo;
  $("result-message").textContent = mensaje;
  if (!$('result-dialog').open) $("result-dialog").showModal();
}

function abrirConfiguracion() {
  if (partida && partida.fase !== "fin" && !confirm("¿Empezar una nueva partida? Se perderá la ronda actual.")) return;
  version++;
  if ($("result-dialog").open) $("result-dialog").close();
  $("setup-dialog").showModal();
}

document.addEventListener("click", evento => {
  const carta = evento.target.closest("[data-card]");
  if (carta && partida && (partida.fase === "cambio" || partida.fase === "jugada")) {
    const id = carta.dataset.card;
    if (partida.seleccion.has(id)) partida.seleccion.delete(id);
    else {
      if (partida.fase === "cambio") partida.seleccion.clear();
      partida.seleccion.add(id);
    }
    partida.aviso = "";
    renderizar();
    return;
  }
  const meld = evento.target.closest("[data-meld]");
  if (meld) return moverSeleccion(Number(meld.dataset.meld));
  const accion = evento.target.closest("[data-action]")?.dataset.action;
  const acciones = { cambio: cambiar, robar, formar: () => moverSeleccion(null), sugerir, reiniciar: reiniciarJugada, "descartar-entrada": descartarEntrada, devolver: devolverDescarte, pagar, tomar: tomarDescarte, pasar: pasarDescarte, nueva: abrirConfiguracion };
  if (accion && acciones[accion]) acciones[accion]();
});

$("draw-pile").addEventListener("click", robar);
$("new-game").addEventListener("click", abrirConfiguracion);
$("open-rules").addEventListener("click", () => $("rules-dialog").showModal());
$("close-rules").addEventListener("click", () => $("rules-dialog").close());
$("rules-done").addEventListener("click", () => $("rules-dialog").close());
$("view-board").addEventListener("click", () => $("result-dialog").close());
$("play-again").addEventListener("click", abrirConfiguracion);
$("setup-dialog").addEventListener("cancel", evento => evento.preventDefault());
$("setup-form").addEventListener("submit", evento => {
  evento.preventDefault();
  const texto = $("seed").value.trim();
  const semilla = texto === "" ? null : Number(texto);
  if (semilla !== null && !Number.isSafeInteger(semilla)) {
    $("seed").setCustomValidity("Introduce un número entero válido.");
    $("seed").reportValidity();
    return;
  }
  $("seed").setCustomValidity("");
  $("setup-dialog").close();
  iniciar(Number($("player-count").value), semilla);
});
$("seed").addEventListener("input", () => $("seed").setCustomValidity(""));
$("setup-dialog").showModal();

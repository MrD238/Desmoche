"use strict";

const { randomInt } = require("crypto");
const palos = ["corazones", "diamantes", "treboles", "picas"];

function crearBaraja() {
  const baraja = palos.flatMap(palo => Array.from({ length: 13 }, (_, i) => ({
    id: `${palo}-${i + 1}`, palo, valor: i + 1,
    color: palo === "corazones" || palo === "diamantes" ? "rojo" : "negro"
  })));
  for (let i = baraja.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [baraja[i], baraja[j]] = [baraja[j], baraja[i]];
  }
  return baraja;
}

function ordenarMeld(cartas) {
  if (!Array.isArray(cartas) || cartas.length < 3 || cartas.length > 10) return null;
  const ids = new Set();
  for (const c of cartas) {
    if (!c || !palos.includes(c.palo) || !Number.isInteger(c.valor) || c.valor < 1 || c.valor > 13 ||
        c.id !== `${c.palo}-${c.valor}` || c.color !== (c.palo === "corazones" || c.palo === "diamantes" ? "rojo" : "negro") || ids.has(c.id)) return null;
    ids.add(c.id);
  }
  if (cartas.length <= 4 && cartas.every(c => c.valor === cartas[0].valor)) {
    const rojas = cartas.filter(c => c.color === "rojo");
    const negras = cartas.filter(c => c.color === "negro");
    if (Math.abs(rojas.length - negras.length) > 1) return null;
    const resultado = [];
    let siguiente = rojas.length >= negras.length ? rojas : negras;
    while (resultado.length < cartas.length) {
      resultado.push(siguiente.shift());
      siguiente = siguiente === rojas ? negras : rojas;
    }
    return resultado;
  }
  if (!cartas.every(c => c.palo === cartas[0].palo)) return null;
  const ordenadas = cartas.slice().sort((a, b) => a.valor - b.valor);
  const consecutivas = lista => lista.every((c, i) => i === 0 || c.valor === lista[i - 1].valor + 1);
  return consecutivas(ordenadas) ? ordenadas : null;
}

function mover(estado, ids, destino) {
  if (!estado || !Array.isArray(estado.mano) || !Array.isArray(estado.melds) ||
      !Array.isArray(ids) || ids.length === 0 || ids.length > 10 ||
      ids.some(id => typeof id !== "string" || id.length > 32) || new Set(ids).size !== ids.length ||
      (destino !== null && (!Number.isInteger(destino) || destino < 0 || destino >= estado.melds.length))) return null;
  const seleccion = new Set(ids);
  const todas = [...estado.mano, ...(estado.entrada ? [estado.entrada] : []), ...estado.melds.flat()];
  if (ids.some(id => todas.filter(c => c.id === id).length !== 1)) return null;
  if (destino !== null && estado.melds[destino].some(c => seleccion.has(c.id))) return null;
  const cartas = todas.filter(c => seleccion.has(c.id));
  const mano = estado.mano.filter(c => !seleccion.has(c.id));
  const entrada = estado.entrada && !seleccion.has(estado.entrada.id) ? estado.entrada : null;
  const melds = [];
  for (const meld of estado.melds) {
    const restante = meld.filter(c => !seleccion.has(c.id));
    if (restante.length !== meld.length) {
      const ordenado = ordenarMeld(restante);
      if (!ordenado) return null;
      melds.push(ordenado);
    } else melds.push(meld.slice());
  }
  const combinado = ordenarMeld(destino === null ? cartas : melds[destino].concat(cartas));
  if (!combinado) return null;
  if (destino === null) melds.push(combinado);
  else melds[destino] = combinado;
  return { mano, melds, entrada };
}

// Enumerar únicamente grupos posibles que contienen la entrada evita 2^N búsquedas.
function buscarJugada(estado) {
  if (!estado || !estado.entrada) return null;
  const disponibles = [estado.entrada, ...estado.mano, ...estado.melds.flat()];
  const porId = new Map(disponibles.map(c => [c.id, c]));
  const entrada = estado.entrada;
  const candidatos = [];
  const mismoValor = palos.map(p => porId.get(`${p}-${entrada.valor}`)).filter(Boolean);
  for (let mask = 0; mask < (1 << mismoValor.length); mask++) {
    const grupo = mismoValor.filter((_, i) => mask & (1 << i));
    if (grupo.includes(entrada) && ordenarMeld(grupo)) candidatos.push(grupo);
  }
  const secuencias = [Array.from({ length: 13 }, (_, i) => i + 1)];
  for (const secuencia of secuencias) {
    for (let inicio = 0; inicio < secuencia.length; inicio++) {
      for (let fin = inicio + 2; fin < secuencia.length && fin - inicio < 10; fin++) {
        const valores = secuencia.slice(inicio, fin + 1);
        if (!valores.includes(entrada.valor)) continue;
        const grupo = valores.map(v => porId.get(`${entrada.palo}-${v}`));
        if (grupo.every(Boolean) && ordenarMeld(grupo)) candidatos.push(grupo);
      }
    }
  }
  for (let destino = 0; destino < estado.melds.length; destino++) {
    if (mover(estado, [entrada.id], destino)) return { ids: [entrada.id], destino };
  }
  for (const grupo of candidatos) {
    const ids = grupo.map(c => c.id);
    if (mover(estado, ids, null)) return { ids, destino: null };
  }
  // Para ampliar un meld pueden hacer falta cartas que ya están en su destino.
  for (let destino = 0; destino < estado.melds.length; destino++) {
    const existentes = estado.melds[destino];
    const pool = disponibles.filter(c => !existentes.some(x => x.id === c.id));
    const adicionales = pool.filter(c => c.id !== entrada.id);
    const grupos = [];
    const mismoRango = adicionales.filter(c => c.valor === entrada.valor);
    for (let mask = 0; mask < (1 << mismoRango.length); mask++) {
      grupos.push([entrada, ...mismoRango.filter((_, i) => mask & (1 << i))]);
    }
    for (const secuencia of secuencias) {
      for (let inicio = 0; inicio < secuencia.length; inicio++) {
        for (let fin = inicio; fin < secuencia.length && fin - inicio < 10; fin++) {
          const valores = secuencia.slice(inicio, fin + 1);
          if (!valores.includes(entrada.valor)) continue;
          const grupo = valores.map(v => porId.get(`${entrada.palo}-${v}`));
          if (!grupo.every(Boolean)) continue;
          grupos.push(grupo.filter(c => !existentes.some(x => x.id === c.id)));
        }
      }
    }
    for (const grupo of grupos) {
      const ids = grupo.map(c => c.id);
      if (ids.includes(entrada.id) && mover(estado, ids, destino)) return { ids, destino };
    }
  }
  return null;
}

function victoriaEspecial(mano, tipo) {
  if (mano.length !== 9) return false;
  if (tipo === "cuatro") return mano.some(c => mano.filter(x => x.valor === c.valor).length === 4);
  if (tipo !== "peladilla" || new Set(mano.map(c => c.valor)).size !== 9) return false;
  return !mano.some((c, i) => mano.slice(i + 1).some(x => c.palo === x.palo && Math.abs(c.valor - x.valor) === 1));
}

const copiar = estado => ({ mano: estado.mano.slice(), melds: estado.melds.map(m => m.slice()), entrada: estado.entrada });
const totalMesa = estado => estado.melds.reduce((n, m) => n + m.length, 0);
const descripcion = c => `${c.valor} de ${c.palo}`;
const fallo = mensaje => { throw new Error(mensaje); };
const registrar = (s, texto) => { s.historial.push(texto); if (s.historial.length > 100) s.historial.shift(); };

function empezar(s) {
  s.mazo = crearBaraja();
  s.descarte = [];
  s.repartidor = randomInt(s.jugadores.length);
  s.turno = (s.repartidor + 1) % s.jugadores.length;
  for (const j of s.jugadores) { j.mano = []; j.melds = []; j.cambio = null; j.listoDeclarar = false; }
  for (let n = 0; n < 9; n++) for (const j of s.jugadores) j.mano.push(s.mazo.pop());
  s.fase = "cambio";
  s.declaracion = true;
  s.ganador = null; s.motivo = null; s.borrador = null; s.oferta = null;
  registrar(s, `Reparte ${s.jugadores[s.repartidor].nombre}. Cada jugador recibe nueve cartas.`);
}

function finalizar(s, ganador, motivo) {
  s.fase = "fin"; s.ganador = ganador; s.motivo = motivo; s.borrador = null; s.oferta = null;
  registrar(s, ganador === null ? "Mazo agotado: partida sin ganador." : `${s.jugadores[ganador].nombre} gana: ${motivo}.`);
}
function abrir(s, indice, carta, origen) {
  const j = s.jugadores[indice];
  const inicial = copiar({ mano: j.mano, melds: j.melds, entrada: carta });
  s.borrador = { inicial, actual: copiar(inicial), origen };
  s.turno = indice; s.fase = "jugada";
}
function ofrecer(s) {
  const o = s.oferta;
  while (o.siguiente < s.jugadores.length) {
    const indice = (o.descartador + o.siguiente++) % s.jugadores.length;
    const j = s.jugadores[indice];
    const entrada = s.descarte[s.descarte.length - 1];
    if (j.melds.length || buscarJugada({ mano: j.mano, melds: j.melds, entrada })) {
      s.turno = indice; s.fase = "oferta"; return;
    }
  }
  const siguiente = (o.descartador + 1) % s.jugadores.length;
  s.oferta = null;
  if (!s.mazo.length) finalizar(s, null, "mazo agotado");
  else { s.turno = siguiente; s.fase = "turno"; }
}
function descartar(s, carta, indice) {
  s.descarte.push(carta); s.borrador = null;
  s.oferta = { descartador: indice, siguiente: 1 };
  ofrecer(s);
}

function accion(s, indice, payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || typeof payload.tipo !== "string") fallo("Acción inválida.");
  if (s.fase !== "lobby" && s.jugadores.some(j => !j.socketId)) fallo("La partida está pausada.");
  const j = s.jugadores[indice];
  const tipo = payload.tipo;
  if (tipo === "iniciar") {
    if (s.fase !== "lobby" || indice !== 0 || s.jugadores.length < 2 || s.jugadores.length > 4 || s.jugadores.some(x => !x.socketId)) fallo("No se puede iniciar la partida.");
    empezar(s); return;
  }
  if (tipo === "declarar") {
    if (!s.declaracion || !["cambio", "turno"].includes(s.fase) || j.listoDeclarar || !victoriaEspecial(j.mano, payload.tipoVictoria)) fallo("La victoria declarada no es válida.");
    finalizar(s, indice, payload.tipoVictoria); return;
  }
  if (tipo === "listo") {
    if (s.fase !== "turno" || !s.declaracion || j.listoDeclarar) fallo("No puedes confirmar ahora.");
    j.listoDeclarar = true;
    if (s.jugadores.every(x => x.listoDeclarar)) s.declaracion = false;
    return;
  }
  if (tipo === "cambio") {
    if (s.fase !== "cambio" || j.cambio !== null || typeof payload.id !== "string" || !j.mano.some(c => c.id === payload.id)) fallo("Cambio inválido.");
    j.cambio = payload.id;
    if (s.jugadores.every(x => x.cambio !== null)) {
      const cartas = s.jugadores.map(x => x.mano.splice(x.mano.findIndex(c => c.id === x.cambio), 1)[0]);
      s.jugadores.forEach((x, i) => { x.mano.push(cartas[(i + cartas.length - 1) % cartas.length]); });
      s.fase = "turno"; registrar(s, "Cambio simultáneo completado.");
    }
    return;
  }
  if (indice !== s.turno) fallo("No es tu turno.");
  if (tipo === "robar") {
    if (s.fase !== "turno" || !s.mazo.length || s.declaracion) fallo("Espera a que todos confirmen sus declaraciones.");
    abrir(s, indice, s.mazo.pop(), "mazo"); registrar(s, `${j.nombre} robó del mazo.`); return;
  }
  if (tipo === "tomar" || tipo === "pasar") {
    if (s.fase !== "oferta") fallo("No hay una oferta para ti.");
    if (tipo === "pasar") { registrar(s, `${j.nombre} pasó el descarte.`); ofrecer(s); }
    else { const c = s.descarte.pop(); registrar(s, `${j.nombre} tomó ${descripcion(c)} del descarte.`); abrir(s, indice, c, "descarte"); }
    return;
  }
  if (s.fase !== "jugada" || !s.borrador) fallo("No estás preparando una jugada.");
  const b = s.borrador;
  if (tipo === "deshacer") { b.actual = copiar(b.inicial); return; }
  if (tipo === "devolver") {
    if (b.origen !== "descarte") fallo("Solo puedes devolver una carta del descarte.");
    const c = b.inicial.entrada; s.descarte.push(c); s.borrador = null;
    registrar(s, `${j.nombre} devolvió ${descripcion(c)} al descarte.`); ofrecer(s); return;
  }
  if (tipo === "mover") {
    const nuevo = mover(b.actual, payload.ids, payload.destino);
    if (!nuevo || totalMesa(nuevo) > 10 || (nuevo.entrada && totalMesa(nuevo) >= 10)) fallo("Movimiento inválido.");
    b.actual = nuevo;
    if (!nuevo.entrada && totalMesa(nuevo) === 10) {
      j.mano = nuevo.mano; j.melds = nuevo.melds;
      finalizar(s, indice, "diez cartas en mesa");
    }
    return;
  }
  if (tipo === "descartar_robo") {
    if (b.origen !== "mazo" || !b.actual.entrada || buscarJugada(b.inicial) || buscarJugada(b.actual)) fallo("No puedes descartar esta carta.");
    const c = b.inicial.entrada; registrar(s, `${j.nombre} descartó ${descripcion(c)}.`); descartar(s, c, indice); return;
  }
  if (tipo === "pagar") {
    if (b.actual.entrada || typeof payload.id !== "string") fallo("Debes colocar la carta nueva y elegir un pago.");
    const pos = b.actual.mano.findIndex(c => c.id === payload.id);
    if (pos < 0) fallo("Carta de pago inválida.");
    const mano = b.actual.mano.slice(); const c = mano.splice(pos, 1)[0];
    j.mano = mano; j.melds = b.actual.melds;
    registrar(s, `${j.nombre} pagó con ${descripcion(c)}.`); descartar(s, c, indice); return;
  }
  fallo("Acción desconocida.");
}

function estadoPara(s, indice) {
  const privado = s.fase === "jugada" && s.turno === indice && s.borrador ? s.borrador.actual : null;
  const jugadores = s.jugadores.map((j, i) => {
    const vista = i === indice && privado ? privado : j;
    return { nombre: j.nombre, conectado: Boolean(j.socketId), cartasMano: vista.mano.length,
      melds: vista.melds.map(m => m.slice()), seleccionoCambio: j.cambio !== null, listoDeclarar: Boolean(j.listoDeclarar) };
  });
  const pausada = s.fase !== "lobby" && s.jugadores.some(j => !j.socketId);
  return { codigo: s.codigo, yo: indice, anfitrion: indice === 0, jugadores, fase: s.fase,
    turno: s.turno, repartidor: s.repartidor, mazo: s.mazo.length,
    descarte: { carta: s.descarte.length ? s.descarte[s.descarte.length - 1] : null, cantidad: s.descarte.length },
    mano: (privado ? privado.mano : s.jugadores[indice].mano).slice(),
    cartaNueva: privado ? privado.entrada : null,
    origen: privado ? s.borrador.origen : null,
    sugerencia: privado && privado.entrada ? buscarJugada(privado) : null,
    pausada, esperandoDeclaraciones: s.fase === "turno" && s.declaracion,
    historial: s.historial.slice(), ganador: s.ganador, motivo: s.motivo,
    puedeDeclarar: Boolean(!pausada && s.declaracion && !s.jugadores[indice].listoDeclarar && ["cambio", "turno"].includes(s.fase) &&
      (victoriaEspecial(s.jugadores[indice].mano, "cuatro") || victoriaEspecial(s.jugadores[indice].mano, "peladilla"))) };
}

module.exports = { crearBaraja, ordenarMeld, mover, buscarJugada, victoriaEspecial, accion, estadoPara };

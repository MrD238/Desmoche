"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const l = require("./logica");
const salas = require("./salas");
const carta = (palo, valor) => ({ id: `${palo}-${valor}`, palo, valor, color: ["corazones", "diamantes"].includes(palo) ? "rojo" : "negro" });
const jugador = nombre => ({ nombre, socketId: nombre, mano: [], melds: [], cambio: null });
const partida = () => ({ codigo: "ABCDEF", jugadores: [jugador("Ana"), jugador("Luis")], fase: "lobby", turno: 0, repartidor: null, mazo: [], descarte: [], historial: [], ganador: null, motivo: null, declaracion: false, borrador: null, oferta: null });
const act = (s, i, tipo, extra = {}) => l.accion(s, i, { tipo, ...extra });

test("reparto, cambio secreto, turnos y privacidad", () => {
  const s = partida(); act(s, 0, "iniciar");
  assert.equal(s.jugadores[0].mano.length, 9); assert.equal(s.mazo.length, 34);
  const antes = s.jugadores.map(j => j.mano.slice());
  act(s, 0, "cambio", { id: antes[0][0].id });
  assert.equal(s.jugadores[0].mano.length, 9);
  assert.throws(() => act(s, 0, "cambio", { id: antes[0][1].id }));
  const vista = l.estadoPara(s, 1);
  assert(!JSON.stringify(vista).includes(antes[0][0].id));
  act(s, 1, "cambio", { id: antes[1][0].id });
  assert(s.jugadores[1].mano.includes(antes[0][0]));
  assert(s.jugadores[0].mano.includes(antes[1][0]));
  assert.equal(s.turno, (s.repartidor + 1) % 2);
  assert.throws(() => act(s, s.turno, "robar"));
  act(s, 0, "listo");
  assert.throws(() => act(s, s.turno, "robar"));
  act(s, 1, "listo");
  assert.throws(() => act(s, 1 - s.turno, "robar"));
  act(s, s.turno, "robar");
  assert.equal(l.estadoPara(s, 1 - s.turno).cartaNueva, null);
  assert.equal(l.estadoPara(s, 1 - s.turno).origen, null);
  assert.equal(l.estadoPara(s, s.turno).origen, "mazo");
  assert.equal(l.estadoPara(s, s.turno).cartaNueva.id, s.borrador.inicial.entrada.id);
  assert(!s.declaracion);
});

test("melds, as bajo, desmoche y búsqueda directa", () => {
  const c = n => carta("picas", n);
  assert.equal(l.ordenarMeld([c(12), c(13), c(1)]), null);
  assert(l.ordenarMeld([c(1), c(2), c(3)]));
  assert.equal(l.ordenarMeld([c(13), c(1), c(2)]), null);
  const e = { mano: [c(7), c(8)], melds: [[c(1), c(2), c(3), c(4)]], entrada: c(5) };
  assert.deepEqual(l.buscarJugada(e), { ids: [c(5).id], destino: 0 });
  assert.equal(l.mover(e, [c(4).id, c(7).id, c(8).id], null), null);
  const n = l.mover(e, [c(4).id, c(5).id], 0);
  assert.equal(n, null);
  assert(l.mover(e, [c(5).id], 0));
  const ampliacion = { mano: [c(1)], melds: [[c(2), c(3), c(4)]], entrada: c(5) };
  assert.deepEqual(l.buscarJugada(ampliacion), { ids: [c(5).id], destino: 0 });
  const hueco = { mano: [c(1)], melds: [[c(5), c(6), c(7)]], entrada: c(3) };
  hueco.mano = [c(4)];
  const sugerencia = l.buscarJugada(hueco);
  assert(sugerencia);
  assert(l.mover(hueco, sugerencia.ids, sugerencia.destino));
});

test("declaración y peladilla con as bajo", () => {
  const mano = [carta("picas", 1), carta("picas", 13), carta("corazones", 2), carta("diamantes", 4), carta("treboles", 6), carta("corazones", 8), carta("diamantes", 10), carta("treboles", 11), carta("corazones", 12)];
  assert.equal(l.victoriaEspecial(mano, "peladilla"), true);
  mano[2] = carta("picas", 2);
  assert.equal(l.victoriaEspecial(mano, "peladilla"), false);
  const cuatro = ["picas", "treboles", "corazones", "diamantes"].map(p => carta(p, 7)).concat([1,2,3,4,5].map(v => carta("picas", v)));
  assert(l.victoriaEspecial(cuatro, "cuatro"));
  const s = partida(); s.fase = "cambio"; s.declaracion = true; s.jugadores[0].mano = cuatro;
  act(s, 0, "declarar", { tipoVictoria: "cuatro" }); assert.equal(s.ganador, 0);
});

test("borrador privado, deshacer, devolución y fin por mazo agotado", () => {
  const s = partida(); s.fase = "oferta"; s.turno = 1; s.oferta = { descartador: 0, siguiente: 2 };
  s.jugadores[1].mano = [carta("picas", 2), carta("picas", 3), carta("picas", 9)];
  s.descarte = [carta("picas", 1)];
  act(s, 1, "tomar");
  assert.equal(l.estadoPara(s, 1).origen, "descarte");
  assert.equal(l.estadoPara(s, 0).origen, null);
  act(s, 1, "mover", { ids: ["picas-1", "picas-2", "picas-3"], destino: null });
  assert.equal(l.estadoPara(s, 1).jugadores[1].melds.length, 1);
  assert.equal(l.estadoPara(s, 0).jugadores[1].melds.length, 0);
  act(s, 1, "deshacer"); assert.equal(s.borrador.actual.mano.length, 3);
  act(s, 1, "devolver"); assert.equal(s.fase, "fin"); assert.equal(s.descarte[0].id, "picas-1");
  assert.equal(s.jugadores[1].mano.length, 3);
});

test("reconexión reemplaza el socket sin desconectar al jugador", () => {
  const a = salas.crear("Ana", "a"); salas.unir(a.sala.codigo, "Luis", "b");
  const nueva = salas.reanudar(a.sala.codigo, a.token, "c");
  assert.equal(nueva.anterior, "a"); assert.equal(salas.desconectar(a.sala.codigo, 0, "a"), null);
  assert.equal(a.sala.jugadores[0].socketId, "c");
  assert.throws(() => salas.reanudar(a.sala.codigo, "0".repeat(64), "x"));
});

test("salir del lobby libera el asiento y cambia el anfitrión", () => {
  const a = salas.crear("Ana", "a");
  const b = salas.unir(a.sala.codigo, "Luis", "b");
  salas.salir(a.sala.codigo, "a");
  assert.equal(a.sala.jugadores[0].socketId, "b");
  assert.equal(salas.reanudar(a.sala.codigo, b.token, "c").indice, 0);
  assert.throws(() => salas.reanudar(a.sala.codigo, a.token, "x"));
  salas.salir(a.sala.codigo, "c");
  assert.throws(() => salas.obtener(a.sala.codigo));
});

test("ganar con diez cartas en mesa no exige pagar", () => {
  const s = partida();
  s.fase = "jugada"; s.turno = 0;
  const meld = Array.from({ length: 7 }, (_, i) => carta("picas", i + 1));
  const mano = [carta("picas", 8), carta("picas", 9)];
  const entrada = carta("picas", 10);
  s.jugadores[0].mano = mano; s.jugadores[0].melds = [meld];
  s.borrador = { inicial: { mano, melds: [meld], entrada }, actual: { mano, melds: [meld], entrada }, origen: "mazo" };
  act(s, 0, "mover", { ids: ["picas-8", "picas-9", "picas-10"], destino: 0 });
  assert.equal(s.fase, "fin");
  assert.equal(s.ganador, 0);
  assert.equal(s.jugadores[0].melds[0].length, 10);
  assert.equal(s.descarte.length, 0);
});

test("las declaraciones permanecen abiertas después del cambio", () => {
  const s = partida();
  s.fase = "turno"; s.declaracion = true;
  s.jugadores[0].mano = [carta("picas", 1), carta("picas", 13), carta("corazones", 2), carta("diamantes", 4), carta("treboles", 6), carta("corazones", 8), carta("diamantes", 10), carta("treboles", 11), carta("corazones", 12)];
  act(s, 1, "listo");
  assert.equal(l.estadoPara(s, 0).puedeDeclarar, true);
  act(s, 0, "declarar", { tipoVictoria: "peladilla" });
  assert.equal(s.ganador, 0);
});

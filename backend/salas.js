"use strict";

const { randomBytes, randomInt, timingSafeEqual } = require("crypto");
const logica = require("./logica");
const salas = new Map();
const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const EXPIRACION = 30 * 60 * 1000;

function codigoNuevo() {
  for (let intento = 0; intento < 100; intento++) {
    let codigo = "";
    for (let i = 0; i < 6; i++) codigo += alfabeto[randomInt(alfabeto.length)];
    if (!salas.has(codigo)) return codigo;
  }
  throw new Error("No se pudo crear un código de sala.");
}
function codigoValido(valor) {
  return typeof valor === "string" && /^[A-Za-z0-9]{4,6}$/.test(valor) ? valor.toUpperCase() : "";
}
function nombreValido(valor) {
  if (typeof valor !== "string" || valor.length > 100) throw new Error("Nombre inválido.");
  const nombre = valor.normalize("NFKC").replace(/[\u0000-\u001f\u007f-\u009f<>"'&]/g, "").replace(/\s+/g, " ").trim();
  if (!nombre || nombre.length > 24) throw new Error("El nombre debe tener entre 1 y 24 caracteres.");
  return nombre;
}
function jugador(nombre, socketId) {
  return { nombre, socketId, token: randomBytes(32).toString("hex"), mano: [], melds: [], cambio: null };
}
function obtener(codigo) {
  const clave = codigoValido(codigo);
  const sala = salas.get(clave);
  if (!sala) throw new Error("Sala no encontrada.");
  if (sala.vaciaDesde !== null && Date.now() - sala.vaciaDesde >= EXPIRACION && sala.jugadores.every(j => !j.socketId)) {
    salas.delete(clave);
    throw new Error("Sala no encontrada.");
  }
  return sala;
}
function crear(nombre, socketId) {
  const codigo = codigoNuevo();
  const j = jugador(nombreValido(nombre), socketId);
  const sala = { codigo, jugadores: [j], fase: "lobby", turno: 0, repartidor: null, mazo: [], descarte: [],
    historial: [], ganador: null, motivo: null, declaracion: false, borrador: null, oferta: null, vaciaDesde: null };
  salas.set(codigo, sala);
  return { sala, indice: 0, token: j.token };
}
function unir(codigo, nombre, socketId) {
  const sala = obtener(codigo);
  if (sala.fase !== "lobby" || sala.jugadores.length >= 4) throw new Error("La sala no admite más jugadores.");
  const j = jugador(nombreValido(nombre), socketId);
  sala.jugadores.push(j); sala.vaciaDesde = null;
  return { sala, indice: sala.jugadores.length - 1, token: j.token };
}
function reanudar(codigo, token, socketId) {
  const sala = obtener(codigo);
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw new Error("Token inválido.");
  const bytes = Buffer.from(token, "hex");
  const indice = sala.jugadores.findIndex(j => timingSafeEqual(Buffer.from(j.token, "hex"), bytes));
  if (indice < 0) throw new Error("Token inválido.");
  const j = sala.jugadores[indice];
  const anterior = j.socketId;
  j.socketId = socketId; sala.vaciaDesde = null;
  return { sala, indice, token: j.token, anterior };
}
function salir(codigo, socketId) {
  const sala = obtener(codigo);
  if (sala.fase !== "lobby") throw new Error("No puedes abandonar una partida iniciada.");
  const indice = sala.jugadores.findIndex(j => j.socketId === socketId);
  if (indice < 0) throw new Error("Sesión sustituida.");
  sala.jugadores.splice(indice, 1);
  if (!sala.jugadores.length) salas.delete(sala.codigo);
  else if (sala.jugadores.every(j => !j.socketId)) sala.vaciaDesde = Date.now();
  return sala;
}
function desconectar(codigo, indice, socketId) {
  const sala = salas.get(codigo);
  if (!sala || !sala.jugadores[indice] || sala.jugadores[indice].socketId !== socketId) return null;
  sala.jugadores[indice].socketId = null;
  if (sala.jugadores.every(j => !j.socketId)) sala.vaciaDesde = Date.now();
  return sala;
}
function limpiar(ahora = Date.now()) {
  for (const [codigo, sala] of salas) {
    if (sala.vaciaDesde !== null && ahora - sala.vaciaDesde >= EXPIRACION && sala.jugadores.every(j => !j.socketId)) salas.delete(codigo);
  }
}
function emitir(io, sala) {
  sala.jugadores.forEach((j, indice) => {
    if (j.socketId) io.to(j.socketId).emit("room:state", logica.estadoPara(sala, indice));
  });
}
module.exports = { crear, unir, reanudar, salir, desconectar, limpiar, emitir, obtener };

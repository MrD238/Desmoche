"use strict";

const express = require("express");
const http = require("http");
const path = require("path");
const fs = require("fs");
const { Server } = require("socket.io");
const salas = require("./salas");
const logica = require("./logica");

const app = express();
const carpetaFrontend = path.join(__dirname, "..", "frontend");
const carpetaMusica = path.join(carpetaFrontend, "musica");
app.get("/salud", (_req, res) => res.type("text").send("ok"));
// Lista las canciones .mp3/.ogg/.wav/.m4a de frontend/musica para el reproductor.
app.get("/api/musica", (_req, res) => {
  fs.readdir(carpetaMusica, (error, archivos) => {
    const pistas = error ? [] : archivos.filter(a => /\.(mp3|ogg|wav|m4a)$/i.test(a)).sort()
      .map(a => ({ nombre: a.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), url: "musica/" + encodeURIComponent(a) }));
    res.set({ "Cache-Control": "no-cache", "Access-Control-Allow-Origin": "*" }).json(pistas);
  });
});
app.use(express.static(carpetaFrontend));
const servidor = http.createServer(app);
const io = new Server(servidor, { cors: { origin: "*", methods: ["GET", "POST"] }, maxHttpBufferSize: 16384 });

io.on("connection", socket => {
  let sesion = null;
  function gestionar(callback, operacion) {
    if (typeof callback !== "function") return;
    try { callback(operacion()); }
    catch (error) { callback({ ok: false, error: error instanceof Error ? error.message : "Error interno." }); }
  }
  function conectar(resultado) {
    sesion = { codigo: resultado.sala.codigo };
    if (resultado.anterior && resultado.anterior !== socket.id) {
      const anterior = io.sockets.sockets.get(resultado.anterior);
      if (anterior) anterior.disconnect(true);
    }
    return { ok: true, codigo: resultado.sala.codigo, token: resultado.token };
  }
  function entrada(payload, callback, operacion) {
    gestionar(callback, () => {
      if (sesion) throw new Error("Este socket ya pertenece a una sala.");
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error("Datos inválidos.");
      const resultado = operacion(payload);
      const respuesta = conectar(resultado);
      // El estado sigue al ack para que el cliente ya conozca su sesión.
      setImmediate(() => salas.emitir(io, resultado.sala));
      return respuesta;
    });
  }
  socket.on("room:create", (p, ack) => entrada(p, ack, x => salas.crear(x.nombre, socket.id)));
  socket.on("room:join", (p, ack) => entrada(p, ack, x => salas.unir(x.codigo, x.nombre, socket.id)));
  socket.on("room:resume", (p, ack) => entrada(p, ack, x => salas.reanudar(x.codigo, x.token, socket.id)));
  socket.on("room:leave", (payload, ack) => gestionar(ack, () => {
    if (!sesion) throw new Error("Primero debes entrar en una sala.");
    const sala = salas.salir(sesion.codigo, socket.id);
    sesion = null;
    setImmediate(() => salas.emitir(io, sala));
    return { ok: true };
  }));
  socket.on("game:action", (payload, ack) => gestionar(ack, () => {
    if (!sesion) throw new Error("Primero debes entrar en una sala.");
    const sala = salas.obtener(sesion.codigo);
    const indice = sala.jugadores.findIndex(j => j.socketId === socket.id);
    if (indice < 0) throw new Error("Sesión sustituida.");
    logica.accion(sala, indice, payload);
    setImmediate(() => salas.emitir(io, sala));
    return { ok: true };
  }));
  socket.on("disconnect", () => {
    if (!sesion) return;
    let sala;
    try { sala = salas.obtener(sesion.codigo); } catch (_) { return; }
    const indice = sala.jugadores.findIndex(j => j.socketId === socket.id);
    sala = salas.desconectar(sesion.codigo, indice, socket.id);
    if (sala) salas.emitir(io, sala);
  });
});

const limpieza = setInterval(() => salas.limpiar(), 60 * 1000);
limpieza.unref();
servidor.listen(process.env.PORT || 3000, "0.0.0.0", () => {
  console.log(`Servidor escuchando en ${servidor.address().port}`);
});

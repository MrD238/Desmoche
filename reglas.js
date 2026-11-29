(function (global) {
  "use strict";

  const palos = ["corazones", "diamantes", "treboles", "picas"];

  function crearBaraja(azar = Math.random) {
    const baraja = [];
    for (const palo of palos) {
      for (let valor = 1; valor <= 13; valor++) {
        baraja.push({
          id: `${palo}-${valor}`,
          palo,
          valor,
          color: palo === "corazones" || palo === "diamantes" ? "rojo" : "negro"
        });
      }
    }
    for (let i = baraja.length - 1; i > 0; i--) {
      const j = Math.floor(azar() * (i + 1));
      [baraja[i], baraja[j]] = [baraja[j], baraja[i]];
    }
    return baraja;
  }

  function ordenarMeld(cartas) {
    if (!Array.isArray(cartas) || cartas.length < 3 || cartas.length > 10) return null;
    const ids = new Set();
    for (const carta of cartas) {
      if (!carta || typeof carta.id !== "string" || ids.has(carta.id) ||
          !palos.includes(carta.palo) || !Number.isInteger(carta.valor) ||
          carta.valor < 1 || carta.valor > 13 ||
          carta.id !== `${carta.palo}-${carta.valor}` ||
          carta.color !== (carta.palo === "corazones" || carta.palo === "diamantes" ? "rojo" : "negro")) return null;
      ids.add(carta.id);
    }

    if (cartas.length <= 4 && cartas.every(carta => carta.valor === cartas[0].valor)) {
      const rojas = cartas.filter(carta => carta.color === "rojo");
      const negras = cartas.filter(carta => carta.color === "negro");
      if (Math.abs(rojas.length - negras.length) > 1) return null;
      const resultado = [];
      let siguiente = rojas.length >= negras.length ? rojas : negras;
      while (resultado.length < cartas.length) {
        resultado.push(siguiente.shift());
        siguiente = siguiente === rojas ? negras : rojas;
      }
      return resultado;
    }

    if (!cartas.every(carta => carta.palo === cartas[0].palo)) return null;
    const ordenadas = cartas.slice().sort((a, b) => a.valor - b.valor);
    const consecutivas = lista => lista.every((carta, i) => i === 0 || carta.valor === lista[i - 1].valor + 1);
    if (consecutivas(ordenadas)) return ordenadas;
    if (ordenadas[0].valor === 1) {
      const altas = ordenadas.slice(1);
      if (altas[altas.length - 1].valor === 13 && consecutivas(altas)) {
        return altas.concat(ordenadas[0]);
      }
    }
    return null;
  }

  function mover(estado, ids, destino) {
    if (!estado || !Array.isArray(estado.mano) || !Array.isArray(estado.melds) ||
        !Array.isArray(ids) || ids.length === 0 || new Set(ids).size !== ids.length ||
        (destino !== null && (!Number.isInteger(destino) || destino < 0 || destino >= estado.melds.length))) return null;
    if (!estado.melds.every(Array.isArray)) return null;

    const seleccion = new Set(ids);
    const encontradas = new Map();
    const registrar = carta => {
      if (carta && seleccion.has(carta.id)) {
        encontradas.set(carta.id, (encontradas.get(carta.id) || 0) + 1);
      }
    };
    estado.mano.forEach(registrar);
    if (estado.entrada) registrar(estado.entrada);
    estado.melds.forEach(meld => meld.forEach(registrar));
    if (ids.some(id => encontradas.get(id) !== 1)) return null;
    if (destino !== null && estado.melds[destino].some(carta => seleccion.has(carta.id))) return null;

    const cartas = [];
    const extraer = carta => {
      if (seleccion.has(carta.id)) {
        cartas.push(carta);
        return false;
      }
      return true;
    };
    const mano = estado.mano.filter(extraer);
    let entrada = estado.entrada;
    if (entrada && !extraer(entrada)) entrada = null;
    const melds = [];
    for (let i = 0; i < estado.melds.length; i++) {
      const original = estado.melds[i];
      const restante = original.filter(extraer);
      if (restante.length !== original.length) {
        const ordenado = ordenarMeld(restante);
        if (!ordenado) return null;
        melds.push(ordenado);
      } else {
        melds.push(original.slice());
      }
    }
    const combinado = ordenarMeld(destino === null ? cartas : melds[destino].concat(cartas));
    if (!combinado) return null;
    if (destino === null) melds.push(combinado);
    else melds[destino] = combinado;
    return { ...estado, mano, melds, entrada };
  }

  function buscarJugada(estado) {
    if (!estado || !estado.entrada || !Array.isArray(estado.mano) || !Array.isArray(estado.melds) ||
        !estado.melds.every(Array.isArray)) return null;
    const disponibles = [estado.entrada, ...estado.mano, ...estado.melds.flat()];
    let mejor = null;
    let mejorPuntuacion = -1;
    // La entrada ocupa el primer bit y siempre debe estar incluida.
    const combinaciones = 2 ** disponibles.length;
    for (let mascara = 1; mascara < combinaciones; mascara += 2) {
      const ids = [];
      let puntuacion = 0;
      for (let i = 0; i < disponibles.length; i++) {
        if (Math.floor(mascara / (2 ** i)) % 2 === 1) {
          ids.push(disponibles[i].id);
          if (i <= estado.mano.length) puntuacion++;
        }
      }
      if (puntuacion <= mejorPuntuacion) continue;
      for (let destino = -1; destino < estado.melds.length; destino++) {
        const indice = destino === -1 ? null : destino;
        if (mover(estado, ids, indice)) {
          mejor = { ids, destino: indice };
          mejorPuntuacion = puntuacion;
          break;
        }
      }
    }
    return mejor;
  }

  function sugerirDescarte(mano) {
    if (!Array.isArray(mano) || mano.length === 0) return null;
    let peor = mano[0];
    let menorUtilidad = Infinity;
    for (let i = 0; i < mano.length; i++) {
      const carta = mano[i];
      let utilidad = 0;
      for (let j = 0; j < mano.length; j++) {
        if (i === j) continue;
        const otra = mano[j];
        if (carta.valor === otra.valor) utilidad += 2;
        if (carta.palo === otra.palo) {
          const distancia = Math.min(
            Math.abs(carta.valor - otra.valor),
            Math.abs((carta.valor === 1 ? 14 : carta.valor) - (otra.valor === 1 ? 14 : otra.valor))
          );
          if (distancia === 1) utilidad += 2;
          else if (distancia === 2) utilidad += 1;
        }
      }
      if (utilidad < menorUtilidad) {
        menorUtilidad = utilidad;
        peor = carta;
      }
    }
    return peor.id;
  }

  global.DesmocheReglas = { crearBaraja, ordenarMeld, mover, buscarJugada, sugerirDescarte };
})(globalThis);

(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const storageKey = 'desmoche:sesion';
  const defaultServer = `http://${location.protocol === 'file:' || !location.hostname ? 'localhost' : location.hostname.includes(':') ? `[${location.hostname.replace(/^\[|\]$/g, '')}]` : location.hostname}:3000`;
  let session = null;
  let socket = null;
  let state = null;
  let selected = new Set();
  let ready = false;
  let pending = false;
  let generation = 0;
  let currentScript = null;
  let notice = '';

  function readSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (saved && typeof saved.codigo === 'string' && typeof saved.token === 'string' && typeof saved.serverURL === 'string') return saved;
    } catch (_) { /* El acceso al almacenamiento puede estar bloqueado. */ }
    return null;
  }
  function saveSession(value) {
    session = value;
    try { sessionStorage.setItem(storageKey, JSON.stringify(value)); }
    catch (_) { showError('No se pudo guardar la sesión en esta pestaña; al recargar podrías perder el acceso a la sala.'); }
  }
  function clearSession() {
    try { sessionStorage.removeItem(storageKey); } catch (_) { /* No hay almacenamiento accesible. */ }
    session = null;
  }
  function showError(message) { $('error').textContent = String(message || 'Ocurrió un error.'); $('error').hidden = false; }
  function clearError() { $('error').hidden = true; $('error').textContent = ''; }
  function connection(text, status) {
    $('connection-status').textContent = text;
    $('connection-dot').className = `connection-dot${status ? ` ${status}` : ''}`;
  }
  function updateRecovery(text) {
    $('recovery').hidden = !session;
    $('recovery-text').textContent = text || 'Tu sala está guardada en esta pestaña.';
    $('entry').hidden = Boolean(session);
    $('leave').hidden = !session;
  }
  function normalizeURL(value) {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) throw new Error('Usa una dirección HTTP o HTTPS del servidor, sin ruta ni credenciales.');
    return url.origin;
  }
  function loadClient(url, run) {
    return new Promise((resolve, reject) => {
      if (currentScript) currentScript.remove();
      window.io = undefined;
      const script = document.createElement('script');
      currentScript = script;
      let finished = false;
      const done = (error) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        script.onload = null; script.onerror = null;
        if (error) { script.remove(); reject(error); } else resolve();
      };
      const timer = setTimeout(() => done(new Error('El servidor tardó demasiado en responder. Comprueba la dirección y reintenta.')), 10000);
      script.onload = () => run !== generation ? done(new Error('Conexión cancelada.')) : typeof window.io === 'function' ? done() : done(new Error('El servidor no proporcionó el cliente Socket.IO.'));
      script.onerror = () => done(new Error('No se pudo cargar Socket.IO desde el servidor. Comprueba la dirección y reintenta.'));
      script.src = `${url}/socket.io/socket.io.js`;
      document.head.appendChild(script);
    });
  }
  function acknowledge(event, payload, callback) {
    if (!socket || !socket.connected) { callback({ok:false, error:'No hay conexión. Reintenta cuando vuelva el servidor.'}); return; }
    const active = socket;
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      callback({ok:false, timeout:true, error:'El servidor no respondió a tiempo. Comprueba el estado antes de reintentar.'});
    }, 10000);
    active.emit(event, payload, response => {
      if (settled || active !== socket) return;
      settled = true;
      clearTimeout(timer);
      callback(response && typeof response.ok === 'boolean' ? response : {ok:false,error:'Respuesta inesperada del servidor.'});
    });
  }
  function connect(url, operation, payload) {
    const run = ++generation;
    if (socket) { socket.removeAllListeners(); socket.disconnect(); socket = null; }
    ready = false; pending = true; selected.clear();
    connection('Conectando…', 'pending');
    clearError();
    if (session) updateRecovery('Conectando para recuperar tu sala…');
    render();
    loadClient(url, run).then(() => {
      if (run !== generation) return;
      const client = window.io(url, {autoConnect:false, reconnection:true, reconnectionDelay:1000, reconnectionDelayMax:5000, timeout:10000});
      socket = client;
      let initial = operation;
      client.on('connect', () => {
        if (run !== generation) return;
        ready = false; pending = true;
        connection(session ? 'Reanudando…' : 'Conectado · entrando…', 'pending');
        const event = session ? 'room:resume' : initial;
        const data = session ? {codigo:session.codigo, token:session.token} : payload;
        if (!event) { pending = false; connection('Conectado', 'online'); render(); return; }
        acknowledge(event, data, response => {
          if (run !== generation || client !== socket) return;
          pending = false;
          if (!response.ok) {
            ready = false;
            showError(response.error || 'No se pudo entrar a la sala.');
            if (!session) {
              if (response.timeout) showError('No se confirmó la entrada. La sala podría haberse creado; espera o consulta al anfitrión antes de intentar de nuevo.');
              client.disconnect(); connection('Sin conexión');
            } else updateRecovery('No se pudo reanudar. Conservamos tu sesión; revisa el error y reintenta.');
            render(); return;
          }
          if (typeof response.codigo !== 'string' || typeof response.token !== 'string') {
            showError('La respuesta de la sala está incompleta.');
            if (session) updateRecovery('No se pudo confirmar la sesión. Reintenta.');
            else { client.disconnect(); connection('Sin conexión'); }
            render(); return;
          }
          saveSession({codigo:response.codigo, token:response.token, serverURL:url});
          initial = null;
          ready = true;
          clearError();
          connection('Conectado', 'online');
          updateRecovery('Conectado. Esperando el estado de la sala…');
          if (state) $('recovery').hidden = true;
          render();
        });
      });
      client.on('room:state', incoming => {
        if (run !== generation || !incoming || typeof incoming !== 'object') return;
        const previous = state;
        state = incoming;
        if (!previous || previous.fase !== state.fase || previous.turno !== state.turno ||
            (state.fase === 'cambio' && state.jugadores[state.yo].seleccionoCambio)) selected.clear();
        else {
          const available = new Set([...state.mano, ...state.jugadores[state.yo].melds.flat(), ...(state.cartaNueva ? [state.cartaNueva] : [])].map(c => c.id));
          for (const id of selected) if (!available.has(id)) selected.delete(id);
        }
        notice = '';
        if (session && ready) $('recovery').hidden = true;
        render();
      });
      client.on('disconnect', () => {
        if (run !== generation) return;
        ready = false; pending = false; selected.clear();
        if (session) {
          connection('Desconectado · reintentando', 'pending');
          updateRecovery('Conexión perdida. Reintentando sin crear otra sala…');
        } else {
          client.disconnect();
          connection('Sin conexión');
          showError('Se perdió la conexión antes de confirmar la entrada. La sala podría haberse creado; comprueba antes de intentarlo de nuevo.');
        }
        render();
      });
      client.on('connect_error', () => {
        if (run !== generation) return;
        ready = false; pending = false;
        if (session) {
          connection('Sin conexión · reintentando', 'pending');
          updateRecovery('No se puede conectar. Comprueba el servidor o pulsa Reintentar conexión.');
        } else {
          client.disconnect();
          connection('Sin conexión');
          showError('No se puede conectar al servidor. Comprueba la dirección y vuelve a intentarlo.');
        }
        render();
      });
      client.connect();
    }).catch(error => {
      if (run !== generation) return;
      pending = false; ready = false; connection('Sin conexión');
      showError(error.message);
      if (session) updateRecovery('No se pudo conectar. Tu sesión sigue guardada; pulsa Reintentar conexión.');
      render();
    });
  }
  function startEntry(operation) {
    if (session || pending) return;
    const name = $('name').value.trim();
    if (!name) { showError('Escribe tu nombre.'); $('name').focus(); return; }
    let url;
    try { url = normalizeURL($('server').value); } catch (error) { showError(error.message || 'Dirección del servidor no válida.'); $('server').focus(); return; }
    const code = $('code').value.trim();
    if (operation === 'room:join' && !code) { showError('Escribe el código de la sala.'); $('code').focus(); return; }
    state = null;
    connect(url, operation, operation === 'room:create' ? {nombre:name} : {codigo:code,nombre:name});
  }
  function leave() {
    if (!session || pending) return;
    const inLobby = state && state.fase === 'lobby' && ready && socket && socket.connected;
    const message = inLobby ? '¿Salir de la sala?' : 'Si borras esta sesión no podrás volver a la sala desde esta pestaña. Una partida iniciada quedará pausada. ¿Continuar?';
    if (!confirm(message)) return;
    const finish = () => {
      ++generation;
      if (socket) { socket.removeAllListeners(); socket.disconnect(); socket = null; }
      if (currentScript) currentScript.remove();
      clearSession(); state = null; ready = false; pending = false; selected.clear(); notice = '';
      clearError(); connection('Sin conexión'); updateRecovery(); render();
    };
    if (!inLobby) { finish(); return; }
    pending = true; render();
    acknowledge('room:leave', {}, response => {
      pending = false;
      if (!response.ok) { showError(response.error || 'No se pudo salir de la sala.'); render(); return; }
      finish();
    });
  }
  function action(tipo, extra = {}) {
    if (!session || !state || !ready || !socket || !socket.connected || state.pausada || pending) return;
    pending = true; clearError(); render();
    acknowledge('game:action', {tipo,...extra}, response => {
      pending = false;
      if (!response.ok) showError(response.error || 'El servidor rechazó la acción.');
      else selected.clear();
      render();
    });
  }
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = String(text);
    return node;
  }
  // ---- Animaciones: solo se animan cartas nuevas, no todo el render ----
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seenCards = new Set();
  let freshCards = new Set(), dealIndex = 0, firstState = true;
  let lastDiscardId = null, lastNewId = null, lastTurn = null, lastMyGroups = 0, celebrated = false;
  function collectCardIds(s) {
    const ids = [];
    (Array.isArray(s.mano) ? s.mano : []).forEach(c => c && ids.push(c.id));
    if (s.cartaNueva) ids.push(s.cartaNueva.id);
    (Array.isArray(s.jugadores) ? s.jugadores : []).forEach(p => groupsOf(p).forEach(g => cardsOf(g).forEach(c => c && ids.push(c.id))));
    return ids;
  }
  function prepareAnimations(s) {
    const ids = collectCardIds(s);
    // Al reconectar a mitad de partida no se repite el reparto.
    const midGame = firstState && s.fase !== 'lobby' && s.fase !== 'cambio';
    freshCards = new Set(reducedMotion || midGame ? [] : ids.filter(id => !seenCards.has(id)));
    ids.forEach(id => seenCards.add(id));
    dealIndex = 0; firstState = false;
  }
  function restart(node, className) {
    if (!node || reducedMotion) return;
    node.classList.remove(className); void node.offsetWidth; node.classList.add(className);
  }
  function confetti() {
    if (reducedMotion) return;
    const layer = element('div', 'confetti-layer'); layer.setAttribute('aria-hidden', 'true');
    const colors = ['#e9bb76', '#bc4d4d', '#a9e1ce', '#fffdf7', '#285b66'];
    for (let i = 0; i < 70; i++) {
      const piece = element('span', 'confetti-piece');
      piece.style.setProperty('--x', `${Math.random() * 100}vw`);
      piece.style.setProperty('--dx', `${(Math.random() - 0.5) * 200}px`);
      piece.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
      piece.style.setProperty('--d', `${2.4 + Math.random() * 2}s`);
      piece.style.setProperty('--w', `${Math.random() * 0.8}s`);
      piece.style.background = colors[i % colors.length];
      layer.append(piece);
    }
    document.body.append(layer); setTimeout(() => layer.remove(), 5200);
  }
  function runAnimations(s, myGroupCount) {
    if (reducedMotion) { lastDiscardId = s.descarte && s.descarte.carta ? s.descarte.carta.id : null; lastNewId = s.cartaNueva ? s.cartaNueva.id : null; lastTurn = s.turno; lastMyGroups = myGroupCount; return; }
    const discardId = s.descarte && s.descarte.carta ? s.descarte.carta.id : null;
    if (discardId !== null && discardId !== lastDiscardId) restart($('discard').firstElementChild, 'flip-in');
    lastDiscardId = discardId;
    const newId = s.cartaNueva ? s.cartaNueva.id : null;
    if (newId !== null && newId !== lastNewId) restart($('new-card').firstElementChild, 'flip-in');
    lastNewId = newId;
    if (s.turno !== lastTurn) restart($('turn-label'), 'turn-flash');
    lastTurn = s.turno;
    if (myGroupCount > lastMyGroups) restart($('melds').lastElementChild, 'meld-pop');
    lastMyGroups = myGroupCount;
    if (s.fase === 'fin' && s.ganador != null && !celebrated) { celebrated = true; confetti(); }
    if (s.fase !== 'fin') celebrated = false;
  }

  const suits = {corazones:'♥',diamantes:'♦',treboles:'♣',picas:'♠'};
  function card(cardData, selectable, mini = false) {
    if (!cardData || typeof cardData !== 'object') return element('span','empty','Sin carta');
    const suit = suits[cardData.palo] || '?';
    const value = ({1:'A',11:'J',12:'Q',13:'K'})[cardData.valor] || String(cardData.valor ?? '?');
    const chosen = selected.has(cardData.id);
    const suggested = state && state.sugerencia && Array.isArray(state.sugerencia.ids) && state.sugerencia.ids.includes(cardData.id);
    const node = element(selectable ? 'button' : 'div', `playing-card${cardData.color === 'rojo' ? ' red' : ''}${mini ? ' mini' : ''}${chosen ? ' selected' : ''}${suggested ? ' suggested' : ''}${freshCards.has(cardData.id) ? ' deal' : ''}`);
    if (freshCards.has(cardData.id)) node.style.setProperty('--i', String(Math.min(dealIndex++, 14)));
    const label = `${value} de ${cardData.palo || 'palo desconocido'}`;
    node.setAttribute('aria-label', label + (suggested ? ', sugerida' : ''));
    if (selectable) {
      node.type = 'button'; node.setAttribute('aria-pressed', String(chosen));
      node.addEventListener('click', () => { if (selected.has(cardData.id)) selected.delete(cardData.id); else selected.add(cardData.id); render(); });
    }
    node.append(element('span','card-corner',value + suit), element('span','card-suit',suit), element('span','card-bottom',value + suit));
    return node;
  }
  function groupsOf(player) { return Array.isArray(player && player.melds) ? player.melds : []; }
  function cardsOf(group) { return Array.isArray(group) ? group : group && Array.isArray(group.cartas) ? group.cartas : []; }
  function addButton(parent, text, fn, enabled = true, secondary = false) {
    const button = element('button', secondary ? 'secondary' : '', text);
    button.type = 'button'; button.disabled = !enabled; button.addEventListener('click', fn); parent.append(button);
    return button;
  }
  function render() {
    $('create').disabled = pending; $('join').disabled = pending;
    $('game').hidden = !state;
    if (!state) return;
    prepareAnimations(state);
    const players = Array.isArray(state.jugadores) ? state.jugadores : [];
    const me = players[state.yo] || {};
    const myTurn = state.turno === state.yo && state.yo != null;
    const active = Boolean(ready && socket && socket.connected && !pending && !state.pausada);
    const canSelect = active && ((state.fase === 'jugada' && myTurn) || (state.fase === 'cambio' && !me.seleccionoCambio));
    const myGroups = groupsOf(me);
    const hand = Array.isArray(state.mano) ? state.mano : [];
    const nameOf = index => players[index] && typeof players[index].nombre === 'string' ? players[index].nombre : 'Jugador';
    $('room-code').textContent = state.codigo || (session && session.codigo) || '';
    $('table-status').textContent = state.pausada ? 'Partida pausada' : state.fase === 'lobby' ? 'Esperando jugadores' : state.fase === 'fin' ? 'Ronda terminada' : 'Partida en curso';
    $('turn-label').textContent = state.turno == null ? 'ESPERANDO' : myTurn ? 'TU TURNO' : `TURNO DE ${nameOf(state.turno)}`;
    $('players').replaceChildren();
    players.forEach((player, index) => {
      const box = element('div', `opponent${index === state.turno ? ' active' : ''}`);
      const heading = element('div','opponent-header');
      heading.append(element('span','opponent-name', `${player.nombre || 'Jugador'}${index === state.yo ? ' · tú' : ''}`), element('span','opponent-count',`${player.cartasMano ?? 0} cartas`));
      box.append(heading);
      const meta = [];
      if (!player.conectado) meta.push('Ausente');
      if (index === state.repartidor) meta.push('Reparte');
      if (state.fase === 'cambio') meta.push(player.seleccionoCambio ? 'Cambio elegido' : 'Esperando cambio');
      if (state.esperandoDeclaraciones) meta.push(player.listoDeclarar ? 'Listo para jugar' : 'Revisando mano');
      if (meta.length) box.append(element('div','opponent-meta',meta.join(' · ')));
      const melds = element('div','opponent-melds');
      if (index !== state.yo) groupsOf(player).forEach(group => {
        const row = element('div','meld-group'); cardsOf(group).forEach(c => row.append(card(c,false,true))); melds.append(row);
      });
      box.append(melds); $('players').append(box);
    });
    $('deck-count').textContent = String(state.mazo ?? 0);
    $('discard-count').textContent = String(state.descarte && state.descarte.cantidad != null ? state.descarte.cantidad : 0);
    $('discard').replaceChildren(); if (state.descarte && state.descarte.carta) $('discard').append(card(state.descarte.carta,false));
    $('new-card').replaceChildren(); if (state.cartaNueva) $('new-card').append(card(state.cartaNueva,canSelect && state.fase === 'jugada'));
    $('meld-count').textContent = `${myGroups.length} ${myGroups.length === 1 ? 'grupo' : 'grupos'}`;
    $('melds').replaceChildren();
    if (!myGroups.length) $('melds').append(element('span','empty','Aún no tienes combinaciones sobre la mesa.'));
    myGroups.forEach((group,index) => {
      const row = element('div','meld-group'); row.append(element('span','meld-label',`Combinación ${index + 1}`));
      cardsOf(group).forEach(c => row.append(card(c,canSelect && state.fase === 'jugada'))); $('melds').append(row);
    });
    $('hand-count').textContent = `${hand.length} ${hand.length === 1 ? 'carta' : 'cartas'}`;
    $('hand').replaceChildren();
    if (!hand.length) $('hand').append(element('span','empty',state.fase === 'lobby' ? 'Las cartas llegarán al iniciar.' : 'No hay cartas en tu mano.'));
    hand.forEach(c => $('hand').append(card(c,canSelect)));
    const title = $('phase-title'), description = $('phase-description');
    if (!ready) { title.textContent = 'Esperando conexión'; description.textContent = 'La mesa se actualizará al recuperar la conexión.'; }
    else if (state.pausada) { title.textContent = 'Partida pausada'; description.textContent = 'Esperamos a que regresen las personas ausentes.'; }
    else if (state.fase === 'lobby') { title.textContent = 'Tu lugar en la mesa'; description.textContent = state.anfitrion ? 'Comparte el código. Puedes iniciar cuando haya de dos a cuatro personas conectadas.' : 'Espera a que el anfitrión inicie la partida.'; }
    else if (state.fase === 'cambio') { title.textContent = 'El cambio'; description.textContent = me.seleccionoCambio ? 'Tu carta está elegida. Espera a las demás personas.' : 'Selecciona una carta de tu mano y confirma el cambio.'; }
    else if (state.fase === 'turno' && state.esperandoDeclaraciones) { title.textContent = 'Antes del primer robo'; description.textContent = me.listoDeclarar ? 'Esperamos a que las demás personas revisen su mano.' : 'Si tienes una victoria automática, declárala ahora. Si no, confirma para comenzar.'; }
    else if (state.fase === 'turno') { title.textContent = myTurn ? 'Tu turno' : 'Espera tu turno'; description.textContent = myTurn ? 'Roba del mazo para empezar tu jugada.' : `Ahora juega ${nameOf(state.turno)}.`; }
    else if (state.fase === 'jugada') { title.textContent = myTurn ? 'Tu jugada' : 'En juego'; description.textContent = myTurn ? 'Selecciona cartas de tu mano, la carta nueva o tus combinaciones para formar o añadir. También puedes deshacer o devolver si corresponde.' : `Espera a que ${nameOf(state.turno)} termine su jugada.`; }
    else if (state.fase === 'oferta') { title.textContent = myTurn ? 'Una carta para ti' : 'Se ofrece el descarte'; description.textContent = myTurn ? 'Puedes tomar el descarte o pasar.' : `Espera la decisión de ${nameOf(state.turno)}.`; }
    else if (state.fase === 'fin') { title.textContent = 'Fin de la ronda'; description.textContent = state.ganador == null ? 'La ronda terminó sin ganador.' : `Ganó ${nameOf(state.ganador)}.`; if (state.motivo) description.textContent += ` ${state.motivo}`; }
    else { title.textContent = 'Esperando'; description.textContent = 'Esperando el estado de la partida.'; }
    $('notice').textContent = notice || (state.sugerencia ? 'Las cartas sugeridas están resaltadas. Puedes aplicar la sugerencia o elegir otra jugada.' : '');
    const actions = $('actions'); actions.replaceChildren();
    if (state.fase === 'lobby' && state.anfitrion) addButton(actions,'Iniciar partida',() => action('iniciar'),active && players.length >= 2 && players.length <= 4 && players.every(p => p.conectado));
    if (state.puedeDeclarar) {
      addButton(actions,'Declarar Cuatro Cuerpos',() => action('declarar',{tipoVictoria:'cuatro'}),active);
      addButton(actions,'Declarar Peladilla',() => action('declarar',{tipoVictoria:'peladilla'}),active,true);
    }
    if (state.fase === 'cambio' && !me.seleccionoCambio) addButton(actions,'Confirmar cambio',() => action('cambio',{id:[...selected][0]}),active && selected.size === 1 && hand.some(c => selected.has(c.id)));
    if (state.esperandoDeclaraciones && !me.listoDeclarar) addButton(actions,'Listo para jugar',() => action('listo'),active,true);
    if (state.fase === 'turno' && myTurn && !state.esperandoDeclaraciones) addButton(actions,'Robar del mazo',() => action('robar'),active);
    if (state.fase === 'jugada' && myTurn) {
      addButton(actions,'Formar combinación',() => action('mover',{ids:[...selected],destino:null}),active && selected.size > 0);
      if (myGroups.length) {
        const label = element('label','','Añadir a'); const select = document.createElement('select');
        myGroups.forEach((_,index) => { const option = element('option','',`Combinación ${index + 1}`); option.value = String(index); select.append(option); });
        label.append(select); actions.append(label);
        addButton(actions,'Añadir seleccionadas',() => action('mover',{ids:[...selected],destino:Number(select.value)}),active && selected.size > 0);
      }
      if (state.sugerencia && Array.isArray(state.sugerencia.ids)) addButton(actions,'Aplicar sugerencia',() => action('mover',{ids:state.sugerencia.ids,destino:state.sugerencia.destino}),active,true);
      addButton(actions,'Deshacer',() => action('deshacer'),active,true);
      if (state.cartaNueva && state.origen === 'mazo') addButton(actions,'Descartar carta nueva',() => action('descartar_robo'),active,true);
      if (!state.cartaNueva) addButton(actions,'Pagar con carta elegida',() => action('pagar',{id:[...selected][0]}),active && selected.size === 1 && hand.some(c => selected.has(c.id)),true);
      if (state.origen === 'descarte') addButton(actions,'Devolver descarte',() => action('devolver'),active,true);
    }
    if (state.fase === 'oferta' && myTurn) { addButton(actions,'Tomar descarte',() => action('tomar'),active); addButton(actions,'Pasar',() => action('pasar'),active,true); }
    $('history').replaceChildren();
    const history = Array.isArray(state.historial) ? state.historial : [];
    if (!history.length) $('history').append(element('p','','Todavía no hay jugadas.'));
    history.slice(-8).reverse().forEach(item => $('history').append(element('p','',item)));
    runAnimations(state, myGroups.length);
  }
  $('server').value = defaultServer;
  $('entry-form').addEventListener('submit', event => { event.preventDefault(); startEntry('room:create'); });
  $('join').addEventListener('click', () => startEntry('room:join'));
  $('retry').addEventListener('click', () => { if (session) connect(session.serverURL,'room:resume',{codigo:session.codigo,token:session.token}); });
  $('forget').addEventListener('click',leave); $('leave').addEventListener('click',leave);
  $('open-rules').addEventListener('click',() => $('rules').showModal());
  $('close-rules').addEventListener('click',() => $('rules').close()); $('rules-done').addEventListener('click',() => $('rules').close());
  $('copy-code').addEventListener('click', async () => {
    const code = state && state.codigo;
    if (!code) return;
    try { await navigator.clipboard.writeText(code); notice = 'Código copiado.'; }
    catch (_) { notice = 'No se pudo copiar automáticamente. Selecciona y copia el código visible.'; }
    render();
  });
  session = readSession();
  updateRecovery();
  if (session) { $('server').value = session.serverURL; connect(session.serverURL,'room:resume',{codigo:session.codigo,token:session.token}); }
})();
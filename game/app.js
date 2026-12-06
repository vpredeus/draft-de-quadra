(() => {
  const game = globalThis.DraftGame;
  const players = globalThis.DraftPlayers;
  const online = globalThis.DraftOnline;
  const app = document.querySelector('#app');
  const dialog = document.querySelector('#dialog');
  const steps = document.querySelector('#steps');
  const storageKey = 'draft-de-quadra-v1';
  const palette = {
    verde: { name: 'Verde', fill: '#226347', ink: '#226347', wash: '#e3f2e9' },
    vermelho: { name: 'Vermelho', fill: '#a34436', ink: '#a34436', wash: '#f7e8e1' },
    azul: { name: 'Azul', fill: '#3464ad', ink: '#2c5492', wash: '#e8f0fc' },
    roxo: { name: 'Roxo', fill: '#783fa0', ink: '#68348d', wash: '#f0e6f7' },
    amarelo: { name: 'Amarelo', fill: '#e8b633', ink: '#795712', wash: '#f9eed7' },
    laranja: { name: 'Laranja', fill: '#e47b32', ink: '#923e0b', wash: '#faecdf' },
    rosa: { name: 'Rosa', fill: '#d4518f', ink: '#943060', wash: '#f9e6ee' },
    cinza: { name: 'Cinza', fill: '#747a83', ink: '#4b5260', wash: '#e9edf1' },
    preto: { name: 'Preto', fill: '#202128', ink: '#202128', wash: '#e4e5ea' },
    branco: { name: 'Branco', fill: '#ffffff', ink: '#3f4c46', wash: '#f1f4f0' },
  };
  const defaultColors = ['verde', 'vermelho', 'azul', 'amarelo'];
  const glyphs = {
    mark: '<path d="M2.5 19.5 10 4.5h5l-7.5 15z" fill="currentColor" stroke="none"/><path d="m11 19.5 7.5-15h3L14 19.5z" fill="currentColor" stroke="none"/>',
    arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
    ball: '<circle cx="12" cy="12" r="9"/><path d="m12 8 4 3-1.5 4.5h-5L8 11l4-3Zm0 0V3m4 8 4.6-1.5m-6.1 6 2.8 3.8m-7.8-3.8-2.8 3.8M8 11 3.4 9.5"/>',
    assist: '<path d="M4 18 17 5m-7 0h7v7M4 12v6h6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.2 9.1a2.8 2.8 0 0 1 5.6 0c0 1.8-2.8 2-2.8 4m0 3.5h.01"/>',
    users: '<circle cx="9" cy="7" r="3"/><path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-14a3 3 0 0 1 0 6m4 8v-2a4 4 0 0 0-3-3.9"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18 14 14 0 0 1 0-18Z"/>',
    wallet: '<path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14a2 2 0 0 1 2 2v3h-5a1.5 1.5 0 1 1 0-3h5m-2 3v3a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7"/>',
    gavel: '<path d="m14 12-8 8a1.4 1.4 0 0 1-2-2l8-8m-3-3 3-3 7 7-3 3-7-7Zm-1 1-2-2 5-5 2 2m2 12 2 2 5-5-2-2m-8 12h9"/>',
    shirt: '<path d="m8 4-5 3-2 5 4 2 2-3v9h10v-9l2 3 4-2-2-5-5-3a4 4 0 0 1-8 0Z"/>',
    trophy: '<path d="M8 3h8v8a4 4 0 0 1-8 0V3Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 4v5m-4 1h8"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    play: '<path d="m8 5 11 7-11 7z"/>',
    pause: '<path d="M9 5v14m6-14v14"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
  };

  const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[name]}</svg>`;
  const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const money = value => `R$ ${value}`;
  const skipsLabel = count => `${count} ${count === 1 ? 'pulo' : 'pulos'}`;
  const button = (label, action, options = {}) => `<button type="button" class="button ${options.style ?? 'primary'}" data-action="${action}" ${options.disabled ? 'disabled' : ''}>${options.before ? icon(options.before) : ''}<span>${label}</span>${options.after ? icon(options.after) : ''}</button>`;
  const teamStyle = ({ id, color }) => {
    const { fill, ink, wash } = palette[Object.hasOwn(palette, color) ? color : defaultColors[id]];
    return `--team:${fill};--team-ink:${ink};--team-wash:${wash}`;
  };
  const initials = name => escape(name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('pt-BR'));
  const badge = team => `<span class="team-badge" style="${teamStyle(team)}" aria-hidden="true">${initials(team.name)}</span>`;
  const teamName = team => escape(team.name);
  function portrait(player, className = '') {
    if (player.hasPhoto === false) return `<span class="portrait portrait-fallback ${className}" aria-hidden="true">${initials(player.name)}</span>`;
    return `<img class="portrait ${className}" src="assets/ft_jogadores/${player.id}.jpg" alt="" decoding="async">`;
  }

  let localState = restore();
  let state = localState;
  let count = 3;
  const names = ['Time 1', 'Time 2', 'Time 3', 'Time 4'];
  const setupColors = [...defaultColors];
  const classOptions = [
    ['Atual', 'Atuais'], ['Lenda', 'Lendas'], ['Brasileirão', 'Brasileirão'], ['Champions League', 'Champions League'],
  ];
  const drawClasses = new Set(['Atual', 'Lenda']);
  let timer;
  let speed = 1;
  let roomSession = online.restore();
  let room;
  let pollTimer;
  let pending = false;
  let polling = false;
  let roomError = '';
  let connectionError = '';
  const inOnlineMode = () => location.hash === '#online';
  const canManage = () => !inOnlineMode() || room?.me.host;
  const canControl = id => !inOnlineMode() || room?.me.teamId === id;
  const matchRunning = () => inOnlineMode() ? room?.clock.nextAt != null : Boolean(timer);
  const ownMember = () => room.members.find(member => member.id === room.me.id);

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (!saved?.teams || !['auction', 'lineups', 'league', 'results'].includes(saved.phase)) return null;
      for (const team of saved.teams) {
        if (team.picks) continue;
        team.picks = saved.sales.filter(sale => sale.team === team.id);
        if (saved.phase === 'auction') team.roster = {};
      }
      if (saved.phase === 'league') game.addReturnFixtures(saved.fixtures);
      return saved;
    } catch {
      return null;
    }
  }

  function save() {
    if (inOnlineMode()) return;
    localState = state;
    try {
      if (state) localStorage.setItem(storageKey, JSON.stringify(state));
      else localStorage.removeItem(storageKey);
    } catch {
      // A sessão continua em memória se o navegador bloquear o armazenamento.
    }
  }

  function renderSteps() {
    const current = { auction: 1, lineups: 2, league: 3, results: 3 }[state?.phase] ?? 0;
    steps.innerHTML = `<ol>${['Preparação', 'Leilão', 'Escalação', 'Campeonato'].map((label, index) => `<li ${index === current ? 'aria-current="step" class="active"' : index < current ? 'class="past"' : ''}><span>${index < current ? icon('check') : `0${index + 1}`}</span>${label}</li>`).join('')}</ol>`;
  }

  function hero() {
    return `<section class="hero" aria-labelledby="hero-title">
        <div class="hero-content">
          <p class="hero-label"><span></span> LEILÃO DE FUTSAL</p>
          <h1 id="hero-title">MONTE O TIME.<br><em>DOMINE A<br> QUADRA.</em></h1>
          <p class="hero-description">Dê lances em craques de todas as eras, escale seu quinteto e dispute o título com seus amigos.</p>
          <div class="hero-stats"><span>${icon('wallet')} R$ 20 por time</span><span>${icon('shirt')} 5 por equipe</span></div>
        </div>
      </section>`;
  }

  function modePage() {
    return `<div class="setup-grid mode-grid">${hero()}
      <section class="panel mode-panel" aria-labelledby="mode-title">
        <h2 id="mode-title">Jogar</h2>
        <div class="mode-actions">
          <a class="mode-option mode-local" href="#local"><span class="feature-icon">${icon('users')}</span><span><strong>Jogar local</strong><small>2 a 4 pessoas no mesmo aparelho</small></span>${icon('arrow')}</a>
          <a class="mode-option" href="#online"><span class="feature-icon">${icon('globe')}</span><span><strong>Jogar online</strong><small>2 a 4 pessoas em aparelhos diferentes</small></span>${icon('arrow')}</a>
        </div>
      </section>
    </div>`;
  }

  function onlinePage() {
    if (roomSession) {
      if (!room) return `<section class="panel online-panel"><h1>Jogar online</h1>
        <p>Reconectando à sala ${escape(roomSession.code)}…</p>
        ${button('Voltar às salas', 'forget-room', { style: 'secondary' })}</section>`;
      const me = ownMember();
      const readyToStart = room.members.length >= 2 && room.members.every(member => member.ready);
      return `<section class="panel online-panel" aria-labelledby="online-title">
        <h1 id="online-title">Sala ${room.code}</h1>
        <div class="room-controls">
          ${button('Copiar link do convite', 'copy-invite', { style: 'secondary' })}
          ${button('Editar nome', 'edit-profile', { style: 'secondary' })}
          <button type="button" class="button secondary" data-action="open-colors" aria-haspopup="dialog" aria-label="Cor do time (${palette[me.color].name})" style="${teamStyle(me)}"><span class="team-dot" aria-hidden="true"></span>Cor do time</button>
        </div>
        ${roomMembers()}
        <div class="room-controls">
          ${button(me.ready ? 'Retirar pronto' : 'Estou pronto', 'lobby-ready', { style: me.ready ? 'secondary' : 'primary' })}
          ${room.me.host ? button('Configurar e iniciar leilão', 'configure-start', { after: 'arrow', disabled: !readyToStart }) : ''}
          ${room.lastGame ? button('Ver classificação anterior', 'last-results', { style: 'secondary' }) : ''}
        </div>
        <p class="room-help">${room.members.length < 2 ? 'Convide pelo menos mais um jogador.' : readyToStart
    ? 'Todos estão prontos. O anfitrião pode configurar o sorteio.' : 'O leilão começa quando todos estiverem prontos.'}</p>
      </section>`;
    }
    const invite = new URLSearchParams(location.search).get('sala')?.toUpperCase() ?? '';
    const create = `<section class="panel online-panel" aria-labelledby="create-room-title">
        <span class="feature-icon">${icon('globe')}</span>
        <h2 id="create-room-title">Criar sala</h2>
        <form id="create-room" class="room-form">
          <button type="submit" class="button primary">Criar sala</button>
        </form>
      </section>`;
    const join = `<section class="panel online-panel" aria-labelledby="join-room-title">
        <span class="feature-icon">${icon('users')}</span>
        <h2 id="join-room-title">Entrar em sala</h2>
        <form id="join-room" class="room-form">
          <label>Código da sala<input name="code" maxlength="6" minlength="6" value="${escape(invite)}" autocapitalize="characters" spellcheck="false" required autocomplete="off"></label>
          <button type="submit" class="button primary">Entrar em sala</button>
        </form>
      </section>`;
    return `<h1 class="visually-hidden">Jogar online</h1><div class="online-forms">${invite ? join + create : create + join}</div>`;
  }

  function roomMembers() {
    return `<div class="room-members">${room.game ? '' : `<h2>Jogadores (${room.members.length}/${room.limit})</h2>`}
      <ul>${room.members.map(member => {
    const status = room.game?.phase === 'lineups' ? (member.lineupReady ? 'Escalação confirmada' : 'Escalando')
      : room.game ? '' : (member.ready ? 'Pronto' : 'Aguardando');
    const labels = [member.host && 'Anfitrião', member.id === room.me.id && 'Você', status, member.cancelVote && 'Votou para cancelar'];
    return `<li>${badge(member)}${teamName(member)}<small>${labels.filter(Boolean).join(' · ')}</small></li>`;
  }).join('')}</ul></div>`;
  }

  function roomHeader() {
    if (!room) return '';
    const votes = room.members.filter(member => member.cancelVote).length;
    const voteCount = votes ? ` (${votes}/${room.members.length})` : '';
    const cancelLabel = `Cancelar partida${voteCount}`;
    return `<section class="panel room-header${room.game ? ' room-header--playing' : ''}" aria-label="Informações da sala"><div><strong>Sala ${room.code}</strong>
      <span>${teamName(ownMember())}${room.me.host ? ' · Anfitrião' : ''}</span></div>
      <div class="room-controls">
        ${room.game ? button('Jogadores da sala', 'room-members', { style: 'secondary' }) + button(cancelLabel, 'cancel-vote', { style: 'secondary' }) : ''}
        ${button('Sair da sala', 'leave-room', { style: 'secondary' })}
      </div></section>`;
  }

  function showRoomStatus() {
    const message = roomError || connectionError;
    for (const status of [app.querySelector('#online-status'), dialog.querySelector('.room-dialog-error')]) {
      if (status && status.textContent !== message) status.textContent = message;
    }
  }

  function updateRoom(next) {
    if (!next || (room && room.version >= next.version)) return;
    const previous = room;
    room = next;
    if (!inOnlineMode()) return;
    const before = previous?.game;
    const sameGame = previous?.gameId === next.gameId;
    const membershipChanged = JSON.stringify(previous?.members) !== JSON.stringify(next.members);
    if (dialog.open && dialog.querySelector('.room-members') && membershipChanged) {
      dialog.querySelector('.room-members').outerHTML = roomMembers();
    }
    if (before && next.game && sameGame && membershipChanged) {
      app.querySelector('.room-header').outerHTML = roomHeader();
    }
    if (sameGame && before?.phase === 'league' && next.game?.phase === 'league' && before.matchIndex === next.game.matchIndex) {
      state = next.game;
      const oldMatch = before.fixtures[before.matchIndex];
      const match = state.fixtures[state.matchIndex];
      const clockChanged = (previous.clock.nextAt === null) !== (next.clock.nextAt === null);
      refreshMatch(clockChanged || previous.clock.speed !== next.clock.speed || oldMatch.done !== match.done || previous.me.host !== next.me.host,
        clockChanged || oldMatch.events.length !== match.events.length || oldMatch.done !== match.done);
      announceMatch(match, oldMatch.events.length, oldMatch.done);
      if (dialog.open && dialog.querySelector('.table-wrap') && !oldMatch.done && match.done) openDialog('Classificação', tableView());
      return;
    }
    if (sameGame && before?.phase === 'lineups' && next.game?.phase === 'lineups' && previous.me.host === next.me.host) {
      state = next.game;
      for (const team of state.teams) {
        if (JSON.stringify(before.teams[team.id].roster) === JSON.stringify(team.roster)
          && (team.id !== next.me.teamId || !membershipChanged)) continue;
        const card = app.querySelector(`[data-lineup-team="${team.id}"]`);
        const focused = card.contains(document.activeElement);
        const role = focused && document.activeElement.dataset.role;
        card.outerHTML = lineupCard(team);
        if (focused) {
          app.querySelector(`[data-lineup="${team.id}"][data-role="${role || game.positions[0]}"]`).focus({ preventScroll: true });
        }
      }
      const startButton = app.querySelector('[data-action="start-league"]');
      if (startButton) startButton.disabled = next.members.some(member => !member.lineupReady);
      return;
    }
    if (dialog.open && (before?.phase !== next.game?.phase || !sameGame)) dialog.close();
    if (!next.game && before) roomError = next.lastGame ? '' : 'Partida cancelada por votação.';
    render(!previous || before?.phase !== next.game?.phase);
  }

  function forgetRoom(message = '') {
    clearTimeout(pollTimer);
    roomSession = null;
    room = undefined;
    online.remember(null);
    connectionError = '';
    roomError = message;
    if (inOnlineMode()) render(true);
  }

  function scheduleRoomPoll(delay = 0) {
    clearTimeout(pollTimer);
    if (inOnlineMode() && roomSession) pollTimer = setTimeout(pollRoom, delay);
  }

  function roomPollDelay() {
    if (connectionError) return 3000;
    return room?.clock.nextAt != null ? 450 : 900;
  }

  async function pollRoom() {
    if (pending || polling) {
      scheduleRoomPoll(roomPollDelay());
      return;
    }
    const session = roomSession;
    if (!session || !inOnlineMode()) return;
    polling = true;
    try {
      const result = await online.request({ op: 'state', version: room?.version }, session);
      if (roomSession !== session) return;
      connectionError = '';
      updateRoom(result.room);
      showRoomStatus();
    } catch (error) {
      if (roomSession !== session) return;
      if ([403, 404].includes(error.status)) forgetRoom(error.message);
      else {
        connectionError = 'Conexão com a sala interrompida. Tentando reconectar…';
        showRoomStatus();
      }
    } finally {
      polling = false;
      scheduleRoomPoll(roomPollDelay());
    }
  }

  async function sendRoomRequest(data) {
    if (pending) return;
    pending = true;
    const session = roomSession;
    roomError = '';
    showRoomStatus();
    try {
      const result = await online.request(data, session);
      if (session !== roomSession) return;
      connectionError = '';
      if (result.token) {
        roomSession = { code: result.room.code, token: result.token, dismissedGameId: result.room.gameId };
        online.remember(roomSession);
      }
      if (data.op === 'leave') forgetRoom();
      else updateRoom(result.room);
      return true;
    } catch (error) {
      if (session !== roomSession) return;
      if (session && error.status === 404) forgetRoom(error.message);
      else {
        roomError = error.name === 'TimeoutError' ? 'A sala demorou a responder. Tente novamente.' : error.message;
        if (data.action === 'lineup' && inOnlineMode() && room?.game) {
          const select = app.querySelector(`[data-lineup="${room.me.teamId}"][data-role="${data.role}"]`);
          if (select) select.value = room.game.teams[room.me.teamId].roster[data.role]?.player ?? '';
        }
        updateRoom(error.room);
      }
    } finally {
      pending = false;
      showRoomStatus();
      scheduleRoomPoll(roomPollDelay());
    }
  }

  function roomAction(action, options = {}) {
    if (!room) return;
    const revision = ['lineup', 'suggest', 'lineup-ready'].includes(action) ? room.me.lineupRevision : room.revision;
    return sendRoomRequest({ op: 'action', action, revision, gameId: room.gameId, ...options });
  }

  function setupPage() {
    return `<div class="setup-grid">${hero()}
      <section class="panel setup" aria-labelledby="setup-title">
        <div class="setup-intro">
          <span class="feature-icon">${icon('users')}</span>
          <h2 id="setup-title">Criar campeonato</h2>
          <p>Dê um nome e uma cor a cada time.</p>
        </div>
        <form id="setup-form">
          <fieldset class="count-field">
            <legend>Quantidade de times</legend>
            <div class="segmented">${[2, 3, 4].map(number => `<button type="button" aria-pressed="${count === number}" data-action="count" data-count="${number}">${number} times</button>`).join('')}</div>
          </fieldset>
          <div class="name-fields">${names.slice(0, count).map((name, index) => `<div class="name-field"><button class="name-label" type="button" data-action="open-colors" data-color-team="${index}" aria-haspopup="dialog" aria-label="${colorButtonLabel(index)}" style="${teamStyle({ id: index, color: setupColors[index] })}"><span class="team-dot" aria-hidden="true"></span>Time ${index + 1}</button><input data-team="${index}" aria-label="Nome do time ${index + 1}" name="team-${index}" maxlength="24" value="${escape(name)}" placeholder="Nome do time" autocomplete="off"></div>`).join('')}</div>
          <fieldset class="era-field"><legend>Classes do sorteio</legend><div>${classOptions.map(([value, label]) => `<label><input type="checkbox" value="${value}" data-draw-class ${drawClasses.has(value) ? 'checked' : ''}>${label}</label>`).join('')}</div></fieldset>
          <p class="form-error" id="setup-error" role="alert" hidden></p>
          <p class="setup-note" id="setup-note" aria-live="polite">${poolMessage()}</p>
          <button class="button primary setup-submit" type="submit" ${drawClasses.size ? '' : 'disabled'}><span>Começar leilão</span>${icon('arrow')}</button>
        </form>
      </section>
    </div>
    <section class="game-guide" aria-labelledby="guide-title">
      <h2 id="guide-title">Da mesa à quadra</h2>
      <div class="guide-grid">
        ${guideCard('gavel', 'Dê seu lance', 'O dealer abre com R$ 1 ou usa um pulo disponível. Os outros times podem aumentar o lance ou passar.')}
        ${guideCard('shirt', 'Escale os cinco', 'Compre os atletas e distribua as posições após o leilão. As vagas restantes custam R$ 1 cada.')}
        ${guideCard('trophy', 'Dispute o título', 'Enfrente cada adversário em casa e fora. Acompanhe gols, cartões e defesas na simulação.')}
      </div>
    </section>`;
  }

  function colorButtonLabel(index) {
    return `Cor do Time ${index + 1} (${palette[setupColors[index]].name})`;
  }

  function openColors(trigger) {
    const online = inOnlineMode();
    const id = Number(trigger.dataset.colorTeam);
    const currentColor = online ? ownMember().color : setupColors[id];
    const title = online ? 'Cor do seu time' : `Cor do Time ${id + 1}`;
    openDialog(title, `<div class="color-palette">${Object.entries(palette).map(([color, { name, fill }]) => {
      const selected = currentColor === color;
      return `<button type="button" class="color-option" data-action="pick-color" data-color="${color}" ${online ? '' : `data-color-team="${id}"`} aria-pressed="${selected}" ${selected ? 'autofocus' : ''}><span class="color-swatch" style="--swatch:${fill}" aria-hidden="true"></span>${name}</button>`;
    }).join('')}</div>${online ? '<p class="room-dialog-error form-error" role="alert"></p>' : ''}`);
  }

  function poolMessage() {
    const size = game.poolSize(count, [...drawClasses]);
    const lots = count * game.positions.length;
    if (!drawClasses.size) return `${icon('ball')} Marque pelo menos uma classe para começar.`;
    if (size < lots) return `${icon('ball')} Marque mais categorias para completar os elencos.`;
    return `${icon('ball')} ${lots} atletas no leilão · ${size - lots} reservas`;
  }

  function guideCard(symbol, title, description) {
    return `<article class="guide-card"><span class="feature-icon">${icon(symbol)}</span><div><h3>${title}</h3><p>${description}</p></div></article>`;
  }

  function pageTitle(label, title, detail, extra = '') {
    return `<div class="page-title"><div><p class="eyebrow"><span></span>${label}</p><h1>${title}</h1><p>${detail}</p></div>${extra}</div>`;
  }

  function rosterHeader(team, status) {
    return `<div class="roster-head">${badge(team)}<div><h3>${teamName(team)}</h3><span>${status}</span></div><strong>${money(team.balance)}</strong></div>`;
  }

  function rosterCard(team) {
    return `<article class="roster-card" style="${teamStyle(team)}">${rosterHeader(team, `${team.picks.length}/5 comprados · ${skipsLabel(game.skipsLeft(team))}`)}
      <ul>${team.picks.map(pick => `<li>${portrait(players[pick.player])}<span>${players[pick.player].name}</span><small>${money(pick.price)}</small></li>`).join('') || '<li class="roster-empty">Nenhum atleta comprado</li>'}</ul></article>`;
  }

  function auctionPage() {
    const { cursor, auctionLimit, lot, teams } = state;
    const player = players[state.deck[cursor]];
    const tags = player.era === 'Aposentado' ? ['Aposentado', ...player.drawClasses] : player.drawClasses;
    const tagStyles = { Atual: 'era', Lenda: 'era legend' };
    const dealer = teams[lot.dealer];
    const progress = 100 * (cursor + 1) / auctionLimit;
    return `${pageTitle('Leilão', 'Quem dá mais?', 'Um craque por vez. Confira seu saldo antes de dar o lance.', `<div class="lot-count"><span>LOTE</span><strong>${cursor + 1}<small> / ${auctionLimit}</small></strong></div>`)}
      <div class="stage-progress" role="progressbar" aria-label="Progresso do leilão" aria-valuenow="${cursor + 1}" aria-valuemin="0" aria-valuemax="${auctionLimit}"><span style="width:${progress}%"></span></div>
      <div class="auction-grid">
        <section class="player-panel" aria-label="Atleta sorteado">
          ${portrait(player, 'auction-portrait')}
          <div class="player-tags">${tags.map(tag => `<span class="${tagStyles[tag] ?? ''}">${tag}</span>`).join('')}</div>
          <div class="player-rating"><strong>${player.rating}</strong><span>NOTA NO JOGO</span></div>
          <div class="player-info"><p>${player.country}</p><h2>${player.name}</h2></div>
        </section>
        <section class="panel bid-panel" aria-label="Lances e arremate">
          ${lot.sold ? saleDetails(lot.sold, teams, cursor + 1 >= auctionLimit) : liveBid(lot, dealer, teams[lot.turn])}
          ${lot.history.length ? `<details class="bid-history"><summary>Histórico do lote (${lot.history.length})</summary><ol>${[...lot.history].reverse().map(entry => `<li><span>${teamName(teams[entry.team])}</span><strong>${entry.skipped ? 'Usou um pulo' : entry.passed ? 'Passou' : money(entry.price)}</strong></li>`).join('')}</ol></details>` : ''}
        </section>
      </div>
      <section class="section-block"><h2>Elencos e saldos</h2><div class="roster-grid">${teams.map(team => rosterCard(team)).join('')}</div></section>`;
  }

  function saleDetails(sale, teams, finalLot) {
    const team = teams[sale.team];
    return `<div class="bid-content"><div class="bid-label">${icon('check')} Arrematado</div><h2>${teamName(team)}</h2><p>Atleta adicionado ao elenco.</p><div class="bid-amount"><span>Valor da compra</span><strong>${money(sale.price)}</strong></div>
      ${canManage() ? button(finalLot ? 'Fechar elencos' : 'Sortear próximo atleta', 'next-lot', { after: 'arrow' }) : '<p>Aguarde o anfitrião avançar o leilão.</p>'}</div>`;
  }

  function liveBid(lot, dealer, team) {
    const min = (lot.bid?.price ?? 0) + 1;
    const max = game.maxBid(team);
    const canSkip = inOnlineMode() ? room.canSkip : game.canSkip(state, team.id);
    const secondary = lot.bid ? button('Passar', 'pass', { style: 'secondary' })
      : button('Pular atleta', 'skip', { style: 'secondary', disabled: !canSkip });
    const openingNote = game.skipsLeft(team) && !canSkip ? 'Este atleta é necessário para fechar os elencos.' : '';
    return `<div class="bid-content"><p class="bid-label"><span class="pulse-dot"></span>${lot.bid ? `Dealer · ${teamName(dealer)}` : 'Dealer · abertura do lance'}</p>
      <h2>${teamName(team)}, sua vez</h2>
      <div class="bid-amount"><span>${lot.bid ? `Maior lance · ${teamName(state.teams[lot.bid.team])}` : 'Lance inicial'}</span><strong>${money(lot.bid?.price ?? 1)}</strong></div>
      ${canControl(team.id) ? `<form id="bid-form"><div class="bid-fields"><label>Seu lance (R$)<input id="bid-value" name="bid" type="number" min="${min}" max="${max}" step="1" value="${min}" required inputmode="numeric"></label></div>
      <p class="bid-note">Limite de ${money(max)} com R$ 1 reservado por outra vaga.${!lot.bid && openingNote ? ` ${openingNote}` : ''}</p>
      <div class="bid-buttons">${secondary}<button type="submit" class="button primary"><span>${lot.bid ? 'Aumentar lance' : 'Abrir leilão'}</span>${icon('gavel')}</button></div></form>` : '<p class="bid-note">Aguarde sua vez de jogar.</p>'}</div>`;
  }

  function lineupsPage() {
    const forced = state.sales.filter(sale => sale.forced);
    const incomplete = inOnlineMode() ? room.members.some(member => !member.lineupReady) : state.teams.some(team => game.emptySlots(team).length);
    const detail = inOnlineMode() ? 'Confirme sua escalação quando terminar. Os confrontos são liberados quando todos confirmarem.'
      : 'Escolha livremente quem joga em cada posição. Para trocar dois atletas, selecione um deles na posição do outro.';
    return `${pageTitle('Escalação', 'Monte os quintetos', detail, canManage() ? button('Sortear confrontos', 'start-league', { after: 'arrow', disabled: incomplete }) : '')}
      <div class="roster-grid lineup-grid">${state.teams.map(lineupCard).join('')}</div>
      ${forced.length ? `<section class="panel closing-panel"><h2>Compras obrigatórias</h2><p>Estes atletas completaram os elencos por ${money(1)} cada.</p><ul>${forced.map(sale => `<li><span>${teamName(state.teams[sale.team])}</span><strong>${players[sale.player].name}</strong></li>`).join('')}</ul></section>` : ''}`;
  }

  function lineupCard(team) {
    const empty = game.emptySlots(team).length;
    const own = canControl(team.id);
    const ready = inOnlineMode() && own && ownMember().lineupReady;
    return `<article class="roster-card expanded" data-lineup-team="${team.id}" style="${teamStyle(team)}">${rosterHeader(team, `${5 - empty}/5 escalados`)}
      <div class="lineup-fields">${game.positions.map(role => {
        const pick = team.roster[role];
        return `<label><span>${game.roles[role]}</span><div class="lineup-select">${pick ? portrait(players[pick.player]) : '<span class="empty-portrait" aria-hidden="true"></span>'}<select data-lineup="${team.id}" data-role="${role}" aria-label="${game.roles[role]} de ${teamName(team)}" ${own ? '' : 'disabled'}><option value="">Selecione um atleta</option>${team.picks.map(({ player }) => `<option value="${player}" ${pick?.player === player ? 'selected' : ''}>${players[player].name}</option>`).join('')}</select></div></label>`;
      }).join('')}</div>
      ${own ? `<button class="button secondary suggest-button" type="button" data-action="suggest" data-team="${team.id}" ${empty ? '' : 'disabled'}>Sugerir escalação</button>` : ''}
      ${inOnlineMode() && own ? button(ready ? 'Reabrir escalação' : 'Confirmar escalação', 'lineup-ready', { style: ready ? 'secondary' : 'primary', disabled: empty > 0 }) : ''}
    </article>`;
  }

  function matchStatus(match) {
    if (match.done) return 'Fim de jogo';
    if (!match.minute && !matchRunning()) return 'Pré-jogo';
    if (!matchRunning()) return 'Pausado';
    return match.minute < 20 ? '1º tempo' : match.minute === 20 ? 'Intervalo' : '2º tempo';
  }

  function roundLabel({ leg, round }) {
    const label = { ida: 'Ida', volta: 'Volta' }[leg];
    return label ? `${label} · Rodada ${round}` : `Rodada ${round}`;
  }

  function fixtureList(championship = state) {
    return `<ol class="fixture-list">${championship.fixtures.map((match, index) => `<li class="${index === championship.matchIndex && championship.phase === 'league' ? 'current' : ''}"><span>${roundLabel(match)}</span><div><strong title="Em casa">${teamName(championship.teams[match.home])}</strong><b>${match.done ? match.score.join(' – ') : '×'}</b><strong title="Fora de casa">${teamName(championship.teams[match.away])}</strong></div></li>`).join('')}</ol>`;
  }

  function leaguePage() {
    const match = state.fixtures[state.matchIndex];
    const teams = [state.teams[match.home], state.teams[match.away]];
    return `${pageTitle('Campeonato', 'Bola em jogo', `${roundLabel(match)} · Jogo ${state.matchIndex + 1} de ${state.fixtures.length}`, button('Classificação', 'table', { style: 'secondary', before: 'list' }))}
      <div class="league-live-grid"><section class="score-panel" aria-label="Placar">
        <p class="match-status" id="match-status">${matchStatus(match)}</p>
        <div class="scoreboard">${teams.map((team, side) => `<div>${badge(team)}<h2>${teamName(team)}</h2><span class="venue-label">${side ? 'Fora de casa' : 'Em casa'}</span><span id="score-${side}" class="score">${match.score[side]}</span></div>`).join('')}</div>
        <div class="clock-line"><span id="match-clock">${formatClock(match.minute)}</span><progress id="match-progress" aria-label="Tempo de jogo" value="${match.minute}" max="${game.duration}"></progress><span>40:00</span></div>
        <div class="match-controls" id="match-controls">${matchControls(match)}</div>
      </section>
        <section class="panel court-panel"><h2>Na quadra</h2><div class="court-teams">${teams.map(team => `<span style="${teamStyle(team)}"><i></i>${teamName(team)}</span>`).join('')}</div><div id="court-players" class="court">${courtView(match)}</div><div class="court-legend">${Object.entries(courtSymbols).map(([type, label]) => `<span>${courtMarker(type)}${label}</span>`).join('')}</div></section>
        <section class="panel timeline"><h2>Lances da partida</h2><p id="match-announcement" role="status" class="visually-hidden"></p><ol id="events">${eventsView(match)}</ol></section>
        <section class="panel match-list"><h2>Confrontos</h2>${fixtureList()}</section>
      </div>`;
  }

  const courtCoordinates = { GOL: [50, 11], FIX: [50, 24], AD: [25, 32], AE: [75, 32], PIV: [50, 43] };
  const courtSymbols = { goal: 'Gol', assist: 'Assistência', yellow: 'Amarelo', red: 'Vermelho' };

  function courtMarker(type, quantity = 1) {
    const symbol = type === 'goal' ? icon('ball') : type === 'assist' ? icon('assist') : '<i></i>';
    return `<span class="court-marker ${type}" title="${courtSymbols[type]}${quantity > 1 ? ` (${quantity})` : ''}">${symbol}${quantity > 1 ? `<b>${quantity}</b>` : ''}</span>`;
  }

  function courtView(match) {
    const teams = [state.teams[match.home], state.teams[match.away]];
    return `<div class="court-lines" aria-hidden="true"><i></i><i></i><i></i></div>${teams.map((team, side) => game.positions.map(role => {
      const player = players[team.roster[role].player];
      const [x, y] = courtCoordinates[role];
      const markers = { goal: 0, assist: 0, yellow: 0, red: 0 };
      for (const event of match.events) {
        if (event.player === player.id && Object.hasOwn(markers, event.type)) markers[event.type]++;
        if (event.assistant === player.id) markers.assist++;
      }
      const description = Object.entries(markers).filter(([, total]) => total).map(([type, total]) => `${courtSymbols[type]} (${total})`).join(', ');
      const label = `${player.name}, ${team.name}, ${game.roles[role]}${description ? `, ${description}` : ''}`;
      return `<div class="court-player ${markers.red ? 'sent-off' : ''}" style="${teamStyle(team)};--x:${side ? 100 - x : x}%;--y:${side ? 100 - y : y}%" role="img" aria-label="${escape(label)}" title="${escape(label)}"><div class="court-token">${portrait(player)}<div class="court-badges" aria-hidden="true">${Object.entries(markers).filter(([, total]) => total).map(([type, total]) => courtMarker(type, total)).join('')}</div></div><span class="court-name">${player.name}</span></div>`;
    }).join('')).join('')}`;
  }

  function formatClock(minutes) {
    return `${String(minutes).padStart(2, '0')}:00`;
  }

  function matchControls(match) {
    if (!canManage()) {
      if (!match.done && matchRunning()) return '<p>Partida ao vivo</p>';
      return `<p>${match.done ? 'Aguarde o anfitrião avançar.' : 'Aguarde o anfitrião iniciar ou retomar a partida.'}</p>`;
    }
    if (match.done) return button(state.matchIndex + 1 === state.fixtures.length ? 'Ver classificação final' : 'Próxima partida', 'next-match', { after: 'arrow' });
    const running = matchRunning();
    const currentSpeed = inOnlineMode() ? room.clock.speed : speed;
    return `<div class="speed-controls" aria-label="Velocidade da simulação">${[1, 2, 4].map(value => `<button type="button" data-action="speed" data-speed="${value}" aria-pressed="${currentSpeed === value}">${value}×</button>`).join('')}</div>
      ${button(running ? 'Pausar' : match.minute ? 'Continuar partida' : 'Iniciar partida', 'play', { before: running ? 'pause' : 'play' })}`;
  }

  const eventNames = { goal: 'Gol', yellow: 'Cartão amarelo', red: 'Cartão vermelho', save: 'Defesa', shot: 'Chute para fora' };

  function eventsView(match) {
    const events = [...match.events].reverse();
    if (match.minute || matchRunning() || match.done) events.push({ minute: 0, type: 'start' });
    if (match.done) events.unshift({ minute: game.duration, type: 'end' });
    return events.map(event => {
      const comment = { start: 'A bola rolou', half: 'Fim do primeiro tempo', end: 'Apito final' }[event.type];
      return `<li class="event ${event.type}"><time>${event.minute}′</time><span class="event-dot">${event.type === 'goal' ? icon('ball') : ''}</span><div><strong>${comment ?? eventNames[event.type]}</strong>${comment ? '' : `<p>${players[event.player].name} · ${teamName(state.teams[event.team])}</p>${event.assistant != null ? `<p class="assist-line">${icon('assist')} Assistência de ${players[event.assistant].name}</p>` : ''}`}</div></li>`;
    }).join('') || '<li class="event-empty">Os lances aparecem aqui quando a partida começar.</li>';
  }

  function tableView(championship = state) {
    const rows = game.standings(championship);
    let place = 0;
    return `<div class="table-wrap"><table><thead><tr>${['#', 'Time', 'PTS', 'J', 'V', 'E', 'D', 'GP', 'GC', 'SG'].map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.map((row, index) => {
      if (!index || game.compareStandings(rows[index - 1], row)) place = index + 1;
      return `<tr><td>${place}</td><th scope="row">${teamName(row.team)}</th><td><strong>${row.points}</strong></td><td>${row.played}</td><td>${row.win}</td><td>${row.draw}</td><td>${row.loss}</td><td>${row.gf}</td><td>${row.ga}</td><td>${row.diff > 0 ? '+' : ''}${row.diff}</td></tr>`;
    }).join('')}</tbody></table></div><p class="table-note">Desempate por saldo de gols, gols marcados e menos pontos por cartões.</p>`;
  }

  function resultsPage() {
    const rows = game.standings(state);
    const winners = rows.filter(row => !game.compareStandings(rows[0], row));
    const title = winners.map(row => teamName(row.team)).join(' · ');
    return `${pageTitle('Campeonato encerrado', 'Classificação final', 'Todos os confrontos terminaram.')}
      <section class="champion"><span>${icon('trophy')}</span><div><p>${winners.length === 1 ? 'CAMPEÃO' : 'CAMPEÕES · TÍTULO COMPARTILHADO'}</p><h2>${title}</h2><div>${winners[0].points} ${winners[0].points === 1 ? 'ponto' : 'pontos'}</div></div></section>
      <div class="league-grid results-grid"><section class="panel table-panel"><h2>Tabela da liga</h2>${tableView()}</section><section class="panel match-list"><h2>Resultados</h2>${fixtureList()}</section></div>
      ${inOnlineMode() ? `<div class="results-actions">${button('Voltar à sala', 'back-to-room', { after: 'arrow' })}</div>` : ''}`;
  }

  function openDialog(title, content) {
    dialog.innerHTML = `<div class="dialog-head"><h2 id="dialog-title">${title}</h2><form method="dialog"><button type="submit" class="icon-button" aria-label="Fechar">${icon('close')}</button></form></div>${content}`;
    if (!dialog.open) dialog.showModal();
  }

  function openRules() {
    openDialog('Como jogar', `<ol class="rules-list">
      <li><strong>Prepare a mesa.</strong> De 2 a 4 times recebem R$ 20 em créditos fictícios cada. Marque Atuais, Lendas, Brasileirão ou Champions League. Cada atleta conta uma vez no sorteio. Os lotes incluem atletas suficientes para cobrir todas as posições, e até cinco atletas de reserva podem completar os elencos.</li>
      <li><strong>Dê os lances por turno.</strong> Cada time tem ${skipsLabel(game.skipAllowance)} por leilão para quando for dealer. Ao pular, outro time pode abrir o lance. Se o atleta for necessário para fechar os elencos, o dealer precisa dar um lance. Depois da abertura, passar continua disponível sem gastar pulo.</li>
      <li><strong>Complete o quinteto.</strong> Ao fim do leilão, o jogo usa R$ 1 por vaga aberta para comprar os atletas restantes. Depois, distribua os cinco atletas livremente entre goleiro, fixo, alas e pivô.</li>
      <li><strong>Dispute a liga.</strong> Cada time enfrenta os demais em jogos de ida e volta, com o mando invertido. As partidas simulam 40 minutos acelerados. Vitória vale 3 pontos e empate vale 1.</li>
    </ol><p class="table-note">As notas são adaptações para o jogo. <a href="assets/ft_jogadores/creditos.html">Créditos das fotos</a></p>`);
  }

  function render(focus = false) {
    const hash = location.hash;
    const local = hash === '#local';
    const onlineMode = inOnlineMode();
    const showOnlineResults = onlineMode && room?.lastGame && !room.game && roomSession?.dismissedGameId !== room.gameId;
    state = onlineMode ? (showOnlineResults ? room.lastGame : room?.game) : localState;
    steps.hidden = !local && !(onlineMode && state);
    if (!steps.hidden) renderSteps();
    const gameView = { auction: auctionPage, lineups: lineupsPage, league: leaguePage, results: resultsPage }[state?.phase];
    const view = local ? gameView ?? setupPage : onlineMode ? gameView ?? onlinePage : modePage;
    let navigation = '';
    if (local && state) {
      navigation = '<button class="back-to-modes" type="button" data-action="restart">Cancelar partida</button>';
    } else if (local || (onlineMode && !showOnlineResults)) {
      navigation = `<a class="back-to-modes" href="#">${icon('arrow')}Voltar aos modos</a>`;
    }
    const roomStatus = onlineMode ? `${showOnlineResults ? '' : roomHeader()}<p id="online-status" class="online-status" role="status"></p>` : '';
    app.innerHTML = navigation + roomStatus + view();
    if (onlineMode) showRoomStatus();
    if (focus) {
      app.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  function refreshMatch(refreshControls = false, refreshEvents = true) {
    const match = state.fixtures[state.matchIndex];
    document.querySelector('#match-status').textContent = matchStatus(match);
    document.querySelector('#match-clock').textContent = formatClock(match.minute);
    document.querySelector('#match-progress').value = match.minute;
    match.score.forEach((score, side) => { document.querySelector(`#score-${side}`).textContent = score; });
    if (refreshEvents) {
      document.querySelector('#events').innerHTML = eventsView(match);
      document.querySelector('#court-players').innerHTML = courtView(match);
    }
    if (refreshControls) {
      const controls = document.querySelector('#match-controls');
      const focused = controls.contains(document.activeElement) ? document.activeElement.dataset : null;
      controls.innerHTML = matchControls(match);
      if (focused) {
        const selector = focused.speed ? `[data-speed="${focused.speed}"]` : `[data-action="${focused.action}"]`;
        (controls.querySelector(selector) ?? controls.querySelector('button'))?.focus();
      }
    }
    if (match.done) document.querySelector('.match-list').innerHTML = `<h2>Confrontos</h2>${fixtureList()}`;
  }

  function stopTimer() {
    clearInterval(timer);
    timer = undefined;
  }

  function startTimer() {
    stopTimer();
    timer = setInterval(() => {
      const match = state.fixtures[state.matchIndex];
      const eventCount = match.events.length;
      game.playMinute(state);
      if (match.done) stopTimer();
      save();
      refreshMatch(match.done, match.done || eventCount !== match.events.length);
      announceMatch(match, eventCount);
    }, 700 / speed);
  }

  function announceMatch(match, eventCount, wasDone = false) {
    const event = match.events.slice(eventCount).find(({ type }) => ['goal', 'yellow', 'red'].includes(type));
    if ((!match.done || wasDone) && !event) return;
    const assistant = event?.assistant != null ? ` Assistência de ${players[event.assistant].name}.` : '';
    const message = match.done ? `Fim de jogo. Placar de ${match.score.join(' a ')}.` : `${eventNames[event.type]} de ${players[event.player].name}.${assistant} Placar de ${match.score.join(' a ')}.`;
    document.querySelector('#match-announcement').textContent = message;
  }

  function confirmRestart() {
    if (!state) return;
    openDialog('Cancelar partida?', `<p>O progresso deste campeonato será apagado deste aparelho.</p><div class="dialog-actions"><form method="dialog"><button class="button secondary" type="submit">Continuar jogando</button></form>${button('Cancelar partida', 'restart-confirm')}</div>`);
  }

  function reset() {
    stopTimer();
    dialog.close();
    state = null;
    speed = 1;
    save();
    render(true);
  }

  const actions = {
    'forget-room'() { forgetRoom(); },
    'room-members'() { openDialog('Jogadores da sala', roomMembers()); },
    'edit-profile'() {
      const member = ownMember();
      openDialog('Editar nome do time', `<form id="room-profile" class="room-form">
        <label>Nome do seu time<input name="name" value="${escape(member.name)}" maxlength="24" required autocomplete="off"></label>
        <p class="room-dialog-error form-error" role="alert"></p>
        <button class="button primary" type="submit">Salvar nome</button>
      </form>`);
    },
    'lobby-ready'() { roomAction('ready', { value: !ownMember().ready }); },
    'configure-start'() {
      openDialog('Classes do sorteio', `<form id="room-start" class="room-form">
        <fieldset class="era-field"><legend>Selecione as classes</legend><div>${classOptions.map(([value, label]) => `<label><input type="checkbox" name="classes" value="${value}" ${room.classes.includes(value) ? 'checked' : ''}>${label}</label>`).join('')}</div></fieldset>
        <p class="room-dialog-error form-error" role="alert"></p>
        <button class="button primary" type="submit">Começar leilão</button>
      </form>`);
    },
    'lineup-ready'() { roomAction('lineup-ready', { value: !ownMember().lineupReady }); },
    'back-to-room'() {
      roomSession.dismissedGameId = room.gameId;
      online.remember(roomSession);
      render(true);
    },
    'last-results'() {
      openDialog('Classificação anterior', tableView(room.lastGame) + `<h3>Resultados</h3>${fixtureList(room.lastGame)}`);
    },
    'cancel-vote'() {
      const voted = ownMember().cancelVote;
      openDialog('Cancelar partida?', `<p>A partida só termina quando todos os jogadores da sala aprovarem. Depois da aprovação, todos voltam à sala de espera.</p>
        <p class="room-dialog-error form-error" role="alert"></p>
        <div class="dialog-actions"><form method="dialog"><button class="button secondary" type="submit">Voltar</button></form>
        ${button(voted ? 'Retirar meu voto' : 'Votar para cancelar', 'confirm-cancel-vote')}</div>`);
    },
    async 'confirm-cancel-vote'(target) {
      if (pending) return;
      target.disabled = true;
      const saved = await roomAction('cancel-vote', { value: !ownMember().cancelVote });
      target.disabled = false;
      if (saved && dialog.open && dialog.contains(target)) dialog.close();
    },
    'leave-room'() {
      let warning = room.game ? 'Seu time continuará no campeonato com lances e escalação automáticos.' : 'Sua vaga será liberada para outro jogador.';
      if (room.me.host) warning = `Outro jogador se tornará anfitrião. ${warning}`;
      if (room.members.length === 1) warning = 'A sala será encerrada quando você sair.';
      openDialog('Sair da sala?', `<p>${warning}</p><p class="room-dialog-error form-error" role="alert"></p><div class="dialog-actions"><form method="dialog"><button class="button secondary" type="submit">Voltar</button></form>${button('Sair da sala', 'confirm-leave-room')}</div>`);
    },
    async 'confirm-leave-room'(target) {
      if (pending) return;
      target.disabled = true;
      const left = await sendRoomRequest({ op: 'leave' });
      target.disabled = false;
      if (left && dialog.open && dialog.contains(target)) dialog.close();
    },
    async 'copy-invite'() {
      const url = new URL(location.href);
      url.searchParams.set('sala', room.code);
      try {
        await navigator.clipboard.writeText(url.href);
        roomError = 'Link do convite copiado.';
        showRoomStatus();
      } catch {
        openDialog('Link do convite', `<input class="invite-link" aria-label="Link do convite" value="${escape(url.href)}" readonly>`);
        dialog.querySelector('input').select();
      }
    },
    'open-colors': openColors,
    async 'pick-color'(target) {
      const { color } = target.dataset;
      if (inOnlineMode()) {
        const saved = await roomAction('profile', { color });
        if (saved && dialog.open && dialog.contains(target)) {
          dialog.close();
          app.querySelector('[data-action="open-colors"]')?.focus({ preventScroll: true });
        }
        return;
      }
      const id = Number(target.dataset.colorTeam);
      setupColors[id] = color;
      const trigger = app.querySelector(`[data-color-team="${id}"]`);
      trigger.style.cssText = teamStyle({ id, color });
      trigger.setAttribute('aria-label', colorButtonLabel(id));
      dialog.close();
      trigger.focus({ preventScroll: true });
    },
    count(target) {
      count = Number(target.dataset.count);
      render();
      app.querySelector(`[data-count="${count}"]`).focus();
    },
    rules: openRules,
    restart: confirmRestart,
    'restart-confirm': reset,
    skip() {
      if (game.skip(state, state.lot.turn)) {
        save();
        render(true);
      }
    },
    pass() {
      if (game.pass(state, state.lot.turn)) {
        save();
        render(true);
      }
    },
    'next-lot'() {
      if (game.nextLot(state)) {
        save();
        render(true);
      }
    },
    suggest(target) {
      const team = state.teams[Number(target.dataset.team)];
      if (game.suggestLineup(state, team)) {
        save();
        render();
        app.querySelector(`[data-lineup="${team.id}"]`).focus({ preventScroll: true });
      }
    },
    'start-league'() {
      if (game.startLeague(state)) {
        save();
        render(true);
      }
    },
    'next-match'() {
      if (game.nextMatch(state)) {
        save();
        render(true);
      }
    },
    play() {
      if (timer) stopTimer();
      else startTimer();
      refreshMatch(true);
      app.querySelector('[data-action="play"]').focus();
    },
    speed(target) {
      speed = Number(target.dataset.speed);
      if (timer) startTimer();
      refreshMatch(true, false);
      app.querySelector(`[data-speed="${speed}"]`).focus();
    },
    table() {
      openDialog('Classificação', tableView());
    },
  };

  document.querySelector('.brand').innerHTML = `<span class="brand-mark">${icon('mark')}</span><span>DRAFT<span> DE QUADRA</span></span>`;
  document.querySelector('.rules-button').insertAdjacentHTML('afterbegin', icon('help'));
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#local') stopTimer();
    if (dialog.open) dialog.close();
    render(true);
    scheduleRoomPoll();
  });
  const roomActions = ['start', 'skip', 'pass', 'next-lot', 'suggest', 'start-league', 'next-match', 'play', 'speed'];
  document.addEventListener('click', event => {
    const target = event.target.closest('[data-action]');
    if (!target) return;
    const { action } = target.dataset;
    if (inOnlineMode() && roomActions.includes(action)) {
      roomAction(action, action === 'speed' ? { value: Number(target.dataset.speed) } : {});
    } else {
      actions[action]?.(target);
    }
  });

  dialog.addEventListener('submit', async event => {
    if (!['room-profile', 'room-start'].includes(event.target.id)) return;
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.target);
    const submit = event.submitter;
    if (submit) submit.disabled = true;
    const saved = event.target.id === 'room-profile'
      ? await roomAction('profile', { name: data.get('name') })
      : await roomAction('start', { classes: data.getAll('classes') });
    if (submit) submit.disabled = false;
    if (saved && dialog.contains(event.target)) dialog.close();
  });

  app.addEventListener('input', event => {
    if (event.target.matches('[data-team]')) names[Number(event.target.dataset.team)] = event.target.value;
  });

  app.addEventListener('change', event => {
    const target = event.target;
    if (target.matches('[data-draw-class]')) {
      if (target.checked) drawClasses.add(target.value);
      else drawClasses.delete(target.value);
      app.querySelector('#setup-note').innerHTML = poolMessage();
      app.querySelector('.setup-submit').disabled = !drawClasses.size;
    }
    if (target.matches('[data-lineup]')) {
      const { lineup, role } = target.dataset;
      const player = target.value === '' ? null : Number(target.value);
      if (inOnlineMode()) {
        if (pending) target.value = state.teams[lineup].roster[role]?.player ?? '';
        else roomAction('lineup', { role, value: player });
        return;
      }
      if (game.setPosition(state, state.teams[Number(lineup)], role, player)) {
        save();
        render();
        app.querySelector(`[data-lineup="${lineup}"][data-role="${role}"]`).focus({ preventScroll: true });
      }
    }
  });

  app.addEventListener('submit', event => {
    event.preventDefault();
    if (event.target.id === 'create-room' || event.target.id === 'join-room') {
      const data = new FormData(event.target);
      const submit = event.submitter;
      if (submit) submit.disabled = true;
      const request = event.target.id === 'create-room'
        ? { op: 'create' }
        : { op: 'join', code: data.get('code').trim().toUpperCase() };
      sendRoomRequest(request).finally(() => { if (submit) submit.disabled = false; });
    } else if (event.target.id === 'setup-form') {
      const teamNames = names.slice(0, count).map((name, index) => name.trim() || `Time ${index + 1}`);
      if (new Set(teamNames.map(name => name.toLocaleLowerCase('pt-BR'))).size !== count) {
        const error = document.querySelector('#setup-error');
        error.hidden = false;
        error.textContent = 'Use um nome diferente para cada time.';
        return;
      }
      state = game.start(teamNames, [...drawClasses]);
      if (!state) {
        const error = document.querySelector('#setup-error');
        error.hidden = false;
        error.textContent = 'As categorias selecionadas não têm atletas suficientes para cobrir todas as posições. Marque mais categorias e tente novamente.';
        return;
      }
      state.teams.forEach(team => { team.color = setupColors[team.id]; });
      save();
      render(true);
    } else if (event.target.id === 'bid-form') {
      const data = new FormData(event.target);
      if (inOnlineMode()) {
        roomAction('bid', { value: Number(data.get('bid')) });
        return;
      }
      if (game.bid(state, state.lot.turn, Number(data.get('bid')))) {
        save();
        render(true);
      }
    }
  });

  render();
  scheduleRoomPoll();
})();

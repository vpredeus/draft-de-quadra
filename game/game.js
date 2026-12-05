(() => {
  const players = globalThis.DraftPlayers;
  const roles = { GOL: 'Goleiro', FIX: 'Fixo', AD: 'Ala direito', AE: 'Ala esquerdo', PIV: 'Pivô' };
  const positions = Object.keys(roles);
  const budget = 20;
  const duration = 40;
  const skipAllowance = 1;
  const reserveCount = 5;

  function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
      const other = Math.floor(random() * (index + 1));
      [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
  }

  function drawPool(classes) {
    return players.filter(player => player.drawClasses.some(drawClass => classes.includes(drawClass)));
  }

  function poolSize(teamCount, classes) {
    return Math.min(teamCount * positions.length + reserveCount, drawPool(classes).length);
  }

  function selectOpeningPlayers(pool, teamCount) {
    const candidates = Object.fromEntries(positions.map(role => [role, pool.filter(player => player.roles.includes(role))]));
    const assigned = new Map();

    function fill(role, visited) {
      for (const { id } of candidates[role]) {
        if (visited.has(id)) continue;
        visited.add(id);
        const previousRole = assigned.get(id);
        // Realoque um atleta versátil se outro puder cobrir a posição anterior.
        if (previousRole === undefined || fill(previousRole, visited)) {
          assigned.set(id, role);
          return true;
        }
      }
      return false;
    }

    for (let team = 0; team < teamCount; team++) {
      for (const role of positions) {
        if (!fill(role, new Set())) return null;
      }
    }
    return assigned;
  }

  function emptySlots(team) {
    return positions.filter(role => !team.roster[role]);
  }

  function maxBid(team) {
    return hasVacancy(team) ? Math.max(0, team.balance - (positions.length - team.picks.length - 1)) : 0;
  }

  function hasVacancy(team) {
    return team.picks.length < positions.length;
  }

  function skipsLeft(team) {
    return Math.max(0, skipAllowance - (team.skipsUsed ?? 0));
  }

  function purchase(state, teamId, player, price, forced = false) {
    const team = state.teams[teamId];
    const sale = { player, team: teamId, price, forced };
    team.balance -= price;
    team.picks.push(sale);
    state.sales.push(sale);
    return sale;
  }

  function closeRosters(state) {
    const remaining = state.deck.slice(state.cursor);
    const order = turnOrder(state.nextDealer, state.teams.length);
    while (state.teams.some(hasVacancy)) {
      for (const team of order) {
        if (hasVacancy(state.teams[team])) purchase(state, team, remaining.shift(), 1, true);
      }
    }
    state.lot = null;
    state.phase = 'lineups';
  }

  function turnOrder(start, count) {
    return Array.from({ length: count }, (_, offset) => (start + offset) % count);
  }

  function setDealer(state, dealer) {
    state.lot.dealer = dealer;
    state.lot.turn = dealer;
    state.nextDealer = (dealer + 1) % state.teams.length;
  }

  function reveal(state) {
    if (state.cursor >= state.auctionLimit) {
      closeRosters(state);
      return;
    }
    const order = turnOrder(state.nextDealer, state.teams.length);
    const dealer = order.find(team => hasVacancy(state.teams[team]));
    state.lot = { bid: null, passed: [], history: [], sold: null };
    setDealer(state, dealer);
  }

  function start(names, classes, random = Math.random) {
    const teams = names.map((name, id) => ({ id, name, balance: budget, skipsUsed: 0, picks: [], roster: {} }));
    const auctionLimit = teams.length * positions.length;
    const pool = shuffle(drawPool(classes), random);
    if (pool.length < auctionLimit) return null;
    const opening = selectOpeningPlayers(pool, teams.length);
    if (!opening) return null;
    const reserves = pool.filter(player => !opening.has(player.id)).slice(0, reserveCount).map(player => player.id);
    const deck = [...shuffle([...opening.keys()], random), ...reserves];
    const state = {
      phase: 'auction', teams, deck, cursor: 0,
      auctionLimit, nextDealer: Math.floor(random() * teams.length),
      lot: null, sales: [], fixtures: [], matchIndex: 0,
    };
    reveal(state);
    return state;
  }

  function moveTurn(state, teamId) {
    const { lot, teams } = state;
    const order = turnOrder((teamId + 1) % teams.length, teams.length);
    const challenger = order.find(id => id !== lot.bid.team && !lot.passed.includes(id)
      && maxBid(teams[id]) > lot.bid.price);
    if (challenger !== undefined) {
      lot.turn = challenger;
      return;
    }
    const { team, price } = lot.bid;
    lot.sold = purchase(state, team, state.deck[state.cursor], price);
    lot.turn = null;
  }

  function bid(state, teamId, price) {
    const lot = state.lot;
    if (state.phase !== 'auction' || !lot || lot.turn !== teamId || !Number.isInteger(price)
      || price <= (lot.bid?.price ?? 0) || price > maxBid(state.teams[teamId])) return false;
    lot.bid = { team: teamId, price };
    lot.history.push(lot.bid);
    moveTurn(state, teamId);
    return true;
  }

  function pass(state, teamId) {
    const lot = state.lot;
    if (state.phase !== 'auction' || !lot?.bid || lot.turn !== teamId) return false;
    lot.passed.push(teamId);
    lot.history.push({ team: teamId, passed: true });
    moveTurn(state, teamId);
    return true;
  }

  function nextOpeningDealer(state) {
    const { lot, teams } = state;
    return turnOrder((lot.turn + 1) % teams.length, teams.length).find(id =>
      id !== lot.turn && !lot.passed.includes(id) && hasVacancy(teams[id]));
  }

  function canSkip(state, teamId) {
    const lot = state.lot;
    if (state.phase !== 'auction' || !lot || lot.bid || lot.turn !== teamId
      || skipsLeft(state.teams[teamId]) <= 0) return false;
    if (nextOpeningDealer(state) !== undefined) return true;
    const vacancies = state.teams.reduce((total, team) => total + positions.length - team.picks.length, 0);
    return state.deck.length - state.cursor - 1 >= vacancies;
  }

  function skip(state, teamId) {
    if (!canSkip(state, teamId)) return false;
    const next = nextOpeningDealer(state);
    const team = state.teams[teamId];
    team.skipsUsed = (team.skipsUsed ?? 0) + 1;
    state.lot.passed.push(teamId);
    state.lot.history.push({ team: teamId, skipped: true });
    if (next !== undefined) setDealer(state, next);
    else {
      state.cursor++;
      reveal(state);
    }
    return true;
  }

  function nextLot(state) {
    if (state.phase !== 'auction' || !state.lot?.sold) return false;
    state.cursor++;
    reveal(state);
    return true;
  }

  function setPosition(state, team, role, player) {
    if (state.phase !== 'lineups' || !team || !positions.includes(role)) return false;
    if (player === null) {
      delete team.roster[role];
      return true;
    }
    const pick = team.picks.find(item => item.player === player);
    if (!pick) return false;
    const prior = positions.find(position => team.roster[position]?.player === player);
    if (prior === role) return true;
    if (prior && team.roster[role]) team.roster[prior] = team.roster[role];
    else if (prior) delete team.roster[prior];
    team.roster[role] = pick;
    return true;
  }

  function suggestLineup(state, team) {
    if (state.phase !== 'lineups' || !team) return false;
    const unassigned = team.picks.filter(pick => !positions.some(role => team.roster[role]?.player === pick.player));
    for (const role of emptySlots(team)) {
      const index = unassigned.findIndex(pick => players[pick.player].roles.includes(role));
      if (index >= 0) team.roster[role] = unassigned.splice(index, 1)[0];
    }
    for (const role of emptySlots(team)) team.roster[role] = unassigned.shift();
    return true;
  }

  function createFixture(home, away, round, leg) {
    return { home, away, round, leg, minute: 0, score: [0, 0], events: [], cards: [{}, {}], done: false };
  }

  function addReturnFixtures(fixtures) {
    if (!fixtures.length || fixtures.some(match => match.leg === 'volta')) return;
    const lastRound = fixtures.at(-1).round;
    const returnFixtures = fixtures.map(match => {
      match.leg = 'ida';
      return createFixture(match.away, match.home, match.round + lastRound, 'volta');
    });
    fixtures.push(...returnFixtures);
  }

  function startLeague(state, random = Math.random) {
    if (state.phase !== 'lineups' || state.teams.some(team => emptySlots(team).length)) return false;
    const order = shuffle(state.teams.map(team => team.id), random);
    if (order.length % 2) order.push(null);
    for (let round = 1; round < order.length; round++) {
      for (let index = 0; index < order.length / 2; index++) {
        const home = order[index];
        const away = order[order.length - 1 - index];
        if (home === null || away === null) continue;
        state.fixtures.push(createFixture(home, away, round, 'ida'));
      }
      order.splice(1, 0, order.pop());
    }
    addReturnFixtures(state.fixtures);
    state.phase = 'league';
    return true;
  }

  function pickWeighted(items, random) {
    let target = random() * items.reduce((total, item) => total + item.weight, 0);
    return items.find(item => (target -= item.weight) < 0) ?? items.at(-1);
  }

  function playMinute(state, random = Math.random) {
    const match = state.fixtures[state.matchIndex];
    if (state.phase !== 'league' || !match || match.done) return false;
    match.minute++;
    const teams = [state.teams[match.home], state.teams[match.away]];
    const tactic = teams.map((team, side) => {
      const outfield = ['FIX', 'AD', 'AE', 'PIV']
        .map(role => ({ role, player: players[team.roster[role].player] }))
        .filter(({ player }) => (match.cards[side][player.id] ?? 0) < 2);
      const attack = outfield.reduce((sum, { player }) => sum + player.rating, 0) / Math.max(1, outfield.length);
      const goalkeeper = players[team.roster.GOL.player];
      const defender = players[team.roster.FIX.player];
      const defense = (goalkeeper.rating * 2 + defender.rating) / 3;
      const behind = match.score[side] < match.score[1 - side];
      const pressure = behind && match.minute > 24 ? 8 : 0;
      return { outfield, attack, defense, goalkeeper, pressure };
    });
    const action = random();
    const add = (type, side, player, assistant = null) => match.events.push({ minute: match.minute, type, team: teams[side].id, player, assistant });

    if (action < 0.38) {
      const side = pickWeighted(tactic.map((team, index) => ({
        side: index, weight: Math.max(0, (team.attack - 65) * team.outfield.length + team.pressure * 3),
      })), random).side;
      const team = tactic[side];
      const rival = tactic[1 - side];
      if (team.outfield.length) {
        const shooter = pickWeighted(team.outfield.map(({ role, player }) => ({
          player, weight: (player.rating - 68) * (role === 'PIV' ? 3 : role === 'FIX' ? 0.65 : 1.7),
        })), random).player;
        const chance = Math.min(0.58, Math.max(0.14, 0.33 + (shooter.rating - rival.defense) / 95
          + (team.outfield.length - rival.outfield.length) * 0.065 + team.pressure / 180));
        if (random() < chance) {
          match.score[side]++;
          const providers = team.outfield.filter(({ player }) => player.id !== shooter.id)
            .map(({ role, player }) => ({ player, weight: (player.rating - 65) * (role === 'AD' || role === 'AE' ? 2 : 1) }));
          const assistant = providers.length && random() < 0.73 ? pickWeighted(providers, random).player.id : null;
          add('goal', side, shooter.id, assistant);
        } else if (random() < 0.66) {
          add('save', 1 - side, rival.goalkeeper.id);
        } else {
          add('shot', side, shooter.id);
        }
      }
    } else if (action < 0.46) {
      const side = Math.floor(random() * 2);
      const available = tactic[side].outfield;
      if (available.length) {
        const player = available[Math.floor(random() * available.length)].player.id;
        const cards = match.cards[side][player] ?? 0;
        const red = random() < 0.055 || cards === 1;
        match.cards[side][player] = red ? 2 : 1;
        add(red ? 'red' : 'yellow', side, player);
      }
    }

    if (match.minute === 20) match.events.push({ minute: 20, type: 'half' });
    if (match.minute === duration) match.done = true;
    return true;
  }

  function nextMatch(state) {
    if (state.phase !== 'league' || !state.fixtures[state.matchIndex]?.done) return false;
    if (state.matchIndex + 1 === state.fixtures.length) state.phase = 'results';
    else state.matchIndex++;
    return true;
  }

  function compareStandings(a, b) {
    return b.points - a.points || b.diff - a.diff || b.gf - a.gf || a.discipline - b.discipline;
  }

  function standings(state) {
    const table = state.teams.map(team => ({ team, played: 0, win: 0, draw: 0, loss: 0, gf: 0, ga: 0, diff: 0, points: 0, discipline: 0 }));
    for (const match of state.fixtures.filter(fixture => fixture.done)) {
      [match.home, match.away].forEach((team, side) => {
        const row = table[team];
        const goals = match.score[side];
        const conceded = match.score[1 - side];
        row.played++;
        row.gf += goals;
        row.ga += conceded;
        row.diff += goals - conceded;
        row.win += Number(goals > conceded);
        row.draw += Number(goals === conceded);
        row.loss += Number(goals < conceded);
        row.points = row.win * 3 + row.draw;
        row.discipline += match.events.filter(event => event.team === team)
          .reduce((total, event) => total + (event.type === 'red' ? 3 : Number(event.type === 'yellow')), 0);
      });
    }
    return table.sort(compareStandings);
  }

  globalThis.DraftGame = {
    budget, roles, positions, duration, start, emptySlots, maxBid, poolSize,
    bid, pass, skip, canSkip, skipAllowance, skipsLeft, nextLot, setPosition, suggestLineup, startLeague, addReturnFixtures,
    playMinute, nextMatch, standings, compareStandings,
  };
})();

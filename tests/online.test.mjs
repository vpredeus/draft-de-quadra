import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { roomHandler } from '../game/server/rooms.mjs';
import { memoryStore } from '../game/server/store.mjs';

const serverEntry = fileURLToPath(new URL('../game/server/local.mjs', import.meta.url));
const roomUrl = 'http://127.0.0.1/api/room';
const classes = ['Atual', 'Lenda', 'Brasileirão', 'Champions League'];
const teamNames = ['Verde', 'Vermelho', 'Azul', 'Amarelo'];

function roomClient(send, url = roomUrl) {
  const gameIds = new Map();
  async function request(data, status, session) {
    const headers = { 'Content-Type': 'application/json' };
    if (session) headers.Authorization = `Bearer ${session.token}`;
    const response = await send(new Request(url, {
      method: 'POST', headers, body: JSON.stringify({ code: session?.room.code, ...data }),
    }));
    const body = await response.json();
    assert.ok([status].flat().includes(response.status),
      `${data.op}/${data.action ?? ''}: esperava ${status}, recebeu ${response.status} ${body.error ?? ''}`);
    if (body.room) gameIds.set(body.room.code, body.room.gameId);
    return body;
  }

  return {
    request,
    create: () => request({ op: 'create' }, 201),
    join: (host, name, status = 201) => request({ op: 'join', code: host.room.code, name }, status),
    state: async (session, version) => (await request({ op: 'state', version }, 200, session)).room,
    action: async (session, revision, action, fields, status = 200) =>
      (await request({ op: 'action', revision, action, gameId: gameIds.get(session.room.code), ...fields }, status, session)).room,
  };
}

async function startAuction(api, count) {
  const host = await api.create();
  const guests = [];
  for (const name of teamNames.slice(1, count)) guests.push(await api.join(host, name));
  const sessions = [host, ...guests];
  await markReady(api, sessions);
  const lobby = await api.state(host);
  const room = await api.action(host, lobby.revision, 'start', { classes });
  return { host, sessions, room };
}

function markReady(api, sessions) {
  return Promise.all(sessions.map(session => api.action(session, undefined, 'ready', { value: true })));
}

async function finishAuction(api, sessions, room) {
  for (let lot = 0; lot < room.game.auctionLimit; lot++) {
    if (room.game.phase === 'lineups') return room;
    const bidder = sessions[room.game.lot.turn];
    room = await api.action(bidder, room.revision, 'bid', { value: 1 });
    for (let pass = 0; room.game.lot.turn != null && pass < sessions.length; pass++) {
      room = await api.action(sessions[room.game.lot.turn], room.revision, 'pass');
    }
    assert.ok(room.game.lot.sold, 'O lote deve fechar depois dos passes');
    room = await api.action(sessions[0], room.revision, 'next-lot');
  }
  assert.equal(room.game.phase, 'lineups');
  return room;
}

async function suggestLineups(api, sessions) {
  const rooms = await Promise.all(sessions.map(async session => {
    const { me } = await api.state(session);
    return api.action(session, me.lineupRevision, 'suggest');
  }));
  assert.ok(rooms.every(({ me }) => me.lineupRevision === 1));
  const room = await api.state(sessions[0]);
  for (const team of room.game.teams) {
    const lineup = Object.values(team.roster).map(pick => pick.player).sort((a, b) => a - b);
    const roster = team.picks.map(pick => pick.player).sort((a, b) => a - b);
    assert.equal(lineup.length, 5);
    assert.deepEqual(lineup, roster);
  }
  return room;
}

test('lobby com vagas dinâmicas: concorrência, sessão individual e troca de anfitrião', async () => {
  const api = roomClient(roomHandler(memoryStore()));
  const host = await api.create();
  assert.equal(host.room.members[0].name, 'Time 1');
  await api.action(host, host.room.revision, 'start', { classes }, 409);
  await api.join(host, '  TIME 1  ', 409);
  const first = await api.join(host);
  const second = await api.join(host, 'Vermelho');
  const outcomes = await Promise.all(['Azul', 'Amarelo'].map(name => api.join(host, name, [201, 409])));
  const winners = outcomes.filter(result => result.token);
  assert.equal(winners.length, 1);
  assert.match(outcomes.find(result => !result.token).error, /sala já está cheia/i);

  const [guest] = winners;
  const lobby = await api.state(host);
  assert.equal(lobby.members.length, 4);
  assert.ok(lobby.members.every(member => !('token' in member)));
  assert.equal(lobby.me.host, true);
  assert.equal((await api.state(guest)).me.host, false);
  assert.equal(await api.state(guest, lobby.version), null);
  await api.action(guest, lobby.revision, 'start', { classes }, 403);
  await api.request({ op: 'state', code: lobby.code }, 403);

  await api.request({ op: 'leave' }, 200, host);
  assert.equal((await api.state(first)).me.host, true);
  assert.equal((await api.state(second)).me.id, second.room.me.id);
  await api.request({ op: 'state' }, 403, host);
  const replacement = await api.join(host, 'Reposição');
  assert.ok(replacement.room.me.id > guest.room.me.id);
  for (const session of [first, second, guest, replacement]) await api.request({ op: 'leave' }, 200, session);
  await api.request({ op: 'state' }, 404, guest);
});

test('edição de perfil volta a aguardar prontidão e o anfitrião escolhe as classes ao iniciar', async () => {
  const api = roomClient(roomHandler(memoryStore()));
  const host = await api.create();
  const guest = await api.join(host);
  await markReady(api, [host, guest]);
  await api.action(guest, undefined, 'profile', { name: 'Time 1' }, 409);
  await api.action(guest, undefined, 'profile', { color: 'inexistente' }, 409);
  const recolored = await api.action(guest, undefined, 'profile', { color: 'roxo' });
  assert.equal(recolored.members[1].name, guest.room.members[1].name);
  assert.equal(recolored.members[1].color, 'roxo');
  assert.equal(recolored.members[1].ready, false);
  await markReady(api, [guest]);
  const edited = await api.action(guest, undefined, 'profile', { name: ' Esquadrão   Roxo ' });
  assert.equal(edited.members[1].name, 'Esquadrão Roxo');
  assert.equal(edited.members[1].color, 'roxo');
  assert.equal(edited.members[1].ready, false);
  assert.equal(edited.members[0].ready, true);
  await api.action(host, edited.revision, 'start', { classes }, 409);
  await markReady(api, [guest]);
  const accepted = await api.state(host);
  await api.action(host, accepted.revision, 'start', { classes: ['Inexistente'] }, 409);
  const room = await api.action(host, accepted.revision, 'start', { classes: ['Lenda'] });
  assert.deepEqual(room.classes, ['Lenda']);
  assert.equal(room.game.teams[1].color, 'roxo');
  assert.equal(room.game.teams[1].name, 'Esquadrão Roxo');
  await api.action(guest, undefined, 'profile', { name: 'Mudança', color: 'azul' }, 409);
});

test('salas persistidas antes da atualização mantêm código, sessão e anfitrião', async () => {
  const store = memoryStore();
  const code = 'LEGACY';
  const token = 'a'.repeat(32);
  await store.create({
    code, limit: 2, classes: ['Atual'], members: [{ id: 0, name: 'Veterano', token }],
    version: 2, revision: 2, game: null, lineupRevisions: [], clock: { nextAt: null, speed: 1 },
  });
  const api = roomClient(roomHandler(store));
  const host = { token, room: { code } };
  const migrated = await api.state(host, 2);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.limit, 4);
  assert.equal(migrated.members[0].name, 'Veterano');
  assert.equal(migrated.me.host, true);
  assert.equal(await api.state(host, migrated.version), null);
  assert.equal((await api.join(host)).room.me.id, 1);
});

test('salas expiram após 24 horas sem alterações, mesmo com consultas de estado', async t => {
  const day = 24 * 60 * 60 * 1000;
  let now = 10_000;
  t.mock.method(Date, 'now', () => now);
  const api = roomClient(roomHandler(memoryStore()));
  const host = await api.create();
  now += day - 1;
  const guest = await api.join(host, 'Renovação');
  now += day - 1;
  assert.equal((await api.state(guest)).members.length, 2);
  now++;
  await api.request({ op: 'state' }, 404, host);
  await api.join(host, 'Outra sessão', 404);
});

test('leilão: baralho oculto, um pulo por time, vez e proteção contra lance duplicado', async () => {
  const api = roomClient(roomHandler(memoryStore()));
  const { sessions, room: firstLot } = await startAuction(api, 2);
  assert.equal(firstLot.game.deck.length, 1);
  assert.equal(firstLot.canSkip, true);
  const firstDealer = firstLot.game.lot.turn;
  await api.action(sessions[1 - firstDealer], firstLot.revision, 'bid', { value: 1 }, 409);
  const afterFirstSkip = await api.action(sessions[firstDealer], firstLot.revision, 'skip');
  assert.equal(afterFirstSkip.canSkip, true, 'O servidor tem reservas mesmo que o cliente não veja o baralho');
  const nextLot = await api.action(sessions[1 - firstDealer], afterFirstSkip.revision, 'skip');
  assert.equal(nextLot.game.cursor, 1);
  assert.equal(nextLot.game.deck.length, 2);
  assert.equal(nextLot.canSkip, false);
  assert.deepEqual(nextLot.game.teams.map(team => team.skipsUsed), [1, 1]);
  const bidder = sessions[nextLot.game.lot.turn];
  await api.action(bidder, nextLot.revision, 'skip', {}, 409);
  await api.action(bidder, nextLot.revision, 'bid', { value: 20 }, 409);
  const accepted = await api.action(bidder, nextLot.revision, 'bid', { value: 2 });
  const stale = await api.action(bidder, nextLot.revision, 'bid', { value: 3 }, 409);
  assert.deepEqual(stale.game.lot.history, accepted.game.lot.history);
  assert.equal(stale.revision, accepted.revision);
});

test('votação unânime, retirada de voto e volta à mesma sala', async () => {
  const api = roomClient(roomHandler(memoryStore()));
  const { host, sessions, room: auction } = await startAuction(api, 3);
  const [, guest, last] = sessions;
  const vote = (session, value) => api.action(session, undefined, 'cancel-vote', { value });
  const first = await vote(host, true);
  assert.equal(first.game.phase, 'auction');
  assert.deepEqual(first.members.map(member => member.cancelVote), [true, false, false]);
  await vote(host, false);
  await Promise.all([vote(guest, true), vote(last, true)]);
  const undecided = await api.state(host);
  assert.ok(undecided.game);
  assert.deepEqual(undecided.members.map(member => member.cancelVote), [false, true, true]);
  const ended = await vote(host, true);
  assert.equal(ended.code, auction.code);
  assert.equal(ended.game, null);
  assert.equal(ended.lastGame, null);
  assert.ok(ended.members.every(member => !member.cancelVote && !member.ready));
  assert.equal((await api.state(last)).game, null);

  await markReady(api, sessions);
  const ready = await api.state(host);
  const replay = await api.action(host, ready.revision, 'start', { classes });
  assert.ok(replay.gameId > auction.gameId);
  await api.action(guest, undefined, 'cancel-vote', { gameId: auction.gameId, value: true }, 409);
  assert.ok((await api.state(guest)).members.every(member => !member.cancelVote));
});

test('voto feito na escalação pode ser concluído durante a partida e zera o relógio', async () => {
  let now = 10_000;
  const api = roomClient(roomHandler(memoryStore(), () => now));
  const { host, sessions, room } = await startAuction(api, 2);
  const [, guest] = sessions;
  await finishAuction(api, sessions, room);
  const pendingVote = await api.action(host, undefined, 'cancel-vote', { value: true });
  assert.equal(pendingVote.game.phase, 'lineups');
  await suggestLineups(api, sessions);
  await Promise.all(sessions.map(session => api.action(session, 1, 'lineup-ready', { value: true })));
  const ready = await api.state(host);
  const fixtures = await api.action(host, ready.revision, 'start-league');
  await api.action(host, fixtures.revision, 'play');
  now += 1_050;
  const live = await api.state(guest);
  assert.equal(live.game.fixtures[0].minute, 3);
  const cancelled = await api.action(guest, undefined, 'cancel-vote', { value: true });
  assert.equal(cancelled.game, null);
  assert.deepEqual(cancelled.clock, { nextAt: null, speed: 1 });
});

test('sair durante o leilão transfere o anfitrião e mantém a partida jogável', async () => {
  const api = roomClient(roomHandler(memoryStore()));
  const { host, sessions, room } = await startAuction(api, 3);
  const [, nextHost, guest] = sessions;
  let opening = room;
  for (let i = 0; opening.game.lot.turn !== 0 && i < 2; i++) {
    opening = await api.action(sessions[opening.game.lot.turn], opening.revision, 'skip');
  }
  assert.equal(opening.game.lot.turn, 0);
  await api.request({ op: 'leave' }, 200, host);
  const after = await api.state(nextHost);
  assert.equal(after.me.host, true);
  assert.equal(after.me.teamId, 1);
  assert.notEqual(after.game.lot.turn, 0);
  assert.deepEqual(after.game.lot.bid, { team: 0, price: 1 });
  assert.equal(after.game.teams.length, 3);
  await api.action(guest, after.revision, 'next-lot', {}, 403);
  await api.request({ op: 'state' }, 403, host);
});

for (const count of [2, 3, 4]) {
  test(`campeonato online completo com ${count} times`, async () => {
    let now = 10_000;
    const api = roomClient(roomHandler(memoryStore(), () => now));
    const { host, sessions, room: auction } = await startAuction(api, count);
    assert.equal(auction.game.auctionLimit, count * 5);
    const lineups = await finishAuction(api, sessions, auction);
    const picks = lineups.game.teams.flatMap(team => team.picks.map(pick => pick.player));
    assert.equal(new Set(picks).size, count * 5);
    assert.ok(lineups.game.teams.every(team => team.picks.length === 5 && team.balance >= 0));
    await api.action(host, lineups.revision, 'start-league', {}, 409);
    await api.action(sessions[1], 0, 'lineup', { role: 'GOL', value: picks[0] }, 409);
    await api.action(sessions[1], 0, 'lineup-ready', { value: true }, 409);

    const suggested = await suggestLineups(api, sessions);
    await api.action(host, suggested.revision, 'start-league', {}, 409);
    await Promise.all(sessions.map(session => api.action(session, 1, 'lineup-ready', { value: true })));
    const selected = (await api.state(sessions[1])).game.teams[1].roster.GOL.player;
    const edited = await api.action(sessions[1], 2, 'lineup', { role: 'GOL', value: null });
    assert.equal(edited.members[1].lineupReady, false);
    await api.action(host, edited.revision, 'start-league', {}, 409);
    await api.action(sessions[1], 3, 'lineup', { role: 'GOL', value: selected });
    await api.action(sessions[1], 4, 'lineup-ready', { value: true });
    const ready = await api.state(host);
    let room = await api.action(host, ready.revision, 'start-league');
    const pairs = room.game.fixtures.map(({ home, away }) => `${home}:${away}`);
    assert.equal(pairs.length, count * (count - 1));
    assert.equal(new Set(pairs).size, pairs.length);
    assert.ok(room.game.fixtures.every(({ home, away }) => home !== away && pairs.includes(`${away}:${home}`)));

    await api.action(sessions[1], room.revision, 'play', {}, 403);
    room = await api.action(host, room.revision, 'play');
    assert.equal(room.clock.nextAt, now + 350);
    now += 349;
    assert.equal(await api.state(sessions[1], room.version), null);
    now += 701;
    const polls = await Promise.all(sessions.map(session => api.state(session, room.version)));
    assert.ok(polls.every(state => state.version === polls[0].version && state.game.fixtures[0].minute === 3));
    room = await api.action(host, room.revision, 'play');
    assert.equal(room.clock.nextAt, null);
    now += 30_000;
    assert.equal(await api.state(sessions[1], room.version), null);
    room = await api.action(host, room.revision, 'speed', { value: 4 });
    await api.action(host, room.revision, 'next-match', {}, 409);

    for (let index = 0; index < pairs.length; index++) {
      room = await api.action(host, room.revision, 'play');
      assert.equal(room.clock.nextAt, now + 87.5);
      now += 3_499;
      if (index > 0) {
        const almost = await api.state(sessions.at(-1));
        assert.equal(almost.game.fixtures[index].minute, 39);
        assert.equal(almost.game.fixtures[index].done, false);
      }
      now++;
      room = await api.state(sessions.at(-1));
      const result = (room.game ?? room.lastGame).fixtures[index];
      assert.equal(result.done, true);
      assert.equal(result.minute, 40);
      assert.equal(room.clock.nextAt, null);
      assert.deepEqual(result.events.filter(event => event.type === 'half').map(event => event.minute), [20]);
      assert.deepEqual(result.score, [result.home, result.away].map(team =>
        result.events.filter(event => event.type === 'goal' && event.team === team).length));
      const synced = await api.state(host);
      assert.deepEqual((synced.game ?? synced.lastGame).fixtures[index], result);
      if (index < pairs.length - 1) room = await api.action(host, room.revision, 'next-match');
    }

    assert.equal(room.game, null);
    assert.equal(room.code, auction.code);
    assert.equal(room.lastGame.phase, 'results');
    const table = globalThis.DraftGame.standings(room.lastGame);
    assert.ok(table.every(row => row.played === (count - 1) * 2 && row.points === row.win * 3 + row.draw));
    const views = await Promise.all(sessions.map(session => api.state(session)));
    for (const view of views) {
      assert.equal(view.game, null);
      assert.deepEqual(view.lastGame, room.lastGame);
      assert.ok(view.members.every(member => !member.ready));
    }
  });
}

test('servidor local entrega o jogo e aceita duas sessões pela rota HTTP', { timeout: 10_000 }, async t => {
  const server = spawn(process.execPath, [serverEntry], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: '0' },
    stdio: ['ignore', 'pipe', 'inherit'],
    windowsHide: true,
  });
  t.after(() => server.kill());
  const output = createInterface({ input: server.stdout });
  const origin = await new Promise((resolve, reject) => {
    server.once('error', reject);
    output.once('line', line => resolve(line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]));
    output.once('close', () => reject(new Error('O servidor fechou antes de informar a porta.')));
  });
  assert.ok(origin, 'O servidor deve anunciar um endereço local');
  const page = await fetch(origin);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /src="online\.js"/);
  assert.equal((await fetch(`${origin}/online.js`)).status, 200);
  const url = `${origin}/api/room`;
  assert.equal((await fetch(url)).status, 405);
  const api = roomClient(fetch, url);
  const { sessions, room } = await startAuction(api, 2);
  assert.equal(room.game.phase, 'auction');
  assert.deepEqual((await api.state(sessions[1])).game, room.game);
});

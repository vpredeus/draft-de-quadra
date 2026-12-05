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
  async function request(data, status, session) {
    const headers = { 'Content-Type': 'application/json' };
    if (session) headers.Authorization = `Bearer ${session.token}`;
    const response = await send(new Request(url, {
      method: 'POST', headers, body: JSON.stringify({ code: session?.room.code, ...data }),
    }));
    const body = await response.json();
    assert.ok([status].flat().includes(response.status),
      `${data.op}/${data.action ?? ''}: esperava ${status}, recebeu ${response.status} ${body.error ?? ''}`);
    return body;
  }

  return {
    request,
    create: limit => request({ op: 'create', limit, name: teamNames[0], classes }, 201),
    join: (host, name, status = 201) => request({ op: 'join', code: host.room.code, name }, status),
    state: async (session, version) => (await request({ op: 'state', version }, 200, session)).room,
    action: async (session, revision, action, fields, status = 200) =>
      (await request({ op: 'action', revision, action, ...fields }, status, session)).room,
  };
}

async function startAuction(api, count) {
  const host = await api.create(count);
  const guests = [];
  for (const name of teamNames.slice(1, count)) guests.push(await api.join(host, name));
  const lobby = await api.state(host);
  const room = await api.action(host, lobby.revision, 'start');
  return { host, sessions: [host, ...guests], room };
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

test('lobby: vagas concorrentes, sessão individual e encerramento', async () => {
  const api = roomClient(roomHandler(memoryStore()));
  const host = await api.create(2);
  await api.action(host, host.room.revision, 'start', {}, 409);
  await api.join(host, '  VERDE  ', 409);
  const outcomes = await Promise.all(['Azul', 'Amarelo'].map(name => api.join(host, name, [201, 409])));
  const winners = outcomes.filter(result => result.token);
  assert.equal(winners.length, 1);
  assert.match(outcomes.find(result => !result.token).error, /sala já está cheia/i);

  const [guest] = winners;
  const lobby = await api.state(host);
  assert.deepEqual(lobby.members, [{ id: 0, name: 'Verde' }, { id: 1, name: guest.room.members[1].name }]);
  assert.equal(lobby.me.host, true);
  assert.equal((await api.state(guest)).me.host, false);
  assert.equal(await api.state(guest, lobby.version), null);
  await api.action(guest, lobby.revision, 'start', {}, 403);
  await api.request({ op: 'state', code: lobby.code }, 403);

  await api.request({ op: 'leave' }, 200, guest);
  const replacement = await api.join(host, 'Reposição');
  assert.equal(replacement.room.me.id, 1);
  await api.request({ op: 'state' }, 403, guest);
  await api.request({ op: 'leave' }, 200, host);
  await api.request({ op: 'state' }, 404, replacement);
});

test('salas expiram após 24 horas sem alterações, mesmo com consultas de estado', async t => {
  const day = 24 * 60 * 60 * 1000;
  let now = 10_000;
  t.mock.method(Date, 'now', () => now);
  const api = roomClient(roomHandler(memoryStore()));
  const host = await api.create(2);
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

    const ready = await suggestLineups(api, sessions);
    let room = await api.action(host, ready.revision, 'start-league');
    const pairs = room.game.fixtures.map(({ home, away }) => `${home}:${away}`);
    assert.equal(pairs.length, count * (count - 1));
    assert.equal(new Set(pairs).size, pairs.length);
    assert.ok(room.game.fixtures.every(({ home, away }) => home !== away && pairs.includes(`${away}:${home}`)));

    await api.action(sessions[1], room.revision, 'play', {}, 403);
    room = await api.action(host, room.revision, 'play');
    assert.equal(room.clock.nextAt, now + 700);
    now += 2_100;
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
      assert.equal(room.clock.nextAt, now + 175);
      now += 7_000;
      room = await api.state(sessions.at(-1));
      const result = room.game.fixtures[index];
      assert.equal(result.done, true);
      assert.equal(result.minute, 40);
      assert.equal(room.clock.nextAt, null);
      assert.deepEqual(result.events.filter(event => event.type === 'half').map(event => event.minute), [20]);
      assert.deepEqual(result.score, [result.home, result.away].map(team =>
        result.events.filter(event => event.type === 'goal' && event.team === team).length));
      assert.deepEqual((await api.state(host)).game.fixtures[index], result);
      room = await api.action(host, room.revision, 'next-match');
    }

    assert.equal(room.game.phase, 'results');
    const table = globalThis.DraftGame.standings(room.game);
    assert.ok(table.every(row => row.played === (count - 1) * 2 && row.points === row.win * 3 + row.draw));
    const views = await Promise.all(sessions.map(session => api.state(session)));
    for (const view of views) assert.deepEqual(view.game, room.game);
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

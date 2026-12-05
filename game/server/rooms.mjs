import { randomBytes, randomInt } from 'node:crypto';
import '../players.js';
import '../game.js';

const game = globalThis.DraftGame;
const classOptions = ['Atual', 'Lenda', 'Brasileirão', 'Champions League'];
const codeCharacters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const matchSpeeds = [1, 2, 4];
const teamColors = ['verde', 'vermelho', 'azul', 'amarelo'];
const invitationCode = () => Array.from({ length: 6 }, () => codeCharacters[randomInt(codeCharacters.length)]).join('');
const roomCodePattern = new RegExp(`^[${codeCharacters}]{6}$`);
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});
const fail = (status, error) => json({ error }, status);

function publicRoom(room, member) {
  const state = room.game;
  return {
    code: room.code, limit: room.limit, classes: room.classes, version: room.version, revision: room.revision,
    members: room.members.map(({ id, name }) => ({ id, name })),
    me: { id: member.id, host: member.id === 0, lineupRevision: room.lineupRevisions[member.id] ?? 0 },
    clock: room.clock,
    canSkip: state?.lot?.turn != null && game.canSkip(state, state.lot.turn),
    game: state && { ...state, deck: state.deck.slice(0, state.cursor + 1) },
  };
}

function readName(name) {
  if (typeof name !== 'string') return '';
  const clean = name.trim().replace(/\s+/g, ' ');
  return clean.length <= 24 ? clean : '';
}

function newMember(id, name) {
  return { id, name, token: randomBytes(24).toString('base64url') };
}

async function createRoom(store, data) {
  const name = readName(data.name);
  if (!name) return fail(400, 'Informe um nome de time com até 24 caracteres.');
  const { limit } = data;
  const classes = Array.isArray(data.classes) ? [...new Set(data.classes)] : [];
  if (![2, 3, 4].includes(limit)) return fail(400, 'Escolha de 2 a 4 times.');
  if (!classes.length || classes.some(value => !classOptions.includes(value))
    || game.poolSize(limit, classes) < limit * game.positions.length) {
    return fail(400, 'Escolha categorias com atletas suficientes para todos os times.');
  }
  const host = newMember(0, name);
  for (let attempt = 0; attempt < 8; attempt++) {
    const room = {
      code: invitationCode(), limit, classes, members: [host], game: null,
      version: 0, revision: 0, lineupRevisions: [], clock: { nextAt: null, speed: 1 },
    };
    if (await store.create(room)) return json({ token: host.token, room: publicRoom(room, host) }, 201);
  }
  return fail(503, 'Não foi possível gerar um código. Tente novamente.');
}

function tickDuration(room) {
  return 700 / room.clock.speed;
}

function advanceClock(room, now) {
  const match = room.game?.phase === 'league' && room.game.fixtures[room.game.matchIndex];
  if (!match || room.clock.nextAt === null || room.clock.nextAt > now) return false;
  while (!match.done && room.clock.nextAt <= now) {
    game.playMinute(room.game);
    room.clock.nextAt += tickDuration(room);
  }
  if (match.done) room.clock.nextAt = null;
  return true;
}

const lineupActions = ['lineup', 'suggest'];
const hostActions = ['start', 'next-lot', 'start-league', 'next-match', 'play', 'speed'];

function performAction(room, member, data, now) {
  const { action, value } = data;
  const state = room.game;
  if (action === 'start') {
    if (state || room.members.length !== room.limit) return false;
    room.game = game.start(room.members.map(({ name }) => name), room.classes);
    room.game?.teams.forEach(team => { team.color = teamColors[team.id]; });
    return Boolean(room.game);
  }
  if (!state) return false;
  const team = state.teams[member.id];
  switch (action) {
    case 'bid': return game.bid(state, member.id, value);
    case 'skip': return game.skip(state, member.id);
    case 'pass': return game.pass(state, member.id);
    case 'next-lot': return game.nextLot(state);
    case 'lineup': return game.setPosition(state, team, data.role, value);
    case 'suggest': return game.suggestLineup(state, team);
    case 'start-league': return game.startLeague(state);
    case 'next-match': return game.nextMatch(state);
    case 'play':
    case 'speed': {
      if (state.phase !== 'league' || state.fixtures[state.matchIndex].done) return false;
      if (action === 'speed') {
        if (!matchSpeeds.includes(value)) return false;
        room.clock.speed = value;
        if (room.clock.nextAt !== null) room.clock.nextAt = now + tickDuration(room);
      } else {
        room.clock.nextAt = room.clock.nextAt === null ? now + tickDuration(room) : null;
      }
      return true;
    }
    default: return false;
  }
}

async function handleRoom(store, code, data, token, now) {
  for (let attempt = 0; attempt < 12; attempt++) {
    const room = await store.get(code);
    if (!room || room.closed) return fail(404, 'Sala não encontrada, encerrada ou expirada.');
    const { version } = room;
    if (data.op === 'join') {
      const name = readName(data.name);
      if (!name) return fail(400, 'Informe um nome de time com até 24 caracteres.');
      if (room.game || room.members.length === room.limit) return fail(409, 'Esta sala já está cheia ou começou.');
      if (room.members.some(member => member.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) {
        return fail(409, 'Use um nome diferente dos outros times.');
      }
      const member = newMember(room.members.length, name);
      room.members.push(member);
      room.version++;
      room.revision++;
      if (await store.save(room, version)) return json({ token: member.token, room: publicRoom(room, member) }, 201);
      continue;
    }
    const member = room.members.find(candidate => candidate.token === token);
    if (!member) return fail(403, 'Sua sessão não tem acesso a esta sala.');
    if (data.op === 'leave') {
      if (room.game) return fail(409, 'O leilão já começou. Você ainda pode sair pelo menu.');
      if (member.id === 0) room.closed = true;
      else room.members = room.members.filter(candidate => candidate !== member)
        .map((candidate, id) => ({ ...candidate, id }));
      room.version++;
      room.revision++;
      if (await store.save(room, version)) return json({});
      continue;
    }
    if (data.op === 'state') {
      if (!advanceClock(room, now())) return json({ room: data.version === version ? null : publicRoom(room, member) });
    } else {
      if (hostActions.includes(data.action) && member.id !== 0) return fail(403, 'Só o anfitrião pode fazer isso.');
      const ownLineup = lineupActions.includes(data.action);
      const revision = ownLineup ? room.lineupRevisions[member.id] ?? 0 : room.revision;
      if (data.revision !== revision) {
        return json({ error: 'A sala avançou. Confira o estado atualizado e tente novamente.', room: publicRoom(room, member) }, 409);
      }
      const timestamp = now();
      const tick = ['play', 'speed'].includes(data.action) && advanceClock(room, timestamp);
      if (!performAction(room, member, data, timestamp)) {
        if (tick) {
          room.version++;
          if (!await store.save(room, version)) continue;
        }
        return json({ error: 'Essa ação não está disponível agora.', room: publicRoom(room, member) }, 409);
      }
      if (ownLineup) room.lineupRevisions[member.id] = revision + 1;
      else room.revision++;
    }
    room.version++;
    if (await store.save(room, version)) return json({ room: publicRoom(room, member) });
  }
  return fail(503, 'A sala está ocupada. Tente novamente.');
}

export function roomHandler(store, now = Date.now) {
  return async request => {
    if (request.method !== 'POST') return fail(405, 'Use POST.');
    if (!store) return fail(503, 'As salas online ainda não estão configuradas neste servidor.');
    let data;
    try {
      const body = await request.text();
      if (body.length > 2048) return fail(413, 'Pedido grande demais.');
      data = JSON.parse(body);
    } catch {
      return fail(400, 'Pedido inválido.');
    }
    if (!data || !['create', 'join', 'state', 'action', 'leave'].includes(data.op)) return fail(400, 'Operação inválida.');
    const token = request.headers.get('Authorization')?.match(/^Bearer ([\w-]{32})$/)?.[1];
    if (data.op !== 'create' && (typeof data.code !== 'string' || !roomCodePattern.test(data.code))) {
      return fail(400, 'Confira o código de seis caracteres da sala.');
    }
    if (['state', 'action', 'leave'].includes(data.op) && !token) return fail(403, 'Entre na sala para continuar.');
    try {
      if (data.op === 'create') return await createRoom(store, data);
      return await handleRoom(store, data.code, data, token, now);
    } catch (error) {
      console.error('Falha ao acessar as salas online:', error.message);
      return fail(503, 'O servidor da sala está indisponível. Tente novamente.');
    }
  };
}

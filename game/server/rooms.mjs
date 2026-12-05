import { randomBytes, randomInt } from 'node:crypto';
import '../players.js';
import '../game.js';

const game = globalThis.DraftGame;
const classOptions = ['Atual', 'Lenda', 'Brasileirão', 'Champions League'];
const codeCharacters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const matchSpeeds = [1, 2, 4];
const teamColors = ['verde', 'vermelho', 'azul', 'amarelo'];
const allowedColors = [...teamColors, 'roxo', 'laranja', 'rosa', 'cinza', 'preto', 'branco'];
const roomLimit = teamColors.length;
const defaultClasses = ['Atual', 'Lenda'];
const stoppedClock = () => ({ nextAt: null, speed: 1 });
const invitationCode = () => Array.from({ length: 6 }, () => codeCharacters[randomInt(codeCharacters.length)]).join('');
const roomCodePattern = new RegExp(`^[${codeCharacters}]{6}$`);
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});
const fail = (status, error) => json({ error }, status);

function publicRoom(room, member) {
  const state = room.game;
  const teamId = room.teamMembers.indexOf(member.id);
  return {
    code: room.code, limit: roomLimit, classes: room.classes, version: room.version, revision: room.revision,
    gameId: room.gameId, members: room.members.map(({ id, name, color, ready }, index) => ({
      id, name, color, ready, host: index === 0,
      lineupReady: room.lineupReady.includes(id), cancelVote: room.cancelVotes.includes(id),
    })),
    me: { id: member.id, teamId, host: room.members[0] === member, lineupRevision: room.lineupRevisions[teamId] ?? 0 },
    clock: room.clock, lastGame: room.lastGame,
    canSkip: state?.lot?.turn != null && game.canSkip(state, state.lot.turn),
    game: state && { ...state, deck: state.deck.slice(0, state.cursor + 1) },
  };
}

function readName(name) {
  if (typeof name !== 'string') return '';
  const clean = name.trim().replace(/\s+/g, ' ');
  return clean.length <= 24 ? clean : '';
}

function nameTaken(room, name, member) {
  return room.members.some(other => other !== member && other.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'));
}

function newMember(room, name) {
  const id = room.nextMemberId++;
  let number = room.members.length + 1;
  while (!name && nameTaken(room, `Time ${number}`)) number++;
  const color = teamColors.find(option => !room.members.some(member => member.color === option));
  return { id, name: name || `Time ${number}`, color, ready: false, token: randomBytes(24).toString('base64url') };
}

async function createRoom(store, data) {
  const name = data.name === undefined ? '' : readName(data.name);
  if (data.name !== undefined && !name) return fail(400, 'Informe um nome de time com até 24 caracteres.');
  for (let attempt = 0; attempt < 8; attempt++) {
    const room = {
      code: invitationCode(), classes: defaultClasses, members: [], nextMemberId: 0,
      game: null, lastGame: null, gameId: 0, teamMembers: [], version: 0, revision: 0,
      lineupRevisions: [], lineupReady: [], cancelVotes: [], clock: stoppedClock(),
    };
    const host = newMember(room, name);
    room.members.push(host);
    if (await store.create(room)) return json({ token: host.token, room: publicRoom(room, host) }, 201);
  }
  return fail(503, 'Não foi possível gerar um código. Tente novamente.');
}

function tickDuration(room) {
  return 700 / room.clock.speed;
}

function endGame(room, completed = false) {
  if (completed) room.lastGame = room.game;
  room.game = null;
  room.teamMembers = [];
  room.lineupRevisions = [];
  room.lineupReady = [];
  room.cancelVotes = [];
  room.clock = stoppedClock();
  room.members.forEach(member => { member.ready = false; });
}

function upgradeRoom(room) {
  if (room.nextMemberId !== undefined) return false;
  room.nextMemberId = Math.max(-1, ...room.members.map(({ id }) => id)) + 1;
  room.teamMembers = room.game ? room.members.map(({ id }) => id) : [];
  room.gameId = room.game ? 1 : 0;
  room.lastGame = null;
  room.lineupReady = [];
  room.cancelVotes = [];
  for (const [index, member] of room.members.entries()) {
    member.color = room.game?.teams[index]?.color ?? teamColors[index];
    member.ready = false;
  }
  if (room.game?.phase === 'results') endGame(room, true);
  return true;
}

function advanceClock(room, now) {
  const match = room.game?.phase === 'league' && room.game.fixtures[room.game.matchIndex];
  if (!match || room.clock.nextAt === null || room.clock.nextAt > now) return false;
  while (!match.done && room.clock.nextAt <= now) {
    game.playMinute(room.game);
    room.clock.nextAt += tickDuration(room);
  }
  if (match.done) {
    room.clock.nextAt = null;
    if (room.game.matchIndex === room.game.fixtures.length - 1) {
      game.nextMatch(room.game);
      endGame(room, true);
      room.revision++;
    }
  }
  return true;
}

const lineupActions = ['lineup', 'suggest', 'lineup-ready'];
const hostActions = ['start', 'next-lot', 'start-league', 'next-match', 'play', 'speed'];
const memberActions = ['profile', 'ready', 'cancel-vote'];

function setMembership(list, id, included) {
  const previous = list.indexOf(id);
  if (included && previous < 0) list.push(id);
  if (!included && previous >= 0) list.splice(previous, 1);
}

function actForDepartedTeams(room) {
  const state = room.game;
  const departed = teamId => !room.members.some(member => member.id === room.teamMembers[teamId]);
  while (state?.phase === 'auction' && state.lot.turn != null && departed(state.lot.turn)) {
    const { turn, bid } = state.lot;
    if (!(bid ? game.pass(state, turn) : game.bid(state, turn, 1))) break;
  }
  if (state?.phase === 'lineups') {
    for (const team of state.teams) {
      if (departed(team.id)) game.suggestLineup(state, team);
    }
  }
}

function startGame(room, selection) {
  if (room.game || room.members.length < 2 || !room.members.every(member => member.ready)) return false;
  const classes = Array.isArray(selection) ? [...new Set(selection)] : [];
  if (!classes.length || classes.some(value => !classOptions.includes(value))) return false;
  const state = game.start(room.members.map(member => member.name), classes);
  if (!state) return false;
  room.classes = classes;
  room.game = state;
  room.lastGame = null;
  room.gameId++;
  room.teamMembers = room.members.map(member => member.id);
  state.teams.forEach(team => { team.color = room.members[team.id].color; });
  return true;
}

function performAction(room, member, data, now) {
  const { action, value } = data;
  const state = room.game;
  if (action === 'start') return startGame(room, data.classes);
  if (action === 'profile') {
    const name = data.name === undefined ? member.name : readName(data.name);
    const color = data.color === undefined ? member.color : data.color;
    if (state || !name || nameTaken(room, name, member) || !allowedColors.includes(color)) return false;
    if (member.name !== name || member.color !== color) member.ready = false;
    Object.assign(member, { name, color });
    return true;
  }
  if (action === 'ready') {
    if (state || typeof value !== 'boolean') return false;
    member.ready = value;
    return true;
  }
  if (!state) return false;
  if (action === 'cancel-vote') {
    if (typeof value !== 'boolean') return false;
    setMembership(room.cancelVotes, member.id, value);
    if (room.members.every(player => room.cancelVotes.includes(player.id))) endGame(room);
    return true;
  }
  const team = state.teams[room.teamMembers.indexOf(member.id)];
  switch (action) {
    case 'bid': return game.bid(state, team?.id, value);
    case 'skip': return game.skip(state, team?.id);
    case 'pass': return game.pass(state, team?.id);
    case 'next-lot': return game.nextLot(state);
    case 'lineup': return game.setPosition(state, team, data.role, value);
    case 'suggest': return game.suggestLineup(state, team);
    case 'lineup-ready':
      if (state.phase !== 'lineups' || !team || typeof value !== 'boolean' || (value && game.emptySlots(team).length)) return false;
      setMembership(room.lineupReady, member.id, value);
      return true;
    case 'start-league': return room.members.every(player => room.lineupReady.includes(player.id)) && game.startLeague(state);
    case 'next-match':
      if (!game.nextMatch(state)) return false;
      if (state.phase === 'results') endGame(room, true);
      return true;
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
    const upgraded = upgradeRoom(room);
    if (data.op === 'join') {
      const name = data.name === undefined ? '' : readName(data.name);
      if (data.name !== undefined && !name) return fail(400, 'Informe um nome de time com até 24 caracteres.');
      if (room.game || room.members.length >= roomLimit) return fail(409, 'Esta sala já está cheia ou começou.');
      if (name && nameTaken(room, name)) {
        return fail(409, 'Use um nome diferente dos outros times.');
      }
      const member = newMember(room, name);
      room.members.push(member);
      room.version++;
      room.revision++;
      if (await store.save(room, version)) return json({ token: member.token, room: publicRoom(room, member) }, 201);
      continue;
    }
    const member = room.members.find(candidate => candidate.token === token);
    if (!member) return fail(403, 'Sua sessão não tem acesso a esta sala.');
    if (data.op === 'leave') {
      room.members = room.members.filter(candidate => candidate !== member);
      room.closed = room.members.length === 0;
      room.cancelVotes = [];
      setMembership(room.lineupReady, member.id, false);
      if (!room.closed) actForDepartedTeams(room);
      room.version++;
      room.revision++;
      if (await store.save(room, version)) return json({});
      continue;
    }
    if (data.op === 'state') {
      if (!advanceClock(room, now()) && !upgraded) return json({ room: data.version === version ? null : publicRoom(room, member) });
    } else {
      if (hostActions.includes(data.action) && room.members[0] !== member) return fail(403, 'Só o anfitrião pode fazer isso.');
      const ownLineup = lineupActions.includes(data.action);
      const teamId = room.teamMembers.indexOf(member.id);
      const revision = ownLineup ? room.lineupRevisions[teamId] ?? 0 : room.revision;
      if (data.gameId !== room.gameId || (!memberActions.includes(data.action) && data.revision !== revision)) {
        return json({ error: 'A sala avançou. Confira o estado atualizado e tente novamente.', room: publicRoom(room, member) }, 409);
      }
      const timestamp = now();
      const tick = ['play', 'speed', 'cancel-vote'].includes(data.action) && advanceClock(room, timestamp);
      if (!performAction(room, member, data, timestamp)) {
        if (tick) {
          room.version++;
          if (!await store.save(room, version)) continue;
        }
        let error = 'Essa ação não está disponível agora.';
        if (!room.game && data.action === 'profile') error = 'Use um nome diferente dos outros times, com até 24 caracteres, e uma cor válida.';
        if (data.action === 'start' && !room.game && room.members.length >= 2 && room.members.every(player => player.ready)) {
          error = 'Selecione classes com atletas suficientes para cobrir todas as posições.';
        }
        return json({ error, room: publicRoom(room, member) }, 409);
      }
      if (ownLineup) {
        room.lineupRevisions[teamId] = revision + 1;
        if (data.action !== 'lineup-ready') setMembership(room.lineupReady, member.id, false);
      }
      else if (data.action !== 'cancel-vote' || !room.game) room.revision++;
      actForDepartedTeams(room);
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

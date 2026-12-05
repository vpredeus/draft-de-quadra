const expirySeconds = 24 * 60 * 60;

export function memoryStore() {
  const rooms = new Map();
  const read = code => {
    const entry = rooms.get(code);
    if (entry?.expires > Date.now()) return entry.room;
    rooms.delete(code);
    return null;
  };
  const write = room => {
    const now = Date.now();
    for (const [code, entry] of rooms) {
      if (entry.expires <= now) rooms.delete(code);
    }
    rooms.set(room.code, { room: structuredClone(room), expires: now + expirySeconds * 1000 });
    return true;
  };
  return {
    async get(code) { return structuredClone(read(code)); },
    async create(room) { return !read(room.code) && write(room); },
    async save(room, version) { return read(room.code)?.version === version && write(room); },
  };
}

export function redisStore(url, token) {
  const endpoint = url.replace(/\/$/, '');
  const key = code => `draft-de-quadra:v1:room:${code}`;
  const compareAndSave = `
    local current = redis.call('GET', KEYS[1])
    if not current or cjson.decode(current).version ~= tonumber(ARGV[1]) then return 0 end
    redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
    return 1
  `;
  async function run(command) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error(`Redis respondeu com HTTP ${response.status}`);
    const data = await response.json();
    if (data.error) throw new Error('Redis rejeitou a operação');
    return data.result;
  }
  return {
    async get(code) { return JSON.parse(await run(['GET', key(code)])); },
    async create(room) {
      return await run(['SET', key(room.code), JSON.stringify(room), 'NX', 'EX', expirySeconds]) === 'OK';
    },
    async save(room, version) {
      return await run(['EVAL', compareAndSave, 1, key(room.code), version, JSON.stringify(room), expirySeconds]) === 1;
    },
  };
}

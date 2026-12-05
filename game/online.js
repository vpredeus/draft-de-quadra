(() => {
  const sessionKey = 'draft-de-quadra-online-v1';

  function restore() {
    try { return JSON.parse(sessionStorage.getItem(sessionKey)); }
    catch { return null; }
  }

  function remember(session) {
    try {
      if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
      else sessionStorage.removeItem(sessionKey);
    } catch {
      // A sala continua nesta aba enquanto ela estiver aberta.
    }
  }

  async function request(data, session) {
    if (!['http:', 'https:'].includes(location.protocol)) {
      throw new Error('Abra o jogo pelo endereço do servidor para usar as salas online.');
    }
    const headers = { 'Content-Type': 'application/json' };
    if (session) headers.Authorization = `Bearer ${session.token}`;
    const response = await fetch(new URL('api/room', location.href), {
      method: 'POST', headers, body: JSON.stringify({ code: session?.code, ...data }),
      signal: AbortSignal.timeout(10000),
    });
    let result;
    try { result = await response.json(); }
    catch { throw new Error('O servidor das salas online está indisponível.'); }
    if (!response.ok) {
      const error = new Error(result.error ?? 'Não foi possível acessar a sala online.');
      error.status = response.status;
      error.room = result.room;
      throw error;
    }
    return result;
  }

  globalThis.DraftOnline = { restore, remember, request };
})();

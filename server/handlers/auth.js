// WebSocket Auth & Character Roster Handlers (Pre-Auth & Lobby)
import { createAuthoritativeStarterCharacter } from '../../shared/rules.js';

export function createAuthHandlers(ctx) {
  const {
    db,
    onlinePlayers,
    authLimiter,
    registerLimiter,
    makeUniqueGuestName
  } = ctx;

  const kickDuplicates = (session, accountKey) => {
    for (const other of onlinePlayers.values()) {
      if (other.id !== session.id && other.accountKey === accountKey) {
        other.ws.send({ t: 'chat', channel: 'system', text: 'Se inició sesión con esta cuenta desde otro lugar.' });
        other.ws.close();
      }
    }
  };

  const handleAuth = async (session, msg, ws, conn) => {
    if (msg.t !== 'auth_guest') {
      const lim = authLimiter.check(session.ip);
      if (!lim.allowed) {
        ws.send({ t: 'auth_err', error: `Demasiados intentos fallidos. Espera ${lim.remainSec}s antes de reintentar.` });
        return;
      }
    }

    let character = null;
    let sessionToken = null;
    let account = null;
    const resumeLive = !!msg.resumeLive;

    if (msg.t === 'auth_register') {
      const regLim = registerLimiter.check(session.ip);
      if (!regLim.allowed) {
        ws.send({ t: 'auth_err', error: `Demasiadas cuentas nuevas desde tu red. Espera ${regLim.remainSec}s.` });
        return;
      }
      const res = await db.register(msg.username, msg.password, msg.character || null);
      if (!res.ok) { authLimiter.recordFailure(session.ip); ws.send({ t: 'auth_err', error: res.error }); return; }
      authLimiter.clear(session.ip);
      registerLimiter.recordFailure(session.ip);
      account = res.account;
      session.accountKey = account.username;
      session.sessionToken = account.sessionToken;
      session.isAdmin = !!account.isAdmin;
      sessionToken = account.sessionToken;
      character = account.character;
    } else if (msg.t === 'auth_login') {
      const res = await db.login(msg.username, msg.password);
      if (!res.ok) { authLimiter.recordFailure(session.ip); ws.send({ t: 'auth_err', error: res.error }); return; }
      authLimiter.clear(session.ip);
      account = res.account;
      kickDuplicates(session, account.username);
      session.accountKey = account.username;
      session.sessionToken = account.sessionToken;
      session.isAdmin = !!account.isAdmin;
      sessionToken = account.sessionToken;
      if (msg.chooseChar || !account.character) {
        conn.sendAccountRoster(account);
        return;
      }
      if (msg.charId) {
        const sel = db.selectCharacter(account.username, msg.charId);
        if (sel.ok) account = sel.account;
      }
      character = account.character;
    } else if (msg.t === 'auth_token') {
      const res = db.loginWithToken(msg.token);
      if (!res.ok) { authLimiter.recordFailure(session.ip); ws.send({ t: 'auth_err', error: res.error, tokenInvalid: true }); return; }
      authLimiter.clear(session.ip);
      account = res.account;
      kickDuplicates(session, account.username);
      session.accountKey = account.username;
      session.sessionToken = account.sessionToken;
      session.isAdmin = !!account.isAdmin;
      sessionToken = account.sessionToken;
      if (msg.chooseChar && !resumeLive) {
        conn.sendAccountRoster(account);
        return;
      }
      if (msg.charId && msg.charId !== account.activeCharId) {
        const sel = db.selectCharacter(account.username, msg.charId);
        if (sel.ok) account = sel.account;
      }
      if (!account.character) {
        conn.sendAccountRoster(account);
        return;
      }
      if (resumeLive && msg.character) {
        const { px: _px, pz: _pz, pyaw: _pyaw, ...prefsOnly } = msg.character;
        const saved = db.saveCharacter(account.username, prefsOnly);
        character = saved.character || account.character;
      } else {
        character = account.character;
      }
    } else {
      session.isGuest = true;
      session.accountKey = null;
      session.sessionToken = null;
      const guestName = makeUniqueGuestName(msg.name || 'Viajero');
      character = createAuthoritativeStarterCharacter({
        playerName: guestName,
        classId: msg.classId,
        factionId: msg.factionId
      });
    }

    conn.finishEnterWorld({
      account,
      character,
      sessionToken,
      resumeLive,
      fallbackName: msg.name,
      fallbackClassId: msg.classId,
      fallbackFactionId: msg.factionId
    });
  };

  const handleLobbyChar = (session, msg, ws, conn) => {
    if (!session.accountKey) {
      ws.send({ t: 'auth_err', error: 'Debes iniciar sesión con tu cuenta primero.' });
      return;
    }
    if (session.authenticated) {
      ws.send({ t: 'auth_err', error: 'Sal al selector de personajes para administrar tus héroes.' });
      return;
    }
    if (msg.t === 'char_select') {
      const res = db.selectCharacter(session.accountKey, msg.charId);
      if (!res.ok) { ws.send({ t: 'auth_err', error: res.error }); return; }
      conn.finishEnterWorld({
        account: res.account,
        character: res.character,
        sessionToken: res.account.sessionToken,
        resumeLive: false
      });
      return;
    }
    if (msg.t === 'char_create') {
      const res = db.createAccountCharacter(session.accountKey, {
        playerName: msg.name,
        classId: msg.classId,
        factionId: msg.factionId
      });
      if (!res.ok) { ws.send({ t: 'auth_err', error: res.error }); return; }
      if (msg.enter) {
        conn.finishEnterWorld({
          account: res.account,
          character: res.character,
          sessionToken: res.account.sessionToken,
          resumeLive: false
        });
      } else {
        conn.sendAccountRoster(res.account);
      }
      return;
    }
    if (msg.t === 'char_delete') {
      const res = db.deleteAccountCharacter(session.accountKey, msg.charId);
      if (!res.ok) { ws.send({ t: 'auth_err', error: res.error }); return; }
      conn.sendAccountRoster(res.account);
    }
  };

  return new Map([
    ['auth_register', handleAuth],
    ['auth_login', handleAuth],
    ['auth_token', handleAuth],
    ['auth_guest', handleAuth],
    ['char_select', handleLobbyChar],
    ['char_create', handleLobbyChar],
    ['char_delete', handleLobbyChar]
  ]);
}

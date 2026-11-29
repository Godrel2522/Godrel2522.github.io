/* Игротека — вход по нику и паролю + общий топ-10 (через kvdb.io) */
(function () {
  var BUCKET = "B27ja8TVvLpvqDU47W4roU";
  var BASE = "https://kvdb.io/" + BUCKET + "/";
  var SKEY = "igroteka:cloud";

  function norm(nick) {
    return String(nick || "").trim().slice(0, 14).toLowerCase();
  }
  function displayNick(nick) {
    return String(nick || "").trim().slice(0, 14);
  }

  function kget(key) {
    return fetch(BASE + encodeURIComponent(key), { cache: "no-store" }).then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("kvdb read " + r.status);
      return r.text();
    });
  }
  function kset(key, val) {
    return fetch(BASE + encodeURIComponent(key), { method: "POST", body: String(val), cache: "no-store" })
      .then(function (r) {
        if (!r.ok) throw new Error("kvdb write " + r.status);
      });
  }

  function sha256hex(str) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(str)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    });
  }
  function saltHex() {
    var a = new Uint8Array(16);
    crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  /* ---------- аккаунты ---------- */
  function register(nick, pass) {
    var n = norm(nick);
    var disp = displayNick(nick);
    if (!n) return Promise.resolve({ ok: false, err: "Введи ник: от 1 до 14 символов." });
    if (!pass || pass.length < 4) return Promise.resolve({ ok: false, err: "Пароль — минимум 4 символа." });
    return kget("u:" + n).then(function (existing) {
      if (existing !== null) {
        return { ok: false, err: "Ник «" + disp + "» уже занят. Войди по паролю или возьми другой ник." };
      }
      var s = saltHex();
      return sha256hex(s + "|" + pass).then(function (h) {
        var rec = { n: disp, h: h, s: s, created: Date.now(), updated: Date.now() };
        return kset("u:" + n, JSON.stringify(rec)).then(function () {
          return { ok: true, nick: disp };
        });
      });
    });
  }

  function login(nick, pass) {
    var n = norm(nick);
    return kget("u:" + n).then(function (raw) {
      if (raw === null) return { ok: false, err: "Такого ника ещё нет — нажми «Создать ник»." };
      var rec;
      try { rec = JSON.parse(raw); } catch (e) { return { ok: false, err: "Ошибка данных — попробуй ещё раз." }; }
      return sha256hex(rec.s + "|" + (pass || "")).then(function (h) {
        if (h !== rec.h) return { ok: false, err: "Неверный пароль. Попробуй ещё раз." };
        rec.updated = Date.now();
        try { kset("u:" + n, JSON.stringify(rec)); } catch (e) {}
        return { ok: true, nick: rec.n || displayNick(nick) };
      });
    });
  }

  /* ---------- сессия на устройстве ---------- */
  function session() {
    try { return JSON.parse(localStorage.getItem(SKEY) || "null"); } catch (e) { return null; }
  }
  function saveSession(nick, remember) {
    try {
      if (!remember) { localStorage.removeItem(SKEY); return; }
      localStorage.setItem(SKEY, JSON.stringify({ nick: nick, ts: Date.now() }));
    } catch (e) {}
  }
  function logout() {
    try { localStorage.removeItem(SKEY); } catch (e) {}
  }

  /* ---------- топ-10 ---------- */
  function topGet(key) {
    return kget(key).then(function (raw) {
      if (!raw) return [];
      try { var arr = JSON.parse(raw); return Array.isArray(arr) ? arr : []; } catch (e) { return []; }
    });
  }
  function topPush(key, entry, cmp) {
    return topGet(key).then(function (list) {
      list.push(entry);
      // у каждого игрока в топе остаётся только лучший результат
      var best = {};
      list.forEach(function (x) {
        var k = String(x.n || "").toLowerCase();
        if (!best[k] || cmp(x, best[k]) < 0) best[k] = x;
      });
      var uniq = Object.keys(best).map(function (k) { return best[k]; });
      uniq.sort(cmp);
      var top = uniq.slice(0, 10);
      return kset(key, JSON.stringify(top)).then(function () { return top; });
    });
  }

  window.IGROTEKA = {
    register: register,
    login: login,
    session: session,
    saveSession: saveSession,
    logout: logout,
    topGet: topGet,
    topPush: topPush,
    TOP: {
      winter: { key: "top:winter", cmp: function (a, b) { return b.b - a.b; } },
      mc: { key: "top:mc", cmp: function (a, b) { return a.ms - b.ms; } }
    }
  };
})();
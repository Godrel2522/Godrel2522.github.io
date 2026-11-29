/* РРіСЂРѕС‚РµРєР° вЂ” РІС…РѕРґ РїРѕ РЅРёРєСѓ Рё РїР°СЂРѕР»СЋ + РѕР±С‰РёР№ С‚РѕРї-10 (С‡РµСЂРµР· kvdb.io) */
(function () {
  var BUCKET = "B27ja8TVvLpvqDU47W4roU";
  var BASE = "https://kvdb.io/" + BUCKET + "/";
  var SKEY = "igroteka:cloud";
  var ACCOUNTS = "accounts";
  var ADMIN = "godrel2522";

  var TOPS = [
    { key: "top:winter", cmp: function (a, b) { return b.b - a.b; } },
    { key: "top:mc", cmp: function (a, b) { return a.ms - b.ms; } }
  ];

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
  function kdel(key) {
    return fetch(BASE + encodeURIComponent(key), { method: "DELETE", cache: "no-store" })
      .then(function (r) {
        if (!r.ok && r.status !== 404) throw new Error("kvdb delete " + r.status);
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

  /* ---------- СЃРїРёСЃРѕРє Р°РєРєР°СѓРЅС‚РѕРІ (РґР»СЏ Р°РґРјРёРЅРєРё) ---------- */
  function rawAccounts() {
    return kget(ACCOUNTS).then(function (raw) {
      if (!raw) return [];
      var arr;
      try { arr = JSON.parse(raw); } catch (e) { return []; }
      return Array.isArray(arr) ? arr.filter(Boolean) : [];
    });
  }
  function accountsAdd(nick) {
    var n = norm(nick);
    return rawAccounts().then(function (arr) {
      if (arr.indexOf(n) >= 0) return;
      arr.push(n);
      return kset(ACCOUNTS, JSON.stringify(arr));
    }).catch(function () {});
  }
  function accountsDel(nick) {
    var n = norm(nick);
    return rawAccounts().then(function (arr) {
      var out = arr.filter(function (x) { return x !== n; });
      return kset(ACCOUNTS, JSON.stringify(out));
    }).catch(function () {});
  }

  /* ---------- Р°РєРєР°СѓРЅС‚С‹ ---------- */
  function register(nick, pass) {
    var n = norm(nick);
    var disp = displayNick(nick);
    if (!n) return Promise.resolve({ ok: false, err: "Р’РІРµРґРё РЅРёРє: РѕС‚ 1 РґРѕ 14 СЃРёРјРІРѕР»РѕРІ." });
    if (!pass || pass.length < 4) return Promise.resolve({ ok: false, err: "РџР°СЂРѕР»СЊ вЂ” РјРёРЅРёРјСѓРј 4 СЃРёРјРІРѕР»Р°." });
    return kget("u:" + n).then(function (existing) {
      if (existing !== null) {
        return { ok: false, err: "РќРёРє В«" + disp + "В» СѓР¶Рµ Р·Р°РЅСЏС‚. Р’РѕР№РґРё РїРѕ РїР°СЂРѕР»СЋ РёР»Рё РІРѕР·СЊРјРё РґСЂСѓРіРѕР№ РЅРёРє." };
      }
      var s = saltHex();
      return sha256hex(s + "|" + pass).then(function (h) {
        var rec = { n: disp, h: h, s: s, created: Date.now(), updated: Date.now() };
        return kset("u:" + n, JSON.stringify(rec)).then(function () {
          return accountsAdd(disp).then(function () {
            return { ok: true, nick: disp };
          });
        });
      });
    });
  }

  function login(nick, pass) {
    var n = norm(nick);
    return kget("u:" + n).then(function (raw) {
      if (raw === null) return { ok: false, err: "РўР°РєРѕРіРѕ РЅРёРєР° РµС‰С‘ РЅРµС‚ вЂ” РЅР°Р¶РјРё В«РЎРѕР·РґР°С‚СЊ РЅРёРєВ»." };
      var rec;
      try { rec = JSON.parse(raw); } catch (e) { return { ok: false, err: "РћС€РёР±РєР° РґР°РЅРЅС‹С… вЂ” РїРѕРїСЂРѕР±СѓР№ РµС‰С‘ СЂР°Р·." }; }
      return sha256hex(rec.s + "|" + (pass || "")).then(function (h) {
        if (h !== rec.h) return { ok: false, err: "РќРµРІРµСЂРЅС‹Р№ РїР°СЂРѕР»СЊ. РџРѕРїСЂРѕР±СѓР№ РµС‰С‘ СЂР°Р·." };
        rec.updated = Date.now();
        try { kset("u:" + n, JSON.stringify(rec)); } catch (e) {}
        accountsAdd(rec.n || n);
        return { ok: true, nick: rec.n || displayNick(nick) };
      });
    });
  }

  /* ---------- СЃРµСЃСЃРёСЏ РЅР° СѓСЃС‚СЂРѕР№СЃС‚РІРµ ---------- */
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

  /* ---------- С‚РѕРї-10 ---------- */
  function topGet(key) {
    return kget(key).then(function (raw) {
      if (!raw) return [];
      try { var arr = JSON.parse(raw); return Array.isArray(arr) ? arr : []; } catch (e) { return []; }
    });
  }
  function writeTop(key, cmp, list) {
    var best = {};
    (list || []).forEach(function (x) {
      var k = norm(x.n);
      if (!best[k] || cmp(x, best[k]) < 0) best[k] = x;
    });
    var uniq = Object.keys(best).map(function (k) { return best[k]; });
    uniq.sort(cmp);
    var top = uniq.slice(0, 10);
    return kset(key, JSON.stringify(top)).then(function () { return top; });
  }
  function topPush(key, entry, cmp) {
    return topGet(key).then(function (list) {
      list.push(entry);
      return writeTop(key, cmp, list);
    });
  }

  /* ---------- СЃРјРµРЅР° РЅРёРєР° ---------- */
  function renameInTop(key, cmp, oldN, newDisp) {
    return topGet(key).then(function (list) {
      var touched = false;
      var out = list.map(function (x) {
        if (norm(x.n) === oldN) {
          touched = true;
          var y = {};
          for (var k in x) if (Object.prototype.hasOwnProperty.call(x, k)) y[k] = x[k];
          y.n = newDisp;
          return y;
        }
        return x;
      });
      if (!touched) return null;
      return writeTop(key, cmp, out);
    });
  }

  function renameNick(newNick, pass) {
    var s = session();
    if (!s || !s.nick) return Promise.resolve({ ok: false, err: "РЎРЅР°С‡Р°Р»Р° РІРѕР№РґРё РІ Р°РєРєР°СѓРЅС‚." });
    var oldDisp = String(s.nick).trim();
    var oldN = norm(oldDisp);
    var newDisp = displayNick(newNick);
    var newN = norm(newNick);
    if (!newN) return Promise.resolve({ ok: false, err: "Р’РІРµРґРё РЅРѕРІС‹Р№ РЅРёРє: РѕС‚ 1 РґРѕ 14 СЃРёРјРІРѕР»РѕРІ." });
    if (newN === oldN) return Promise.resolve({ ok: false, err: "Р­С‚Рѕ С‚РѕС‚ Р¶Рµ РЅРёРє." });
    return kget("u:" + newN).then(function (taken) {
      if (taken !== null) return { ok: false, err: "РќРёРє В«" + newDisp + "В» СѓР¶Рµ Р·Р°РЅСЏС‚." };
      return kget("u:" + oldN).then(function (raw) {
        if (raw === null) return { ok: false, err: "РђРєРєР°СѓРЅС‚ РЅРµ РЅР°Р№РґРµРЅ вЂ” РІРѕР№РґРё Р·Р°РЅРѕРІРѕ." };
        var rec;
        try { rec = JSON.parse(raw); } catch (e) { return { ok: false, err: "РћС€РёР±РєР° РґР°РЅРЅС‹С… Р°РєРєР°СѓРЅС‚Р°." }; }
        var check = pass
          ? sha256hex(rec.s + "|" + pass).then(function (h) { return h === rec.h; })
          : Promise.resolve(true);
        return check.then(function (okPass) {
          if (!okPass) return { ok: false, err: "РќРµРІРµСЂРЅС‹Р№ РїР°СЂРѕР»СЊ." };
          rec.n = newDisp;
          rec.updated = Date.now();
          return kset("u:" + newN, JSON.stringify(rec))
            .then(function () { return kdel("u:" + oldN); })
            .then(function () { return accountsDel(oldN); })
            .then(function () { return accountsAdd(newDisp); })
            .then(function () {
              return Promise.all(TOPS.map(function (t) {
                return renameInTop(t.key, t.cmp, oldN, newDisp);
              }));
            })
            .then(function () {
              saveSession(newDisp, true);
              return { ok: true, nick: newDisp };
            });
        });
      });
    });
  }

  /* ---------- Р°РґРјРёРЅРєР° (С‚РѕР»СЊРєРѕ РЅРёРє Godrel2522) ---------- */
  function isAdmin() {
    var s = session();
    return !!s && norm(s.nick) === ADMIN;
  }

  function listAccounts() {
    return rawAccounts().then(function (arr) {
      return Promise.all(arr.map(function (n) {
        return kget("u:" + n).then(function (raw) {
          if (!raw) return null;
          var r;
          try { r = JSON.parse(raw); } catch (e) { r = {}; }
          return { nick: r.n || n, key: n, updated: r.updated || 0 };
        }).catch(function () { return null; });
      }));
    }).then(function (list) {
      return list.filter(Boolean).sort(function (a, b) {
        return String(a.nick).toLowerCase() < String(b.nick).toLowerCase() ? -1 : 1;
      });
    });
  }

  function topByKey(key) {
    return TOPS.filter(function (t) { return t.key === key; })[0] || TOPS[0];
  }

  function adminRemoveFromTop(key, nick) {
    if (!isAdmin()) return Promise.resolve({ ok: false, err: "РќРµС‚ РґРѕСЃС‚СѓРїР°." });
    var t = topByKey(key);
    var n = norm(nick);
    return topGet(key).then(function (list) {
      return writeTop(key, t.cmp, list.filter(function (x) { return norm(x.n) !== n; }))
        .then(function (top) { return { ok: true, top: top }; });
    });
  }

  function adminClearTop(key) {
    if (!isAdmin()) return Promise.resolve({ ok: false, err: "РќРµС‚ РґРѕСЃС‚СѓРїР°." });
    var t = topByKey(key);
    return writeTop(key, t.cmp, []).then(function () { return { ok: true, top: [] }; });
  }

  function adminDeleteAccount(nick) {
    if (!isAdmin()) return Promise.resolve({ ok: false, err: "РќРµС‚ РґРѕСЃС‚СѓРїР°." });
    var n = norm(nick);
    if (!n) return Promise.resolve({ ok: false, err: "РџСѓСЃС‚РѕР№ РЅРёРє." });
    if (n === ADMIN) return Promise.resolve({ ok: false, err: "РђРґРјРёРЅСЃРєРёР№ Р°РєРєР°СѓРЅС‚ СѓРґР°Р»РёС‚СЊ РЅРµР»СЊР·СЏ." });
    return kget("u:" + n).then(function (raw) {
      if (raw === null) return { ok: false, err: "РўР°РєРѕРіРѕ Р°РєРєР°СѓРЅС‚Р° РЅРµС‚." };
      return kdel("u:" + n)
        .then(function () { return accountsDel(n); })
        .then(function () {
          return Promise.all(TOPS.map(function (t) {
            return topGet(t.key).then(function (list) {
              return writeTop(t.key, t.cmp, list.filter(function (x) { return norm(x.n) !== n; }));
            });
          }));
        })
        .then(function () { return { ok: true }; });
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
    renameNick: renameNick,
    isAdmin: isAdmin,
    listAccounts: listAccounts,
    adminRemoveFromTop: adminRemoveFromTop,
    adminClearTop: adminClearTop,
    adminDeleteAccount: adminDeleteAccount,
    TOP: {
      winter: { key: TOPS[0].key, cmp: TOPS[0].cmp },
      mc: { key: TOPS[1].key, cmp: TOPS[1].cmp }
    }
  };
})();

/* English / Español toggle for Driver Hub (same idea as the Navigator app).
   Works on the screen only: every piece of text the app draws is swapped in place
   from the dictionary in i18n-es.js, so app.js, the saved records, the backups and
   the CSV files never change language. Anything not in the dictionary (names, notes,
   unit numbers) stays exactly as typed.
   Official paperwork stays in English: the PDFs and report windows are built from the
   records, and the screens that print themselves flip to English while printing. */
(function () {
  var ES = window.HUB_ES || {}, PAT = window.HUB_ES_PATTERNS || [];
  var KEY = 'hub-lang';
  var SKIP = /^(SCRIPT|STYLE|TEXTAREA|SVG)$/i;
  var ATTRS = ['placeholder', 'title', 'aria-label'];
  var lang = 'en';

  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }
  function has(k) { return Object.prototype.hasOwnProperty.call(ES, k); }
  function esOr(s) { var r = toEs(s); return r == null ? s : r; }

  // A pattern must not swallow the rest of an "a · b · c" line; those are split first.
  function joined(g) { return !!g && g.split('; ').some(function (x) { return / [·•] /.test(x) && !has(x); }); }

  // Translate each piece; null when none of them is known.
  function pieces(parts, every) {
    var hit = 0, words = 0;
    var out = parts.map(function (p, i) {
      if (i % 2) return p;                         // separator
      words++;
      var r = toEs(p);
      if (r != null) hit++;
      return r == null ? p : r;
    });
    return hit && (!every || hit === words) ? out.join('') : null;
  }

  // $1 = as is, @1 = translated, #1 = comma list, ~1 = semicolon list
  function fill(tpl, m) {
    return tpl.replace(/([$@#~])(\d)/g, function (_, kind, n) {
      var v = m[n] == null ? '' : m[n];
      if (kind === '$') return v;
      if (kind === '@') return esOr(v);
      return v.split(kind === '#' ? ', ' : '; ').map(esOr).join(kind === '#' ? ', ' : '; ');
    });
  }

  function toEs(raw) {
    var s = norm(raw), m, i, r;
    if (!/[A-Za-z]{2}|e\.g\./.test(s)) return null;
    if (has(s)) return ES[s];
    for (i = 0; i < PAT.length; i++) if ((m = s.match(PAT[i][0])) && !m.slice(1).some(joined)) return fill(PAT[i][1], m);
    // leading icon / bullet
    if ((m = s.match(/^([^A-Za-z0-9"“(]+)(.+)$/)) && (r = toEs(m[2])) != null) return m[1] + r;
    // "a · b • c", then "a — b"
    if (/ [·•] /.test(s)) return pieces(s.split(/( [·•] )/));
    if (/ — /.test(s)) return pieces(s.split(/( — )/));
    // trailing "(12)" or "*"
    if ((m = s.match(/^(.+?)( \(\d+(?:\/\d+)?\)| [*✓›→])$/))) { r = toEs(m[1]); return r == null ? null : r + m[2]; }
    // "Label:" and "Label: value"
    if ((m = s.match(/^([^:]+):$/))) return has(m[1]) ? ES[m[1]] + ':' : null;
    if ((m = s.match(/^([^:]+:) (.+)$/)) && has(m[1])) return ES[m[1]] + ' ' + esOr(m[2]);
    if ((m = s.match(/^([^:]+): (.+)$/)) && has(m[1])) return ES[m[1]] + ': ' + esOr(m[2]);
    // "tires, brakes, oil" — only when every word is known
    if (/, /.test(s)) return pieces(s.split(/(, )/), true);
    return null;
  }

  function skipped(node) { return !!(node.closest && node.closest('#langToggle,[translate=no]')); }

  function setText(n) {
    var v = n.nodeValue;
    if (lang === 'es') {
      if (n.__es != null && v === n.__es) return;
      // the PACE stopwatch button and the route-stop column share the word "Stop"
      var es = norm(v) === 'Stop' && n.parentNode && n.parentNode.tagName === 'BUTTON' ? 'Detener' : toEs(v);
      if (es == null) return;
      n.__en = v;
      n.nodeValue = n.__es = v.match(/^\s*/)[0] + es + v.match(/\s*$/)[0];
    } else if (n.__es != null) {
      if (v === n.__es) n.nodeValue = n.__en;
      n.__es = null;
    }
  }

  function setAttrs(node) {
    ATTRS.forEach(function (a) {
      if (!node.hasAttribute(a)) return;
      var store = node.__attr || (node.__attr = {}), v = node.getAttribute(a);
      if (lang === 'es') {
        if (store[a] && v === store[a].es) return;
        var es = toEs(v);
        if (es == null) return;
        store[a] = { en: v, es: es };
        node.setAttribute(a, es);
      } else if (store[a]) {
        if (v === store[a].es) node.setAttribute(a, store[a].en);
        delete store[a];
      }
    });
  }

  function walk(node) {
    if (node.nodeType === 3) { setText(node); return; }
    if (node.nodeType !== 1 || node.id === 'langToggle' || node.getAttribute('translate') === 'no') return;
    setAttrs(node);
    if (SKIP.test(node.tagName)) return;           // a textarea's text is the user's own notes
    for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
  }

  // Everything app.js draws later (screens, toasts, counters) passes through here
  // before the browser paints it.
  var seen = new MutationObserver(function (recs) {
    if (lang !== 'es') return;
    recs.forEach(function (r) {
      if (r.type === 'characterData') {
        var p = r.target.parentNode;
        if (p && !SKIP.test(p.tagName) && !skipped(p)) setText(r.target);
        return;
      }
      if (SKIP.test(r.target.tagName) || skipped(r.target)) return;
      [].forEach.call(r.addedNodes, walk);
    });
  });
  seen.observe(document.body, { childList: true, subtree: true, characterData: true });

  function setLang(want, keep) {
    lang = want === 'es' ? 'es' : 'en';
    document.documentElement.lang = lang;
    walk(document.body);
    var b = document.getElementById('langToggle');
    if (b) {
      var tip = lang === 'es' ? 'Switch to English' : 'Cambiar a español';
      b.innerHTML = lang === 'es'
        ? '<span class="lang-full">English</span><span class="lang-short">EN</span>'
        : '<span class="lang-full">Español</span><span class="lang-short">ES</span>';
      b.title = tip;
      b.setAttribute('aria-label', tip);
    }
    if (!keep) try { localStorage.setItem(KEY, lang); } catch (e) {}
  }

  // native dialogs, line by line
  ['confirm', 'alert', 'prompt'].forEach(function (k) {
    var orig = window[k];
    if (typeof orig !== 'function') return;
    window[k] = function (msg, def) {
      if (lang === 'es' && msg != null) msg = String(msg).split('\n').map(esOr).join('\n');
      return k === 'prompt' ? orig.call(window, msg, def) : orig.call(window, msg);
    };
  });

  // printed records stay English
  var printing = false;
  window.addEventListener('beforeprint', function () { if (lang === 'es') { printing = true; setLang('en', true); } });
  window.addEventListener('afterprint', function () { if (printing) { printing = false; setLang('es', true); } });

  var btn = document.getElementById('langToggle');
  if (btn) btn.addEventListener('click', function () { setLang(lang === 'es' ? 'en' : 'es'); });

  window.HubLang = { get: function () { return lang; }, set: setLang, toEs: toEs };

  var saved = 'en';
  try { saved = localStorage.getItem(KEY) || 'en'; } catch (e) {}
  setLang(saved, true);
})();

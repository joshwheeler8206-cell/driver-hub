/* First-run setup + "who is using this device" for the U.S. AutoForce apps.
   SOURCE OF TRUTH: ~/scripts/afsetup/setup.js, copied into each app.

   First time on a device: location + region + contacts, then the trainer registers.
   After that: tap your name, enter your 4-digit PIN. The app reads AFSetup.current()
   and AFSetup.location() to fill in names, initials, region and warehouse.

   The PIN only keeps trainers from signing in as each other by accident. Everything is
   stored on this device with no server behind it, so it is NOT access control: anyone
   holding the unlocked device can reset a PIN (the reset is dated on the profile). */
(function () {
  'use strict';
  var DEMO = typeof window.__SEED_DBS__ !== 'undefined';      // the demo shares the live app's origin
  var KEY = DEMO ? 'af_setup_demo_v1' : 'af_setup_v1';
  var SKEY = DEMO ? 'af_session_demo_v1' : 'af_session_v1';
  var REGIONS = ['Central', 'West', 'East'];
  var ROLES = ['Driver Trainer', 'Warehouse Trainer', 'Navigator', 'Operations Leader', 'DOT Compliance Support', 'Human Resources'];
  var MISS_MAX = 5, WAIT_MS = 30000;

  var ES = {
    'Set up this location': 'Configura esta ubicación', 'One time on this device. It fills in the forms for everyone who uses it.': 'Una sola vez en este dispositivo. Llena los formularios para todos los que lo usen.',
    'Step 1 of 2': 'Paso 1 de 2', 'Step 2 of 2': 'Paso 2 de 2', 'Region': 'Región', 'Central': 'Central', 'West': 'Oeste', 'East': 'Este',
    'Location name': 'Nombre de la ubicación', 'e.g. West Branch': 'p. ej. West Branch', 'Street address': 'Dirección', 'Optional': 'Opcional',
    'HR contact': 'Contacto de RR. HH.', 'HR email': 'Correo de RR. HH.', 'Compliance contact': 'Contacto de cumplimiento', 'Compliance email': 'Correo de cumplimiento',
    'Who gets the paperwork (optional, you can add it later)': 'Quién recibe los documentos (opcional, puedes agregarlo después)',
    'Continue': 'Continuar', 'Save': 'Guardar', 'Cancel': 'Cancelar', 'Back': 'Volver', 'Done': 'Listo',
    'Another device at this location already set up?': '¿Ya hay otro dispositivo configurado en esta ubicación?', 'Load its setup file': 'Cargar su archivo de configuración',
    'Create your profile': 'Crea tu perfil', 'Your name and initials fill in on every form you start.': 'Tu nombre e iniciales aparecen en cada formulario que empieces.',
    'Full name': 'Nombre completo', 'Initials (2–3 letters)': 'Iniciales (2–3 letras)', 'Your role': 'Tu puesto',
    'Driver Trainer': 'Entrenador de conductores', 'Warehouse Trainer': 'Entrenador de almacén', 'Navigator': 'Navegador', 'Operations Leader': 'Líder de operaciones',
    'DOT Compliance Support': 'Soporte de cumplimiento DOT', 'Human Resources': 'Recursos Humanos',
    'Choose a 4-digit PIN': 'Elige un PIN de 4 números', 'Enter it again': 'Escríbelo otra vez', 'Those did not match. Choose a PIN again.': 'No coinciden. Elige el PIN otra vez.',
    'Who is using this device?': '¿Quién usa este dispositivo?', 'Tap your name.': 'Toca tu nombre.', 'I’m new here': 'Soy nuevo aquí', 'Register in under a minute': 'Regístrate en menos de un minuto',
    'Enter your PIN': 'Escribe tu PIN', 'Wrong PIN. Try again.': 'PIN incorrecto. Intenta otra vez.', 'Too many tries. Wait 30 seconds.': 'Demasiados intentos. Espera 30 segundos.', 'Forgot PIN': 'Olvidé mi PIN',
    'Reset the PIN?': '¿Restablecer el PIN?', 'Only reset your own. The date of the reset is kept on the profile.': 'Restablece solo el tuyo. La fecha queda guardada en el perfil.', 'Reset PIN': 'Restablecer PIN',
    'Location & trainers': 'Ubicación y entrenadores', 'Switch trainer': 'Cambiar de entrenador', 'Edit location': 'Editar ubicación', 'Edit my profile': 'Editar mi perfil', 'Change my PIN': 'Cambiar mi PIN',
    'Save setup file': 'Guardar archivo de configuración', 'Load setup file': 'Cargar archivo de configuración', 'The setup file holds the location and contacts only. No names or PINs.': 'El archivo solo contiene la ubicación y los contactos. Sin nombres ni PIN.',
    'Trainers on this device': 'Entrenadores en este dispositivo', 'Remove': 'Quitar', 'Remove this trainer?': '¿Quitar a este entrenador?', 'Their saved records stay. Only the sign-in is removed.': 'Sus registros se conservan. Solo se quita el acceso.',
    'PIN reset': 'PIN restablecido', 'Signed in': 'Sesión iniciada', 'Edit your profile': 'Edita tu perfil',
    'Pick a region.': 'Elige una región.', 'Enter the location name.': 'Escribe el nombre de la ubicación.', 'Enter your full name.': 'Escribe tu nombre completo.',
    'Initials must be 2–3 letters.': 'Las iniciales deben tener 2–3 letras.', 'That name is already registered. Go back and tap it.': 'Ese nombre ya está registrado. Vuelve y tócalo.',
    'Check the email address.': 'Revisa el correo electrónico.', 'That is not a setup file.': 'Ese no es un archivo de configuración.',
    'This device could not save the setup. Free up storage, or turn off private browsing, and try again.': 'Este dispositivo no pudo guardar la configuración. Libera espacio o desactiva la navegación privada e intenta otra vez.',
    'Watch how to set up': 'Mira cómo configurarlo', 'Watch how to sign in': 'Mira cómo iniciar sesión', 'Hide the video': 'Ocultar el video',
    'The video needs an internet connection. You can finish setup without it.': 'El video necesita conexión a internet. Puedes terminar la configuración sin él.',
    '+ Add another compliance contact': '+ Agregar otro contacto de cumplimiento', 'Remove this contact': 'Quitar este contacto', 'Compliance contacts': 'Contactos de cumplimiento',
    'Demo: the PIN is 1234': 'Demo: el PIN es 1234', 'Delete last number': 'Borrar último número', 'Switch language': 'Cambiar idioma'
  };

  var cfg = {}, data = load(), gate = null, body = null, onKey = null, lastFocus = null;

  function load() {
    try { var d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && Array.isArray(d.trainers)) return d; } catch (e) {}
    return { v: 1, location: null, trainers: [] };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; } }
  function day() { var t = new Date(); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
  function session() { try { return JSON.parse(sessionStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } }
  var memSession = null;                                       // if sessionStorage is blocked
  function setSession(id) { memSession = id ? { id: id, day: day() } : null; try { if (id) sessionStorage.setItem(SKEY, JSON.stringify(memSession)); else sessionStorage.removeItem(SKEY); } catch (e) {} }
  function current() {
    var s = session() || memSession;                           // a new day asks again: shared tablets stay open for days
    if (!s || s.day !== day()) return null;
    return data.trainers.filter(function (t) { return t.id === s.id; })[0] || null;
  }

  /* ---------- PIN ---------- */
  function hex(buf) { return [].map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function hash(salt, pin) {
    var s = salt + ':' + pin;
    if (window.crypto && crypto.subtle) return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(function (b) { return 's' + hex(b); });
    var h = 5381; for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return Promise.resolve('x' + h.toString(16));
  }
  function setPin(t, pin) { t.salt = Math.random().toString(36).slice(2) + Date.now().toString(36); return hash(t.salt, pin).then(function (h) { t.pin = h; }); }
  function checkPin(t, pin) { return t.demoPin ? Promise.resolve(t.demoPin === pin) : hash(t.salt, pin).then(function (h) { return h === t.pin; }); }

  /* ---------- small DOM helpers ---------- */
  function lang() { try { return cfg.lang ? cfg.lang() : 'en'; } catch (e) { return 'en'; } }
  function T(s) { return lang() === 'es' && ES[s] ? ES[s] : s; }
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k === 'on') Object.keys(v).forEach(function (e) { n.addEventListener(e, v[e]); });
      else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function btn(label, cls, fn) { return h('button', { type: 'button', class: 'afs-btn ' + cls, on: { click: fn } }, [T(label)]); }
  function initialsOf(name) { var p = name.trim().split(/\s+/).map(function (w) { return w.replace(/[^A-Za-zÀ-ÿ]/g, '').charAt(0); }).filter(Boolean); return (p.length > 3 ? [p[0], p[p.length - 1]] : p).join('').toUpperCase(); }
  function field(label, id, value, extra) {
    var i = h('input', Object.assign({ id: id, type: 'text', autocomplete: 'off' }, extra || {}));
    i.value = value || '';
    i.addEventListener('input', function () { i.classList.remove('bad'); err(''); });
    return h('label', { class: 'afs-field' }, [h('span', {}, [T(label)]), i]);
  }
  function val(id) { var n = document.getElementById(id); return n ? n.value.trim() : ''; }
  function err(msg, id) {
    var e = document.getElementById('afs-err'); if (e) e.textContent = msg ? T(msg) : '';
    var n = id && document.getElementById(id); if (n) { n.classList.add('bad'); n.focus(); }
    return false;
  }
  function emailOk(v) { return !v || /^[^\s@,;?&<>]+@[^\s@,;?&<>]+\.[^\s@,;?&<>]+$/.test(v); }
  // Several DOT compliance people per location. coName / coEmail stay as comma-joined
  // strings ("A, B" / "a@x.com,b@y.com") so older apps, setup files and the email
  // fallback keep working; the list itself lives in location.compliance.
  function splitList(v) { return String(v || '').split(/\s*[,;]\s*/).filter(Boolean); }
  function coList(L) {
    if (L && Array.isArray(L.compliance)) return L.compliance.filter(function (c) { return c && (c.name || c.email); }).map(function (c) { return { name: String(c.name || ''), email: String(c.email || '') }; });
    var n = splitList(L && L.coName), e = splitList(L && L.coEmail), out = [];
    for (var i = 0; i < Math.max(n.length, e.length); i++) out.push({ name: n[i] || '', email: e[i] || '' });
    return out;
  }
  function withCo(loc, list) {
    loc.compliance = list;
    loc.coName = list.map(function (c) { return c.name; }).filter(Boolean).join(', ');
    loc.coEmail = list.map(function (c) { return c.email; }).filter(Boolean).join(',');
    return loc;
  }

  /* ---------- the full-screen gate ---------- */
  var screen = null;                                           // re-drawn when the language changes
  function show(fn) {
    if (!gate) {
      lastFocus = document.activeElement;
      css();
      body = h('div', { class: 'afs-panel' });
      var logo = cfg.logo ? h('img', { class: 'afs-logo', src: cfg.logo, alt: 'U.S. AutoForce' }) : null;
      gate = h('div', { id: 'afSetup', class: 'afs', translate: 'no', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'afs-title' }, [
        h('div', { class: 'afs-road', 'aria-hidden': 'true' }),
        h('div', { class: 'afs-top' }, [logo, h('div', { class: 'afs-app' }, [cfg.app || '']),
          cfg.setLang ? h('button', { type: 'button', class: 'afs-lang', on: { click: function () { var keep = typed(); cfg.setLang(lang() === 'es' ? 'en' : 'es'); show(screen); retype(keep); } } }, []) : null]),
        body]);
      [].forEach.call(document.body.children, function (c) { if (!/^(SCRIPT|STYLE)$/.test(c.tagName) && !c.inert) { c.inert = true; c.__afs = true; } });
      document.body.appendChild(gate);
      document.documentElement.classList.add('afs-open');
    }
    screen = fn;
    if (onKey) { document.removeEventListener('keydown', onKey); onKey = null; }
    body.innerHTML = '';
    var L = gate.querySelector('.afs-lang'); if (L) { L.textContent = lang() === 'es' ? 'English' : 'Español'; }
    body.classList.remove('in'); void body.offsetWidth; body.classList.add('in');
    fn();
    gate.scrollTop = 0;
    var f = body.querySelector('[data-first]') || body.querySelector('h1'); if (f) f.focus({ preventScroll: true });
  }
  function close() {
    if (!gate) return;
    if (onKey) { document.removeEventListener('keydown', onKey); onKey = null; }
    gate.remove(); gate = body = null;
    document.documentElement.classList.remove('afs-open');
    [].forEach.call(document.body.children, function (c) { if (c.__afs) { c.inert = false; c.__afs = false; } });
    if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }
  function head(title, sub, step) {
    if (step) body.appendChild(h('p', { class: 'afs-step' }, [T(step)]));
    body.appendChild(h('h1', { id: 'afs-title', tabindex: '-1' }, [T(title)]));
    if (sub) body.appendChild(h('p', { class: 'afs-sub' }, [T(sub)]));
  }
  // what was typed so far, so switching language in the middle of a form loses nothing
  function typed() {
    var chip = body.querySelector('.afs-chip[aria-checked=true]');
    return { f: [].map.call(body.querySelectorAll('input[id],select[id]'), function (n) { return [n.id, n.value]; }), r: chip && chip.getAttribute('data-region') };
  }
  function retype(k) {
    k.f.forEach(function (p) { var n = document.getElementById(p[0]); if (n) n.value = p[1]; });
    var c = k.r && body.querySelector('.afs-chip[data-region="' + k.r + '"]'); if (c) c.click();
  }

  // The app's How-To video, right on the setup page, starting at its setup chapter.
  // It opens in place so nothing typed below it is lost, and loads only when tapped.
  function videoHelp(label) {
    if (!cfg.video) return;
    var box = h('div', { class: 'afs-video' }, []), open = null, tag = h('span', {}, [T(label)]);
    var b = h('button', { type: 'button', class: 'afs-watch', 'aria-expanded': 'false', on: { click: function () {
      if (open) { open.pause(); box.innerHTML = ''; open = null; } else {
        var v = cfg.video(), note = h('p', { class: 'afs-err', role: 'alert' }, []);
        var vid = open = h('video', { controls: true, playsinline: true, preload: 'metadata', poster: v.poster }, [h('source', { src: v.src, type: 'video/mp4' }, []), h('track', { kind: 'captions', src: v.captions, srclang: lang(), label: lang() === 'es' ? 'Español' : 'English', default: true }, [])]);
        vid.addEventListener('error', function () { note.textContent = T('The video needs an internet connection. You can finish setup without it.'); }, true);
        box.appendChild(vid); box.appendChild(note);
        var play = function () { var p = vid.play(); if (p && p.catch) p.catch(function () {}); };
        play();   // inside the tap itself, or iPhones refuse to start it
        var go = function (at) { if (open !== vid) return; try { vid.currentTime = at; } catch (e) {} play(); };
        fetch(v.chapters).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; }).then(function (list) {
          var at = list[v.chapter] ? list[v.chapter].start + 0.5 : 0;
          if (vid.readyState >= 1) go(at); else vid.addEventListener('loadedmetadata', function () { go(at); }, { once: true });
        });
      }
      b.setAttribute('aria-expanded', String(!!open)); tag.textContent = T(open ? 'Hide the video' : label);
    } } }, [h('i', { 'aria-hidden': 'true' }, []), tag]);
    body.appendChild(b); body.appendChild(box);
  }
  function errLine() { return h('p', { id: 'afs-err', class: 'afs-err', role: 'alert' }, []); }
  function notSaved() { return err('This device could not save the setup. Free up storage, or turn off private browsing, and try again.'); }

  /* ---------- screens ---------- */
  function locationScreen(editing) {
    var coRows = null;                                         // kept across a language switch
    return function () {
      var L = editing ? location_() || {} : data.location || {}, region = L.region || '';
      if (coRows == null) coRows = Math.max(1, coList(L).length);
      head('Set up this location', editing ? '' : 'One time on this device. It fills in the forms for everyone who uses it.', editing ? '' : 'Step 1 of 2');
      if (!editing) videoHelp('Watch how to set up');
      var chips = h('div', { class: 'afs-chips', role: 'radiogroup', 'aria-label': T('Region') }, REGIONS.map(function (r) {
        return h('button', { type: 'button', class: 'afs-chip', role: 'radio', 'data-region': r, 'aria-checked': String(r === region), on: { click: function () { region = r; err(''); paint(); } } }, [T(r)]);
      }));
      function paint() { [].forEach.call(chips.children, function (c) { c.setAttribute('aria-checked', String(c.getAttribute('data-region') === region)); }); }
      body.appendChild(h('div', { class: 'afs-field' }, [h('span', {}, [T('Region')]), chips]));
      var nameField = field('Location name', 'afs-loc', L.name, { placeholder: T('e.g. West Branch') });
      body.appendChild(nameField);
      body.appendChild(field('Street address', 'afs-addr', L.address, { placeholder: T('Optional') }));
      body.appendChild(h('p', { class: 'afs-group' }, [T('Who gets the paperwork (optional, you can add it later)')]));
      body.appendChild(h('div', { class: 'afs-two' }, [field('HR contact', 'afs-hr', L.hrName), field('HR email', 'afs-hre', L.hrEmail, { type: 'email', inputmode: 'email' })]));
      var coBox = h('div', { class: 'afs-co-list' }, []);
      function coRow(i, c) {
        var r = h('div', { class: 'afs-two afs-co-row' }, [field('Compliance contact', 'afs-co' + i, c && c.name), field('Compliance email', 'afs-coe' + i, c && c.email, { type: 'email', inputmode: 'email' })]);
        if (i > 0) r.appendChild(h('button', { type: 'button', class: 'afs-co-x', title: T('Remove this contact'), 'aria-label': T('Remove this contact'), on: { click: function () {
          var keep = readCo(); keep.splice(i, 1); coRows--; drawCo(keep);
        } } }, ['×']));
        return r;
      }
      function readCo() { var out = []; for (var i = 0; i < coRows; i++) out.push({ name: val('afs-co' + i), email: val('afs-coe' + i) }); return out; }
      function drawCo(list) { coBox.innerHTML = ''; for (var i = 0; i < coRows; i++) coBox.appendChild(coRow(i, list[i])); }
      drawCo(coList(L));
      body.appendChild(coBox);
      body.appendChild(h('div', { class: 'afs-row' }, [btn('+ Add another compliance contact', 'link', function () {
        var keep = readCo(); coRows++; drawCo(keep); var n = document.getElementById('afs-co' + (coRows - 1)); if (n) n.focus();
      })]));
      // a location this app already knows fills in its own blanks
      nameField.querySelector('input').addEventListener('change', function () {
        var k = known(val('afs-loc')); if (!k) return;
        [['afs-addr', 'address'], ['afs-hr', 'hrName'], ['afs-hre', 'hrEmail']].forEach(function (p) { var n = document.getElementById(p[0]); if (!n.value && k[p[1]]) n.value = k[p[1]]; });
        var kc = coList(k); if (kc.length && !readCo().some(function (c) { return c.name || c.email; })) { coRows = kc.length; drawCo(kc); }
        if (!region && k.region) { region = k.region; paint(); }
      });
      body.appendChild(errLine());
      body.appendChild(h('div', { class: 'afs-row' }, [editing ? btn('Cancel', 'ghost', function () { show(settingsScreen); }) : null, btn(editing ? 'Save' : 'Continue', 'main', function () {
        if (!region) return err('Pick a region.');
        if (!val('afs-loc')) return err('Enter the location name.', 'afs-loc');
        if (!emailOk(val('afs-hre'))) return err('Check the email address.', 'afs-hre');
        var co = readCo();
        for (var ci = 0; ci < co.length; ci++) if (!emailOk(co[ci].email)) return err('Check the email address.', 'afs-coe' + ci);
        co = co.filter(function (c) { return c.name || c.email; });
        var before = data.location;
        data.location = withCo({ region: region, name: val('afs-loc'), address: val('afs-addr'), hrName: val('afs-hr'), hrEmail: val('afs-hre') }, co);
        if (!save()) { data.location = before; return notSaved(); }
        changed();
        show(editing ? settingsScreen : data.trainers.length ? whoScreen : profileScreen(null));
      })]));
      if (!editing) body.appendChild(h('p', { class: 'afs-foot' }, [T('Another device at this location already set up?') + ' ', btn('Load its setup file', 'link', loadFile)]));
    };
  }

  function profileScreen(t) {                                  // t = editing that trainer, null = registering
    return function () {
      var first = !data.trainers.length;
      head(t ? 'Edit your profile' : 'Create your profile', 'Your name and initials fill in on every form you start.', first ? 'Step 2 of 2' : '');
      if (!t) videoHelp('Watch how to set up');
      var nm = field('Full name', 'afs-name', t && t.name, { autocapitalize: 'words' }), ini = field('Initials (2–3 letters)', 'afs-ini', t && t.initials, { maxlength: '3', autocapitalize: 'characters', class: 'afs-ini' });
      var typed = !!t;
      ini.querySelector('input').addEventListener('input', function (e) { typed = !!e.target.value; e.target.value = e.target.value.toUpperCase(); });
      nm.querySelector('input').addEventListener('input', function (e) { if (!typed) document.getElementById('afs-ini').value = initialsOf(e.target.value); });
      body.appendChild(nm); body.appendChild(ini);
      var roles = cfg.roles || ROLES, role = h('select', { id: 'afs-role' }, roles.map(function (r) { return h('option', { value: r }, [T(r)]); }));
      role.value = t && roles.indexOf(t.role) >= 0 ? t.role : cfg.defaultRole || roles[0];
      body.appendChild(h('label', { class: 'afs-field' }, [h('span', {}, [T('Your role')]), role]));
      body.appendChild(errLine());
      body.appendChild(h('div', { class: 'afs-row' }, [t || !first ? btn(t ? 'Cancel' : 'Back', 'ghost', function () { show(t ? settingsScreen : whoScreen); }) : btn('Back', 'ghost', function () { show(locationScreen(false)); }), btn(t ? 'Save' : 'Continue', 'main', function () {
        var name = val('afs-name').replace(/\s+/g, ' '), i = val('afs-ini').toUpperCase();
        if (name.length < 2) return err('Enter your full name.', 'afs-name');
        if (!/^[A-Z]{2,3}$/.test(i)) return err('Initials must be 2–3 letters.', 'afs-ini');
        if (data.trainers.some(function (x) { return x !== t && x.name.toLowerCase() === name.toLowerCase(); })) return err('That name is already registered. Go back and tap it.', 'afs-name');
        if (t) { var old = [t.name, t.initials, t.role]; t.name = name; t.initials = i; t.role = role.value; if (!save()) { t.name = old[0]; t.initials = old[1]; t.role = old[2]; return notSaved(); } changed(); show(settingsScreen); return; }
        var nt = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), name: name, initials: i, role: role.value, createdAt: new Date().toISOString() };
        show(newPinScreen(nt, function () { data.trainers.push(nt); if (!save()) { data.trainers.pop(); return false; } enter(nt); return true; }, function () { show(profileScreen(null)); }));
      })]));
    };
  }

  function keypad(onFull) {
    var pin = '', busy = false, dots = h('div', { class: 'afs-dots', role: 'status', 'aria-label': '0/4' }, [0, 1, 2, 3].map(function () { return h('i', {}, []); }));
    function paint() { [].forEach.call(dots.children, function (d, i) { d.className = i < pin.length ? 'on' : ''; }); dots.setAttribute('aria-label', pin.length + '/4'); }
    function add(d) {
      if (busy || pin.length >= 4) return; err(''); pin += d; paint();
      if (pin.length === 4) { busy = true; var p = pin; setTimeout(function () { Promise.resolve(onFull(p, reset)); }, 140); }
    }
    function reset(shake) { pin = ''; busy = false; paint(); if (shake) { dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); } }
    function del() { if (!busy) { pin = pin.slice(0, -1); paint(); } }
    onKey = function (e) { if (/^[0-9]$/.test(e.key)) { add(e.key); e.preventDefault(); } else if (e.key === 'Backspace') { del(); e.preventDefault(); } };
    document.addEventListener('keydown', onKey);
    var keys = h('div', { class: 'afs-keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '<'].map(function (k) {
      if (!k) return h('span', {}, []);
      return h('button', { type: 'button', class: 'afs-key' + (k === '<' ? ' del' : ''), 'aria-label': k === '<' ? T('Delete last number') : k, on: { click: function () { if (k === '<') del(); else add(k); } } }, [k === '<' ? '⌫' : k]);
    }));
    body.appendChild(dots); body.appendChild(errLine()); body.appendChild(keys);
  }

  function newPinScreen(t, done, back) {
    var firstPin = null, problem = '';
    function draw() {
      head(firstPin ? 'Enter it again' : 'Choose a 4-digit PIN');
      body.appendChild(h('p', { class: 'afs-who' }, [h('b', {}, [t.initials]), t.name]));
      keypad(function (p, reset) {
        if (!firstPin) { firstPin = p; show(draw); return; }
        if (p !== firstPin) { firstPin = null; problem = 'Those did not match. Choose a PIN again.'; show(draw); return; }
        return setPin(t, p).then(function () { delete t.demoPin; if (done() === false) { reset(); notSaved(); } });
      });
      if (problem) { err(problem); problem = ''; }
      body.appendChild(h('div', { class: 'afs-row center' }, [btn('Back', 'link', function () { if (firstPin) { firstPin = null; show(draw); } else back(); })]));
    }
    return draw;
  }

  function whoScreen() {
    var L = data.location || {};
    head('Who is using this device?', 'Tap your name.');
    body.insertBefore(h('p', { class: 'afs-step' }, [(L.name || '') + (L.region ? ' · ' + T(L.region) : '')]), body.firstChild);
    videoHelp('Watch how to sign in');
    var last = data.lastId;
    var list = data.trainers.slice().sort(function (a, b) { return (b.id === last) - (a.id === last) || a.name.localeCompare(b.name); });
    body.appendChild(h('div', { class: 'afs-people' }, list.map(function (t) {
      return h('button', { type: 'button', class: 'afs-person', on: { click: function () { show(pinScreen(t)); } } }, [h('b', {}, [t.initials]), h('span', {}, [h('strong', {}, [t.name]), h('small', {}, [T(t.role)])])]);
    }).concat([h('button', { type: 'button', class: 'afs-person new', on: { click: function () { show(profileScreen(null)); } } }, [h('b', {}, ['+']), h('span', {}, [h('strong', {}, [T('I’m new here')]), h('small', {}, [T('Register in under a minute')])])])])));
    if (current()) body.appendChild(h('div', { class: 'afs-row center' }, [btn('Cancel', 'link', close)]));
  }

  function pinScreen(t) {
    return function () {
      head('Enter your PIN');
      body.appendChild(h('p', { class: 'afs-who' }, [h('b', {}, [t.initials]), t.name]));
      keypad(function (p, reset) {
        if ((data.waitUntil || 0) > Date.now() && data.waitUntil - Date.now() <= WAIT_MS) { reset(true); return err('Too many tries. Wait 30 seconds.'); }
        return checkPin(t, p).then(function (ok) {
          if (ok) { data.misses = 0; data.waitUntil = 0; enter(t); return; }
          data.misses = (data.misses || 0) + 1;
          if (data.misses >= MISS_MAX) { data.misses = 0; data.waitUntil = Date.now() + WAIT_MS; }
          save(); reset(true); err(data.waitUntil > Date.now() ? 'Too many tries. Wait 30 seconds.' : 'Wrong PIN. Try again.');
        });
      });
      if (t.demoPin) body.appendChild(h('p', { class: 'afs-foot' }, [T('Demo: the PIN is 1234')]));
      body.appendChild(h('div', { class: 'afs-row center' }, [btn('Back', 'link', function () { show(whoScreen); }), btn('Forgot PIN', 'link', function () {
        show(confirmScreen('Reset the PIN?', 'Only reset your own. The date of the reset is kept on the profile.', 'Reset PIN', t, function () {
          show(newPinScreen(t, function () { t.pinReset = new Date().toISOString(); data.misses = 0; data.waitUntil = 0; if (!save()) return false; enter(t); return true; }, function () { show(pinScreen(t)); }));
        }, function () { show(pinScreen(t)); }));
      })]));
    };
  }

  function confirmScreen(title, text, yes, t, go, back) {
    return function () {
      head(title, text);
      body.appendChild(h('p', { class: 'afs-who' }, [h('b', {}, [t.initials]), t.name]));
      body.appendChild(h('div', { class: 'afs-row' }, [btn('Cancel', 'ghost', back), btn(yes, 'main', go)]));
    };
  }

  function settingsScreen() {
    var me = current(), L = location_() || {};
    if (!me) { show(data.trainers.length ? whoScreen : start); return; }
    head('Location & trainers');
    body.appendChild(h('div', { class: 'afs-sum' }, [h('div', {}, [h('strong', {}, [L.name || '']), h('small', {}, [[T(L.region || ''), L.address].filter(Boolean).join(' · ')]),
      L.hrName || L.hrEmail ? h('small', {}, [T('HR contact') + ': ' + [L.hrName, L.hrEmail].filter(Boolean).join(', ')]) : null,
      coList(L).length ? h('small', {}, [T(coList(L).length > 1 ? 'Compliance contacts' : 'Compliance contact') + ': ' + coList(L).map(function (c) { return [c.name, c.email].filter(Boolean).join(' '); }).join('; ')]) : null]), btn('Edit location', 'ghost', function () { show(locationScreen(true)); })]));
    body.appendChild(h('p', { class: 'afs-group' }, [T('Trainers on this device')]));
    body.appendChild(h('div', { class: 'afs-people flat' }, data.trainers.map(function (t) {
      return h('div', { class: 'afs-person' + (t === me ? ' me' : '') }, [h('b', {}, [t.initials]), h('span', {}, [h('strong', {}, [t.name]),
        h('small', {}, [T(t.role) + (t === me ? ' · ' + T('Signed in') : '') + (t.pinReset ? ' · ' + T('PIN reset') + ' ' + new Date(t.pinReset).toLocaleDateString() : '')])]),
        data.trainers.length > 1 && t !== me ? btn('Remove', 'link', function () {
          show(confirmScreen('Remove this trainer?', 'Their saved records stay. Only the sign-in is removed.', 'Remove', t, function () { data.trainers = data.trainers.filter(function (x) { return x !== t; }); save(); show(settingsScreen); }, function () { show(settingsScreen); }));
        }) : null]);
    })));
    body.appendChild(h('div', { class: 'afs-grid' }, [btn('Switch trainer', 'ghost', function () { show(whoScreen); }), btn('Edit my profile', 'ghost', function () { show(profileScreen(me)); }),
      btn('Change my PIN', 'ghost', function () { show(newPinScreen(me, function () { if (!save()) return false; show(settingsScreen); return true; }, function () { show(settingsScreen); })); }),
      btn('Save setup file', 'ghost', saveFile), btn('Load setup file', 'ghost', loadFile)]));
    body.appendChild(h('p', { class: 'afs-foot' }, [T('The setup file holds the location and contacts only. No names or PINs.')]));
    body.appendChild(errLine());
    body.appendChild(h('div', { class: 'afs-row' }, [btn('Done', 'main', function () { close(); changed(); })]));
  }

  /* ---------- setup file: same location on another device ---------- */
  function saveFile() {
    var blob = new Blob([JSON.stringify({ type: 'autoforce-setup', v: 1, location: location_() }, null, 2)], { type: 'application/json' });
    var a = h('a', { href: URL.createObjectURL(blob), download: 'AutoForce-Setup-' + (data.location.name || 'location').replace(/[^A-Za-z0-9]+/g, '-') + '.json' }, []);
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function readFile(text) {
    var d = null; try { d = JSON.parse(text); } catch (e) {}
    var L = d && d.type === 'autoforce-setup' && d.location;
    if (!L || typeof L.name !== 'string' || !L.name.trim() || REGIONS.indexOf(L.region) < 0) return null;
    var out = { region: L.region };
    ['name', 'address', 'hrName', 'hrEmail'].forEach(function (k) { out[k] = typeof L[k] === 'string' ? L[k].trim().slice(0, 160) : ''; });
    var co = coList(L).slice(0, 20).map(function (c) { return { name: c.name.trim().slice(0, 160), email: c.email.trim().slice(0, 160) }; });
    if (!emailOk(out.hrEmail) || !co.every(function (c) { return emailOk(c.email); })) return null;
    return withCo(out, co);
  }
  function loadFile() {
    var inp = h('input', { type: 'file', accept: '.json,application/json' }, []), back = screen;
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; if (!f) return;
      f.text().then(function (t) {
        var L = readFile(t); if (!L) return err('That is not a setup file.');
        var before = data.location; data.location = L;
        if (!save()) { data.location = before; return notSaved(); }
        changed(); show(back === settingsScreen ? settingsScreen : data.trainers.length ? whoScreen : profileScreen(null));
      });
    });
    inp.click();
  }

  /* ---------- what the apps use ---------- */
  function known(name) { var k = cfg.known || {}; return k[String(name || '').trim().toLowerCase().replace(/^autoforce\s+/, '')] || null; }
  function location_() {
    var L = data.location; if (!L) return null;
    var k = known(L.name), out = Object.assign({}, L);
    if (k) Object.keys(k).forEach(function (f) { if (!out[f]) out[f] = k[f]; });
    if (Array.isArray(out.compliance) && !out.compliance.length) delete out.compliance;   // let a known location's contacts show
    out.known = !!k;
    return out;
  }
  function changed() { if (cfg.onChange) try { cfg.onChange(); } catch (e) { if (window.console) console.error(e); } }
  function enter(t) { data.lastId = t.id; save(); setSession(t.id); close(); changed(); }
  function start() {
    if (!data.location) show(locationScreen(false));
    else if (!data.trainers.length) show(profileScreen(null));
    else if (!current()) show(whoScreen);
  }

  // afreport.js (loaded next) pre-addresses the email fallback with this
  if (data.location && data.location.coEmail) window.AF_COMPLIANCE_EMAIL = data.location.coEmail;

  window.AFSetup = {
    start: function (c) {
      cfg = c || {};
      start();
      document.addEventListener('visibilitychange', function () { if (!document.hidden && !gate) { data = load(); start(); } });
    },
    configure: function (c) { cfg = Object.assign(cfg, c); },     // before start(): known locations
    current: current, location: location_,
    settings: function () { show(settingsScreen); }, switchTrainer: function () { show(whoScreen); },
    readFile: readFile, initialsOf: initialsOf, isDemo: DEMO, KEY: KEY, SKEY: SKEY
  };

  function css() {
    if (document.getElementById('afs-css')) return;
    var s = h('style', { id: 'afs-css' }, []);
    s.textContent = '.afs-open{overflow:hidden}' +
      '.afs{--n:#11164a;--r:#d01f2f;--p:#fff;--i:#10142f;--m:#555d78;--l:#cfd5e4;--f:#f4f6fb;position:fixed;inset:0;z-index:9999;overflow-y:auto;background:linear-gradient(168deg,#0a0d2e 0%,#171e63 46%,#0c1036 100%);color:var(--i);font-family:inherit;font-size:16px;line-height:1.4;padding:max(18px,env(safe-area-inset-top)) 16px max(28px,env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;box-sizing:border-box}' +
      '.afs *{box-sizing:border-box}' +
      '.afs-road{position:fixed;inset:0;pointer-events:none;overflow:hidden}' +
      '.afs-road:before{content:"";position:absolute;left:-20%;right:-20%;top:150px;height:150px;background:var(--r);transform:rotate(-7deg)}' +
      '.afs-road:after{content:"";position:absolute;left:-20%;right:-20%;top:222px;height:7px;transform:rotate(-7deg);background:repeating-linear-gradient(90deg,#fff 0 54px,transparent 54px 96px)}' +
      '.afs-top{position:relative;width:100%;max-width:520px;display:flex;align-items:center;gap:14px;margin-bottom:18px}' +
      '.afs-logo{height:54px;width:auto;border-radius:8px;background:#fff;padding:4px}' +
      '.afs-app{flex:1;color:#fff;font-weight:800;font-size:20px;letter-spacing:-.01em;line-height:1.15}' +
      '.afs-lang{min-height:44px;padding:0 14px;border-radius:8px;border:1px solid rgba(255,255,255,.5);background:rgba(10,13,46,.5);color:#fff;font:inherit;font-weight:700;font-size:14px;cursor:pointer}' +
      '.afs-panel{position:relative;width:100%;max-width:520px;background:var(--p);border-radius:14px;padding:24px 22px;box-shadow:0 24px 60px rgba(4,6,28,.5)}' +
      '.afs-panel.in{animation:afsin .28s cubic-bezier(.2,.8,.3,1)}@keyframes afsin{from{opacity:.2;transform:translateY(14px)}}' +
      '.afs h1{margin:0 0 6px;font-size:30px;line-height:1.08;font-weight:800;letter-spacing:-.025em;color:var(--i);outline:none;text-wrap:balance}' +
      '.afs-step{margin:0 0 6px;color:var(--r);font-weight:800;font-size:14px}.afs-sub{margin:0 0 18px;color:var(--m)}' +
      '.afs-field{display:block;margin:0 0 14px}.afs-field>span{display:block;font-weight:700;font-size:14px;margin-bottom:5px;color:var(--i)}' +
      '.afs input,.afs select{width:100%;min-height:48px;padding:10px 12px;border:1.5px solid var(--l);border-radius:8px;background:var(--p);color:var(--i);font:inherit;font-size:16px}' +
      '.afs input:focus,.afs select:focus{outline:3px solid rgba(58,78,214,.35);border-color:#3a4ed6}.afs input.bad{border-color:var(--r);background:rgba(208,31,47,.07)}.afs input.afs-ini{max-width:130px;font-weight:800;letter-spacing:.08em}' +
      '.afs button:focus-visible{outline:3px solid #3a4ed6;outline-offset:2px}' +
      '.afs-chips{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.afs-chip{min-height:52px;border:1.5px solid var(--l);border-radius:8px;background:var(--p);color:var(--i);font:inherit;font-weight:700;cursor:pointer}' +
      '.afs-chip[aria-checked=true]{background:var(--n);border-color:var(--n);color:#fff;box-shadow:inset 0 -5px 0 var(--r)}' +
      '.afs-watch{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;margin:0 0 16px;padding:6px 12px 6px 8px;border:0;border-radius:8px;background:var(--f);color:var(--i);font:inherit;font-weight:700;text-align:left;cursor:pointer}.afs-watch i{flex:none;width:38px;height:38px;border-radius:50%;background:var(--r);position:relative}.afs-watch i:before{content:"";position:absolute;left:15px;top:11px;border-left:13px solid #fff;border-top:8px solid transparent;border-bottom:8px solid transparent}.afs-watch[aria-expanded=true]{margin-bottom:8px}.afs-watch[aria-expanded=true] i:before{left:12px;top:12px;width:14px;height:14px;border:0;background:#fff;border-radius:2px}.afs-video video{display:block;width:100%;max-height:66vh;aspect-ratio:9/16;object-fit:contain;background:#000;border-radius:8px;margin-bottom:14px}.afs-video .afs-err:empty{display:none}' +
      '.afs-group{margin:20px 0 10px;padding-top:16px;border-top:1px solid var(--l);color:var(--m);font-size:14px;font-weight:600}' +
      '.afs-two{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}.afs-co-row{position:relative}.afs-co-row+.afs-co-row{border-top:1px dashed var(--l);padding-top:12px}.afs-co-x{position:absolute;top:4px;right:0;width:28px;height:28px;border-radius:50%;border:0;background:var(--m);color:#fff;font-size:18px;line-height:1;cursor:pointer}@media(max-width:420px){.afs-two{grid-template-columns:1fr}}' +
      '.afs-err{min-height:22px;margin:4px 0 8px;color:var(--r);font-weight:700;font-size:15px}' +
      '.afs-row{display:flex;gap:10px;margin-top:4px}.afs-row.center{justify-content:center;flex-wrap:wrap}.afs-row .main{flex:2}.afs-row .ghost{flex:1}' +
      '.afs-btn{min-height:50px;border-radius:8px;padding:8px 16px;font:inherit;font-weight:700;cursor:pointer;border:1.5px solid transparent}.afs-btn.main{background:var(--r);color:#fff;font-size:17px}.afs-btn.main:active{background:#a51523}' +
      '.afs-btn.ghost{background:var(--p);border-color:var(--l);color:var(--i)}.afs-btn.link{min-height:44px;background:none;color:#2b3fc4;text-decoration:underline;text-underline-offset:3px;padding:6px 8px}' +
      '.afs-foot{margin:16px 0 0;color:var(--m);font-size:14px}.afs-foot .link{display:inline;padding:0 2px;min-height:44px}' +
      '.afs-people{display:grid;gap:8px;margin-top:4px}.afs-person{display:flex;align-items:center;gap:14px;width:100%;min-height:68px;padding:8px 12px;border:1.5px solid var(--l);border-radius:8px;background:var(--p);color:var(--i);font:inherit;text-align:left}button.afs-person{cursor:pointer}button.afs-person:hover{border-color:var(--n);background:var(--f)}' +
      '.afs-person b,.afs-who b{flex:none;display:grid;place-items:center;min-width:50px;height:50px;padding:0 8px;border-radius:8px;background:var(--n);color:#fff;font-weight:800;font-size:17px;box-shadow:inset 0 -5px 0 var(--r)}.afs-person.new b{background:var(--f);color:var(--n);box-shadow:none;font-size:26px}' +
      '.afs-person span{flex:1;min-width:0}.afs-person strong,.afs-sum strong{display:block;font-size:17px;overflow-wrap:anywhere}.afs-person small,.afs-sum small{display:block;color:var(--m);font-size:14px;overflow-wrap:anywhere}.afs-person.me{background:var(--f);border-color:var(--n)}' +
      '.afs-who{display:flex;align-items:center;gap:12px;margin:10px 0 4px;font-weight:700;font-size:18px}' +
      '.afs-dots{display:flex;justify-content:center;gap:20px;margin:18px 0 8px}.afs-dots i{width:20px;height:20px;border-radius:50%;border:2.5px solid var(--m);transition:background .1s}.afs-dots i.on{background:var(--r);border-color:var(--r)}.afs-dots.shake{animation:afsno .34s}@keyframes afsno{20%,60%{transform:translateX(-9px)}40%,80%{transform:translateX(9px)}}.afs-dots+.afs-err{text-align:center}' +
      '.afs-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:330px;margin:0 auto 10px}.afs-key{height:62px;border:0;border-radius:8px;background:var(--f);color:var(--i);font:inherit;font-size:27px;font-weight:700;cursor:pointer;touch-action:manipulation}.afs-key:active{background:var(--n);color:#fff}.afs-key.del{font-size:22px}' +
      '.afs-sum{display:flex;gap:12px;align-items:center;justify-content:space-between;margin-top:12px}.afs-sum>div{min-width:0}.afs-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:16px}' +
      ':root[data-theme=dark] .afs{--p:#151a38;--i:#f1f3fb;--m:#aab2cf;--l:#3a4370;--f:#222950;--n:#2d3a9e}:root[data-theme=dark] .afs-step,:root[data-theme=dark] .afs-err{color:#ff8a94}:root[data-theme=dark] .afs-btn.link{color:#a9b5ff}:root[data-theme=dark] .afs-person.new b{color:#fff}' +
      '@media(prefers-reduced-motion:reduce){.afs *{animation:none!important;transition:none!important}}@media print{.afs{display:none!important}}';
    document.head.appendChild(s);
  }
})();

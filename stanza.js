'use strict';
/*
 * Camera Perfetta - pagina «Stanza»: la camera vista dall'alto, i mobili come rettangoli,
 * e per ogni mobile cosa c'e' dentro (cassetti, ante, ripiani) con Tieni / Sposta / Butta.
 *
 * Usa le funzioni di app.js (el, $, messaggio, ricarica...) e la logica di mobili.js.
 * Misure ed esempi vengono dal file stanza-esempio.json, non dal codice.
 * LINEA ROSSA: "Butta" si segna solo dopo il si' di Otto e non cancella niente; tutto si aggiunge, niente si riscrive.
 */
const Stanza = (function () {
  const NS = 'http://www.w3.org/2000/svg';
  let seme = null;
  let selezionato = '';
  let occupato = false;
  const aperti = new Set();      // parti con il riquadro «Aggiungi» aperto
  const esiti = new Map();       // messaggio da mostrare sotto una parte dopo un salvataggio
  let focusParte = null;
  let spostaApertoPer = '';       // oggetto con il pannello «Sposta» aperto

  const svgEl = (tag, attr) => { const e = document.createElementNS(NS, tag); for (const k in (attr || {})) e.setAttribute(k, attr[k]); return e; };
  const num = v => Math.round(v * 10) / 10;
  const mobileSel = () => stanzaSt.mobili.find(m => m.id === selezionato) || null;
  const passo = () => (seme && seme.passoSpostamento) || 10;
  const griglia = () => (seme && seme.passoGriglia) || 5;

  async function carica() {
    try {
      await ricarica();
      if (!seme) { try { const r = await fetch('stanza-esempio.json'); seme = await r.json(); } catch (e) { seme = null; } }
      if (selezionato && !mobileSel()) selezionato = '';
      disegna();
    } catch (e) { messaggio($('pianta'), e.message); }
  }

  // Un solo salvataggio alla volta: un doppio tocco non scrive due volte.
  async function lavora(fn, testo, annulla) {
    if (occupato) return;
    occupato = true;
    try { await fn(); await ricarica(); }
    catch (e) { Misura.errore('stanza'); messaggio($('schedaMobile'), (e && e.message) || 'Qualcosa è andato storto.'); occupato = false; return; }
    occupato = false;
    disegna();
    if (testo) Avviso.mostra(testo, annulla ? async () => { await annulla(); await ricarica(); disegna(); } : null);
  }

  // Annulla = rimettere com'era con righe IN PIU' (lo storico non si cancella mai). Senza una riga di partenza non si puo': niente tasto.
  function inversoPianta(lista) {
    const out = [];
    for (const e of lista) {
      const d = e.dati || {};
      if (e.tipo === 'mobile-nuovo') out.push(Mobili.eventoLayout('mobile-tolto', e.mobile, {}));
      else if (e.tipo === 'mobile-tolto') out.push(Mobili.eventoLayout('mobile-rimesso', e.mobile, {}));
      else if (e.tipo === 'mobile-rimesso') out.push(Mobili.eventoLayout('mobile-tolto', e.mobile, {}));
      else if (e.tipo === 'mobile-modifica') {
        const m = stanzaSt.tutti.find(x => x.id === e.mobile); if (!m) return null;
        const v = {}; for (const k of Object.keys(d)) v[k] = m[k];
        out.push(Mobili.eventoLayout('mobile-modifica', e.mobile, v));
      } else if (e.tipo === 'stanza') {
        const st = stanzaSt.stanza; if (!st) return null;
        const v = {}; for (const k of Object.keys(d)) v[k] = st[k];
        out.push(Mobili.eventiStanza(v, 'a mano'));
      } else return null;
    }
    return out.reverse();
  }
  async function annullaOggetti(prima, lista) {
    const ids = Array.from(new Set(lista.filter(e => e.tipo !== 'stato').map(e => e.oggetto)));
    if (ids.length) await rimettiOggetti(prima, ids);
    await ricarica();
    const out = [];
    for (const id of new Set(lista.filter(e => e.tipo === 'stato').map(e => e.oggetto))) {
      const p = prima.find(x => x.id === id), ora = memoria.find(x => x.id === id);
      if (!p || !ora) continue;
      const extra = { stato: p.stato || '' };
      if (p.stato === 'sposta' && p.dest) extra.dest = p.dest;
      if (p.stato === 'butta') extra.confermato = p.confermatoButta; // torna com'era: la conferma di Otto era gia' sua
      out.push(CP.nuovoEvento('stato', id, ora.nome, ora.zona, 'a mano', 'annullato', undefined, extra));
    }
    if (out.length) await Dati.aggiungiEventi(out);
  }
  const scriviPianta = (lista, testo) => {
    const inv = inversoPianta(lista);
    return lavora(() => Dati.aggiungiLayout(lista), testo || 'Salvato', inv ? () => Dati.aggiungiLayout(inv) : null);
  };
  const scriviOggetti = lista => {
    const prima = fotoMemoria();
    return lavora(() => Dati.aggiungiEventi(lista), 'Salvato', () => annullaOggetti(prima, lista));
  };

  // ---------- disegno della pagina
  function disegna() {
    const st = stanzaSt;
    disegnaTesta();
    if (!st.stanza) { $('pianta').innerHTML = ''; $('schedaMobile').innerHTML = ''; $('altroStanza').innerHTML = ''; disegnaVuoto(); return; }
    disegnaPianta();
    disegnaScheda();
    disegnaAltro();
    if (focusParte) {
      const i = document.querySelector('[data-aggiungi="' + focusParte + '"]');
      if (i) i.focus({ preventScroll: true });
      focusParte = null;
    }
  }

  function disegnaTesta() {
    const box = $('testaStanza'); box.innerHTML = '';
    const st = stanzaSt;
    if (!st.stanza) return;
    const t = el('div', 'testa-stanza');
    t.appendChild(el('span', 'pill', st.stanza.nome + ' · ' + st.stanza.larghezza + ' × ' + st.stanza.lunghezza + ' cm'));
    if (st.stanza.inventato || st.mobili.some(m => m.inventato)) t.appendChild(el('span', 'pill', 'misure da controllare'));
    const piu = el('button', 'pri', 'Aggiungi un mobile'); piu.id = 'aggiungiMobile';
    piu.onclick = () => { const s = $('sceltaModello'); s.hidden = !s.hidden; };
    t.appendChild(piu);
    box.appendChild(t);
    const modelli = el('div', 'modelli'); modelli.id = 'sceltaModello'; modelli.hidden = true;
    for (const mo of (seme && seme.modelli) || []) {
      const b = el('button', '', mo.nome); b.dataset.modello = mo.id;
      b.onclick = () => aggiungiMobile(mo);
      modelli.appendChild(b);
    }
    if (!seme) modelli.appendChild(el('div', 'banner', 'Non riesco a leggere i modelli di mobile. Riapri l\'app con internet acceso.'));
    box.appendChild(modelli);
  }

  function disegnaVuoto() {
    const box = $('pianta'); box.innerHTML = '';
    const c = el('div', 'card vuota-stanza scheda-vuota');
    c.appendChild(el('h2', '', 'La stanza è ancora vuota'));
    c.appendChild(el('p', '', 'Parti da una stanza di esempio con 4 mobili. Le misure sono inventate: le correggi dopo.'));
    const a = el('button', 'pri grande', 'Metti la stanza di esempio'); a.id = 'stanzaEsempio';
    const b = el('button', '', 'Parto da una stanza vuota'); b.id = 'stanzaVuota';
    const az = el('div', 'azioni-pagina'); az.append(a, b);
    c.appendChild(az);
    c.appendChild(el('p', 'nota', 'Hai una copia di sicurezza? Rimettila da Altro › Storico e copia.'));
    if (!seme) c.appendChild(el('div', 'banner', 'Non riesco a leggere i dati di esempio. Riapri l\'app con internet acceso.'));
    a.onclick = () => { if (seme) scriviPianta(Mobili.eventiDaSeme(seme)); };
    b.onclick = () => { if (seme) scriviPianta([Mobili.eventiStanza(Object.assign({}, seme.stanza, { inventato: true }), 'a mano')]); };
    box.appendChild(c);
  }

  function disegnaPianta() {
    const box = $('pianta'); box.innerHTML = '';
    const s = stanzaSt.stanza, W = s.larghezza, L = s.lunghezza, M = 12;
    const svg = svgEl('svg', { viewBox: (-M) + ' ' + (-M) + ' ' + (W + 2 * M) + ' ' + (L + 2 * M), class: 'pianta', role: 'img',
      'aria-label': 'Pianta della stanza vista dall\'alto' });
    const px = Math.max(1, (box.clientWidth || 360) / (W + 2 * M)); // pixel per centimetro: serve a tenere leggibili le scritte
    for (let x = 100; x < W; x += 100) svg.appendChild(svgEl('line', { x1: x, y1: 0, x2: x, y2: L, class: 'griglia' }));
    for (let y = 100; y < L; y += 100) svg.appendChild(svgEl('line', { x1: 0, y1: y, x2: W, y2: y, class: 'griglia' }));
    svg.appendChild(svgEl('rect', { x: 0, y: 0, width: W, height: L, class: 'muro' }));
    for (const m of stanzaSt.mobili) svg.appendChild(disegnaMobile(m, svg, px));
    box.appendChild(svg);
    // il mobile scelto sta sopra gli altri
    const sel = svg.querySelector('.mob.sel'); if (sel) svg.appendChild(sel);
  }

  function disegnaMobile(m, svg, px) {
    const dentro = Mobili.oggettiIn(memoria, m.id).length;
    const g = svgEl('g', { class: 'mob' + (m.id === selezionato ? ' sel' : '') + (m.inventato ? ' esempio' : ''), 'data-id': m.id,
      transform: 'translate(' + m.x + ' ' + m.y + ')', tabindex: '0', role: 'button',
      'aria-label': m.nome + (dentro ? ', ' + dentro + ' oggetti' : '') });
    const r = svgEl('g', { transform: 'rotate(' + m.rot + ')' });
    r.appendChild(svgEl('rect', { x: -m.larghezza / 2, y: -m.profondita / 2, width: m.larghezza, height: m.profondita, rx: 3 }));
    g.appendChild(r);
    const fs = 12 / px;
    const t = svgEl('text', { x: 0, y: 0, 'font-size': fs });
    t.textContent = m.nome + (dentro ? ' · ' + dentro : '');
    g.appendChild(t);

    // trascina = sposta; tocco = scegli
    let giu = null;
    g.addEventListener('pointerdown', ev => {
      if (ev.button !== undefined && ev.button > 0) return;
      const p = puntoSvg(svg, ev);
      giu = { dx: m.x - p.x, dy: m.y - p.y, x0: ev.clientX, y0: ev.clientY, mosso: false, x: m.x, y: m.y };
      try { g.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    g.addEventListener('pointermove', ev => {
      if (!giu) return;
      if (!giu.mosso && Math.hypot(ev.clientX - giu.x0, ev.clientY - giu.y0) < 6) return;
      giu.mosso = true;
      const p = puntoSvg(svg, ev);
      const n = Mobili.dentroLaStanza(Object.assign({}, m, { x: p.x + giu.dx, y: p.y + giu.dy }), stanzaSt.stanza, griglia());
      giu.x = n.x; giu.y = n.y;
      g.setAttribute('transform', 'translate(' + n.x + ' ' + n.y + ')');
    });
    const fine = ev => {
      if (!giu) return;
      const c = giu; giu = null;
      try { g.releasePointerCapture(ev.pointerId); } catch (e) {}
      if (c.mosso) {
        selezionato = m.id;
        if (c.x !== m.x || c.y !== m.y) scriviPianta([Mobili.eventoLayout('mobile-modifica', m.id, { x: c.x, y: c.y })]);
        else disegna();
      } else scegli(m.id);
    };
    g.addEventListener('pointerup', fine);
    g.addEventListener('pointercancel', () => { giu = null; g.setAttribute('transform', 'translate(' + m.x + ' ' + m.y + ')'); });
    g.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); scegli(m.id); } });
    return g;
  }

  function puntoSvg(svg, ev) {
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const m = svg.getScreenCTM();
    return m ? pt.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  }

  function scegli(id) {
    selezionato = id;
    spostaApertoPer = '';
    disegna();
    const sc = $('schedaMobile');
    if (sc.scrollIntoView) sc.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---------- scheda del mobile scelto
  function disegnaScheda() {
    const box = $('schedaMobile'); box.innerHTML = '';
    const m = mobileSel();
    if (!m) {
      box.appendChild(el('p', 'vuoto', stanzaSt.mobili.length ? 'Tocca un mobile per vedere cosa c\'è dentro.' : 'Non c\'è nessun mobile. Tocca «Aggiungi un mobile» qui sopra.'));
      return;
    }
    const c = el('div', 'card scheda-mobile');
    const h = el('h2', '', m.nome);
    if (m.inventato) h.appendChild(el('span', 'pill ex', 'misure da controllare'));
    c.appendChild(h);
    c.appendChild(el('div', 'info num', m.larghezza + ' × ' + m.profondita + ' × ' + m.altezza + ' cm · centro ' + num(m.x) + ', ' + num(m.y) + ' · ruotato ' + num(m.rot) + '°'));
    // spostare e ruotare con un tocco
    const fr = el('div', 'frecce');
    const dir = [['◀', -1, 0, 'a sinistra'], ['▲', 0, -1, 'in su'], ['▼', 0, 1, 'in giù'], ['▶', 1, 0, 'a destra']];
    for (const [t, dx, dy, nome] of dir) {
      const b = el('button', '', t); b.setAttribute('aria-label', 'Sposta ' + nome); b.dataset.freccia = nome;
      b.onclick = () => muovi(m, dx * passo(), dy * passo());
      fr.appendChild(b);
    }
    const ru = el('button', '', 'Ruota 90°'); ru.id = 'ruota'; ru.onclick = () => ruota(m);
    fr.appendChild(ru);
    c.appendChild(fr);
    c.appendChild(modificaMobile(m));
    box.appendChild(c);

    // cosa c'e' dentro, parte per parte
    box.appendChild(el('h3', '', 'Dentro'));
    if (!m.parti.length) {
      box.appendChild(el('p', 'vuoto', 'Questo mobile non ha ancora cassetti, ante o ripiani. Aggiungili, poi scrivi cosa c\'è dentro.'));
      const ap = el('button', '', 'Aggiungi le parti'); ap.id = 'aggiungiParti';
      ap.onclick = () => { const dm = $('dettMisure'); if (dm) { dm.open = true; dm.scrollIntoView({ block: 'start' }); } };
      box.appendChild(ap);
    }
    for (const p of m.parti) box.appendChild(cardParte(m, p));
    const senza = memoria.filter(o => o.presente && o.mobile === m.id && !Mobili.trovaParte(m, o.parte));
    if (senza.length || !m.parti.length) box.appendChild(cardParte(m, null));
  }

  function muovi(m, dx, dy) {
    const n = Mobili.dentroLaStanza(Object.assign({}, m, { x: m.x + dx, y: m.y + dy }), stanzaSt.stanza, griglia());
    if (n.x === m.x && n.y === m.y) return;
    scriviPianta([Mobili.eventoLayout('mobile-modifica', m.id, { x: n.x, y: n.y })]);
  }
  function ruota(m) {
    const rot = (m.rot + 90) % 360;
    const n = Mobili.dentroLaStanza(Object.assign({}, m, { rot }), stanzaSt.stanza, griglia());
    scriviPianta([Mobili.eventoLayout('mobile-modifica', m.id, { rot, x: n.x, y: n.y })]);
  }

  function campo(testo, tipo, valore, id, largo) {
    const l = el('label', largo ? 'largo' : '', testo);
    const i = el('input'); i.type = tipo; i.value = valore; if (id) i.id = id;
    if (tipo === 'number') { i.inputMode = 'decimal'; i.step = 'any'; }
    l.appendChild(i);
    return { l, i };
  }

  function modificaMobile(m) {
    const d = el('details', 'det'); d.id = 'dettMisure';
    if (aperti.has('misure:' + m.id)) d.open = true;
    d.addEventListener('toggle', () => { if (d.open) aperti.add('misure:' + m.id); else aperti.delete('misure:' + m.id); });
    d.appendChild(el('summary', '', 'Misure e parti'));
    const f = {
      nome: campo('Nome', 'text', m.nome, 'mNome', true), larg: campo('Larghezza (cm)', 'number', m.larghezza, 'mLarg'),
      prof: campo('Profondità (cm)', 'number', m.profondita, 'mProf'), alt: campo('Altezza (cm)', 'number', m.altezza, 'mAlt'),
      rot: campo('Rotazione (gradi)', 'number', num(m.rot), 'mRot'),
      x: campo('Posizione: da sinistra (cm)', 'number', num(m.x), 'mX'), y: campo('Posizione: dall\'alto (cm)', 'number', num(m.y), 'mY')
    };
    const g = el('div', 'campi');
    for (const k of ['nome', 'larg', 'prof', 'alt', 'rot', 'x', 'y']) g.appendChild(f[k].l);
    d.appendChild(g);
    const sp = el('label', 'spunta'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !m.inventato; cb.id = 'mVere';
    for (const k of ['larg', 'prof', 'alt']) f[k].i.addEventListener('input', () => { cb.checked = true; }); // se scrivi le misure, sono quelle vere
    sp.append(cb, document.createTextNode('Queste misure sono quelle vere'));
    d.appendChild(sp);

    // parti: cassetti, ante, ripiani
    d.appendChild(el('h3', '', 'Parti'));
    const righe = el('div'); d.appendChild(righe);
    const parti = m.parti.map(p => Object.assign({}, p));
    const ridisegnaParti = () => {
      righe.innerHTML = '';
      for (const p of parti) {
        const r = el('div', 'riga-parte');
        const n = el('input'); n.type = 'text'; n.value = p.nome; n.setAttribute('aria-label', 'Nome della parte');
        n.oninput = () => { p.nome = n.value; };
        const t = el('select'); t.setAttribute('aria-label', 'Tipo');
        for (const tipo of Mobili.TIPI_PARTE) { const o = el('option', '', tipo); o.value = tipo; if (p.tipo === tipo) o.selected = true; t.appendChild(o); }
        t.onchange = () => { p.tipo = t.value; };
        const x = el('button', 'ko', '✕'); x.setAttribute('aria-label', 'Togli la parte');
        const pieno = memoria.some(o => o.presente && o.mobile === m.id && o.parte === p.id);
        x.disabled = pieno; if (pieno) x.title = 'Prima sposta gli oggetti che ci sono dentro';
        x.onclick = () => { parti.splice(parti.indexOf(p), 1); ridisegnaParti(); };
        r.append(n, t, x); righe.appendChild(r);
      }
    };
    ridisegnaParti();
    const az = el('div', 'az');
    for (const tipo of ['cassetto', 'anta', 'ripiano']) {
      const b = el('button', '', '+ ' + tipo); b.dataset.aggiungiParte = tipo;
      b.onclick = () => {
        const n = parti.filter(p => p.tipo === tipo).length + 1;
        parti.push({ id: CP.nuovoId().slice(0, 8), nome: tipo + ' ' + n, tipo });
        ridisegnaParti();
      };
      az.appendChild(b);
    }
    d.appendChild(az);

    const esito = el('div'); d.appendChild(esito);
    const salva = el('button', 'ok grande', 'Salva misure e parti'); salva.id = 'salvaMisure'; salva.style.width = '100%'; salva.style.marginTop = '.6em';
    salva.onclick = () => {
      const dati = {};
      const confronta = (k, nuovo) => { if (nuovo !== m[k]) dati[k] = nuovo; };
      const nome = Mobili.pulisciTesto(f.nome.i.value, 40);
      if (!nome) { messaggio(esito, 'Il mobile ha bisogno di un nome.'); return; }
      confronta('nome', nome);
      for (const [k, i, min, max] of [['larghezza', f.larg.i, 5, 1000], ['profondita', f.prof.i, 5, 1000], ['altezza', f.alt.i, 1, 1000]]) {
        const v = Mobili.numero(i.value, min, max, null);
        if (v === null) { messaggio(esito, 'Controlla le misure: servono numeri in centimetri.'); return; }
        confronta(k, v);
      }
      const rot = Mobili.numero(f.rot.i.value, -3600, 3600, null), x = Mobili.numero(f.x.i.value, -1000, 4000, null), y = Mobili.numero(f.y.i.value, -1000, 4000, null);
      if (rot === null || x === null || y === null) { messaggio(esito, 'Controlla posizione e rotazione: servono numeri.'); return; }
      const rotN = ((rot % 360) + 360) % 360;
      confronta('rot', rotN);
      const prima = Object.assign({}, m, dati);
      const n = Mobili.dentroLaStanza(Object.assign({}, prima, { x, y }), stanzaSt.stanza, 1);
      confronta('x', n.x); confronta('y', n.y);
      const partiPulite = Mobili.pulisciParti(parti);
      if (JSON.stringify(partiPulite) !== JSON.stringify(m.parti)) dati.parti = partiPulite;
      if (cb.checked === m.inventato) dati.inventato = !cb.checked;
      if (!Object.keys(dati).length) { messaggio(esito, 'Niente da salvare: non hai cambiato nulla.', true); return; }
      scriviPianta([Mobili.eventoLayout('mobile-modifica', m.id, dati)]);
    };
    d.appendChild(salva);

    const togli = el('button', 'ko', 'Togli il mobile dalla pianta'); togli.id = 'togliMobile'; togli.style.marginTop = '.6em';
    togli.onclick = () => {
      const n = Mobili.oggettiIn(memoria, m.id).length;
      if (!confirm('Tolgo "' + m.nome + '" dalla pianta?' + (n ? ' I ' + n + ' oggetti che ci sono dentro restano nell\'elenco e nello storico.' : '') + ' Niente viene cancellato: lo puoi rimettere.')) return;
      selezionato = '';
      scriviPianta([Mobili.eventoLayout('mobile-tolto', m.id, {})]);
    };
    d.appendChild(togli);
    return d;
  }

  function aggiungiMobile(modello) {
    const s = stanzaSt.stanza;
    let nome = modello.nome, n = 1;
    const nomi = new Set(stanzaSt.mobili.map(m => Mobili.pulisciTesto(m.nome).toLowerCase()));
    while (nomi.has(nome.toLowerCase())) { n++; nome = modello.nome + ' ' + n; }
    const dati = Mobili.mobileDaModello(modello, { x: s.larghezza / 2, y: s.lunghezza / 2, inventato: true }, nome);
    const ev = Mobili.eventoMobileNuovo(dati, 'a mano');
    const dentro = Mobili.dentroLaStanza(Object.assign({}, dati), s, griglia());
    ev.dati.x = dentro.x; ev.dati.y = dentro.y;
    selezionato = ev.mobile;
    $('sceltaModello').hidden = true;
    scriviPianta([ev]);
  }

  // ---------- una parte (cassetto, anta, ripiano) con la sua lista
  function cardParte(m, p) {
    const pid = p ? p.id : '';
    const lista = p ? Mobili.oggettiIn(memoria, m.id, pid)
      : memoria.filter(o => o.presente && o.mobile === m.id && !Mobili.trovaParte(m, o.parte));
    const c = el('div', 'card parte'); c.dataset.parte = pid || 'altro';
    const t = el('div', 'titolo-parte');
    t.append(el('span', '', p ? p.nome : 'Altro (senza una parte)'), el('span', 'pill num', String(lista.length)));
    c.appendChild(t);
    if (!lista.length) c.appendChild(el('div', 'vuoto', 'Qui non c\'è ancora niente. Scrivi cosa c\'è dentro e tocca «Aggiungi».'));
    else {
      const ul = el('ul', 'l');
      lista.sort((a, b) => a.nome.localeCompare(b.nome)).forEach(o => ul.appendChild(rigaOggetto(o, m)));
      c.appendChild(ul);
    }
    c.appendChild(pannelloAggiungi(m, p));
    const es = esiti.get(pid || 'altro');
    if (es) { c.appendChild(el('div', 'banner' + (es.bene ? ' ok' : ''), es.testo)); esiti.delete(pid || 'altro'); }
    return c;
  }

  function pannelloAggiungi(m, p) {
    const pid = p ? p.id : '';
    const chiave = 'aggiungi:' + (pid || 'altro');
    const d = el('details', 'det'); d.dataset.dettAggiungi = pid || 'altro';
    if (aperti.has(chiave)) d.open = true;
    d.addEventListener('toggle', () => { if (d.open) aperti.add(chiave); else aperti.delete(chiave); });
    d.appendChild(el('summary', '', '+ Aggiungi qui'));
    const i = el('input'); i.type = 'text'; i.placeholder = 'Scrivi o detta: chiavi, caricabatterie'; i.autocomplete = 'off';
    i.dataset.aggiungi = pid || 'altro';
    const az = el('div', 'az');
    const ok = el('button', 'ok', 'Aggiungi'); ok.dataset.azione = 'aggiungi';
    const idFoto = 'foto-' + (pid || 'altro'), idVoce = 'voce-' + (pid || 'altro');
    const fo = el('button', 'btn', 'Foto'); fo.type = 'button'; fo.dataset.azione = 'foto';
    const vo = el('button', 'btn', 'Vocale'); vo.type = 'button'; vo.dataset.azione = 'vocale';
    // Scelta file di riserva (non apre mai la fotocamera esterna): si apre solo se fotocamera o microfono dell'app non si possono usare.
    const ff = el('input'); ff.type = 'file'; ff.accept = 'image/*'; ff.id = idFoto;
    const fv = el('input'); fv.type = 'file'; fv.accept = 'audio/*'; fv.id = idVoce;
    proteggiGalleria(ff); proteggiGalleria(fv);
    az.append(ok, fo, vo);
    const esito = el('div'); esito.dataset.proposte = pid || 'altro';
    d.append(i, az, ff, fv, esito);

    const aggiungi = () => {
      const nomi = Mobili.nomiDaTesto(i.value);
      if (!nomi.length) { messaggio(esito, 'Scrivi cosa c\'è dentro (anche più cose, separate da virgole).'); return; }
      const r = Mobili.mettiIn(eventi, nomi, m, pid, 'a mano');
      if (!r.eventi.length) { messaggio(esito, 'Era già tutto qui.', true); return; }
      esiti.set(pid || 'altro', { bene: true, testo: testoEsito(r.esito) });
      focusParte = pid || 'altro';
      scriviOggetti(r.eventi);
    };
    ok.onclick = aggiungi;
    i.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); aggiungi(); } });

    // Foto pronta (dalla fotocamera dell'app o dalla scelta file): stessa misura di sempre, 1280.
    const analizzaFoto = async immagine => {
      messaggio(esito, 'Sto guardando la foto...');
      try {
        await ricarica();
        const nomi = await Gemini.contenutoDaFoto(immagine, 'image/jpeg', m.nome, p ? p.nome : '');
        proponi(esito, nomi.map(o => o.nome), m, pid, 'foto', '');
      } catch (e) { messaggio(esito, messaggioErrore(e)); }
    };
    // Vocale pronto (dal registratore dell'app o dalla scelta file): stesso punto di arrivo di prima.
    const analizzaVocale = async (audio, tipo) => {
      messaggio(esito, 'Sto ascoltando il vocale...');
      try {
        await ricarica();
        const r = await Gemini.contenutoDaMessaggio('', audio, tipo || 'audio/mp4', m.nome, p ? p.nome : '');
        proponi(esito, r.oggetti.map(o => o.nome), m, pid, 'voce', r.trascrizione);
      } catch (e) { messaggio(esito, messaggioErrore(e)); }
    };
    fo.addEventListener('click', async () => {
      const base64 = await scattaOppureGalleria(t => messaggio(esito, t), ff, 1280);
      if (base64) await analizzaFoto(base64);
    });
    vo.addEventListener('click', async () => {
      let r;
      try { r = await Registratore.registra(); }
      catch (e) {
        messaggio(esito, e.message + ' Scegli un vocale dai file.');
        try { fv.click(); } catch (x) {}
        return;
      }
      if (r) await analizzaVocale(r.base64, r.tipo);
    });
    ff.addEventListener('change', async () => {
      const file = ff.files[0]; if (!file) return;
      let immagine;
      try { immagine = await rimpicciolisci(file, 1280); } catch (e) { messaggio(esito, messaggioErrore(e)); ff.value = ''; return; }
      ff.value = '';
      await analizzaFoto(immagine);
    });
    fv.addEventListener('change', async () => {
      const file = fv.files[0]; if (!file) return;
      let audio;
      try { audio = await new Promise((ris, rif) => { const r = new FileReader(); r.onload = () => ris(String(r.result).split(',')[1]); r.onerror = rif; r.readAsDataURL(file); }); }
      catch (e) { messaggio(esito, messaggioErrore(e)); fv.value = ''; return; }
      const tipo = file.type; fv.value = '';
      await analizzaVocale(audio, tipo);
    });
    return d;
  }

  const testoEsito = e => 'Fatto! ' + (e.nuovi ? e.nuovi + (e.nuovi === 1 ? ' nuovo' : ' nuovi') : '') + (e.nuovi && e.spostati ? ', ' : '') +
    (e.spostati ? e.spostati + (e.spostati === 1 ? ' arrivato da un altro posto' : ' arrivati da altri posti') : '') + '.';

  // Gemini propone, Otto conferma: niente si salva senza «Ricorda».
  function proponi(dove, nomi, m, pid, fonte, trascrizione) {
    dove.innerHTML = '';
    const visti = new Set(), voci = [];
    for (const n of nomi) { const k = CP.normalizza(n); if (k && !visti.has(k)) { visti.add(k); voci.push(Mobili.pulisciTesto(n, 60)); } }
    if (!voci.length) { messaggio(dove, 'Non ho trovato oggetti. Riprova con una foto più chiara o altre parole.'); return; }
    if (trascrizione) dove.appendChild(el('p', 'nota', 'Ho capito: "' + trascrizione + '"'));
    dove.appendChild(el('p', 'nota', 'Togli la spunta a quello che è sbagliato, poi premi Ricorda.'));
    const ul = el('ul', 'l'), scelte = [];
    for (const nome of voci) {
      const o = CP.trovaOggetto(memoria, nome);
      const qui = o && o.presente && o.mobile === m.id && (o.parte || '') === (pid || '');
      const li = el('li'), lab = el('label', 'scelta');
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = !qui;
      const testo = el('div'), titolo = el('div', 'oggetto', nome);
      titolo.appendChild(el('span', 'etichetta ' + (qui ? 'e-uguale' : o && o.presente ? 'e-spostato' : 'e-nuovo'), qui ? 'già qui' : o && o.presente ? 'arriva da altrove' : 'nuovo'));
      testo.appendChild(titolo);
      if (o && o.presente && !qui) testo.appendChild(el('div', 'info', 'adesso: ' + (Mobili.luogo(o, stanzaSt) || o.zona)));
      lab.append(cb, testo); li.appendChild(lab); ul.appendChild(li); scelte.push({ cb, nome });
    }
    dove.appendChild(ul);
    const b = el('button', 'ok grande', 'Ricorda'); b.style.width = '100%'; b.dataset.azione = 'ricorda';
    dove.appendChild(b);
    b.onclick = () => {
      const scelti = scelte.filter(s => s.cb.checked).map(s => s.nome);
      if (!scelti.length) { messaggio(dove, 'Nessun oggetto scelto: non ho salvato niente.'); return; }
      const r = Mobili.mettiIn(eventi, scelti, m, pid, fonte);
      esiti.set(pid || 'altro', { bene: true, testo: testoEsito(r.esito) });
      scriviOggetti(r.eventi);
    };
  }

  // ---------- un oggetto: Tieni / Sposta / Butta
  function rigaOggetto(o, m) {
    const li = el('li', 'ogg st-' + (o.stato || 'nd')); li.dataset.oggetto = o.id;
    li.appendChild(el('div', 'oggetto', o.nome));
    li.appendChild(el('div', 'info', Mobili.descriviStato(o, stanzaSt)));
    const seg = el('div', 'seg');
    for (const [s, testo] of [['tieni', 'Tieni'], ['sposta', 'Sposta'], ['butta', 'Butta']]) {
      const b = el('button', o.stato === s ? 'on ' + s : '', testo); b.dataset.stato = s;
      b.onclick = () => sceltaStato(o, s);
      seg.appendChild(b);
    }
    li.appendChild(seg);
    if (o.stato === 'sposta' && o.dest) {
      const fatto = el('button', 'ok', 'L\'ho spostato davvero'); fatto.dataset.azione = 'spostato-davvero'; fatto.style.marginTop = '.5em';
      fatto.onclick = () => { const ev = Mobili.spostaDavvero(eventi, o.id, stanzaSt); if (ev && ev.length) scriviOggetti(ev); };
      li.appendChild(fatto);
    }
    if (spostaApertoPer === o.id) li.appendChild(pannelloSposta(o, m));
    return li;
  }

  function sceltaStato(o, s) {
    if (s === o.stato && s !== 'sposta') return;
    if (s === 'tieni') { scriviOggetti([Mobili.impostaStato(eventi, o.id, 'tieni')]); return; }
    if (s === 'sposta') { spostaApertoPer = spostaApertoPer === o.id ? '' : o.id; disegna(); return; }
    // LINEA ROSSA: «Butta» solo dopo il si' di Otto; non cancella niente (resta nell'elenco e nello storico).
    const ok = confirm('Segno «' + o.nome + '» come DA BUTTARE?\n\nL\'app non butta niente: lo segna soltanto. Resta nell\'elenco e nello storico, e puoi cambiare idea quando vuoi.\n\nConfermi che l\'hai deciso tu?');
    if (!ok) return;
    scriviOggetti([Mobili.impostaStato(eventi, o.id, 'butta', { confermatoDaOtto: true })]);
  }

  function pannelloSposta(o, m) {
    const p = el('div', 'pannello');
    p.appendChild(el('div', 'nota', 'Dove lo sposterai?'));
    const sel = el('select'); sel.setAttribute('aria-label', 'Nuovo posto');
    for (const mo of stanzaSt.mobili) {
      const voci = [{ parte: '', nome: mo.nome }].concat(mo.parti.map(pa => ({ parte: pa.id, nome: mo.nome + ' › ' + pa.nome })));
      for (const v of mo.parti.length ? voci.slice(1) : voci) {
        if (mo.id === o.mobile && v.parte === (o.parte || '')) continue;
        const op = el('option', '', v.nome); op.value = mo.id + '|' + v.parte; sel.appendChild(op);
      }
    }
    const altro = el('option', '', 'Un altro posto (lo scrivo io)'); altro.value = '__altro'; sel.appendChild(altro);
    const testo = el('input'); testo.type = 'text'; testo.placeholder = 'Es. scatola in garage'; testo.hidden = sel.value !== '__altro';
    sel.onchange = () => { testo.hidden = sel.value !== '__altro'; };
    const az = el('div', 'az');
    const ok = el('button', 'ok', 'Segna: da spostare'); ok.dataset.azione = 'segna-sposta';
    const no = el('button', '', 'Annulla');
    az.append(ok, no);
    const esito = el('div');
    p.append(sel, testo, az, esito);
    no.onclick = () => { spostaApertoPer = ''; disegna(); };
    ok.onclick = () => {
      let dest;
      if (sel.value === '__altro') {
        if (!testo.value.trim()) { messaggio(esito, 'Scrivi dove lo metterai.'); return; }
        dest = { mobile: '', parte: '', testo: testo.value };
      } else { const [mob, par] = sel.value.split('|'); dest = { mobile: mob, parte: par || '', testo: '' }; }
      spostaApertoPer = '';
      scriviOggetti([Mobili.impostaStato(eventi, o.id, 'sposta', { dest })]);
    };
    return p;
  }

  // ---------- in fondo: misure della stanza, mobili tolti, esportazione
  function disegnaAltro() {
    const box = $('altroStanza'); box.innerHTML = '';
    const s = stanzaSt.stanza;
    // misure della stanza
    const d = el('details', 'det'); d.id = 'dettStanza';
    d.appendChild(el('summary', '', 'Misure della stanza'));
    const f = { nome: campo('Nome', 'text', s.nome, 'sNome', true), larg: campo('Larghezza (cm)', 'number', s.larghezza, 'sLarg'),
      lung: campo('Lunghezza (cm)', 'number', s.lunghezza, 'sLung'), alt: campo('Altezza soffitto (cm)', 'number', s.altezza, 'sAlt') };
    const g = el('div', 'campi'); for (const k of ['nome', 'larg', 'lung', 'alt']) g.appendChild(f[k].l);
    d.appendChild(g);
    const sp = el('label', 'spunta'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !s.inventato; cb.id = 'sVere';
    sp.append(cb, document.createTextNode('Queste misure sono quelle vere'));
    d.appendChild(sp);
    const esito = el('div'); d.appendChild(esito);
    const salva = el('button', 'ok', 'Salva la stanza'); salva.id = 'salvaStanza';
    salva.onclick = () => {
      const dati = {};
      const nome = Mobili.pulisciTesto(f.nome.i.value, 40);
      if (nome && nome !== s.nome) dati.nome = nome;
      for (const [k, i, min, max] of [['larghezza', f.larg.i, 50, 3000], ['lunghezza', f.lung.i, 50, 3000], ['altezza', f.alt.i, 50, 1000]]) {
        const v = Mobili.numero(i.value, min, max, null);
        if (v === null) { messaggio(esito, 'Controlla le misure: servono numeri in centimetri.'); return; }
        if (v !== s[k]) dati[k] = v;
      }
      if (cb.checked === s.inventato) dati.inventato = !cb.checked;
      if (!Object.keys(dati).length) { messaggio(esito, 'Niente da salvare: non hai cambiato nulla.', true); return; }
      scriviPianta([Mobili.eventiStanza(dati, 'a mano')]);
    };
    d.appendChild(salva);
    box.appendChild(d);

    // mobili tolti (si possono rimettere)
    const tolti = stanzaSt.tutti.filter(m => !m.presente);
    if (tolti.length) {
      const dt = el('details', 'det'); dt.id = 'dettTolti';
      dt.appendChild(el('summary', '', 'Mobili tolti (' + tolti.length + ')'));
      for (const m of tolti) {
        const r = el('div', 'riga-parte'); r.appendChild(el('span', '', m.nome)); r.lastChild.style.flex = '1';
        const b = el('button', '', 'Rimetti'); b.dataset.rimetti = m.id;
        b.onclick = () => { selezionato = m.id; scriviPianta([Mobili.eventoLayout('mobile-rimesso', m.id, {})]); };
        r.appendChild(b); dt.appendChild(r);
      }
      box.appendChild(dt);
    }

    // esportazione per il modello 3D
    const e = el('details', 'det'); e.id = 'dettEsporta';
    e.appendChild(el('summary', '', 'Per il modello 3D'));
    e.appendChild(el('p', 'nota', 'Misure di tutti i mobili in centimetri, oppure un modello 3D a scatole.'));
    const az = el('div', 'az');
    const bj = el('button', '', 'Scarica i mobili'); bj.id = 'scaricaJson';
    const bo = el('button', '', 'Scarica il modello 3D'); bo.id = 'scaricaObj';
    bj.onclick = () => scaricaFile('camera-perfetta-stanza-' + CP.adesso().slice(0, 10) + '.json', JSON.stringify(Mobili.esportaJson(stanzaSt, CP_VERSIONE), null, 1), 'application/json');
    bo.onclick = () => scaricaFile('camera-perfetta-stanza-' + CP.adesso().slice(0, 10) + '.obj', Mobili.esportaObj(stanzaSt), 'text/plain');
    az.append(bj, bo); e.appendChild(az);
    e.appendChild(el('div'));
    box.appendChild(e);
  }

  function scaricaFile(nome, testo, tipo) {
    const f = new Blob([testo], { type: tipo });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = nome; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    const e = $('dettEsporta') && $('dettEsporta').lastChild;
    if (e) messaggio(e, 'Scaricato: ' + nome + '. Lo trovi nei Download del telefono.', true);
  }

  let tempo = 0;
  window.addEventListener('resize', () => {
    clearTimeout(tempo);
    tempo = setTimeout(() => { if ($('p-stanza').classList.contains('attiva') && stanzaSt.stanza) disegnaPianta(); }, 200);
  });

  return { carica, disegna };
})();

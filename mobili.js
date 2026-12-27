'use strict';
/*
 * Camera Perfetta - la parte che ragiona sui MOBILI (pianta, contenuto, esportazione 3D).
 * Nessun accesso a rete o archivio: si puo' provare a parte.
 *
 * Come i dati degli oggetti, anche pianta e mobili sono una lista di eventi a cui si AGGIUNGE soltanto:
 * cambiare una misura, spostare, ruotare o togliere un mobile aggiunge una riga, non riscrive niente.
 * Cosi' le misure vere di Natale si inseriscono sopra quelle di esempio e il passato resta leggibile.
 *
 * LINEA ROSSA: qui dentro "butta" si puo' segnare solo passando la conferma di Otto (confermatoDaOtto);
 * senza, la funzione si rifiuta. Nessuna funzione cancella eventi o oggetti.
 *
 * Misure in centimetri. Pianta vista dall'alto: x verso destra, y verso il basso, origine nell'angolo in alto a sinistra.
 * Ogni mobile ha il CENTRO (x, y) e una rotazione in gradi in senso orario.
 */
(function (g) {
  const CP = g.CP || (typeof require !== 'undefined' ? require('./logica.js') : null);
  const STATI = ['tieni', 'sposta', 'butta'];
  const TIPI_PARTE = ['cassetto', 'anta', 'ripiano', 'altro'];

  const numero = (v, min, max, predefinito) => {
    const n = Number(String(v).replace(',', '.'));
    if (!isFinite(n) || String(v).trim() === '') return predefinito;
    return Math.min(max, Math.max(min, n));
  };
  const arrotonda = (v, passo) => Math.round(v / (passo || 1)) * (passo || 1);
  const pulisciTesto = (t, lung) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, lung || 60);

  // ---------- eventi della pianta
  function eventoLayout(tipo, mobile, dati, fonte, ora) {
    return { id: CP.nuovoId(), quando: ora || CP.adesso(), tipo: String(tipo), mobile: mobile ? String(mobile) : '',
      dati: dati || {}, fonte: String(fonte || 'a mano') };
  }

  function pulisciParti(parti, vecchie) {
    const viste = new Set();
    const out = [];
    for (const p of Array.isArray(parti) ? parti : []) {
      const nome = pulisciTesto(p && p.nome, 40);
      if (!nome) continue;
      let id = p.id ? String(p.id) : '';
      if (!id || viste.has(id)) id = CP.nuovoId().slice(0, 8);
      viste.add(id);
      const tipo = TIPI_PARTE.includes(p.tipo) ? p.tipo : 'altro';
      out.push({ id, nome, tipo });
    }
    return out;
  }

  // Rimette in ordine gli eventi (per tempo, a parita': ordine di arrivo) e ricostruisce com'e' la stanza adesso.
  function calcolaStanza(eventi) {
    const ord = (eventi || []).filter(Boolean).map((e, i) => ({ e, q: String(e.quando || ''), i }))
      .sort((a, b) => a.q < b.q ? -1 : a.q > b.q ? 1 : a.i - b.i).map(x => x.e);
    let stanza = null;
    const mappa = new Map();
    for (const e of ord) {
      const d = e.dati || {};
      if (e.tipo === 'stanza') {
        stanza = Object.assign({ nome: 'Camera', larghezza: 400, lunghezza: 350, altezza: 270, inventato: false }, stanza || {});
        if (d.nome !== undefined) stanza.nome = pulisciTesto(d.nome, 40) || stanza.nome;
        if (d.larghezza !== undefined) stanza.larghezza = numero(d.larghezza, 50, 3000, stanza.larghezza);
        if (d.lunghezza !== undefined) stanza.lunghezza = numero(d.lunghezza, 50, 3000, stanza.lunghezza);
        if (d.altezza !== undefined) stanza.altezza = numero(d.altezza, 50, 1000, stanza.altezza);
        if (d.inventato !== undefined) stanza.inventato = !!d.inventato;
      } else if (e.tipo === 'mobile-nuovo' && e.mobile) {
        mappa.set(e.mobile, aggiorna({ id: e.mobile, nome: 'Mobile', modello: '', larghezza: 60, profondita: 40, altezza: 80,
          x: 100, y: 100, rot: 0, parti: [], inventato: false, presente: true, creato: String(e.quando || '') }, d));
      } else if (e.tipo === 'mobile-modifica' && e.mobile && mappa.has(e.mobile)) {
        aggiorna(mappa.get(e.mobile), d);
      } else if (e.tipo === 'mobile-tolto' && e.mobile && mappa.has(e.mobile)) {
        mappa.get(e.mobile).presente = false;
      } else if (e.tipo === 'mobile-rimesso' && e.mobile && mappa.has(e.mobile)) {
        mappa.get(e.mobile).presente = true;
      }
    }
    const tutti = Array.from(mappa.values());
    return { stanza, mobili: tutti.filter(m => m.presente), tutti };
  }

  function aggiorna(m, d) {
    if (d.nome !== undefined) m.nome = pulisciTesto(d.nome, 40) || m.nome;
    if (d.modello !== undefined) m.modello = String(d.modello);
    if (d.larghezza !== undefined) m.larghezza = numero(d.larghezza, 5, 1000, m.larghezza);
    if (d.profondita !== undefined) m.profondita = numero(d.profondita, 5, 1000, m.profondita);
    if (d.altezza !== undefined) m.altezza = numero(d.altezza, 1, 1000, m.altezza);
    if (d.x !== undefined) m.x = numero(d.x, -1000, 4000, m.x);
    if (d.y !== undefined) m.y = numero(d.y, -1000, 4000, m.y);
    if (d.rot !== undefined) m.rot = ((numero(d.rot, -3600, 3600, m.rot) % 360) + 360) % 360;
    if (d.parti !== undefined) m.parti = pulisciParti(d.parti);
    if (d.inventato !== undefined) m.inventato = !!d.inventato;
    return m;
  }

  // ---------- creazione di eventi
  function eventiStanza(dati, fonte, ora) { return eventoLayout('stanza', '', dati, fonte, ora); }

  function mobileDaModello(modello, dove, nome) {
    return {
      nome: nome || modello.nome, modello: modello.id || '', larghezza: modello.larghezza, profondita: modello.profondita, altezza: modello.altezza,
      x: dove.x, y: dove.y, rot: dove.rot || 0, inventato: !!dove.inventato,
      parti: (modello.parti || []).map(p => ({ id: CP.nuovoId().slice(0, 8), nome: p.nome, tipo: p.tipo }))
    };
  }
  function eventoMobileNuovo(dati, fonte, ora) {
    const id = CP.nuovoId().slice(0, 10);
    return eventoLayout('mobile-nuovo', id, dati, fonte, ora);
  }

  // Prima apertura: la stanza di esempio viene dal file stanza-esempio.json (misure inventate, segnate come tali).
  function eventiDaSeme(seme, ora) {
    const out = [];
    if (!seme || !seme.stanza) return out;
    out.push(eventiStanza(Object.assign({}, seme.stanza, { inventato: true }), 'esempio', ora));
    const modelli = new Map((seme.modelli || []).map(m => [m.id, m]));
    for (const s of seme.mobili || []) {
      const modello = modelli.get(s.modello);
      if (!modello) continue;
      out.push(eventoMobileNuovo(mobileDaModello(modello, { x: s.x, y: s.y, rot: s.rot, inventato: true }, s.nome), 'esempio', ora));
    }
    return out;
  }

  // ---------- geometria
  function angoli(m) {
    const r = (m.rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const dx = a * m.larghezza / 2, dy = b * m.profondita / 2;
      return { x: m.x + dx * c - dy * s, y: m.y + dx * s + dy * c };
    });
  }
  function ingombro(m) {
    const a = angoli(m);
    const xs = a.map(p => p.x), ys = a.map(p => p.y);
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  }
  // Tiene il mobile dentro la stanza (se ci sta); a 5 cm.
  function dentroLaStanza(m, stanza, passo) {
    const p = passo || 5;
    const i = ingombro(m);
    const hx = (i.x1 - i.x0) / 2, hy = (i.y1 - i.y0) / 2;
    const limita = (v, h, tot) => tot < 2 * h ? tot / 2 : Math.min(tot - h, Math.max(h, v));
    return { x: arrotonda(limita(m.x, hx, stanza.larghezza), p), y: arrotonda(limita(m.y, hy, stanza.lunghezza), p) };
  }

  // ---------- dove sta cosa
  function trovaMobile(st, id) { return id ? st.tutti.find(m => m.id === id) || null : null; }
  function trovaParte(m, id) { return m && id ? m.parti.find(p => p.id === id) || null : null; }
  // "armadio › cassetto 1" se il mobile c'e' ancora, altrimenti la zona scritta nell'elenco.
  function luogo(o, st) {
    const m = st && trovaMobile(st, o.mobile);
    if (!m || !m.presente) return o.zona || '';
    const p = trovaParte(m, o.parte);
    return m.nome + (p ? ' › ' + p.nome : '');
  }
  const zonaDiMobile = m => CP.pulisciZona(m.nome) || String(m.nome || '').toLowerCase();
  function oggettiIn(memoria, mobileId, parteId) {
    return (memoria || []).filter(o => o.presente && o.mobile === mobileId && (parteId === undefined || (o.parte || '') === (parteId || '')));
  }

  // Mette oggetti in un mobile/parte. Restituisce SOLO gli eventi nuovi da aggiungere in coda.
  function mettiIn(eventi, nomi, m, parteId, fonte, nota, ora) {
    const stato = CP.calcolaStato(eventi).map(o => Object.assign({}, o));
    const zona = zonaDiMobile(m);
    const out = [];
    const esito = { nuovi: 0, spostati: 0, uguali: 0 };
    for (const nomeGrezzo of nomi || []) {
      const nome = pulisciTesto(nomeGrezzo, 60);
      if (!nome) continue;
      const o = CP.trovaOggetto(stato, nome);
      const dove = { mobile: m.id, parte: parteId || '' };
      if (o) {
        if (o.presente && o.mobile === m.id && (o.parte || '') === (parteId || '')) { esito.uguali++; continue; }
        // Arriva dove aveva scelto "sposta": il trasloco e' fatto, torna "tieni".
        const arrivato = o.stato === 'sposta' && o.dest && o.dest.mobile === m.id && (o.dest.parte || '') === (parteId || '');
        const extra = Object.assign({}, dove, arrivato ? { stato: 'tieni' } : {});
        out.push(CP.nuovoEvento('spostato', o.id, o.nome, zona, fonte, nota, ora, extra));
        o.mobile = m.id; o.parte = parteId || ''; o.presente = true;
        esito.spostati++;
      } else {
        const id = CP.nuovoId();
        out.push(CP.nuovoEvento('nuovo', id, nome, zona, fonte, nota, ora, dove));
        stato.push({ id, nome, zona, presente: true, mobile: m.id, parte: parteId || '' });
        esito.nuovi++;
      }
    }
    return { eventi: out, esito };
  }

  // tieni / sposta / butta. "butta" SOLO con la conferma di Otto (opz.confermatoDaOtto === true).
  function impostaStato(eventi, idOggetto, nuovoStato, opz, ora) {
    opz = opz || {};
    if (!STATI.includes(nuovoStato)) throw new Error('STATO_NON_VALIDO');
    if (nuovoStato === 'butta' && opz.confermatoDaOtto !== true) throw new Error('BUTTA_SENZA_CONFERMA');
    const o = CP.calcolaStato(eventi).find(x => x.id === String(idOggetto));
    if (!o) return null;
    const extra = { stato: nuovoStato };
    if (nuovoStato === 'butta') extra.confermato = ora || CP.adesso();
    if (nuovoStato === 'sposta') {
      const d = opz.dest || {};
      const dest = { mobile: String(d.mobile || ''), parte: String(d.parte || ''), testo: pulisciTesto(d.testo, 60) };
      if (!dest.mobile && !dest.testo) throw new Error('MANCA_DESTINAZIONE');
      extra.dest = dest;
    }
    return CP.nuovoEvento('stato', o.id, o.nome, o.zona, 'a mano', opz.nota || '', ora, extra);
  }

  // "L'ho spostato davvero": porta l'oggetto nella nuova posizione scelta (resta tutto nello storico).
  function spostaDavvero(eventi, idOggetto, st, ora) {
    const o = CP.calcolaStato(eventi).find(x => x.id === String(idOggetto));
    if (!o || o.stato !== 'sposta' || !o.dest) return null;
    const m = trovaMobile(st, o.dest.mobile);
    if (m && m.presente) return mettiIn(eventi, [o.nome], m, o.dest.parte, 'a mano', 'spostato come deciso', ora).eventi;
    const zona = CP.pulisciZona(o.dest.testo) || o.dest.testo;
    return [CP.nuovoEvento('spostato', o.id, o.nome, zona, 'a mano', 'spostato come deciso', ora, { stato: 'tieni' })];
  }

  // Le parole da leggere sulla scheda per ogni stato.
  function descriviStato(o, st) {
    if (o.stato === 'tieni') return 'tieni';
    if (o.stato === 'sposta') {
      const d = o.dest || {};
      const m = st && trovaMobile(st, d.mobile);
      const dove = m ? m.nome + (trovaParte(m, d.parte) ? ' › ' + trovaParte(m, d.parte).nome : '') : (d.testo || '?');
      return 'sposta → ' + dove;
    }
    if (o.stato === 'butta') return 'da buttare (confermato)';
    return 'da decidere';
  }

  // Elenco "nome" da testo dettato o scritto: "chiavi, caricabatterie e 2 quaderni".
  function nomiDaTesto(testo) {
    return String(testo || '').split(/[,;\n]+|\s+e\s+|\s+poi\s+/i).map(s => pulisciTesto(s.replace(/^(?:ho messo|ci sono|c'è|c'e'|dentro|inoltre)\s+/i, ''), 60)).filter(Boolean);
  }

  // ---------- copia di sicurezza
  function mancantiLayout(attuali, copia) {
    if (!copia || !Array.isArray(copia.layout)) return [];
    const presenti = new Set((attuali || []).map(e => String(e.id)));
    const visti = new Set();
    const out = [];
    for (const e of copia.layout) {
      if (!e || !e.id || !e.tipo) continue;
      const id = String(e.id);
      if (presenti.has(id) || visti.has(id)) continue;
      visti.add(id);
      out.push({ id, quando: String(e.quando || ''), tipo: String(e.tipo), mobile: String(e.mobile || ''),
        dati: e.dati && typeof e.dati === 'object' ? e.dati : {}, fonte: String(e.fonte || '') });
    }
    return out;
  }

  // Se prima del ripristino c'era solo la stanza di esempio (mai toccata), i suoi mobili finti non devono restare accanto a quelli veri
  // della copia: si tolgono dalla pianta (con eventi in piu', niente si cancella) e vale la stanza della copia.
  function riconciliaDopoRipristino(layoutPrima, mancanti, ora) {
    const prima = (layoutPrima || []).filter(e => e.tipo !== 'elenco'); // gli elenchi di gruppi e posti non sono mobili
    if (!prima.length || !prima.every(e => e.fonte === 'esempio')) return [];
    if (!(mancanti || []).some(e => e.tipo === 'mobile-nuovo' || e.tipo === 'stanza')) return [];
    const extra = prima.filter(e => e.tipo === 'mobile-nuovo').map(e => eventoLayout('mobile-tolto', e.mobile, {}, 'ripristino', ora));
    const s = calcolaStanza(mancanti).stanza;
    if (s) extra.push(eventiStanza({ nome: s.nome, larghezza: s.larghezza, lunghezza: s.lunghezza, altezza: s.altezza, inventato: s.inventato }, 'ripristino', ora));
    return extra;
  }

  // ---------- esportazione per il modello 3D
  const r1 = v => Math.round(v * 10) / 10;
  function esportaJson(st, versioneApp, ora) {
    const s = st.stanza || { nome: 'Camera', larghezza: 0, lunghezza: 0, altezza: 0, inventato: false };
    return {
      formato: 'camera-perfetta-stanza', versioneFormato: 1, versioneApp: String(versioneApp || ''), creato: ora || CP.adesso(),
      unita: 'cm',
      assi: "Vista dall'alto: origine nell'angolo in alto a sinistra della stanza, x verso destra, y verso il basso, z verso l'alto. " +
        "Rotazione in gradi in senso orario (vista dall'alto) attorno al centro del mobile. 'angoli' sono i 4 angoli del mobile gia' ruotati, in senso orario.",
      stanza: { nome: s.nome, larghezza: s.larghezza, lunghezza: s.lunghezza, altezza: s.altezza, misureDiEsempio: !!s.inventato },
      mobili: st.mobili.map(m => ({
        id: m.id, nome: m.nome, tipo: m.modello || '', larghezza: m.larghezza, profondita: m.profondita, altezza: m.altezza,
        centro: { x: r1(m.x), y: r1(m.y) }, rotazione: r1(m.rot),
        angoli: angoli(m).map(p => ({ x: r1(p.x), y: r1(p.y) })),
        parti: m.parti.map(p => ({ nome: p.nome, tipo: p.tipo })),
        misureDiEsempio: !!m.inventato
      }))
    };
  }

  // Modello .obj: pavimento + una scatola per mobile. Y = altezza, X = x della pianta, Z = y della pianta.
  function esportaObj(st) {
    const righe = ['# Camera Perfetta: stanza e mobili come scatole (centimetri)', '# Y verso l\'alto; X e Z sono x e y della pianta vista dall\'alto'];
    let n = 0;
    function scatola(nome, punti, h) {
      const v = [];
      for (const p of punti) v.push([p.x, 0, p.y]);
      for (const p of punti) v.push([p.x, h, p.y]);
      let f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
      // orientamento: se il volume risulta negativo si rovesciano le facce (normali verso l'esterno)
      let vol = 0;
      for (const q of f) for (let t = 1; t < 3; t++) {
        const a = v[q[0]], b = v[q[t]], c = v[q[t + 1]];
        vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      }
      if (vol < 0) f = f.map(q => q.slice().reverse());
      righe.push('o ' + String(nome).replace(/\s+/g, '_'));
      for (const p of v) righe.push('v ' + r1(p[0]) + ' ' + r1(p[1]) + ' ' + r1(p[2]));
      for (const q of f) righe.push('f ' + q.map(i => n + i + 1).join(' '));
      n += 8;
    }
    const s = st.stanza;
    if (s) scatola('pavimento_' + s.nome, [{ x: 0, y: 0 }, { x: s.larghezza, y: 0 }, { x: s.larghezza, y: s.lunghezza }, { x: 0, y: s.lunghezza }], 1);
    for (const m of st.mobili) scatola(m.nome, angoli(m), m.altezza);
    return righe.join('\n') + '\n';
  }

  const Mobili = { STATI, TIPI_PARTE, numero, arrotonda, pulisciTesto, eventoLayout, eventiStanza, eventoMobileNuovo, mobileDaModello, eventiDaSeme,
    calcolaStanza, pulisciParti, angoli, ingombro, dentroLaStanza, trovaMobile, trovaParte, luogo, zonaDiMobile, oggettiIn, mettiIn, impostaStato,
    spostaDavvero, descriviStato, nomiDaTesto, mancantiLayout, riconciliaDopoRipristino, esportaJson, esportaObj };
  if (typeof module !== 'undefined' && module.exports) module.exports = Mobili; else g.Mobili = Mobili;
})(typeof globalThis !== 'undefined' ? globalThis : this);

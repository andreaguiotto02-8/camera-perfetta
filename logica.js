'use strict';
/*
 * Camera Perfetta - la parte che ragiona (nessun accesso a rete o archivio: si puo' provare a parte).
 * LINEA ROSSA: lo storico e' solo una lista di eventi a cui si AGGIUNGE. Qui dentro nessuna funzione
 * toglie, accorcia o riscrive eventi: le funzioni restituiscono solo gli eventi NUOVI da aggiungere.
 * Ogni oggetto ha solo una ZONA semplice (es. "scrivania", "cassetto", "letto"), niente posizioni precise.
 */
(function (g) {
  const PAROLE_DA_DECIDERE = /\b(butt|gett|elimin|regal|don[aoi]|vend|cestin|spazzatur|rifiut|smalt|sbarazz|disf[ae]|liber[ai]ti d)/i;
  const ZONA_VUOTA = 'da sistemare';

  function adesso(d) {
    d = d || new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function nuovoId() {
    const b = new Uint8Array(6);
    (g.crypto || require('crypto').webcrypto).getRandomValues(b);
    return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  }

  // Per confrontare i nomi: minuscolo, senza punteggiatura finale ne' articolo iniziale.
  function normalizza(s) {
    if (!s) return '';
    let t = String(s).toLowerCase().trim().replace(/[.,;:!]+$/, '').replace(/\s+/g, ' ');
    t = t.replace(/^(?:il|lo|la|i|gli|le|un|uno|una)\s+/, '').replace(/^(?:l'|un')\s*/, '');
    return t.trim();
  }

  // Ricerca di "Dov'e'?": vale anche la domanda dettata ("dove sono le chiavi?").
  const PAROLE_VUOTE = new Set(('dov dove è sono sta stanno si trova trovo finito finita finiti finite ho messo messa messi messe ' +
    'il lo la i gli le l un uno una mio mia miei mie').split(' '));
  const piatto = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // «caffe» trova «caffè»
  function cerca(oggetti, domanda) {
    const parole = String(domanda || '').toLowerCase().split(/[\s'’.,;:!?"«»]+/).filter(p => p && !PAROLE_VUOTE.has(p));
    return oggetti.filter(o => { const t = piatto(o.nome + ' ' + o.zona + ' ' + (o.gruppo || '')); return parole.every(p => t.includes(piatto(p))); });
  }

  // Zona "come la dice Otto": senza "sul / nel / in" e senza articolo.
  // "sulla scrivania" -> "scrivania", "nel primo cassetto" -> "primo cassetto". "sotto il letto" resta com'e'.
  function pulisciZona(z) {
    // Solo la zona: tutto cio' che viene dopo una virgola o una precisazione ("a destra del computer") si taglia.
    let t = String(z == null ? '' : z).toLowerCase().split(/[,;(:–—]|\s-\s/)[0]
      .replace(/[.!?"«»]+/g, ' ').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < 4; i++) {
      const prima = t;
      t = t.replace(/^(?:sull'|nell'|dall'|all'|dell'|l'|un')\s*/, '')
           .replace(/^(?:sul|sulla|sullo|sui|sugli|sulle|su|nel|nella|nello|nei|negli|nelle|in|dentro a|dentro|al|alla|allo|ai|agli|alle|a)\s+/, '')
           .replace(/^(?:il|lo|la|i|gli|le|un|uno|una)\s+/, '').trim();
      if (t === prima) break;
    }
    t = t.replace(/\s+(?:a destra|a sinistra|al centro|di fianco|in alto|in basso|vicino|accanto|davanti|dietro|sopra|sotto|tra|fra)\b.*$/, '');
    return t.split(' ').slice(0, 3).join(' ').trim(); // massimo tre parole: niente descrizioni lunghe
  }

  // Se la zona e' gia' nota (scritta in modo uguale) si usa la stessa grafia.
  function zonaCanonica(zona, note) {
    // un posto scritto da Otto vale per intero («Cassetto a destra» non diventa «cassetto»)
    const intera = normalizza(zona);
    for (const n of note || []) if (intera && normalizza(n) === intera) return n;
    const z = pulisciZona(zona);
    if (!z) return '';
    for (const n of note || []) if (pulisciZona(n) === z) return n;
    return z;
  }

  // Dove sta ogni oggetto, rileggendo tutti gli eventi in ordine di tempo (a parita': ordine di arrivo).
  function calcolaStato(eventi) {
    const ord = (eventi || []).filter(Boolean).map((e, i) => ({ e, q: String(e.quando || ''), i }))
      .sort((a, b) => a.q < b.q ? -1 : a.q > b.q ? 1 : a.i - b.i).map(x => x.e);
    const mappa = new Map();
    for (const e of ord) {
      const id = String(e.oggetto || '');
      if (!id) continue;
      if (!mappa.has(id)) mappa.set(id, { id, nome: '', zona: '', presente: true, aggiornato: '', fonte: '', spostamenti: 0, dal: String(e.quando || ''),
        mobile: '', parte: '', gruppo: '', stato: '', dest: null, confermatoButta: '' });
      const o = mappa.get(id);
      if (e.nome) o.nome = String(e.nome);
      if (e.gruppo !== undefined) o.gruppo = String(e.gruppo); // chi non ne parla (foto, voce, piano) non lo tocca
      if (e.tipo === 'stato') { // cambia solo "tieni / sposta / butta": non muove niente e non rimette in elenco
        applicaStato(o, e);
        o.aggiornato = String(e.quando || '');
        continue;
      }
      if (e.zona) o.zona = String(e.zona);
      o.presente = e.tipo !== 'tolto';
      if (e.tipo === 'spostato') o.spostamenti++;
      if (e.tipo === 'nuovo' || e.tipo === 'spostato' || e.tipo === 'corretto') { o.mobile = String(e.mobile || ''); o.parte = String(e.parte || ''); }
      if (e.stato !== undefined) applicaStato(o, e);
      o.aggiornato = String(e.quando || '');
      o.fonte = String(e.fonte || '');
    }
    return Array.from(mappa.values());
  }

  // LINEA ROSSA: "butta" conta SOLO se l'evento porta il segno della conferma di Otto. Senza, e' come se non ci fosse.
  function applicaStato(o, e) {
    const s = String(e.stato || '');
    if (s === 'butta') {
      if (!e.confermato) return;
      o.stato = 'butta'; o.confermatoButta = String(e.confermato); o.dest = null;
    } else if (s === 'tieni') { o.stato = 'tieni'; o.confermatoButta = ''; o.dest = null; }
    else if (s === 'sposta') { o.stato = 'sposta'; o.confermatoButta = ''; o.dest = e.dest ? Object.assign({}, e.dest) : null; }
    else if (s === '') { o.stato = ''; o.confermatoButta = ''; o.dest = null; }
  }

  // Campi in piu' (mobile, parte, stato...) per gli eventi che li usano.
  function nuovoEvento(tipo, idOggetto, nome, zona, fonte, nota, ora, extra) {
    const e = { id: nuovoId(), quando: ora || adesso(), tipo: String(tipo), oggetto: String(idOggetto), nome: String(nome),
      posizione: '', zona: String(zona || ''), fonte: String(fonte || ''), nota: String(nota || '') };
    if (extra) for (const k of Object.keys(extra)) if (extra[k] !== undefined) e[k] = extra[k];
    return e;
  }

  function trovaOggetto(stato, nome) {
    const n = normalizza(nome);
    if (!n) return null;
    const trovati = stato.filter(o => normalizza(o.nome) === n);
    return trovati.find(o => o.presente) || trovati[0] || null;
  }

  // Registra una lista di {id?, nome, zona}. Restituisce SOLO gli eventi nuovi da aggiungere in coda + l'esito.
  function ricorda(eventi, voci, fonte, nota, ora, altreZone) {
    const stato = calcolaStato(eventi).map(o => Object.assign({}, o));
    const zoneNote = Array.from(new Set(stato.filter(o => o.presente && o.zona).map(o => o.zona).concat(altreZone || [])));
    const nuovi = [];
    const esito = { nuovi: 0, spostati: 0, corretti: 0, uguali: 0 };
    for (const v of voci || []) {
      let nome = String(v.nome || '').trim();
      if (!nome) continue;
      let zona = zonaCanonica(v.zona, zoneNote);
      let o = v.id ? stato.find(x => x.id === String(v.id)) : null;
      if (!o) o = trovaOggetto(stato, nome);
      if (o) {
        if (!zona) zona = o.zona;
        const stessaZona = normalizza(o.zona) === normalizza(zona);
        const stessoNome = normalizza(o.nome) === normalizza(nome);
        if (stessoNome) nome = o.nome; // "lo zaino blu" resta "zaino blu"
        if (o.presente && stessaZona && stessoNome) { esito.uguali++; continue; }
        const tipo = (o.presente && stessaZona) ? 'corretto' : 'spostato';
        esito[tipo === 'corretto' ? 'corretti' : 'spostati']++;
        // una correzione di nome o altro (stessa zona) non toglie l'oggetto dal suo mobile
        nuovi.push(nuovoEvento(tipo, o.id, nome, zona, fonte, nota, ora, tipo === 'corretto' && o.mobile ? { mobile: o.mobile, parte: o.parte || '' } : null));
        o.nome = nome; o.zona = zona; o.presente = true;
      } else {
        if (!zona) zona = ZONA_VUOTA;
        const id = nuovoId();
        nuovi.push(nuovoEvento('nuovo', id, nome, zona, fonte, nota, ora));
        stato.push({ id, nome, zona, presente: true });
        if (!zoneNote.includes(zona)) zoneNote.push(zona);
        esito.nuovi++;
      }
    }
    return { eventi: nuovi, esito };
  }

  function togli(eventi, idOggetto, ora) {
    const o = calcolaStato(eventi).find(x => x.id === String(idOggetto));
    if (!o) return null;
    return nuovoEvento('tolto', o.id, o.nome, o.zona, 'a mano', "tolto dall'elenco (resta nello storico)", ora);
  }

  // Ripristino da una copia: restituisce solo gli eventi che MANCANO. Non toglie mai nulla.
  function mancantiDaCopia(eventi, copia) {
    if (!copia || copia.app !== 'camera-perfetta' || !Array.isArray(copia.eventi)) throw new Error('COPIA_NON_VALIDA');
    const presenti = new Set((eventi || []).map(e => String(e.id)));
    const visti = new Set();
    const out = [];
    for (const e of copia.eventi) {
      if (!e || !e.id || !e.oggetto || !e.tipo) continue;
      const id = String(e.id);
      if (presenti.has(id) || visti.has(id)) continue;
      visti.add(id);
      const r = { id, quando: String(e.quando || ''), tipo: String(e.tipo), oggetto: String(e.oggetto), nome: String(e.nome || ''),
        posizione: String(e.posizione || ''), zona: String(e.zona || ''), fonte: String(e.fonte || ''), nota: String(e.nota || '') };
      // campi dei mobili e di tieni/sposta/butta: si copiano tali e quali, senza inventare nulla
      if (e.mobile) r.mobile = String(e.mobile);
      if (e.parte) r.parte = String(e.parte);
      if (e.gruppo !== undefined) r.gruppo = String(e.gruppo);
      if (e.stato !== undefined) r.stato = String(e.stato);
      if (e.dest && typeof e.dest === 'object') r.dest = { mobile: String(e.dest.mobile || ''), parte: String(e.dest.parte || ''), testo: String(e.dest.testo || '') };
      if (e.confermato) r.confermato = String(e.confermato);
      out.push(r);
    }
    return out;
  }

  // Pulisce l'elenco dato da Gemini: solo nome + zona semplice, senza doppioni.
  function pulisciOggetti(lista, zoneNote) {
    const visti = new Set();
    const out = [];
    for (const x of Array.isArray(lista) ? lista : []) {
      if (!x || !x.nome) continue;
      const nome = String(x.nome).trim();
      const k = normalizza(nome);
      if (!k || visti.has(k)) continue;
      visti.add(k);
      out.push({ nome, zona: zonaCanonica(x.zona, zoneNote) || ZONA_VUOTA });
    }
    return out;
  }

  function costruisciPiano(r, obiettivo, zoneNote, ora) {
    let n = 0;
    const passi = (Array.isArray(r && r.passi) ? r.passi : []).filter(p => p && p.testo).map(p => {
      n++;
      const spost = pulisciOggetti(p.spostamenti, zoneNote);
      return { n, testo: String(p.testo).trim(), perche: String(p.perche || '').trim(), spostamenti: spost,
        decidi: PAROLE_DA_DECIDERE.test(String(p.testo) + ' ' + String(p.perche || '')), stato: 'da fare', quando: '' };
    });
    return { titolo: String((r && r.titolo) || 'Piano di riordino'), obiettivo: obiettivo || '', creato: ora || adesso(), passi };
  }

  // Se Gemini non c'e' (niente chiave o niente rete), capisce le frasi semplici "ho messo X nel Y".
  function capisciFraseSemplice(testo, stato) {
    const out = [];
    const frasi = String(testo || '').split(/[.;\n]+|\s+e poi\s+/i);
    const re = /(?:ho|abbiamo)?\s*(?:messo|messa|spostato|spostata|portato|portata|lasciato|lasciata|riposto|riposta|appoggiato|appoggiata|rimesso|rimessa)\s+(.+?)\s+(sul|sulla|sullo|sui|sugli|sulle|su|nel|nella|nello|nei|negli|nelle|in|dentro|sotto|dietro|davanti|vicino|accanto|al|alla|allo|ai|alle)\s+(.+)$/i;
    for (const f of frasi) {
      const m = re.exec(f.trim());
      if (!m) continue;
      const nomeDetto = m[1].replace(/^(?:il|lo|la|i|gli|le|l'|un|uno|una)\s+/i, '').replace(/^(?:l'|un')\s*/i, '').trim();
      const prep = m[2].toLowerCase();
      const resto = m[3].trim();
      const zona = /^(sotto|dietro|davanti|vicino|accanto)$/.test(prep) ? prep + ' ' + resto.replace(/^(?:a|al|alla|allo)\s+/i, '') : resto;
      const noto = trovaOggetto(stato || [], nomeDetto);
      out.push({ nome: noto ? noto.nome : nomeDetto, zona: pulisciZona(zona) || zona });
    }
    return out;
  }

  const CP = { PAROLE_DA_DECIDERE, ZONA_VUOTA, adesso, nuovoId, normalizza, cerca, pulisciZona, zonaCanonica, calcolaStato, nuovoEvento,
    trovaOggetto, ricorda, togli, mancantiDaCopia, pulisciOggetti, costruisciPiano, capisciFraseSemplice };
  if (typeof module !== 'undefined' && module.exports) module.exports = CP; else g.CP = CP;
})(typeof globalThis !== 'undefined' ? globalThis : this);

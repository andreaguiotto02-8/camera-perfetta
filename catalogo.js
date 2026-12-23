'use strict';
/*
 * Camera Perfetta - CATALOGO A MANO (2.1.0): ogni cosa ha nome, gruppo e posto scritti da Otto.
 * Gli oggetti sono gli stessi di sempre (storico «eventi», in piu' il campo «gruppo»); i vestiti restano nel guardaroba
 * e qui si vedono come gruppo «Guardaroba». Gli elenchi di gruppi e posti sono righe di tipo «elenco» nell'archivio della
 * pianta: cosi' entrano da soli nella copia scaricata, nel ripristino e in «Ricomincia da capo».
 * Come nel resto dell'app si AGGIUNGONO righe e basta: rinominare o togliere un gruppo non cancella mai un oggetto.
 */
(function (g) {
  const GUARDAROBA = 'Guardaroba';
  const SENZA_GRUPPO = 'Senza gruppo', SENZA_POSTO = 'Da sistemare';
  const PRONTI = {
    gruppi: ['Lego', 'Modellini', 'Computer e tecnologia', 'Fumo', GUARDAROBA],
    posti: ['Letto', 'Mobile', 'Armadio', 'Scrivania', 'Cassetto', 'Mensola']
  };
  const LS = 'cp-ultimo'; // ultimo gruppo, posto e tipo scelti: restano pronti anche riaprendo l'app
  const pulisci = (t, n) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, n || 60);
  const uguali = (a, b) => norm(a) === norm(b);
  const eGuardaroba = nome => uguali(nome, GUARDAROBA);
  const perNome = (a, b) => a.localeCompare(b, 'it', { numeric: true });

  // ---------- elenchi di gruppi e posti (vale l'ultima riga scritta)
  function elencoSalvato(quale) {
    let ultima = null;
    for (const e of layout) if (e.tipo === 'elenco' && e.dati && e.dati.elenco === quale && Array.isArray(e.dati.voci) && (!ultima || String(e.quando) >= String(ultima.quando))) ultima = e;
    const voci = ultima ? ultima.dati.voci.map(v => pulisci(v, 40)).filter(Boolean) : PRONTI[quale].slice();
    if (quale === 'gruppi' && !voci.some(eGuardaroba)) voci.push(GUARDAROBA);
    return voci;
  }
  const rigaElenco = (quale, voci) => Mobili.eventoLayout('elenco', '', { elenco: quale, voci: voci.slice() });

  const oggetti = () => memoria.filter(o => o.presente);
  const vestiti = () => Guardaroba.calcola(armadio).filter(v => v.presente && !Guardaroba.eEsempio(v.id));
  const valoreOggetto = (o, quale) => quale === 'gruppi' ? o.gruppo || '' : uguali(o.zona, CP.ZONA_VUOTA) ? '' : o.zona || '';
  const postoVestito = v => uguali(v.luogo, CP.ZONA_VUOTA) ? '' : v.luogo || 'Armadio';

  // Elenco scritto da Otto + i nomi gia' usati da qualche oggetto (per esempio da una foto).
  function elenco(quale) {
    const voci = elencoSalvato(quale);
    const usati = oggetti().map(o => valoreOggetto(o, quale));
    if (quale === 'posti') usati.push(...vestiti().map(postoVestito));
    const visti = new Set(voci.map(norm)), altri = [];
    for (const u of usati) if (u && !visti.has(norm(u))) { visti.add(norm(u)); altri.push(u); }
    return voci.concat(altri.sort(perNome));
  }
  const comeInElenco = (voci, nome) => voci.find(v => uguali(v, nome)) || nome;

  // Oggetti e vestiti insieme, con i nomi di gruppo e posto come li ha scritti Otto.
  function tutto() {
    const gr = elenco('gruppi'), po = elenco('posti');
    return oggetti().map(o => ({ che: 'oggetto', id: o.id, nome: o.nome, o,
      gruppo: comeInElenco(gr, valoreOggetto(o, 'gruppi')) || SENZA_GRUPPO, posto: comeInElenco(po, valoreOggetto(o, 'posti')) || SENZA_POSTO, extra: '' }))
      .concat(vestiti().map(v => ({ che: 'vestito', id: v.id, nome: v.nome, v, gruppo: GUARDAROBA, extra: v.categoria,
        posto: v.situazione === 'lavare' ? 'A lavare' : v.situazione === 'perso' ? 'Non so dove sia' : comeInElenco(po, postoVestito(v)) || SENZA_POSTO })));
  }

  // ---------- pezzi di schermo in comune: scelta con un tocco + «Nuovo»
  const nonTogliereTastiera = b => { b.addEventListener('mousedown', e => e.preventDefault()); return b; };
  function scelta(box, quale, valore, cambia, opz) {
    opz = opz || {};
    box.innerHTML = '';
    const voci = elenco(quale).filter(v => !(opz.senzaGuardaroba && eGuardaroba(v)));
    const chips = el('div', 'chips');
    for (const nome of voci) {
      const si = uguali(nome, valore);
      const b = nonTogliereTastiera(el('button', 'chip' + (si ? ' on' : ''), nome));
      b.type = 'button'; b.dataset.t = 'scegli-' + quale; b.setAttribute('aria-pressed', si ? 'true' : 'false');
      b.onclick = () => cambia(nome);
      chips.appendChild(b);
    }
    const nuovo = el('button', 'chip', '+ Nuovo'); nuovo.type = 'button'; nuovo.dataset.t = 'nuovo-' + quale;
    chips.appendChild(nuovo); box.appendChild(chips);
    nuovo.onclick = () => {
      const r = rigaNuovo(quale, async nome => {
        if (opz.senzaGuardaroba && eGuardaroba(nome)) throw new Error('I vestiti si aggiungono da «Aggiungi oggetti», gruppo Guardaroba.');
        cambia(await aggiungiVoce(quale, nome));
      });
      nuovo.replaceWith(r); r.querySelector('input').focus();
    };
  }
  function rigaNuovo(quale, fai) {
    const r = el('div', 'cnuovo'), i = el('input'), b = el('button', '', 'Aggiungi'), nota = el('p', 'nota');
    i.type = 'text'; i.maxLength = 40; i.autocomplete = 'off'; i.enterKeyHint = 'done';
    i.placeholder = quale === 'gruppi' ? 'Nome del gruppo' : 'Nome del posto'; i.setAttribute('aria-label', i.placeholder);
    b.type = 'button'; b.dataset.t = 'aggiungi-' + quale;
    const vai = async () => {
      const nome = pulisci(i.value, 40);
      if (!norm(nome)) { nota.textContent = 'Scrivi un nome.'; i.focus(); return; }
      b.disabled = true;
      try { await fai(nome); } catch (e) { nota.textContent = e.message; } finally { b.disabled = false; }
    };
    b.onclick = vai;
    i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (!b.disabled) vai(); } };
    r.append(i, b, nota);
    return r;
  }
  // Aggiunge un nome all'elenco (se c'e' gia' usa quello) e restituisce come e' scritto.
  async function aggiungiVoce(quale, nome) {
    await ricarica();
    const gia = elenco(quale).find(v => uguali(v, nome));
    if (gia) return gia;
    if (uguali(nome, SENZA_GRUPPO) || uguali(nome, SENZA_POSTO)) throw new Error('Questo nome lo usa già l\'app: scegline un altro.');
    await Dati.aggiungiLayout([rigaElenco(quale, elencoSalvato(quale).concat(nome))]);
    await ricarica();
    return nome;
  }

  // ---------- AGGIUNGI OGGETTI: si scrive il nome e si preme Invio, gruppo e posto restano scelti
  let ultimo = { gruppo: '', posto: '', tipo: '' };
  try { const u = JSON.parse(localStorage.getItem(LS) || '{}'); for (const k of Object.keys(ultimo)) if (typeof u[k] === 'string') ultimo[k] = u[k]; } catch (e) {}
  const ricordaUltimo = () => { try { localStorage.setItem(LS, JSON.stringify(ultimo)); } catch (e) {} };
  let appena = [];                 // id aggiunti da quando l'app e' aperta, dal piu' recente
  let coda = Promise.resolve();    // si puo' scrivere il prossimo mentre si salva quello prima

  // Il tipo di vestito si capisce dal nome («felpa nera»); si puo' sempre cambiare con un tocco.
  const TIPI_DAL_NOME = [[/\b(pantaloncin|shorts?|bermuda)/, 'Pantaloncini'], [/\b(pantalon|jeans|tut[ae]\b|cargo)/, 'Pantaloni'], [/\b(felp)/, 'Felpa'],
    [/\b(maglion|cardigan|pullover|dolcevita)/, 'Maglione'], [/\b(giacc|giubb|cappott|piumin|k-?way|smanicat)/, 'Giacca'], [/\b(scarp|sneaker|stival|ciabatt|sandal)/, 'Scarpe'],
    [/\b(camici)/, 'Camicia'], [/\b(magli[ae]|magliett|t-?shirt|polo|canott)/, 'Maglia'], [/\b(mutand|boxer|calz|slip|pigiam)/, 'Intimo e calze'],
    [/\b(cintur|cappell|berrett|sciarp|guant|orologi|occhial|cravatt|zain|bors)/, 'Accessorio']];
  function tipoDalNome(nome) { const t = String(nome).toLowerCase(), r = TIPI_DAL_NOME.find(x => x[0].test(t)); return r ? r[1] : ''; }

  function disegnaScelte() {
    const cambia = campo => v => {
      ultimo[campo] = v;
      if (campo === 'gruppo' && eGuardaroba(v) && !ultimo.posto) ultimo.posto = elenco('posti').find(p => uguali(p, 'Armadio')) || '';
      ricordaUltimo(); disegnaScelte();
    };
    scelta($('aGruppi'), 'gruppi', ultimo.gruppo, cambia('gruppo'));
    scelta($('aPosti'), 'posti', ultimo.posto, cambia('posto'));
    const vest = eGuardaroba(ultimo.gruppo);
    $('aTipoBox').hidden = !vest;
    if (vest) disegnaTipi();
    $('aSalva').textContent = ultimo.gruppo || ultimo.posto ? 'Salva in ' + [ultimo.gruppo, ultimo.posto].filter(Boolean).join(' · ') : 'Salva';
    $('aGuida').hidden = !!(ultimo.gruppo && ultimo.posto);
  }
  function disegnaTipi() {
    const t = $('aTipi'); t.innerHTML = '';
    for (const nome of Guardaroba.TIPI) {
      const si = nome === (ultimo.tipo || 'Altro');
      const b = nonTogliereTastiera(el('button', 'chip' + (si ? ' on' : ''), nome));
      b.type = 'button'; b.dataset.t = 'scegli-tipo'; b.setAttribute('aria-pressed', si ? 'true' : 'false');
      b.onclick = () => { ultimo.tipo = nome; tipoToccato = true; ricordaUltimo(); disegnaTipi(); };
      t.appendChild(b);
    }
  }
  let tipoToccato = false; // scelto a mano per il nome che si sta scrivendo: il nome non lo cambia piu'

  function esito(testo, tasto, azione, avviso) {
    const box = $('aEsito'); box.innerHTML = '';
    if (!testo) return;
    const r = el('div', 'banner aesito' + (avviso ? '' : ' ok')); r.appendChild(el('span', '', testo));
    if (tasto) { const b = nonTogliereTastiera(el('button', '', tasto)); b.type = 'button'; b.dataset.t = 'aggiungi-' + norm(tasto).split(' ')[0]; b.onclick = azione; r.appendChild(b); }
    box.appendChild(r);
  }

  function salvaNuovo() {
    const nome = pulisci($('aNome').value);
    $('aNome').focus({ preventScroll: true }); window.scrollTo(0, 0); // il campo resta sotto gli occhi, non dietro al titolo
    if (!norm(nome)) { esito('Scrivi prima il nome.', '', null, true); return; }
    const cosa = { nome, gruppo: ultimo.gruppo, posto: ultimo.posto, tipo: ultimo.tipo || 'Altro' };
    $('aNome').value = ''; tipoToccato = false;
    metti(cosa);
  }
  function metti(cosa, anchese) {
    coda = coda.then(() => registra(cosa, anchese)).catch(e => {
      Misura.errore('catalogo-salva');
      if (!$('aNome').value) $('aNome').value = cosa.nome; // quello che ha scritto non si perde
      esito('Non ho salvato «' + cosa.nome + '»: ' + ((e && e.message) || 'riprova.'), 'Riprova', () => { if ($('aNome').value === cosa.nome) $('aNome').value = ''; metti(cosa, anchese); }, true);
    });
    return coda;
  }
  async function registra(cosa, anchese) {
    await ricarica();
    const vest = eGuardaroba(cosa.gruppo);
    const stessi = tutto().filter(x => uguali(x.nome, cosa.nome));
    const doppio = stessi.find(x => vest ? x.che === 'vestito' : x.che === 'oggetto' && uguali(valoreOggetto(x.o, 'gruppi'), cosa.gruppo) && uguali(valoreOggetto(x.o, 'posti'), cosa.posto));
    if (doppio && !anchese) { esito('«' + cosa.nome + '» c\'è già qui. Non l\'ho aggiunto di nuovo.', 'Aggiungi lo stesso', () => { esito(''); metti(cosa, true); }, true); return; }
    const id = CP.nuovoId();
    if (vest) await Dati.aggiungiVestiti([Guardaroba.evento('nuovo', id, { nome: cosa.nome, categoria: cosa.tipo, situazione: 'armadio', luogo: cosa.posto || CP.ZONA_VUOTA, foto: '' })]);
    else await Dati.aggiungiEventi([CP.nuovoEvento('nuovo', id, cosa.nome, cosa.posto || CP.ZONA_VUOTA, 'a mano', '', undefined, { gruppo: cosa.gruppo })]);
    appena.unshift(id);
    await ricarica();
    disegnaAppena();
    Misura.completa();
    const altrove = stessi.find(x => x !== doppio);
    esito('Salvato: ' + cosa.nome + (altrove ? ' (ne hai già uno: ' + altrove.posto + ')' : ''), 'Annulla', () => {
      coda = coda.then(async () => {
        if (vest) await Dati.aggiungiVestiti([Guardaroba.evento('tolto', id)]);
        else { await ricarica(); await Dati.aggiungiEventi([CP.togli(eventi, id)].filter(Boolean)); }
        await ricarica(); disegnaAppena(); esito('Annullato: ' + cosa.nome);
      }).catch(e => esito(e.message, '', null, true));
    });
  }
  function disegnaAppena() {
    const box = $('aAppena'); box.innerHTML = '';
    const mappa = new Map(tutto().map(x => [x.id, x]));
    const lista = appena.map(id => mappa.get(id)).filter(Boolean);
    if (!lista.length) return;
    box.appendChild(el('h3', 'num', 'Appena aggiunti: ' + lista.length));
    const ul = el('ul', 'l'); lista.slice(0, 15).forEach(x => ul.appendChild(riga(x, x.gruppo + ' · ' + x.posto))); box.appendChild(ul);
    const b = el('button', '', 'Vedi tutti i miei oggetti'); b.dataset.t = 'aggiungi-vedi'; b.onclick = () => { $('cerca').value = ''; apri('dove'); };
    box.appendChild(b);
  }
  async function caricaAggiungi() {
    try {
      await ricarica();
      // un gruppo o un posto tolto dall'elenco non resta scelto
      for (const [campo, quale] of [['gruppo', 'gruppi'], ['posto', 'posti']]) if (ultimo[campo]) ultimo[campo] = elenco(quale).find(v => uguali(v, ultimo[campo])) || '';
      esito(''); disegnaScelte(); disegnaAppena();
      if (ultimo.gruppo && ultimo.posto) $('aNome').focus({ preventScroll: true });
    } catch (e) { messaggio($('aEsito'), e.message); }
  }
  // Apre la pagina con un gruppo gia' scelto (dal Guardaroba) o con un nome gia' scritto (da una ricerca senza risultati).
  function apriAggiungi(opz) {
    opz = opz || {};
    if (opz.gruppo) {
      if (eGuardaroba(opz.gruppo) && !eGuardaroba(ultimo.gruppo)) ultimo.posto = elenco('posti').find(p => uguali(p, 'Armadio')) || ultimo.posto;
      ultimo.gruppo = opz.gruppo; ricordaUltimo();
    }
    if (opz.nome) $('aNome').value = pulisci(opz.nome);
    apri('aggiungi');
  }
  $('aSalva').onclick = salvaNuovo;
  nonTogliereTastiera($('aSalva'));
  $('aNome').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); salvaNuovo(); } });
  $('aNome').addEventListener('input', () => {
    if (!eGuardaroba(ultimo.gruppo)) return;
    if (!$('aNome').value) tipoToccato = false;
    const t = tipoToccato ? '' : tipoDalNome($('aNome').value);
    if (t && t !== ultimo.tipo) { ultimo.tipo = t; ricordaUltimo(); disegnaTipi(); }
  });

  // ---------- I MIEI OGGETTI: ricerca, per gruppo o per posto
  let vista = 'gruppo';
  try { if (localStorage.getItem('cp-vista') === 'posto') vista = 'posto'; } catch (e) {}
  const aperte = new Set();

  function riga(x, sotto) {
    const li = el('li', 'tocca origa'), t = el('div', 'gtesto');
    t.append(el('div', 'oggetto', x.nome), el('div', 'info', sotto + (x.extra ? ' · ' + x.extra : '')));
    if (x.o) {
      const dove = Mobili.luogo(x.o, stanzaSt);
      if (x.o.mobile && dove && !uguali(dove, x.o.zona)) t.appendChild(el('div', 'info', dove)); // es. «Armadio › cassetto 1»
      if (x.o.stato) t.appendChild(el('div', 'info', Mobili.descriviStato(x.o, stanzaSt)));
    }
    li.append(t, el('span', 'freccia', '›'));
    li.setAttribute('role', 'button'); li.tabIndex = 0;
    li.onclick = () => x.che === 'vestito' ? Guardaroba.modifica(x.id) : apriScheda(x.o);
    li.onkeydown = e => { if (e.key === 'Enter') li.onclick(); };
    return li;
  }
  function disegna() {
    const box = $('elenco'), seg = $('oVista');
    seg.innerHTML = ''; box.innerHTML = '';
    const tutte = tutto(), domanda = $('cerca').value.trim();
    seg.hidden = !tutte.length; $('oNuovo').hidden = !tutte.length;
    if (!tutte.length) {
      statoVuoto(box, '📝', 'Non c\'è ancora niente. Scrivi il nome, scegli gruppo e posto: fatto.', 'Aggiungi oggetti', () => apriAggiungi());
      return;
    }
    for (const [k, nome] of [['gruppo', 'Per gruppo'], ['posto', 'Per posto']]) {
      const b = el('button', vista === k ? 'on' : '', nome); b.dataset.t = 'vista-' + k; b.setAttribute('aria-pressed', vista === k ? 'true' : 'false');
      b.onclick = () => { vista = k; try { localStorage.setItem('cp-vista', k); } catch (e) {} disegna(); };
      seg.appendChild(b);
    }
    const trovati = domanda ? CP.cerca(tutte.map(x => ({ nome: x.nome, zona: x.gruppo + ' ' + x.posto + ' ' + x.extra, x })), domanda).map(r => r.x) : tutte;
    if (!trovati.length) {
      statoVuoto(box, '🔎', 'Non trovo «' + domanda + '». Prova un\'altra parola, o aggiungilo.', 'Aggiungi «' + domanda.slice(0, 24) + '»', () => apriAggiungi({ nome: domanda }), true);
      return;
    }
    box.appendChild(el('p', 'nota num', trovati.length + (trovati.length === 1 ? ' cosa' : ' cose')));
    const ordine = elenco(vista === 'gruppo' ? 'gruppi' : 'posti').map(norm), sezioni = new Map();
    for (const x of trovati) { const k = x[vista]; if (!sezioni.has(k)) sezioni.set(k, []); sezioni.get(k).push(x); }
    const posizione = k => { const i = ordine.indexOf(norm(k)); return i < 0 ? 9999 : i; };
    const altra = vista === 'gruppo' ? 'posto' : 'gruppo';
    for (const [nome, lista] of Array.from(sezioni).sort((a, b) => posizione(a[0]) - posizione(b[0]) || perNome(a[0], b[0]))) {
      const d = el('details', 'det osez'), s = el('summary', '', nome), chiave = vista + ':' + norm(nome);
      s.appendChild(el('span', 'pill num', String(lista.length)));
      d.appendChild(s);
      // le righe si disegnano solo aprendo la sezione: con tanti oggetti l'elenco resta veloce
      const riempi = () => { if (d.querySelector('ul')) return; const ul = el('ul', 'l'); lista.sort((a, b) => perNome(a.nome, b.nome)).forEach(x => ul.appendChild(riga(x, x[altra]))); d.appendChild(ul); };
      if (domanda || trovati.length <= 12 || aperte.has(chiave)) { d.open = true; riempi(); }
      s.onclick = () => { if (d.open) aperte.delete(chiave); else { aperte.add(chiave); riempi(); } };
      box.appendChild(d);
    }
  }
  async function carica() {
    try { await ricarica(); disegna(); mostraAvvisi(); } catch (e) { messaggio($('elenco'), e.message); }
  }
  async function aggiorna() {
    if (corrente === 'dove') await carica();
    else if (corrente === 'aggiungi') { await ricarica(); disegnaAppena(); }
  }
  $('cerca').addEventListener('input', disegna);
  $('oNuovo').onclick = () => apriAggiungi();

  // ---------- scheda di un oggetto: nome, gruppo, posto
  let scheda = null, occupato = false;
  function apriScheda(o) {
    scheda = { o, gruppo: valoreOggetto(o, 'gruppi'), posto: valoreOggetto(o, 'posti') };
    $('ofNome').value = o.nome; $('ofEsito').textContent = '';
    $('ofInfo').textContent = 'Aggiornato ' + data(o.aggiornato) + (o.spostamenti ? ' · spostato ' + o.spostamenti + (o.spostamenti === 1 ? ' volta' : ' volte') : '');
    $('ofStoria').open = false;
    const ul = $('ofRighe'); ul.innerHTML = '';
    eventi.filter(e => e.oggetto === o.id).reverse().forEach(e => ul.appendChild(rigaEvento(e)));
    disegnaScheda();
    $('oScheda').hidden = false; $('ofCorpo').scrollTop = 0;
  }
  function disegnaScheda() {
    if (!scheda) return;
    scelta($('ofGruppi'), 'gruppi', scheda.gruppo, v => { if (scheda) { scheda.gruppo = v; disegnaScheda(); } }, { senzaGuardaroba: true });
    scelta($('ofPosti'), 'posti', scheda.posto, v => { if (scheda) { scheda.posto = v; disegnaScheda(); } });
  }
  function chiudiScheda() { $('oScheda').hidden = true; scheda = null; }
  async function conScheda(lavoro) {
    if (!scheda || occupato) return;
    occupato = true;
    try { await lavoro(scheda); } catch (e) { Misura.errore('salva-oggetto'); $('ofEsito').textContent = e.message; }
    finally { occupato = false; }
  }
  const annullaOggetto = (prima, id) => async () => { await rimettiOggetti(prima, [id]); await aggiorna(); };
  $('ofSalva').onclick = () => conScheda(async s => {
    const nome = pulisci($('ofNome').value) || s.o.nome;
    const spostato = !uguali(s.posto, valoreOggetto(s.o, 'posti'));
    if (!spostato && nome === s.o.nome && uguali(s.gruppo, valoreOggetto(s.o, 'gruppi'))) { chiudiScheda(); return; }
    const prima = fotoMemoria();
    const extra = { gruppo: s.gruppo };
    if (!spostato && s.o.mobile) { extra.mobile = s.o.mobile; extra.parte = s.o.parte || ''; }
    await Dati.aggiungiEventi([CP.nuovoEvento(spostato ? 'spostato' : 'corretto', s.o.id, nome, spostato ? s.posto || CP.ZONA_VUOTA : s.o.zona, 'a mano', '', undefined, extra)]);
    chiudiScheda(); await aggiorna();
    Avviso.mostra('Salvato: ' + nome, annullaOggetto(prima, s.o.id));
  });
  $('ofTogli').onclick = () => conScheda(async s => {
    const prima = fotoMemoria(), ev = CP.togli(eventi, s.o.id);
    if (ev) await Dati.aggiungiEventi([ev]);
    chiudiScheda(); await aggiorna();
    Avviso.mostra('«' + s.o.nome + '» tolto dall\'elenco', annullaOggetto(prima, s.o.id));
  });
  $('ofChiudi').onclick = chiudiScheda;
  $('ofNome').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('ofSalva').click(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('oScheda').hidden) chiudiScheda(); });

  // ---------- GRUPPI E POSTI: aggiungi, rinomina, togli
  let inModifica = ''; // 'gruppi:lego'
  const quanti = (quale, nome) => oggetti().filter(o => uguali(valoreOggetto(o, quale), nome)).length +
    (quale === 'posti' ? vestiti().filter(v => uguali(postoVestito(v), nome)).length : eGuardaroba(nome) ? vestiti().length : 0);

  // nuovo = '' vuol dire togliere: gli oggetti restano, senza gruppo o «da sistemare». Tutto in un colpo solo, o niente.
  async function cambiaVoce(quale, vecchio, nuovo) {
    await ricarica();
    const prima = fotoMemoria(), elencoPrima = elencoSalvato(quale);
    const ogg = oggetti().filter(o => uguali(valoreOggetto(o, quale), vecchio));
    const ves = quale === 'posti' ? vestiti().filter(v => uguali(postoVestito(v), vecchio)) : [];
    const ora = CP.adesso();
    const stessoNome = nuovo && uguali(vecchio, nuovo);
    const righe = stessoNome ? [] : ogg.map(o => {
      const extra = quale === 'gruppi' ? { gruppo: nuovo } : {};
      if (o.mobile && (quale === 'gruppi' || nuovo)) { extra.mobile = o.mobile; extra.parte = o.parte || ''; }
      return CP.nuovoEvento('corretto', o.id, o.nome, quale === 'posti' ? nuovo || CP.ZONA_VUOTA : o.zona, 'a mano', quale === 'gruppi' ? 'gruppo cambiato' : 'posto cambiato', ora, extra);
    });
    const righeV = stessoNome ? [] : ves.map(v => Guardaroba.evento('modifica', v.id, { luogo: nuovo || CP.ZONA_VUOTA }));
    const voci = [];
    for (const v of elencoPrima.some(x => uguali(x, vecchio)) ? elencoPrima : elencoPrima.concat(vecchio)) {
      const n = uguali(v, vecchio) ? nuovo : v;
      if (n && !voci.some(x => uguali(x, n))) voci.push(n);
    }
    await Dati.aggiungiInsieme({ eventi: righe, vestiti: righeV, layout: [rigaElenco(quale, voci)] });
    const campo = quale === 'gruppi' ? 'gruppo' : 'posto';
    const sceltoPrima = ultimo[campo];
    if (uguali(ultimo[campo], vecchio)) { ultimo[campo] = nuovo; ricordaUltimo(); }
    inModifica = '';
    await ricarica(); disegnaElenchi();
    Avviso.mostra(nuovo ? 'Salvato: ' + nuovo : 'Tolto: ' + vecchio, async () => {
      await Dati.aggiungiInsieme({ layout: [rigaElenco(quale, elencoPrima)], vestiti: ves.length && !stessoNome ? ves.map(v => Guardaroba.evento('modifica', v.id, { luogo: postoVestito(v) })) : [] });
      await rimettiOggetti(prima, righe.map(r => r.oggetto));
      ultimo[campo] = sceltoPrima; ricordaUltimo();
      if (corrente === 'elenchi') disegnaElenchi(); else await aggiorna();
    });
  }
  // Primo tocco: spiega cosa succede. Secondo tocco: lo fa.
  function dueTocchi(b, testo, fai) {
    if (b.dataset.armato !== testo) { b.dataset.armato = testo; b.textContent = testo; return; }
    fai();
  }
  function disegnaElenchi() {
    for (const [quale, box] of [['gruppi', $('eGruppi')], ['posti', $('ePosti')]]) {
      box.innerHTML = '';
      const voci = elenco(quale), uno = quale === 'gruppi' ? 'gruppo' : 'posto';
      for (const nome of voci) {
        const n = quanti(quale, nome), chiave = quale + ':' + norm(nome), fisso = quale === 'gruppi' && eGuardaroba(nome);
        const r = el('button', 'riga', nome); r.dataset.t = 'elenchi-' + uno; r.appendChild(el('span', 'num', fisso ? n + ' · fisso' : n + ' ›'));
        r.disabled = fisso;
        r.onclick = () => { inModifica = inModifica === chiave ? '' : chiave; disegnaElenchi(); const i = $('eModifica'); if (i) i.focus(); };
        box.appendChild(r);
        if (inModifica !== chiave) continue;
        const c = el('div', 'emodifica'), i = el('input'), nota = el('p', 'nota'), az = el('div', 'gdue');
        i.type = 'text'; i.id = 'eModifica'; i.maxLength = 40; i.value = nome; i.setAttribute('aria-label', 'Nuovo nome'); i.autocomplete = 'off'; i.enterKeyHint = 'done';
        const s = el('button', '', 'Salva il nome'), t = el('button', 'ko', 'Togli'); s.dataset.t = 'elenchi-rinomina'; t.dataset.t = 'elenchi-togli';
        const prova = async fn => { if (occupato) return; occupato = true; try { await fn(); } catch (e) { nota.textContent = e.message; } finally { occupato = false; } };
        s.onclick = () => {
          const nuovo = pulisci(i.value, 40);
          if (!norm(nuovo)) { nota.textContent = 'Scrivi un nome.'; return; }
          if (nuovo === nome) { inModifica = ''; disegnaElenchi(); return; }
          if (uguali(nuovo, SENZA_GRUPPO) || uguali(nuovo, SENZA_POSTO) || (quale === 'gruppi' && eGuardaroba(nuovo))) { nota.textContent = 'Questo nome lo usa già l\'app: scegline un altro.'; return; }
          const gia = voci.find(v => uguali(v, nuovo) && !uguali(v, nome));
          if (gia) dueTocchi(s, 'C\'è già: tocca ancora per unirli', () => prova(() => cambiaVoce(quale, nome, gia)));
          else prova(() => cambiaVoce(quale, nome, nuovo));
        };
        i.oninput = () => { s.textContent = 'Salva il nome'; delete s.dataset.armato; nota.textContent = ''; };
        i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); s.click(); } };
        t.onclick = () => {
          if (!n) { prova(() => cambiaVoce(quale, nome, '')); return; }
          nota.textContent = (n === 1 ? 'La cosa che c\'è dentro non si cancella: resta ' : 'Le ' + n + ' cose che ci sono dentro non si cancellano: restano ') + (quale === 'gruppi' ? 'senza gruppo.' : 'da sistemare.');
          dueTocchi(t, 'Tocca ancora per togliere', () => prova(() => cambiaVoce(quale, nome, '')));
        };
        az.append(s, t); c.append(i, nota, az); box.appendChild(c);
      }
      box.appendChild(rigaNuovo(quale, async nome => {
        const messo = await aggiungiVoce(quale, nome); disegnaElenchi(); Avviso.mostra('C\'è: ' + messo);
      }));
    }
  }
  async function caricaElenchi() {
    inModifica = '';
    try { await ricarica(); disegnaElenchi(); } catch (e) { messaggio($('eGruppi'), e.message); }
  }

  g.Catalogo = { carica, caricaAggiungi, caricaElenchi, apriAggiungi, aggiorna, elenco, scelta, tutto, postoVestito, GUARDAROBA };
})(typeof globalThis !== 'undefined' ? globalThis : this);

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
    const nuovo = el('button', 'chip', quale === 'gruppi' ? '+ Nuovo gruppo' : '+ Nuovo posto'); nuovo.type = 'button'; nuovo.dataset.t = 'nuovo-' + quale;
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
    let avvisato = ''; // lo stesso nome nell'altra lista di solito e' uno sbaglio: si chiede una volta
    const vai = async () => {
      const nome = pulisci(i.value, 40);
      if (!norm(nome)) { nota.textContent = 'Scrivi un nome.'; i.focus(); return; }
      const altra = quale === 'gruppi' ? 'posti' : 'gruppi';
      if (avvisato !== norm(nome) && elenco(altra).some(v => uguali(v, nome)) && !elenco(quale).some(v => uguali(v, nome))) {
        avvisato = norm(nome);
        nota.textContent = '«' + nome + '» è già tra i ' + altra + '. Se lo vuoi anche tra i ' + quale + ', tocca ancora «Aggiungi».';
        return;
      }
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
    if (opz.posto) { ultimo.posto = elenco('posti').find(p => uguali(p, opz.posto)) || ultimo.posto; ricordaUltimo(); }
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
    tastoCompleta($('oCompleta')); $('oCompleta').hidden = !!domanda;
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
    else if (corrente === 'etichetta') await Etichette.caricaScheda();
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
    const righeNumero = quale === 'posti' ? Etichette.righeRinomina(vecchio, nuovo) : []; // il numero dell'etichetta segue il posto
    await Dati.aggiungiInsieme({ eventi: righe, vestiti: righeV, layout: [rigaElenco(quale, voci)].concat(righeNumero) });
    const campo = quale === 'gruppi' ? 'gruppo' : 'posto';
    const sceltoPrima = ultimo[campo];
    if (uguali(ultimo[campo], vecchio)) { ultimo[campo] = nuovo; ricordaUltimo(); }
    inModifica = '';
    await ricarica(); disegnaElenchi();
    Avviso.mostra(nuovo ? 'Salvato: ' + nuovo : 'Tolto: ' + vecchio, async () => {
      await Dati.aggiungiInsieme({ layout: [rigaElenco(quale, elencoPrima)].concat(righeNumero.length ? Etichette.righeRinomina(nuovo, vecchio) : []), vestiti: ves.length && !stessoNome ? ves.map(v => Guardaroba.evento('modifica', v.id, { luogo: postoVestito(v) })) : [] });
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
    tastoCompleta($('eCompleta'));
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

  // ---------- GRUPPI E POSTI SCAMBIATI: i nomi spuntati cambiano lista tutti insieme, con i loro oggetti
  const spuntati = { gruppi: new Set(), posti: new Set() };
  // Solo conti, non scrive niente. Per ogni oggetto:
  // - gruppo e posto tutti e due sbagliati: si scambiano; - uno sbagliato e l'altro vuoto: passa dall'altra parte;
  // - uno sbagliato e l'altro giusto: quello giusto resta, l'altro si svuota (il nome di prima resta scritto nello storico).
  function calcolaScambio() {
    const sb = (quale, nome) => !!nome && spuntati[quale].has(norm(nome));
    const eventiNuovi = [], vestitiNuovi = [], vestitiPrima = [], conti = { sistemati: 0, senzaGruppo: 0, senzaPosto: 0 };
    const ora = CP.adesso();
    for (const o of oggetti()) {
      const g0 = valoreOggetto(o, 'gruppi'), p0 = valoreOggetto(o, 'posti'), gNo = sb('gruppi', g0), pNo = sb('posti', p0);
      if (!gNo && !pNo) continue;
      const g1 = pNo && (gNo || !g0) ? p0 : gNo ? '' : g0, p1 = gNo && (pNo || !p0) ? g0 : pNo ? '' : p0;
      if (!g1) conti.senzaGruppo++; else if (!p1) conti.senzaPosto++; else conti.sistemati++;
      const nota = [gNo && 'gruppo ' + g0, pNo && 'posto ' + p0].filter(Boolean).join(', ');
      const extra = { gruppo: g1 };
      if (uguali(p0, p1) && o.mobile) { extra.mobile = o.mobile; extra.parte = o.parte || ''; }
      eventiNuovi.push(CP.nuovoEvento('corretto', o.id, o.nome, uguali(p0, p1) ? o.zona : p1 || CP.ZONA_VUOTA, 'a mano', 'era: ' + nota, ora, extra));
    }
    for (const v of vestiti()) if (sb('posti', postoVestito(v))) { // il gruppo di un vestito e' sempre Guardaroba
      conti.senzaPosto++;
      vestitiNuovi.push(Guardaroba.evento('modifica', v.id, { luogo: CP.ZONA_VUOTA }));
      vestitiPrima.push([v.id, postoVestito(v)]);
    }
    const liste = {};
    for (const [da, a] of [['gruppi', 'posti'], ['posti', 'gruppi']]) {
      const arrivano = elenco(a).filter(v => sb(a, v));
      liste[da] = elencoSalvato(da).filter(v => !sb(da, v));
      for (const v of arrivano) if (!liste[da].some(x => uguali(x, v))) liste[da].push(v);
    }
    return { eventiNuovi, vestitiNuovi, vestitiPrima, conti, liste };
  }
  function disegnaScambia() {
    for (const [quale, box] of [['gruppi', $('sGruppi')], ['posti', $('sPosti')]]) {
      box.innerHTML = '';
      for (const nome of elenco(quale)) {
        if (eGuardaroba(nome)) continue; // gruppo fisso dei vestiti: non si scambia
        const r = el('label', 'riga sriga'), c = el('input'); c.type = 'checkbox'; c.checked = spuntati[quale].has(norm(nome)); c.dataset.nome = nome;
        c.onchange = () => { if (c.checked) spuntati[quale].add(norm(nome)); else spuntati[quale].delete(norm(nome)); anteprimaScambio(); };
        const n = quanti(quale, nome);
        r.append(c, el('b', '', nome), el('span', 'num', n + (n === 1 ? ' cosa' : ' cose')));
        box.appendChild(r);
      }
    }
    anteprimaScambio();
  }
  function anteprimaScambio() {
    const n = spuntati.gruppi.size + spuntati.posti.size;
    $('sBarra').hidden = !n;
    if (!n) return;
    const c = calcolaScambio().conti, pezzi = [];
    if (c.sistemati) pezzi.push(c.sistemati + (c.sistemati === 1 ? ' cosa va' : ' cose vanno') + ' a posto');
    if (c.senzaGruppo) pezzi.push(c.senzaGruppo + (c.senzaGruppo === 1 ? ' resta' : ' restano') + ' senza gruppo');
    if (c.senzaPosto) pezzi.push(c.senzaPosto + (c.senzaPosto === 1 ? ' resta' : ' restano') + ' senza posto');
    $('sAnteprima').textContent = pezzi.length ? pezzi.join(', ') + '. Non si cancella niente.' : 'Dentro non c\'è ancora niente: cambia solo la lista.';
    $('sSposta').textContent = 'Sposta ' + (n === 1 ? '1 nome' : n + ' nomi');
  }
  $('sSposta').onclick = async () => {
    if (occupato || !(spuntati.gruppi.size + spuntati.posti.size)) return;
    occupato = true;
    try {
      await ricarica();
      const prima = fotoMemoria(), listePrima = { gruppi: elencoSalvato('gruppi'), posti: elencoSalvato('posti') }, s = calcolaScambio();
      const ultimoPrima = Object.assign({}, ultimo);
      await Dati.aggiungiInsieme({ eventi: s.eventiNuovi, vestiti: s.vestitiNuovi, layout: [rigaElenco('gruppi', s.liste.gruppi), rigaElenco('posti', s.liste.posti)] });
      if (spuntati.gruppi.has(norm(ultimo.gruppo))) ultimo.gruppo = '';
      if (spuntati.posti.has(norm(ultimo.posto))) ultimo.posto = '';
      ricordaUltimo();
      spuntati.gruppi.clear(); spuntati.posti.clear();
      apri('elenchi', true);
      Avviso.mostra('Spostati. Gli oggetti ci sono tutti.', async () => {
        await Dati.aggiungiInsieme({ layout: [rigaElenco('gruppi', listePrima.gruppi), rigaElenco('posti', listePrima.posti)], vestiti: s.vestitiPrima.map(([id, luogo]) => Guardaroba.evento('modifica', id, { luogo })) });
        await rimettiOggetti(prima, s.eventiNuovi.map(e => e.oggetto));
        ultimo = ultimoPrima; ricordaUltimo();
        if (corrente === 'elenchi') disegnaElenchi(); else await aggiorna();
      });
    } catch (e) { Misura.errore('scambia'); $('sAnteprima').textContent = e.message; }
    finally { occupato = false; }
  };
  async function caricaScambia() {
    spuntati.gruppi.clear(); spuntati.posti.clear();
    try { await ricarica(); disegnaScambia(); } catch (e) { messaggio($('sGruppi'), e.message); }
  }

  // ---------- DA COMPLETARE: cose senza gruppo o senza posto, sistemate anche tante insieme
  const incomplete = () => tutto().filter(x => x.gruppo === SENZA_GRUPPO || x.posto === SENZA_POSTO);
  function tastoCompleta(box) {
    box.innerHTML = '';
    const lista = incomplete();
    if (!lista.length) return;
    const b = el('button', 'gpersi'); b.dataset.pag = 'completa'; b.dataset.t = 'da-completare';
    b.append(el('b', '', 'Da completare: ' + lista.length), el('span', '', 'Senza gruppo o senza posto. Tocca per sistemarle.'));
    box.appendChild(b);
  }
  let scelte = new Set(), metto = { gruppo: '', posto: '' };
  // Si riempie solo quello che manca: un gruppo o un posto gia' scritto non si tocca.
  const manca = x => ({ gruppo: x.gruppo === SENZA_GRUPPO ? metto.gruppo : '', posto: x.posto === SENZA_POSTO ? metto.posto : '' });
  function disegnaCompleta() {
    const lista = incomplete().sort((a, b) => perNome(a.nome, b.nome));
    scelte = new Set(lista.filter(x => scelte.has(x.id)).map(x => x.id));
    $('cVuoto').innerHTML = ''; $('cTutto').hidden = !lista.length;
    if (!lista.length) { statoVuoto($('cVuoto'), '✅', 'Tutto ha un gruppo e un posto.', 'Vedi i miei oggetti', () => { $('cerca').value = ''; apri('dove'); }); return; }
    const tutte = scelte.size === lista.length;
    $('cTutti').textContent = tutte ? 'Togli la scelta' : 'Scegli tutte (' + lista.length + ')';
    $('cTutti').onclick = () => { scelte = new Set(tutte ? [] : lista.map(x => x.id)); disegnaCompleta(); };
    const box = $('cElenco'); box.innerHTML = '';
    for (const x of lista) {
      const r = el('label', 'riga sriga'), c = el('input'), t = el('div', 'gtesto'); c.type = 'checkbox'; c.checked = scelte.has(x.id);
      c.onchange = () => { if (c.checked) scelte.add(x.id); else scelte.delete(x.id); disegnaCompleta(); };
      // cosa c'era scritto prima dello scambio: aiuta a ricordare dove va
      const note = eventi.filter(e => e.oggetto === x.id && String(e.nota || '').startsWith('era: ')).map(e => e.nota.slice(5));
      const era = note.length ? ' · era: ' + Array.from(new Set(note)).join(', ') : '';
      t.append(el('div', 'oggetto', x.nome), el('div', 'info', x.gruppo + ' · ' + x.posto + era));
      r.append(c, t); box.appendChild(r);
    }
    scelta($('cGruppi'), 'gruppi', metto.gruppo, v => { metto.gruppo = metto.gruppo === v ? '' : v; disegnaCompleta(); }, { senzaGuardaroba: true });
    scelta($('cPosti'), 'posti', metto.posto, v => { metto.posto = metto.posto === v ? '' : v; disegnaCompleta(); });
    const n = lista.filter(x => scelte.has(x.id) && (manca(x).gruppo || manca(x).posto)).length;
    $('cBarra').hidden = !(scelte.size && (metto.gruppo || metto.posto));
    $('cSalva').disabled = !n;
    $('cSalva').textContent = !n ? 'Quello che manca è altro' : 'Metti ' + n + ' in ' + [metto.gruppo, metto.posto].filter(Boolean).join(' · ');
  }
  $('cSalva').onclick = async () => {
    if (occupato) return;
    occupato = true;
    try {
      await ricarica();
      const prima = fotoMemoria(), ev = [], ves = [], vesPrima = [];
      for (const x of incomplete()) {
        if (!scelte.has(x.id)) continue;
        const m = manca(x);
        if (!m.gruppo && !m.posto) continue;
        if (x.che === 'vestito') { ves.push(Guardaroba.evento('modifica', x.id, { luogo: m.posto })); vesPrima.push(x.id); continue; }
        const extra = { gruppo: m.gruppo || valoreOggetto(x.o, 'gruppi') };
        if (!m.posto && x.o.mobile) { extra.mobile = x.o.mobile; extra.parte = x.o.parte || ''; }
        ev.push(CP.nuovoEvento(m.posto ? 'spostato' : 'corretto', x.id, x.o.nome, m.posto || x.o.zona, 'a mano', '', undefined, extra));
      }
      if (!ev.length && !ves.length) return;
      await Dati.aggiungiInsieme({ eventi: ev, vestiti: ves });
      scelte.clear(); metto = { gruppo: '', posto: '' };
      await ricarica(); disegnaCompleta(); window.scrollTo(0, 0);
      const n = ev.length + ves.length;
      Avviso.mostra(n === 1 ? 'Sistemata 1 cosa' : 'Sistemate ' + n + ' cose', async () => {
        if (vesPrima.length) await Dati.aggiungiVestiti(vesPrima.map(id => Guardaroba.evento('modifica', id, { luogo: CP.ZONA_VUOTA })));
        await rimettiOggetti(prima, ev.map(e => e.oggetto));
        if (corrente === 'completa') disegnaCompleta(); else await aggiorna();
      });
    } catch (e) { Misura.errore('completa'); Avviso.mostra(e.message); }
    finally { occupato = false; }
  };
  async function caricaCompleta() {
    scelte.clear(); metto = { gruppo: '', posto: '' };
    try { await ricarica(); disegnaCompleta(); } catch (e) { messaggio($('cVuoto'), e.message); }
  }

  g.Catalogo = { caricaScambia, caricaCompleta, carica, caricaAggiungi, caricaElenchi, apriAggiungi, aggiorna, elenco, scelta, tutto, riga, postoVestito, GUARDAROBA };
})(typeof globalThis !== 'undefined' ? globalThis : this);

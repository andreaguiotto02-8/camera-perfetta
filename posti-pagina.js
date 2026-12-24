'use strict';
/*
 * Camera Perfetta - pagina «Posti e settori»: i settori (lego, modellini, altro...), i posti dentro ai settori
 * (armadio, mensola alta...) e cosa c'e' dentro ogni posto. Si apre da Altro.
 *
 * Usa le funzioni di app.js (el, messaggio, ricarica, memoria, Dati) e la logica di posti.js.
 * LINEA ROSSA: niente si cancella. Togliere un posto pieno richiede il si' di Otto e lascia gli oggetti
 * nell'elenco Dov'è? (vengono solo scollegati dal posto, con una riga in piu' nello storico).
 */
const Posti = (function () {
  let righe = [];          // tutte le righe dei posti (si aggiungono soltanto)
  let lista = { settori: [], posti: [], dove: {} };
  let selezionato = '';    // posto aperto nel dettaglio
  let confermaTogli = false; // il posto e' pieno: chiede il si' prima di toglierlo
  let occupato = false;

  const oggettiVivi = () => memoria.filter(o => o.presente);

  async function carica() {
    try {
      await ricarica();
      righe = await Dati.posti();
      disegna();
    } catch (e) { messaggio($('pElenco'), e.message || 'Non riesco a leggere i posti.'); }
  }

  function ricalcola() { lista = PostiLogica.calcola(righe, memoria); }

  // Un solo salvataggio alla volta; ogni salvataggio e' solo aggiunta di righe.
  async function scrivi(nuove, dopo) {
    if (occupato) return;
    occupato = true;
    try {
      await Dati.aggiungiPosti(nuove);
      await ricarica();
      righe = await Dati.posti();
      if (dopo) dopo();
      disegna();
    } catch (e) {
      messaggio($('pEsito'), (e && e.message) || 'Qualcosa è andato storto. Riprova.');
    } finally { occupato = false; }
  }

  function esito(testo, bene) { messaggio($('pEsito'), testo, bene); }

  // ---------- disegno
  function disegna() {
    ricalcola();
    const elenco = $('pElenco'), dett = $('pDettaglio');
    elenco.innerHTML = '';
    dett.innerHTML = '';
    if (selezionato && !lista.posti.some(p => p.id === selezionato)) { selezionato = ''; confermaTogli = false; }
    aggiornaScelte();
    if (!lista.settori.length) {
      elenco.appendChild(el('p', 'nota', 'Non hai ancora nessun settore. Scrivine uno qui sopra: per esempio «Lego», «Modellini» o «Altro».'));
      return;
    }
    for (const s of lista.settori) elenco.appendChild(cardSettore(s));
    if (selezionato) dett.appendChild(dettaglio(lista.posti.find(p => p.id === selezionato)));
  }

  function aggiornaScelte() {
    const sel = $('pSettoreDi');
    const prima = sel.value;
    sel.innerHTML = '';
    for (const s of lista.settori) { const o = el('option', '', s.nome); o.value = s.id; sel.appendChild(o); }
    if (lista.settori.some(s => s.id === prima)) sel.value = prima;
    $('pNuovoPosto').disabled = !lista.settori.length;
    $('pAggiungiPosto').disabled = !lista.settori.length;
  }

  function cardSettore(s) {
    const c = el('div', 'card');
    const testa = el('div', 'titolo-parte');
    const posti = lista.posti.filter(p => p.settore === s.id);
    testa.append(el('span', '', s.nome), el('span', 'pill', posti.length + (posti.length === 1 ? ' posto' : ' posti')));
    c.appendChild(testa);
    if (!posti.length) {
      const b = el('button', 'ko', 'Togli questo settore');
      b.dataset.t = 'posti-togli-settore';
      b.onclick = () => togliSettore(s.id);
      c.append(el('p', 'nota', 'Nessun posto dentro. Puoi toglierlo.'), b);
    }
    for (const p of posti) {
      const r = el('button', 'riga');
      r.dataset.t = 'posti-apri-posto';
      r.textContent = p.nome;
      const n = el('span', 'mu num', p.oggetti.length ? p.oggetti.length + (p.oggetti.length === 1 ? ' oggetto' : ' oggetti') : 'vuoto');
      r.appendChild(n);
      r.onclick = () => { selezionato = p.id; confermaTogli = false; esito(''); disegna(); window.scrollTo(0, 0); };
      c.appendChild(r);
    }
    return c;
  }

  function dettaglio(p) {
    const c = el('div', 'card');
    const s = lista.settori.find(x => x.id === p.settore);
    c.appendChild(el('h2', '', p.nome));
    c.appendChild(el('p', 'sotto', 'Settore: ' + (s ? s.nome : '—')));
    const ul = el('ul', 'l');
    if (!p.oggetti.length) ul.appendChild(el('li', 'mu', 'Dentro non c\'è ancora niente.'));
    for (const id of p.oggetti) {
      const o = memoria.find(x => x.id === id);
      if (!o) continue;
      const li = el('li', '');
      li.appendChild(el('span', 'oggetto', o.nome));
      const b = el('button', '', 'Togli dal posto');
      b.dataset.t = 'posti-togli-oggetto';
      b.onclick = () => togliDaPosto(id);
      li.appendChild(b);
      ul.appendChild(li);
    }
    c.appendChild(ul);

    // Mettere dentro: solo oggetti ancora nell'elenco.
    const liberi = oggettiVivi().filter(o => lista.dove[o.id] !== p.id);
    if (liberi.length) {
      const riga = el('div', 'riga-parte');
      const sel = el('select');
      sel.setAttribute('aria-label', 'Scegli un oggetto da mettere qui');
      for (const o of liberi) {
        const dove = lista.dove[o.id] ? ' (ora in un altro posto)' : '';
        const op = el('option', '', o.nome + dove); op.value = o.id; sel.appendChild(op);
      }
      const b = el('button', 'pri', 'Metti qui');
      b.dataset.t = 'posti-metti-oggetto';
      b.onclick = () => mettiQui(p.id, sel.value);
      riga.append(sel, b);
      c.appendChild(riga);
    } else if (!oggettiVivi().length) {
      c.appendChild(el('p', 'nota', 'Prima aggiungi gli oggetti in Dov\'è? o con «Fai una foto».'));
    }

    // Togliere il posto. Se e' pieno, prima chiede il si'.
    const azioni = el('div', 'az');
    if (!confermaTogli) {
      const b = el('button', 'ko', 'Togli questo posto');
      b.dataset.t = 'posti-togli-posto';
      b.onclick = () => { if (p.oggetti.length) { confermaTogli = true; disegna(); } else togliPosto(p.id, false); };
      azioni.appendChild(b);
    } else {
      const quanti = p.oggetti.length === 1 ? 'un oggetto' : p.oggetti.length + ' oggetti';
      const avviso = el('div', 'banner', 'Dentro ci sono ' + quanti + '. Il posto sparisce, ma gli oggetti restano in Dov\'è? (solo non più qui). Confermi?');
      const si = el('button', 'ko', 'Sì, toglilo');
      si.dataset.t = 'posti-conferma-togli';
      si.onclick = () => togliPosto(p.id, true);
      const no = el('button', '', 'No');
      no.dataset.t = 'posti-annulla-togli';
      no.onclick = () => { confermaTogli = false; disegna(); };
      azioni.appendChild(avviso);
      avviso.appendChild(el('div', 'az')).append(si, no);
    }
    c.appendChild(azioni);
    const chiudi = el('button', '', 'Chiudi');
    chiudi.dataset.t = 'posti-chiudi';
    chiudi.onclick = () => { selezionato = ''; confermaTogli = false; disegna(); };
    c.appendChild(chiudi);
    return c;
  }

  // ---------- azioni (ognuna aggiunge righe e basta)
  async function aggiungiSettore() {
    try {
      ricalcola();
      const ev = PostiLogica.nuovoSettore(lista, $('pNuovoSettore').value);
      $('pNuovoSettore').value = '';
      await scrivi([ev], () => esito('Settore «' + ev.nome + '» aggiunto.', true));
    } catch (e) { esito(e.message); }
  }
  async function aggiungiPosto() {
    try {
      ricalcola();
      const ev = PostiLogica.nuovoPosto(lista, $('pNuovoPosto').value, $('pSettoreDi').value);
      $('pNuovoPosto').value = '';
      await scrivi([ev], () => esito('Posto «' + ev.nome + '» aggiunto.', true));
    } catch (e) { esito(e.message); }
  }
  async function togliSettore(id) {
    try {
      ricalcola();
      const nuove = PostiLogica.togliSettore(lista, id);
      await scrivi(nuove, () => esito('Settore tolto (resta nello storico).', true));
    } catch (e) { esito(e.message); }
  }
  async function togliPosto(id, confermato) {
    try {
      ricalcola();
      const nuove = PostiLogica.togliPosto(lista, id, confermato);
      selezionato = ''; confermaTogli = false;
      await scrivi(nuove, () => esito('Posto tolto (resta nello storico).', true));
    } catch (e) { esito(e.message); }
  }
  async function mettiQui(idPosto, idOggetto) {
    try {
      ricalcola();
      const nuove = PostiLogica.metti(lista, idOggetto, idPosto);
      const nome = (memoria.find(o => o.id === idOggetto) || {}).nome || 'L\'oggetto';
      await scrivi(nuove, () => esito(nome + ' messo nel posto.', true));
    } catch (e) { esito(e.message); }
  }
  async function togliDaPosto(idOggetto) {
    try {
      ricalcola();
      const nuove = PostiLogica.togliDaPosto(lista, idOggetto);
      const nome = (memoria.find(o => o.id === idOggetto) || {}).nome || 'L\'oggetto';
      await scrivi(nuove, () => esito(nome + ' tolto dal posto.', true));
    } catch (e) { esito(e.message); }
  }

  $('pAggiungiSettore').addEventListener('click', aggiungiSettore);
  $('pAggiungiPosto').addEventListener('click', aggiungiPosto);
  $('pNuovoSettore').addEventListener('keydown', e => { if (e.key === 'Enter') aggiungiSettore(); });
  $('pNuovoPosto').addEventListener('keydown', e => { if (e.key === 'Enter') aggiungiPosto(); });

  return { carica };
})();

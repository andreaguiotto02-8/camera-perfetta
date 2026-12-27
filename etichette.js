'use strict';
/*
 * Camera Perfetta - ETICHETTE per scatole, cassetti e ripiani (2.3.0).
 * Ogni posto puo' avere un numero corto (S1, S2...) e un codice QR da inquadrare. Due modi, a scelta di Otto per ogni posto:
 *  - foglio di etichette da stampare (codice + numero + nome);
 *  - senza stampare: il numero si scrive a pennarello e in Home si cerca (es. «S3»).
 * Il codice contiene solo l'indirizzo dell'app e il numero: mai nomi, foto o dati personali.
 * I numeri sono una riga di tipo «elenco» nell'archivio della pianta (come gruppi e posti): entrano nella copia scaricata,
 * nel ripristino e in «Ricomincia da capo». Si AGGIUNGE e basta: un numero dato non cambia e non si riusa mai.
 */
(function (g) {
  const ELENCO = 'etichette';
  const URL_PUBBLICO = 'https://andreaguiotto02-8.github.io/camera-perfetta/';
  const uguali = (a, b) => norm(a) === norm(b);
  const perNome = (a, b) => a.localeCompare(b, 'it', { numeric: true });

  const eCodice = t => /^s\s?\d{1,3}$/i.test(String(t || '').trim());
  const pulisciCodice = t => String(t || '').replace(/\s+/g, '').toUpperCase();

  // ---------- numeri dati ai posti (vale l'ultima riga scritta)
  function voci() {
    let ultima = null;
    for (const e of layout) if (e.tipo === 'elenco' && e.dati && e.dati.elenco === ELENCO && Array.isArray(e.dati.voci) && (!ultima || String(e.quando) >= String(ultima.quando))) ultima = e;
    if (!ultima) return [];
    const out = [];
    for (const v of ultima.dati.voci) {
      const i = String(v).indexOf('|'); if (i < 1) continue;
      const codice = pulisciCodice(v.slice(0, i)), nome = String(v.slice(i + 1)).replace(/\s+/g, ' ').trim().slice(0, 40);
      if (eCodice(codice) && nome && !out.some(x => x.codice === codice)) out.push({ codice, nome });
    }
    return out;
  }
  const codiceDi = nome => { const v = voci().find(x => uguali(x.nome, nome)); return v ? v.codice : ''; };
  const postoDi = codice => { const v = voci().find(x => x.codice === pulisciCodice(codice)); return v ? v.nome : ''; };
  const prossimo = () => voci().reduce((m, x) => Math.max(m, parseInt(x.codice.slice(1), 10) || 0), 0) + 1;
  const rigaVoci = lista => Mobili.eventoLayout('elenco', '', { elenco: ELENCO, voci: lista.map(x => x.codice + '|' + x.nome) });

  // Da' un numero ai posti che non ce l'hanno (una sola scrittura). Restituisce il numero di ognuno.
  async function assegna(nomi) {
    await ricarica();
    const lista = voci().slice(), nuovi = [];
    for (const nome of nomi) {
      if (lista.some(x => uguali(x.nome, nome))) continue;
      const n = lista.reduce((m, x) => Math.max(m, parseInt(x.codice.slice(1), 10) || 0), 0) + 1;
      const v = { codice: 'S' + n, nome }; lista.push(v); nuovi.push(v);
    }
    if (nuovi.length) { await Dati.aggiungiLayout([rigaVoci(lista)]); await ricarica(); }
    return nuovi;
  }
  // Se un posto cambia nome, il suo numero lo segue. Restituisce le righe da scrivere insieme al cambio (vuoto se non serve).
  function righeRinomina(vecchio, nuovo) {
    if (!nuovo || uguali(vecchio, nuovo)) return [];
    const lista = voci();
    if (!lista.some(x => uguali(x.nome, vecchio))) return [];
    return [rigaVoci(lista.map(x => uguali(x.nome, vecchio) ? { codice: x.codice, nome: nuovo } : x))];
  }

  // ---------- indirizzo scritto nel codice QR
  function indirizzo(codice) {
    let base = URL_PUBBLICO;
    try { if (location.protocol === 'https:') base = new URL('./', location.href).href; } catch (e) {}
    return base + '?e=' + encodeURIComponent(codice);
  }
  function codiceDaUrl() {
    try { const c = pulisciCodice(new URLSearchParams(location.search).get('e')); return eCodice(c) ? c : ''; } catch (e) { return ''; }
  }
  function pulisciUrl() { try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {} }

  // ---------- elenco dei posti con il loro numero
  const quanti = nome => Catalogo.tutto().filter(x => uguali(x.posto, nome)).length;
  async function caricaLista() {
    const box = $('etElenco');
    try { await ricarica(); } catch (e) { messaggio(box, e.message); return; }
    box.innerHTML = '';
    const posti = Catalogo.elenco('posti');
    $('etFoglio').hidden = !posti.length;
    if (!posti.length) { statoVuoto(box, '🏷️', 'Non ci sono ancora posti. Aggiungi un posto (scatola, cassetto, ripiano) e poi gli dai un numero.', 'Cambia gruppi e posti', () => apri('elenchi')); return; }
    for (const nome of posti) {
      const cod = codiceDi(nome), n = quanti(nome);
      const r = el('button', 'riga', nome); r.dataset.t = 'etichette-posto';
      r.appendChild(el('span', 'num', (cod ? cod + ' · ' : '') + n + ' ›'));
      r.onclick = () => mostra(nome);
      box.appendChild(r);
    }
  }

  // ---------- un posto: numero grande, codice, cosa c'e' dentro
  let attuale = '';
  async function mostra(nome) {
    try { await assegna([nome]); } catch (e) { Avviso.mostra(e.message); return; }
    attuale = nome; apri('etichetta');
  }
  async function apriCodice(codice) {
    try { await ricarica(); } catch (e) { return false; }
    const nome = postoDi(codice);
    if (!nome) return false;
    attuale = nome; apri('etichetta');
    return true;
  }
  async function caricaScheda() {
    const box = $('etScheda');
    try { await ricarica(); } catch (e) { messaggio(box, e.message); return; }
    box.innerHTML = '';
    if (!attuale) { apri('etichette', true); return; }
    // se il posto ha cambiato nome da un'altra parte, il numero lo ritrova
    const cod = codiceDi(attuale);
    if (!cod) { statoVuoto(box, '🏷️', 'Questo posto non c\'è più nell\'elenco.', 'Torna alle etichette', () => apri('etichette')); return; }
    const c = el('div', 'et-carta');
    const qr = el('div', 'et-qr'); qr.innerHTML = QR.svg(indirizzo(cod), { etichetta: 'Codice di ' + cod });
    c.append(qr, el('div', 'et-codice', cod), el('div', 'et-nome', attuale));
    box.appendChild(c);
    box.appendChild(el('p', 'nota', 'Scrivi «' + cod + '» a pennarello sulla scatola, oppure stampa il codice e attaccalo. In Home scrivi «' + cod + '» e tocca Cerca: si apre questa pagina.'));
    const az = el('div', 'azioni-pagina');
    const stampa = el('button', 'pri', 'Stampa questa etichetta'); stampa.dataset.t = 'etichetta-stampa';
    stampa.onclick = () => stampaFoglio([attuale]);
    const aggiungi = el('button', '', 'Aggiungi qui'); aggiungi.dataset.t = 'etichetta-aggiungi';
    aggiungi.onclick = () => Catalogo.apriAggiungi({ posto: attuale });
    az.append(stampa, aggiungi); box.appendChild(az);
    const dentro = Catalogo.tutto().filter(x => uguali(x.posto, attuale)).sort((a, b) => perNome(a.nome, b.nome));
    box.appendChild(el('h2', 'num', dentro.length ? 'Dentro: ' + dentro.length : 'Dentro'));
    if (!dentro.length) box.appendChild(el('p', 'nota', 'Qui dentro non c\'è ancora niente. Tocca «Aggiungi qui».'));
    else { const ul = el('ul', 'l'); dentro.forEach(x => ul.appendChild(Catalogo.riga(x, x.gruppo))); box.appendChild(ul); }
    box.appendChild(el('p', 'nota', 'Per togliere una cosa o spostarla, toccala.'));
  }

  // ---------- foglio da stampare (carta normale, 3 etichette per riga)
  async function stampaFoglio(nomi) {
    try {
      await assegna(nomi);
      const box = $('etFoglioStampa'); box.innerHTML = '';
      for (const nome of nomi) {
        const cod = codiceDi(nome); if (!cod) continue;
        const cella = el('div', 'et-cella'), q = el('div', 'et-qr');
        q.innerHTML = QR.svg(indirizzo(cod), { etichetta: 'Codice di ' + cod });
        cella.append(q, el('div', 'et-codice', cod), el('div', 'et-nome', nome));
        box.appendChild(cella);
      }
      document.body.classList.add('stampa-etichette');
      const fine = () => { document.body.classList.remove('stampa-etichette'); window.removeEventListener('afterprint', fine); };
      window.addEventListener('afterprint', fine);
      setTimeout(() => { try { window.print(); } catch (e) { fine(); } }, 60);
    } catch (e) { Avviso.mostra((e && e.message) || 'Non sono riuscito a preparare il foglio.'); }
  }
  $('etFoglio').onclick = () => stampaFoglio(Catalogo.elenco('posti'));

  g.Etichette = { eCodice, pulisciCodice, voci, codiceDi, postoDi, assegna, righeRinomina, indirizzo, codiceDaUrl, pulisciUrl, caricaLista, caricaScheda, apriCodice, stampaFoglio, prossimo };
})(typeof globalThis !== 'undefined' ? globalThis : this);

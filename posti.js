'use strict';
/*
 * Camera Perfetta - la parte che ragiona su «Posti e settori» (nessun accesso a rete o archivio: si puo' provare a parte).
 *
 * Settori = gruppi (es. "lego", "modellini", "altro"). Posti = dove si mettono le cose (es. "armadio", "mensola alta").
 * Un oggetto sta al massimo in un posto alla volta. Tutto e' una lista di eventi a cui si AGGIUNGE soltanto.
 *
 * LINEA ROSSA: qui dentro nessuna funzione toglie, accorcia o riscrive eventi. "Togliere" un settore o un posto
 * aggiunge una riga "tolto" (reversibile). Togliere un posto ancora PIENO richiede il si' di Otto
 * (confermato): senza, la funzione si rifiuta. Le funzioni restituiscono solo gli eventi NUOVI da aggiungere.
 */
(function (g) {
  const CP = g.CP || (typeof require !== 'undefined' ? require('./logica.js') : null);
  const norm = CP.normalizza;

  function nuovo(tipo, campi, ora) {
    return Object.assign({ id: CP.nuovoId(), quando: ora || CP.adesso(), tipo }, campi);
  }
  const pulisci = (t, lung) => String(t == null ? '' : t).replace(/\s+/g, ' ').trim().slice(0, lung || 40);

  // Ricostruisce settori, posti e chi sta dove, rileggendo tutti gli eventi in ordine di tempo.
  // statoOggetti (facoltativo): elenco di calcolaStato(); serve a sapere quali oggetti sono ancora nell'elenco.
  function calcola(eventi, statoOggetti) {
    const ord = (eventi || []).filter(Boolean).map((e, i) => ({ e, q: String(e.quando || ''), i }))
      .sort((a, b) => a.q < b.q ? -1 : a.q > b.q ? 1 : a.i - b.i).map(x => x.e);
    const settori = new Map(), posti = new Map(), dove = new Map();
    for (const e of ord) {
      if (e.tipo === 'settore') settori.set(String(e.id), { id: String(e.id), nome: String(e.nome || ''), attivo: true });
      else if (e.tipo === 'settore-tolto' && settori.has(String(e.oggetto))) settori.get(String(e.oggetto)).attivo = false;
      else if (e.tipo === 'posto') posti.set(String(e.id), { id: String(e.id), nome: String(e.nome || ''), settore: String(e.settore || ''), attivo: true });
      else if (e.tipo === 'posto-tolto' && posti.has(String(e.oggetto))) posti.get(String(e.oggetto)).attivo = false;
      else if (e.tipo === 'in-posto') dove.set(String(e.oggetto), String(e.posto));
      else if (e.tipo === 'fuori-posto' && dove.get(String(e.oggetto)) === String(e.posto)) dove.delete(String(e.oggetto));
    }
    const vivi = statoOggetti ? new Set(statoOggetti.filter(o => o.presente).map(o => o.id)) : null;
    for (const p of posti.values()) {
      p.oggetti = [];
      for (const [obj, pid] of dove) if (pid === p.id && (!vivi || vivi.has(obj))) p.oggetti.push(obj);
    }
    // un posto o settore tolto non si vede piu' (ma resta nello storico)
    return {
      settori: Array.from(settori.values()).filter(s => s.attivo),
      posti: Array.from(posti.values()).filter(p => p.attivo && settori.has(p.settore) && settori.get(p.settore).attivo),
      dove: Object.fromEntries(dove)
    };
  }

  function nomeLibero(lista, nome, settore) {
    const k = norm(nome);
    return !lista.some(x => norm(x.nome) === k && (settore === undefined || x.settore === settore));
  }

  // Nuovo settore. Restituisce l'evento da aggiungere.
  function nuovoSettore(lista, nome, ora) {
    const n = pulisci(nome);
    if (!n) throw new Error('Scrivi il nome del settore.');
    if (!nomeLibero(lista.settori, n)) throw new Error('C\'è già un settore con questo nome.');
    return nuovo('settore', { nome: n, oggetto: '', posto: '', settore: '' }, ora);
  }

  // Nuovo posto dentro un settore esistente.
  function nuovoPosto(lista, nome, idSettore, ora) {
    const n = pulisci(nome);
    if (!n) throw new Error('Scrivi il nome del posto.');
    if (!lista.settori.some(s => s.id === String(idSettore))) throw new Error('Scegli prima un settore.');
    if (!nomeLibero(lista.posti, n, String(idSettore))) throw new Error('C\'è già un posto con questo nome in questo settore.');
    return nuovo('posto', { nome: n, settore: String(idSettore), oggetto: '', posto: '' }, ora);
  }

  // Togliere un settore: solo se non ha posti attivi (altrimenti prima si tolgono i posti, con il si' di Otto).
  function togliSettore(lista, idSettore, ora) {
    if (!lista.settori.some(s => s.id === String(idSettore))) throw new Error('Questo settore non c\'è più.');
    if (lista.posti.some(p => p.settore === String(idSettore))) throw new Error('Il settore ha ancora dei posti: toglili prima.');
    return [nuovo('settore-tolto', { oggetto: String(idSettore), nome: '', settore: '', posto: '' }, ora)];
  }

  // Togliere un posto. Se ci sono oggetti dentro serve il si' di Otto (confermato): allora gli oggetti
  // vengono solo "scollegati" (restano nell'elenco Dov'è?), con una riga per ciascuno.
  function togliPosto(lista, idPosto, confermato, ora) {
    const p = lista.posti.find(x => x.id === String(idPosto));
    if (!p) throw new Error('Questo posto non c\'è più.');
    if (p.oggetti.length && !confermato) throw new Error('Il posto è pieno: conferma prima di toglierlo.');
    const out = [nuovo('posto-tolto', { oggetto: p.id, nome: p.nome, settore: p.settore, posto: '', confermato: String(confermato || '') }, ora)];
    for (const obj of p.oggetti) out.push(nuovo('fuori-posto', { oggetto: obj, posto: p.id, nome: '', settore: '' }, ora));
    return out;
  }

  // Mettere un oggetto in un posto: se stava gia' in un altro, prima si scollega da quello.
  function metti(lista, idOggetto, idPosto, ora) {
    const p = lista.posti.find(x => x.id === String(idPosto));
    if (!p) throw new Error('Scegli un posto che esiste.');
    const out = [];
    const prima = lista.dove[String(idOggetto)];
    if (prima === p.id) return out; // gia' li': niente da fare
    if (prima) out.push(nuovo('fuori-posto', { oggetto: String(idOggetto), posto: prima, nome: '', settore: '' }, ora));
    out.push(nuovo('in-posto', { oggetto: String(idOggetto), posto: p.id, nome: '', settore: '' }, ora));
    return out;
  }

  function togliDaPosto(lista, idOggetto, ora) {
    const prima = lista.dove[String(idOggetto)];
    if (!prima) return [];
    return [nuovo('fuori-posto', { oggetto: String(idOggetto), posto: prima, nome: '', settore: '' }, ora)];
  }

  // Dove si trova un oggetto: nome del posto e del settore, oppure ''.
  function postoDi(lista, idOggetto) {
    const p = lista.posti.find(x => x.oggetti.includes(String(idOggetto)));
    if (!p) return null;
    const s = lista.settori.find(x => x.id === p.settore);
    return { posto: p, settore: s || null };
  }

  // Ripristino da una copia: solo le righe che MANCANO (confronto per id). Non toglie mai nulla.
  function mancantiDaCopia(presenti, copia) {
    const gia = new Set((presenti || []).map(e => String(e.id)));
    const visti = new Set(), out = [];
    for (const e of (copia && Array.isArray(copia.posti) ? copia.posti : [])) {
      if (!e || !e.id || !e.tipo) continue;
      const id = String(e.id);
      if (gia.has(id) || visti.has(id)) continue;
      visti.add(id);
      out.push(Object.assign({}, e, { id }));
    }
    return out;
  }

  const PostiLogica = { calcola, nuovoSettore, nuovoPosto, togliSettore, togliPosto, metti, togliDaPosto, postoDi, mancantiDaCopia };
  if (typeof module !== 'undefined' && module.exports) module.exports = PostiLogica; else g.PostiLogica = PostiLogica;
})(typeof globalThis !== 'undefined' ? globalThis : this);

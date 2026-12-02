'use strict';
/*
 * Camera Perfetta - la memoria SUL TELEFONO (archivio del browser, solo di questa app).
 * LINEA ROSSA: gli eventi dello storico entrano solo con "add": qui dentro non c'e' nessun put/delete/clear
 * sullo storico. Prima della prima modifica di ogni giorno resta una copia intera del giorno (in 'copie').
 * Le foto non vengono mai salvate. Nessun dato va su internet tranne le foto/frasi mandate a Gemini.
 */
(function (g) {
  const NOME_DB = 'camera-perfetta';
  const LS_COPIA = 'cp-ultima-copia';
  let dbPronto = null;

  function apri() {
    if (dbPronto) return dbPronto;
    dbPronto = new Promise((ok, ko) => {
      const r = indexedDB.open(NOME_DB, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        const ev = db.createObjectStore('eventi', { autoIncrement: true });
        ev.createIndex('id', 'id', { unique: true });
        db.createObjectStore('piano');            // chiave 'corrente'
        db.createObjectStore('pianiVecchi', { autoIncrement: true });
        db.createObjectStore('copie', { keyPath: 'giorno' });
      };
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { dbPronto = null; ko(new Error("Non riesco ad aprire la memoria del telefono. Chiudi e riapri l'app.")); };
    });
    return dbPronto;
  }

  const richiesta = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const fineTransazione = t => new Promise((ok, ko) => { t.oncomplete = () => ok(); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error('annullato')); });

  async function eventi() {
    const db = await apri();
    return richiesta(db.transaction('eventi').objectStore('eventi').getAll());
  }

  async function leggiPiano() {
    const db = await apri();
    return (await richiesta(db.transaction('piano').objectStore('piano').get('corrente'))) || null;
  }

  async function pianiVecchi() {
    const db = await apri();
    return richiesta(db.transaction('pianiVecchi').objectStore('pianiVecchi').getAll());
  }

  function oggi() { return CP.adesso().slice(0, 10); }

  async function copiaCompleta() {
    return { app: 'camera-perfetta', versione: g.CP_VERSIONE || '', creata: CP.adesso(),
      eventi: await eventi(), piano: await leggiPiano(), pianiVecchi: await pianiVecchi() };
  }

  // Copia intera del giorno, fatta prima della prima modifica di oggi (una al giorno, mai cancellata).
  async function copiaDelGiorno() {
    const db = await apri();
    const giorno = oggi();
    const c = await richiesta(db.transaction('copie').objectStore('copie').get(giorno));
    if (c) return;
    const ev = await eventi();
    if (!ev.length) return;
    const copia = await copiaCompleta(); // prima si prepara la copia, poi si apre la scrittura
    const t = db.transaction('copie', 'readwrite');
    t.objectStore('copie').add({ giorno, creata: CP.adesso(), copia });
    try { await fineTransazione(t); } catch (e) { /* esiste gia': va bene */ }
  }

  // UNICA via per scrivere nello storico: aggiunge eventi in coda, tutti insieme o nessuno.
  async function aggiungiEventi(lista) {
    lista = (lista || []).filter(Boolean);
    if (!lista.length) return 0;
    await copiaDelGiorno();
    const db = await apri();
    const t = db.transaction('eventi', 'readwrite');
    const s = t.objectStore('eventi');
    for (const e of lista) s.add(e);
    await fineTransazione(t);
    return lista.length;
  }

  async function salvaPiano(piano) {
    const db = await apri();
    const vecchio = await leggiPiano();
    const t = db.transaction(['piano', 'pianiVecchi'], 'readwrite');
    if (vecchio && piano !== vecchio) t.objectStore('pianiVecchi').add(Object.assign({ archiviato: CP.adesso() }, vecchio));
    t.objectStore('piano').put(piano, 'corrente');
    await fineTransazione(t);
  }

  // Aggiorna lo stato dei passi del piano senza archiviarlo come "vecchio".
  async function aggiornaPiano(piano) {
    const db = await apri();
    const t = db.transaction('piano', 'readwrite');
    t.objectStore('piano').put(piano, 'corrente');
    await fineTransazione(t);
  }

  async function numeroCopieGiorno() {
    const db = await apri();
    return richiesta(db.transaction('copie').objectStore('copie').count());
  }

  // Chiede al telefono di non cancellare la memoria dell'app da solo (se non puo', pazienza).
  async function chiediMemoriaStabile() {
    try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) {}
    return false;
  }

  const ultimaCopiaScaricata = () => { try { return localStorage.getItem(LS_COPIA) || ''; } catch (e) { return ''; } };
  const segnaCopiaScaricata = () => { try { localStorage.setItem(LS_COPIA, CP.adesso()); } catch (e) {} };

  g.Dati = { eventi, leggiPiano, pianiVecchi, copiaCompleta, aggiungiEventi, salvaPiano, aggiornaPiano, numeroCopieGiorno,
    chiediMemoriaStabile, ultimaCopiaScaricata, segnaCopiaScaricata };
})(typeof globalThis !== 'undefined' ? globalThis : this);

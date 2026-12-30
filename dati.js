'use strict';
/*
 * Camera Perfetta - la memoria SUL TELEFONO (archivio del browser, solo di questa app).
 * LINEA ROSSA: gli eventi dello storico entrano solo con "add": qui dentro non c'e' nessun put/delete/clear
 * sullo storico. Prima della prima modifica di ogni giorno resta una copia intera del giorno (in 'copie').
 * Escono dal telefono solo le foto/frasi mandate a Gemini e la copia automatica nell'archivio privato (archivio.js).
 * Ogni scrittura riuscita avvisa g.Archivio.presto(), che manda la copia poco dopo.
 */
(function (g) {
  const NOME_DB = 'camera-perfetta';
  const LS_COPIA = 'cp-ultima-copia';
  let dbPronto = null;

  function apri() {
    if (dbPronto) return dbPronto;
    dbPronto = new Promise((ok, ko) => {
      const r = indexedDB.open(NOME_DB, 3);
      r.onupgradeneeded = () => {
        // Versione 1 (oggetti, piano, copie) e versione 2 (pianta e mobili): chi aveva gia' la 1 conserva tutto, si aggiunge solo "layout".
        const db = r.result;
        if (!db.objectStoreNames.contains('eventi')) {
          const ev = db.createObjectStore('eventi', { autoIncrement: true });
          ev.createIndex('id', 'id', { unique: true });
        }
        if (!db.objectStoreNames.contains('piano')) db.createObjectStore('piano');            // chiave 'corrente'
        if (!db.objectStoreNames.contains('pianiVecchi')) db.createObjectStore('pianiVecchi', { autoIncrement: true });
        if (!db.objectStoreNames.contains('copie')) db.createObjectStore('copie', { keyPath: 'giorno' });
        if (!db.objectStoreNames.contains('layout')) {
          const ly = db.createObjectStore('layout', { autoIncrement: true });
          ly.createIndex('id', 'id', { unique: true });
        }
        // Versione 3 (guardaroba): si aggiungono solo due contenitori nuovi, il resto non si tocca.
        if (!db.objectStoreNames.contains('guardaroba')) {
          const gr = db.createObjectStore('guardaroba', { autoIncrement: true });
          gr.createIndex('id', 'id', { unique: true });
        }
        if (!db.objectStoreNames.contains('fotoVestiti')) db.createObjectStore('fotoVestiti', { keyPath: 'id' });
      };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbPronto = null; }; ok(r.result); };
      r.onerror = () => { dbPronto = null; ko(new Error("Non riesco ad aprire la memoria del telefono. Chiudi e riapri l'app.")); };
    });
    return dbPronto;
  }

  const richiesta = r => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
  const fineTransazione = t => new Promise((ok, ko) => { t.oncomplete = () => { ok(); if (g.Archivio) g.Archivio.presto(); }; t.onerror = () => ko(t.error); t.onabort = () => ko(t.error || new Error('annullato')); });

  async function eventi() {
    const db = await apri();
    return richiesta(db.transaction('eventi').objectStore('eventi').getAll());
  }

  // Pianta e mobili: anche questi sono eventi, si aggiungono soltanto.
  async function layout() {
    const db = await apri();
    return richiesta(db.transaction('layout').objectStore('layout').getAll());
  }

  // Guardaroba: righe che si aggiungono soltanto; le foto stanno a parte.
  async function vestiti() {
    const db = await apri();
    return richiesta(db.transaction('guardaroba').objectStore('guardaroba').getAll());
  }
  async function fotoVestiti() {
    const db = await apri();
    return richiesta(db.transaction('fotoVestiti').objectStore('fotoVestiti').getAll());
  }
  async function aggiungiVestiti(lista, foto) {
    lista = (lista || []).filter(Boolean);
    foto = foto || [];
    if (!lista.length && !foto.length) return 0;
    await copiaDelGiorno();
    const db = await apri();
    const t = db.transaction(['guardaroba', 'fotoVestiti'], 'readwrite');
    for (const e of lista) t.objectStore('guardaroba').add(e);
    for (const f of foto) t.objectStore('fotoVestiti').add(f);
    await fineTransazione(t);
    return lista.length;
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

  // conFoto: le foto dei vestiti entrano nella copia che si scarica, non in quella di ogni giorno (peserebbe).
  async function copiaCompleta(conFoto) {
    const c = { app: 'camera-perfetta', versione: g.CP_VERSIONE || '', creata: CP.adesso(),
      eventi: await eventi(), layout: await layout(), guardaroba: await vestiti(), piano: await leggiPiano(), pianiVecchi: await pianiVecchi() };
    if (conFoto) c.fotoVestiti = await fotoVestiti();
    return c;
  }

  // Copia intera del giorno, fatta prima della prima modifica di oggi (una al giorno, mai cancellata).
  async function copiaDelGiorno() {
    const db = await apri();
    const giorno = oggi();
    const c = await richiesta(db.transaction('copie').objectStore('copie').get(giorno));
    if (c) return;
    const ev = await eventi();
    if (!ev.length && !(await layout()).length && !(await vestiti()).length) return;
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

  // UNICA via per scrivere nella pianta: aggiunge eventi in coda, tutti insieme o nessuno.
  async function aggiungiLayout(lista) {
    lista = (lista || []).filter(Boolean);
    if (!lista.length) return 0;
    await copiaDelGiorno();
    const db = await apri();
    const t = db.transaction('layout', 'readwrite');
    const s = t.objectStore('layout');
    for (const e of lista) s.add(e);
    await fineTransazione(t);
    return lista.length;
  }

  // Oggetti, vestiti ed elenchi in un colpo solo (rinominare un gruppo o un posto): o si salva tutto o niente.
  async function aggiungiInsieme(righe) {
    const dove = [['eventi', righe.eventi], ['guardaroba', righe.vestiti], ['layout', righe.layout]].filter(x => x[1] && x[1].length);
    if (!dove.length) return;
    await copiaDelGiorno();
    const db = await apri();
    const t = db.transaction(dove.map(x => x[0]), 'readwrite');
    for (const [nome, lista] of dove) for (const e of lista) t.objectStore(nome).add(e);
    await fineTransazione(t);
  }

  async function salvaPiano(piano) {
    const db = await apri();
    const vecchio = await leggiPiano();
    const t = db.transaction(['piano', 'pianiVecchi'], 'readwrite');
    if (vecchio && piano !== vecchio) t.objectStore('pianiVecchi').add(Object.assign({ archiviato: CP.adesso() }, vecchio));
    t.objectStore('piano').put(piano, 'corrente');
    await fineTransazione(t);
  }

  // Piani già finiti, da una copia: si aggiungono solo quelli che mancano.
  async function rimettiPianiVecchi(lista) {
    const chiave = p => (p.archiviato || '') + '|' + (p.creato || '');
    const ci = new Set((await pianiVecchi()).map(chiave)), nuovi = (Array.isArray(lista) ? lista : []).filter(p => p && Array.isArray(p.passi) && !ci.has(chiave(p)));
    if (!nuovi.length) return;
    const t = (await apri()).transaction('pianiVecchi', 'readwrite');
    for (const p of nuovi) t.objectStore('pianiVecchi').add(p);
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

  // «Ricomincia da capo» (2.0.3): l'UNICO punto dove si cancella. Lo chiama solo il tasto in Altro, dopo la copia scaricata
  // e la doppia conferma di Otto. Cancella solo l'archivio di QUESTA app (nome 'camera-perfetta'): le altre app dello
  // stesso sito hanno archivi con altri nomi e non si toccano. Dentro c'erano anche le copie del giorno, quindi i dati
  // vecchi non tornano da soli: tornano solo se Otto rimette una copia scaricata.
  async function cancellaTutto() {
    // La copia automatica di prima non deve tornare da sola: archivio.js, visto questo segno, la mette da parte.
    const segno = v => { try { if (v) localStorage.setItem('cp-da-capo', v); else localStorage.removeItem('cp-da-capo'); } catch (e) {} };
    segno(CP.adesso());
    if (dbPronto) { try { (await dbPronto).close(); } catch (e) {} dbPronto = null; }
    await new Promise((ok, ko) => {
      const r = indexedDB.deleteDatabase(NOME_DB);
      r.onsuccess = () => ok();
      r.onerror = () => ko(new Error('Non sono riuscito a cancellare. Chiudi e riapri l\'app, poi riprova.'));
      r.onblocked = () => ko(new Error('Camera Perfetta è aperta anche in un\'altra finestra: chiudila e riprova.'));
    }).catch(e => { segno(''); throw e; });
    try { localStorage.removeItem(LS_COPIA); localStorage.removeItem('cp-ultimo'); } catch (e) {}
  }

  g.Dati = { cancellaTutto, vestiti, fotoVestiti, aggiungiVestiti, eventi, layout, aggiungiLayout, aggiungiInsieme, leggiPiano, pianiVecchi, rimettiPianiVecchi, copiaCompleta, aggiungiEventi, salvaPiano, aggiornaPiano, numeroCopieGiorno,
    chiediMemoriaStabile, ultimaCopiaScaricata, segnaCopiaScaricata };
})(typeof globalThis !== 'undefined' ? globalThis : this);

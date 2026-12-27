'use strict';
/*
 * Camera Perfetta - parla con Gemini direttamente dal telefono.
 * La chiave la incolla Otto una volta sola nelle Impostazioni e resta SOLO su questo telefono
 * (mai nel codice, mai su GitHub). Le foto e i vocali vanno solo a Gemini e non vengono salvati.
 */
(function (g) {
  const LS_CHIAVE = 'cp-gemini-chiave';
  const MODELLO = 'models/gemini-flash-lite-latest';

  const MESSAGGI = {
    CHIAVE_MANCANTE: 'Manca la chiave di Gemini. Incollala una volta sola nelle Impostazioni (icona in alto).',
    CHIAVE_NON_VALIDA: 'Gemini non accetta questa chiave. Controlla di averla incollata tutta, nelle Impostazioni.',
    LIMITE: 'Gemini ha ricevuto troppe richieste. Aspetta un minuto e riprova.',
    RIFIUTATA: 'Gemini non ha accettato quello che ho mandato. Riprova (per i vocali: usa il microfono della tastiera).',
    RETE: 'Non riesco a parlare con Gemini. Controlla che il telefono sia collegato a internet.',
    OCCUPATO: 'Gemini in questo momento è occupato. Riprova tra un minuto.',
    VUOTA: 'Gemini non ha risposto niente. Riprova tra poco.'
  };

  const chiave = () => { try { return (localStorage.getItem(LS_CHIAVE) || '').trim(); } catch (e) { return ''; } };
  const salvaChiave = k => { localStorage.setItem(LS_CHIAVE, String(k || '').trim()); };
  const togliChiave = () => { try { localStorage.removeItem(LS_CHIAVE); } catch (e) {} };

  function errore(codice) {
    const e = new Error(MESSAGGI[codice] || 'Qualcosa e\' andato storto. Riprova tra poco.');
    e.codice = codice;
    return e;
  }

  async function chiedi(parti, schema, giaRiprovato) {
    const k = chiave();
    if (!k) throw errore('CHIAVE_MANCANTE');
    const corpo = { contents: [{ parts: parti }], generationConfig: { responseMimeType: 'application/json', responseSchema: schema } };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 120000);
    let r;
    try {
      r = await fetch('https://generativelanguage.googleapis.com/v1beta/' + MODELLO + ':generateContent', {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': k },
        body: JSON.stringify(corpo)
      });
    } catch (e) { throw errore('RETE'); } finally { clearTimeout(timer); }
    if (!r.ok) {
      let testo = '';
      try { testo = await r.text(); } catch (e) {}
      if (r.status === 429) throw errore('LIMITE');
      if (r.status === 401 || r.status === 403 || (r.status === 400 && /API key|API_KEY/i.test(testo))) throw errore('CHIAVE_NON_VALIDA');
      if (r.status === 400) throw errore('RIFIUTATA');
      if (r.status >= 500) { // guasto momentaneo di Gemini: un solo nuovo tentativo
        if (giaRiprovato) throw errore('OCCUPATO');
        await new Promise(ok => setTimeout(ok, 2000));
        return chiedi(parti, schema, true);
      }
      throw errore('RETE');
    }
    let j;
    try { j = await r.json(); } catch (e) { throw errore('VUOTA'); }
    const testo = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts &&
      j.candidates[0].content.parts[0] && j.candidates[0].content.parts[0].text;
    if (!testo) throw errore('VUOTA');
    try { return JSON.parse(testo); } catch (e) { throw errore('VUOTA'); }
  }

  const SCHEMA_OGGETTO = { type: 'OBJECT', properties: { nome: { type: 'STRING' }, zona: { type: 'STRING' } }, required: ['nome', 'zona'] };

  const ISTR_FOTO =
`Guarda questa foto di una camera da letto (o di una parte della camera).
Elenca gli oggetti che vedi davvero nella foto. Per ognuno scrivi:
- "nome": il nome in italiano semplice, senza articolo (es. "zaino blu", "lampada da scrivania").
- "zona": SOLO la zona semplice dove sta, in una o due parole, senza "sul/nel" e senza articolo
  (es. "scrivania", "letto", "armadio", "libreria", "pavimento", "comodino", "cassetto", "mensola", "sedia").
  Niente posizioni precise, niente "a destra di", niente frasi lunghe.
Non inventare oggetti che non si vedono. Se la foto non mostra una stanza o e' illeggibile, restituisci un elenco vuoto.
Non suggerire mai di buttare, regalare, vendere o eliminare oggetti: descrivi solo cosa c'e' e in che zona.
Oggetti gia' ricordati (nome: zona). Se nella foto vedi uno di questi, usa ESATTAMENTE lo stesso nome;
se e' ancora nella stessa zona, usa ESATTAMENTE la stessa zona:`;

  const ISTR_VOCE =
`Otto ti dice (a voce o per scritto) dove ha messo uno o piu' oggetti della sua camera.
Estrai ogni oggetto citato e la zona dove si trova ADESSO.
- "nome": se e' uno degli oggetti gia' ricordati qui sotto usa ESATTAMENTE quel nome, altrimenti un nome semplice senza articolo.
- "zona": solo la zona, chiamata come la dice Otto, senza "sul/nel/in" e senza articolo, in una o poche parole
  (es. "ho messo il caricabatterie nel cassetto" -> "cassetto"; "sulla scrivania" -> "scrivania"; "sul letto" -> "letto").
  Se una zona gia' usata (elenco sotto) e' quella giusta, scrivila ESATTAMENTE uguale. Se l'oggetto e' fuori dalla camera scrivi "fuori camera".
Se Otto non dice dove si trova un oggetto, non includerlo. Non inventare nulla. Niente descrizioni lunghe.
"trascrizione": quello che Otto ha detto, parola per parola (se ricevi un testo, ricopialo).
Non suggerire mai di buttare, regalare, vendere o eliminare oggetti.
Oggetti gia' ricordati (nome: zona):`;

  const ISTR_PIANO =
`Aiuti Otto a riordinare la sua camera e a usare meglio gli spazi.
Qui sotto c'e' l'elenco degli oggetti con la zona dove sono ora. Prepara un piano di riordino passo passo,
da 4 a 12 passi, in ordine pratico: prima liberare le superfici, poi sistemare zona per zona,
gli oggetti usati spesso a portata di mano, quelli simili vicini tra loro.
Ogni passo:
- "testo": un'azione concreta e breve che Otto puo' fare in 5-20 minuti (es. "Metti i libri di scuola nella libreria").
- "perche": una frase semplice sul vantaggio.
- "spostamenti": gli oggetti che con questo passo cambiano zona, con il nome ESATTO dell'elenco e la nuova zona
  (una o due parole, senza "sul/nel", niente posizioni precise). Elenco vuoto se il passo non sposta oggetti.
LINEA ROSSA: non proporre MAI di buttare, gettare, regalare, vendere, donare o eliminare oggetti
(soprattutto oggetti personali, documenti e ricordi). Se un oggetto sembra di troppo, al massimo proponi
di metterlo in una scatola "da decidere con calma": la scelta e' solo di Otto.
Usa solo oggetti dell'elenco, non inventarne.
Non fare passi inutili: se un oggetto e' gia' in una buona zona, non nominarlo. Ogni passo deve cambiare qualcosa.
"titolo": un titolo breve per il piano.`;

  function elencoNoto(stato) {
    const presenti = stato.filter(o => o.presente).slice(0, 300);
    if (!presenti.length) return '(nessuno per ora)';
    return presenti.map(o => '- ' + o.nome + ': ' + o.zona).join('\n');
  }

  async function analizzaFoto(base64, tipo, stato) {
    const schema = { type: 'OBJECT', properties: { oggetti: { type: 'ARRAY', items: SCHEMA_OGGETTO } }, required: ['oggetti'] };
    const r = await chiedi([{ text: ISTR_FOTO + '\n' + elencoNoto(stato) }, { inline_data: { mime_type: tipo || 'image/jpeg', data: base64 } }], schema);
    return r.oggetti || [];
  }

  async function capisciMessaggio(testo, audio, tipoAudio, stato) {
    const schema = { type: 'OBJECT', properties: { trascrizione: { type: 'STRING' }, oggetti: { type: 'ARRAY', items: SCHEMA_OGGETTO } }, required: ['trascrizione', 'oggetti'] };
    const istr = ISTR_VOCE + '\n' + elencoNoto(stato);
    const parti = audio
      ? [{ text: istr + '\nAscolta il messaggio vocale di Otto.' }, { inline_data: { mime_type: tipoAudio || 'audio/mp4', data: audio } }]
      : [{ text: istr + '\nTesto di Otto: "' + testo + '"' }];
    const r = await chiedi(parti, schema);
    return { trascrizione: String(r.trascrizione || ''), oggetti: r.oggetti || [] };
  }

  async function preparaPiano(obiettivo, stato) {
    const schema = {
      type: 'OBJECT',
      properties: {
        titolo: { type: 'STRING' },
        passi: { type: 'ARRAY', items: { type: 'OBJECT',
          properties: { testo: { type: 'STRING' }, perche: { type: 'STRING' }, spostamenti: { type: 'ARRAY', items: SCHEMA_OGGETTO } },
          required: ['testo', 'perche', 'spostamenti'] } }
      },
      required: ['titolo', 'passi']
    };
    const ob = obiettivo || '(nessuno in particolare: camera ordinata e spazi usati bene)';
    return chiedi([{ text: ISTR_PIANO + '\nObiettivo di Otto: ' + ob + '\nOggetti:\n' + elencoNoto(stato) }], schema);
  }

  const ISTR_CONTENUTO =
`Guarda questa foto: mostra l'interno (o il piano) di un mobile della camera di Otto: un cassetto, un'anta aperta o un ripiano.
Elenca gli oggetti che vedi davvero. Per ognuno scrivi solo "nome": il nome in italiano semplice, senza articolo (es. "caricabatterie", "quaderno blu", "cuffie").
Non inventare oggetti che non si vedono; se ci sono tanti oggetti uguali scrivili una volta sola (es. "calzini").
Se la foto e' illeggibile o non mostra l'interno di un mobile, restituisci un elenco vuoto.
LINEA ROSSA: non suggerire MAI di buttare, regalare, vendere o eliminare niente, nemmeno cose che sembrano inutili o rotte: descrivi soltanto cosa c'e'. La scelta e' solo di Otto.`;

  const ISTR_CONTENUTO_VOCE =
`Otto ti dice (a voce o per scritto) cosa c'e' dentro una parte di un mobile della sua camera (un cassetto, un'anta, un ripiano).
Estrai ogni oggetto citato. Per ognuno scrivi solo "nome": nome semplice in italiano, senza articolo.
"trascrizione": quello che Otto ha detto, parola per parola (se ricevi un testo, ricopialo).
Non inventare nulla. Non suggerire mai di buttare, regalare, vendere o eliminare oggetti.`;

  const SCHEMA_CONTENUTO = { type: 'OBJECT', properties: { trascrizione: { type: 'STRING' }, oggetti: { type: 'ARRAY', items: { type: 'OBJECT', properties: { nome: { type: 'STRING' } }, required: ['nome'] } } }, required: ['oggetti'] };

  // Foto dell'interno di un mobile: restituisce solo nomi (nessuna zona, nessuno stato: tieni/sposta/butta sono scelte di Otto).
  async function contenutoDaFoto(base64, tipo, mobile, parte) {
    const dove = 'Mobile: ' + mobile + (parte ? ', parte: ' + parte : '') + '.';
    const r = await chiedi([{ text: ISTR_CONTENUTO + '\n' + dove }, { inline_data: { mime_type: tipo || 'image/jpeg', data: base64 } }], SCHEMA_CONTENUTO);
    return (r.oggetti || []).map(o => ({ nome: o && o.nome })).filter(o => o.nome);
  }

  async function contenutoDaMessaggio(testo, audio, tipoAudio, mobile, parte) {
    const dove = 'Mobile: ' + mobile + (parte ? ', parte: ' + parte : '') + '.';
    const parti = audio
      ? [{ text: ISTR_CONTENUTO_VOCE + '\n' + dove + '\nAscolta il messaggio vocale di Otto.' }, { inline_data: { mime_type: tipoAudio || 'audio/mp4', data: audio } }]
      : [{ text: ISTR_CONTENUTO_VOCE + '\n' + dove + '\nTesto di Otto: "' + testo + '"' }];
    const r = await chiedi(parti, SCHEMA_CONTENUTO);
    return { trascrizione: String(r.trascrizione || ''), oggetti: (r.oggetti || []).map(o => ({ nome: o && o.nome })).filter(o => o.nome) };
  }

  // Foto di un vestito: propone nome e tipo (Otto li puo' sempre cambiare).
  async function vestitoDaFoto(base64, tipi) {
    const schema = { type: 'OBJECT', properties: { nome: { type: 'STRING' }, tipo: { type: 'STRING', enum: tipi } }, required: ['nome', 'tipo'] };
    const istr = 'Guarda la foto di un capo di abbigliamento. "nome": nome breve in italiano con il colore, senza articolo ' +
      '(es. "felpa grigia con cappuccio"). "tipo": scegli dall\'elenco. Se nella foto non c\'e\' un capo di abbigliamento scrivi nome vuoto e tipo "Altro". Descrivi soltanto, nessun consiglio.';
    const r = await chiedi([{ text: istr }, { inline_data: { mime_type: 'image/jpeg', data: base64 } }], schema);
    const nome = String(r.nome || '').trim().slice(0, 60);
    return { nome: nome ? nome[0].toUpperCase() + nome.slice(1) : '', tipo: nome && tipi.includes(r.tipo) ? r.tipo : '' };
  }

  // Prova veloce della chiave (usata dalle Impostazioni).
  async function provaChiave() {
    const r = await chiedi([{ text: 'Rispondi con ok=true.' }], { type: 'OBJECT', properties: { ok: { type: 'BOOLEAN' } }, required: ['ok'] });
    return !!r;
  }

  g.Gemini = { chiave, salvaChiave, togliChiave, analizzaFoto, capisciMessaggio, preparaPiano, contenutoDaFoto, contenutoDaMessaggio, vestitoDaFoto, provaChiave, MESSAGGI };
})(typeof globalThis !== 'undefined' ? globalThis : this);

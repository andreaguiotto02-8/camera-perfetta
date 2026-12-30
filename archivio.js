'use strict';
/*
 * Camera Perfetta - copia automatica nell'archivio PRIVATO della Centrale (cartella camera-perfetta/), da v2.4.0.
 * Usa la chiave che la Centrale ha già su questo telefono (localStorage "centrale_chiave"): nessuna chiave qui né in git.
 * Telefono e archivio si UNISCONO, mai sostituiti: prima si riprende ciò che manca qui, poi si manda ciò che manca là.
 * Così, se la memoria di Chrome viene cancellata, basta rimettere la chiave nella Centrale e aprire l'app.
 * dati.json = tutto tranne le foto; foto/<id>.json = una foto di vestito, mandata una volta sola.
 * Dopo «Ricomincia da capo» la copia vecchia viene messa da parte in copie/ e non torna da sola.
 * La chiave di Gemini non entra mai nella copia.
 */
(function (g) {
  const API = 'https://api.github.com/repos/andreaguiotto02-8/centrale-data/contents/camera-perfetta';
  const LS_IL = 'cp-archivio-il', LS_CAPO = 'cp-da-capo';
  const leggi = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const scrivi = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} };
  const aBase64 = t => { let s = ''; for (const b of new TextEncoder().encode(t)) s += String.fromCharCode(b); return btoa(s); };
  const nomeFoto = id => encodeURIComponent(String(id)).replace(/%/g, '_') + '.json';
  const errore = codice => Object.assign(new Error('archivio ' + codice), { codice });

  async function chiama(percorso, opz) {
    opz = opz || {};
    const c = new AbortController(), t = setTimeout(() => c.abort(), 45000), get = !opz.method;
    try {
      return await fetch((opz.radice ? API.replace(/\/contents.*/, '') : API) + percorso + (get ? '?t=' + Date.now() : ''), { method: opz.method || 'GET', cache: 'no-store', signal: c.signal, body: opz.body,
        headers: Object.assign({ Authorization: 'Bearer ' + leggi('centrale_chiave'), Accept: opz.testo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' }, opz.body ? { 'Content-Type': 'application/json' } : {}) });
    } finally { clearTimeout(t); }
  }
  async function elenco(percorso) { // nome -> impronta; {} se la cartella non c'è ancora
    const r = await chiama(percorso);
    if (r.status === 404) return {};
    if (!r.ok) throw errore(r.status);
    const o = {}; for (const f of await r.json()) o[f.name] = f.sha;
    return o;
  }
  async function testo(percorso) {
    const r = await chiama(percorso, { testo: true });
    if (!r.ok) throw errore(r.status);
    return r.text();
  }
  async function manda(percorso, cosa, sha, messaggio) {
    const corpo = { message: messaggio, content: aBase64(cosa) };
    if (sha) corpo.sha = sha;
    const r = await chiama(percorso, { method: 'PUT', body: JSON.stringify(corpo) });
    if (!r.ok) throw errore(r.status);
  }

  // l'ordine delle righe non conta: due telefoni non devono riscriversi a vicenda
  const righe = l => (l || []).map(e => JSON.stringify(e)).sort();
  const contenuto = c => JSON.stringify([righe(c.eventi), righe(c.layout), righe(c.guardaroba), c.piano, righe(c.pianiVecchi)]);
  const valida = c => c && c.app === 'camera-perfetta' && ['eventi', 'layout', 'guardaroba'].every(k => Array.isArray(c[k]));
  const ids = l => new Set((l || []).map(e => String(e.id)));

  // Il file rimesso a mano e l'archivio passano di qui: si aggiunge solo ciò che manca.
  async function rimetti(copia) {
    const eventi = CP.mancantiDaCopia(await Dati.eventi(), copia);
    const layoutPrima = await Dati.layout();
    const layout = Mobili.mancantiLayout(layoutPrima, copia);
    const vestiti = Guardaroba.mancanti(await Dati.vestiti(), await Dati.fotoVestiti(), copia);
    await Dati.aggiungiEventi(eventi);
    await Dati.aggiungiLayout(layout.concat(Mobili.riconciliaDopoRipristino(layoutPrima, layout)));
    await Dati.aggiungiVestiti(vestiti.eventi, vestiti.foto);
    let piano = false;
    if (copia.piano && Array.isArray(copia.piano.passi) && !(await Dati.leggiPiano())) { await Dati.salvaPiano(copia.piano); piano = true; }
    await Dati.rimettiPianiVecchi(copia.pianiVecchi);
    return { righe: eventi.length + layout.length + vestiti.eventi.length, foto: vestiti.foto.length, piano };
  }

  async function giro() {
    if (!leggi('centrale_chiave')) return { stato: 'nochiave' };
    const capo = leggi(LS_CAPO), fermo = () => { if (leggi(LS_CAPO) !== capo) throw errore('capo'); }; // cancellato mentre si copiava: si ricomincia al giro dopo
    const qui = await elenco('');
    if (!Object.keys(qui).length) { const r = await chiama('', { radice: true }); if (!r.ok) throw errore(r.status); } // cartella nuova o chiave che non apre?
    let rimesse = 0, remoto = null;
    if (capo && qui['dati.json']) { // Otto ha ricominciato da capo: la copia di prima si mette da parte
      try { await manda('/copie/prima-di-ricominciare-' + capo.replace(/\D/g, '') + '.json', await testo('/dati.json'), '', 'Camera Perfetta: copia di prima di ricominciare da capo'); }
      catch (e) { if (e.codice !== 422) throw e; } // c'è già
    } else if (qui['dati.json']) {
      try { remoto = JSON.parse(await testo('/dati.json')); } catch (e) { if (e.codice || !(e instanceof SyntaxError)) throw e; }
      if (!valida(remoto)) return { stato: 'illeggibile' }; // non si tocca niente
      fermo(); const r = await rimetti(remoto); rimesse = r.righe + (r.piano ? 1 : 0);
    }
    const locale = await Dati.copiaCompleta();
    if (remoto) for (const k of ['eventi', 'layout', 'guardaroba']) { // l'archivio non deve mai perdere una riga
      const ora = ids(locale[k]); for (const id of ids(remoto[k])) if (!ora.has(id)) return { stato: 'bloccato' };
    }
    fermo();
    const vuoto = !locale.eventi.length && !locale.layout.length && !locale.guardaroba.length && !locale.piano;
    if ((remoto || !vuoto || capo) && (!remoto || contenuto(remoto) !== contenuto(locale)))
      await manda('/dati.json', JSON.stringify(locale), qui['dati.json'], 'Camera Perfetta: copia automatica dal telefono');
    fermo(); if (capo) scrivi(LS_CAPO, '');
    // Foto dei vestiti: una per file
    const la = qui.foto ? await elenco('/foto') : {}, mie = await Dati.fotoVestiti(), ho = ids(mie);
    const usate = new Set(locale.guardaroba.map(v => v.foto).filter(Boolean).map(nomeFoto));
    for (const f of mie) if (!la[nomeFoto(f.id)]) await manda('/foto/' + nomeFoto(f.id), JSON.stringify(f), '', 'Camera Perfetta: foto di un vestito');
    const mieNomi = new Set([...ho].map(nomeFoto));
    for (const n of Object.keys(la)) if (usate.has(n) && !mieNomi.has(n)) {
      const f = Guardaroba.mancanti([], [], { fotoVestiti: [JSON.parse(await testo('/foto/' + n))] }).foto;
      await Dati.aggiungiVestiti([], f); rimesse += f.length;
    }
    scrivi(LS_IL, CP.adesso());
    return { stato: 'ok', rimesse };
  }

  let inCorso = null, timer = 0, stato = '', dopo = () => {};
  function sincronizza() {
    if (inCorso) return inCorso;
    clearTimeout(timer); timer = 0;
    inCorso = (async () => {
      let r;
      for (let i = 0; i < 3; i++) {
        try { r = await giro(); break; }
        catch (e) {
          if ((e.codice === 409 || e.codice === 422) && i < 2) { await new Promise(ok => setTimeout(ok, 1500 * (i + 1))); continue; }
          r = { stato: e.codice === 401 ? 'chiavescaduta' : e.codice === 403 || e.codice === 404 ? 'noaccesso' : 'rete' }; break;
        }
      }
      stato = r.stato; inCorso = null;
      try { await dopo(r); } catch (e) {}
      return r;
    })();
    return inCorso;
  }
  function presto() { if (!timer) timer = setTimeout(() => { timer = 0; if (inCorso) inCorso.then(presto); else sincronizza(); }, 15000); }
  addEventListener('online', () => { if (stato && stato !== 'ok') sincronizza(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer) sincronizza(); });

  g.Archivio = { sincronizza, presto, rimetti, stato: () => stato, ultima: () => leggi(LS_IL), alRitorno: f => { dopo = f; } };
})(typeof globalThis !== 'undefined' ? globalThis : this);

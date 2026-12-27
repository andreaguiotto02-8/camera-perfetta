'use strict';
/*
 * Registratore vocale DENTRO l'app (2.0.2). Prima il tasto «Vocale» della Stanza apriva il registratore di Android:
 * l'app andava in secondo piano e Android poteva chiuderla. Qui la registrazione e' una schermata dell'app.
 * Registra() -> { base64, tipo } quando Otto preme «Ferma»; null se preme «Annulla» o l'app va in secondo piano;
 * errore con .codice 'MICROFONO' se non si puo' usare. Il microfono si spegne SUBITO alla fine.
 */
(function (g) {
  let aperta = null; // una sola registrazione alla volta

  function disponibile() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && g.MediaRecorder);
  }
  function spegni(flusso) { try { if (flusso) flusso.getTracks().forEach(t => t.stop()); } catch (e) {} }
  function errore(msg) { const e = new Error(msg); e.codice = 'MICROFONO'; return e; }

  function registra() {
    if (!aperta) aperta = lavora().finally(() => { aperta = null; });
    return aperta;
  }

  async function lavora() {
    if (!disponibile()) throw errore('Il microfono non è disponibile qui.');
    let flusso;
    try {
      flusso = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    } catch (e) {
      const negato = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      throw errore(negato ? 'Non ho il permesso di usare il microfono.' : 'Non riesco ad aprire il microfono.');
    }
    let reg;
    try { reg = new MediaRecorder(flusso); }
    catch (e) { spegni(flusso); throw errore('Non riesco ad aprire il microfono.'); }

    const velo = document.createElement('div');
    velo.className = 'voce-piena'; velo.setAttribute('role', 'dialog'); velo.setAttribute('aria-modal', 'true'); velo.setAttribute('aria-label', 'Vocale');
    const testo = document.createElement('div'); testo.className = 'voce-testo'; testo.id = 'voceTesto'; testo.textContent = 'Tocca «Registra» e di\' cosa c\'è qui.';
    const registraB = document.createElement('button'); registraB.type = 'button'; registraB.className = 'ok voce-registra'; registraB.id = 'voceRegistra'; registraB.textContent = 'Registra';
    const annulla = document.createElement('button'); annulla.type = 'button'; annulla.className = 'voce-annulla'; annulla.id = 'voceAnnulla'; annulla.textContent = 'Annulla';
    velo.append(testo, registraB, annulla);
    document.body.appendChild(velo);

    let chiudi;
    const promessa = new Promise(ris => { chiudi = ris; });
    let finito = false, inCorso = false, tieni = false;
    const pezzi = [];
    function fine(valore) {
      if (finito) return;
      finito = true;
      spegni(flusso);                       // microfono spento subito
      document.removeEventListener('visibilitychange', alNascondi);
      document.removeEventListener('keydown', alTasto);
      velo.remove();
      chiudi(valore);
    }
    function scarta() { tieni = false; spegni(flusso); try { if (reg.state !== 'inactive') reg.stop(); } catch (e) {} fine(null); }
    function alNascondi() { if (document.hidden) scarta(); }
    function alTasto(ev) { if (ev.key === 'Escape') scarta(); }
    document.addEventListener('visibilitychange', alNascondi);
    document.addEventListener('keydown', alTasto);
    annulla.addEventListener('click', scarta);

    reg.addEventListener('dataavailable', ev => { if (ev.data && ev.data.size) pezzi.push(ev.data); });
    reg.addEventListener('stop', async () => {
      spegni(flusso);
      if (finito) return;
      if (!tieni || !pezzi.length) { fine(null); return; }
      const tipo = (reg.mimeType || pezzi[0].type || 'audio/webm').split(';')[0];
      try {
        const blob = new Blob(pezzi, { type: tipo });
        const base64 = await new Promise((ris, rif) => { const r = new FileReader(); r.onload = () => ris(String(r.result).split(',')[1]); r.onerror = rif; r.readAsDataURL(blob); });
        fine({ base64, tipo });
      } catch (e) { fine(null); }
    });
    registraB.addEventListener('click', () => {
      if (finito) return;
      if (!inCorso) {
        try { reg.start(); } catch (e) { scarta(); return; }
        inCorso = true; registraB.textContent = 'Ferma'; testo.textContent = 'Sto registrando... Tocca «Ferma» quando hai finito.';
      } else {
        tieni = true; registraB.disabled = true; testo.textContent = 'Un attimo...';
        try { reg.stop(); } catch (e) { scarta(); }
      }
    });
    return promessa;
  }

  g.Registratore = { registra, disponibile };
})(window);

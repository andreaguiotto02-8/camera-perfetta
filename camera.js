'use strict';
/*
 * Fotocamera DENTRO l'app (2.0.1). Prima si apriva la fotocamera di Android: l'app andava in secondo piano,
 * Android la chiudeva per liberare memoria e la foto andava persa («Memoria insufficiente»).
 * Qui l'anteprima della fotocamera posteriore e' una schermata dell'app: l'app non esce mai in primo piano a nessun altro.
 * Lo scatto e' gia' ridotto (lato massimo 1600, JPEG 0.85) e la fotocamera si spegne SUBITO dopo.
 * Scatta(lato) -> testo base64 del JPEG; null se Otto preme Annulla; errore con .codice 'FOTOCAMERA' se non si puo' usare.
 */
(function (g) {
  let aperta = null; // schermata attiva (una sola alla volta)

  function disponibile() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  function spegni(flusso, video) {
    try { if (flusso) flusso.getTracks().forEach(t => t.stop()); } catch (e) {}
    if (video) { try { video.pause(); } catch (e) {} video.srcObject = null; video.removeAttribute('src'); try { video.load(); } catch (e) {} }
  }

  function errore(msg) { const e = new Error(msg); e.codice = 'FOTOCAMERA'; return e; }

  // Una sola fotocamera alla volta (anche con due tocchi veloci).
  function scatta(latoMassimo) {
    if (!aperta) aperta = lavora(latoMassimo).finally(() => { aperta = null; });
    return aperta;
  }

  async function lavora(latoMassimo) {
    if (!disponibile()) throw errore('La fotocamera non è disponibile qui.');
    let flusso;
    try {
      flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false });
    } catch (e) {
      const negato = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      throw errore(negato ? 'Non ho il permesso di usare la fotocamera.' : 'Non riesco ad aprire la fotocamera.');
    }

    const velo = document.createElement('div');
    velo.className = 'camera-piena'; velo.setAttribute('role', 'dialog'); velo.setAttribute('aria-modal', 'true'); velo.setAttribute('aria-label', 'Fotocamera');
    const video = document.createElement('video');
    video.setAttribute('playsinline', ''); video.playsInline = true; video.muted = true; video.autoplay = true;
    const barra = document.createElement('div'); barra.className = 'camera-barra';
    const annulla = document.createElement('button'); annulla.type = 'button'; annulla.className = 'camera-annulla'; annulla.id = 'cameraAnnulla'; annulla.textContent = 'Annulla';
    const scatto = document.createElement('button'); scatto.type = 'button'; scatto.className = 'camera-scatto'; scatto.id = 'cameraScatto';
    scatto.setAttribute('aria-label', 'Scatta'); scatto.disabled = true;
    const vuoto = document.createElement('span');
    barra.append(annulla, scatto, vuoto);
    velo.append(video, barra);
    document.body.appendChild(velo);

    let chiudi;
    const promessa = new Promise(ris => { chiudi = ris; });
    let finito = false;
    function fine(valore) {
      if (finito) return;
      finito = true;
      spegni(flusso, video);              // fotocamera spenta subito
      document.removeEventListener('visibilitychange', alNascondi);
      document.removeEventListener('keydown', alTasto);
      velo.remove();
      chiudi(valore);
    }
    // Se l'app va in secondo piano (telefonata, notifica...) la fotocamera si spegne: meno memoria, nessuna sorpresa.
    function alNascondi() { if (document.hidden) fine(null); }
    function alTasto(ev) { if (ev.key === 'Escape') fine(null); }
    document.addEventListener('visibilitychange', alNascondi);
    document.addEventListener('keydown', alTasto);
    annulla.addEventListener('click', () => fine(null));
    // Pronto a scattare solo quando l'anteprima ha davvero dei fotogrammi
    const pronto = () => { if (video.videoWidth > 0) scatto.disabled = false; };
    video.addEventListener('loadedmetadata', pronto); video.addEventListener('playing', pronto); pronto();

    scatto.addEventListener('click', () => {
      if (finito || !video.videoWidth) return;
      let tela = document.createElement('canvas');
      try {
        const lato = latoMassimo || 1600;
        const scala = Math.min(1, lato / Math.max(video.videoWidth, video.videoHeight));
        tela.width = Math.round(video.videoWidth * scala);
        tela.height = Math.round(video.videoHeight * scala);
        tela.getContext('2d').drawImage(video, 0, 0, tela.width, tela.height);
        const base64 = tela.toDataURL('image/jpeg', 0.85).split(',')[1];
        tela.width = 0; tela.height = 0; tela = null;
        fine(base64);
      } catch (e) {
        if (tela) { tela.width = 0; tela.height = 0; }
        finito || fine(null);
      }
    });

    video.srcObject = flusso;
    const parti = video.play(); if (parti && parti.catch) parti.catch(() => { /* l'anteprima parte lo stesso appena arrivano i fotogrammi */ });
    return promessa;
  }

  g.Fotocamera = { scatta, disponibile };
})(window);

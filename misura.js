'use strict';
/*
 * Camera Perfetta - misura minima e anonima (d03).
 * Conta SOLO: schermata aperta, nome del tasto, azione completata o abbandonata, errore, tocchi per arrivare a un'azione.
 * Mai contenuti: niente nomi di oggetti, testi scritti, foto, voce. I nomi ammessi sono parole fisse del codice
 * (solo lettere minuscole, numeri e trattino); tutto il resto viene scartato.
 * I contatori sono giornalieri e restano sul telefono (localStorage). Si tengono gli ultimi 60 giorni.
 */
const Misura = (function () {
  const CHIAVE = 'cp-misura';
  const GIORNI = 60;
  const BUONO = /^[a-z0-9][a-z0-9-]{0,39}$/;
  let aperta = '';        // azione cominciata e non ancora finita
  let tocchi = 0;         // tocchi dall'ultima volta in Home

  const oggi = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  function leggi() { try { const t = JSON.parse(localStorage.getItem(CHIAVE) || '{}'); return t && typeof t === 'object' ? t : {}; } catch (e) { return {}; } }
  function scrivi(t) {
    try {
      const giorni = Object.keys(t).sort();
      while (giorni.length > GIORNI) delete t[giorni.shift()];
      localStorage.setItem(CHIAVE, JSON.stringify(t));
    } catch (e) { /* la misura non deve mai disturbare l'app */ }
  }
  function conta(gruppo, nome, quanto) {
    if (typeof nome !== 'string' || !BUONO.test(nome)) return;
    try {
      const t = leggi(), g = oggi();
      const d = t[g] || (t[g] = { schermate: {}, tasti: {}, azioni: {}, errori: {}, tocchi: {} });
      const box = d[gruppo] || (d[gruppo] = {});
      box[nome] = (box[nome] || 0) + (quanto || 1);
      scrivi(t);
    } catch (e) {}
  }

  const api = {
    schermata(nome) { if (nome === 'home') tocchi = 0; conta('schermate', nome); },
    tasto(nome) { tocchi++; conta('tasti', nome); },
    errore(codice) { conta('errori', String(codice || 'altro').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'altro'); },
    // un'azione comincia (schermata aperta) e finisce con "completata" oppure "abbandonata"
    inizia(nome) { if (aperta && aperta !== nome) api.abbandona(); aperta = nome; },
    completa() { if (!aperta) return; conta('azioni', aperta + '-completata'); conta('tocchi', aperta + '-somma', tocchi); conta('tocchi', aperta + '-volte'); aperta = ''; tocchi = 0; },
    abbandona() { if (!aperta) return; conta('azioni', aperta + '-abbandonata'); aperta = ''; },
    riassunto() { return leggi(); },            // i totali giornalieri, pronti per essere letti
    cancella() { try { localStorage.removeItem(CHIAVE); } catch (e) {} }
  };
  return api;
})();

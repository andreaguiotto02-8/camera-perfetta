'use strict';
// Camera Perfetta (app installabile). Tutto sta sul telefono, con una copia automatica nell'archivio privato (archivio.js).
// Le foto e i vocali vanno solo a Gemini e non vengono salvati.
const VERSIONE = '2.4.0';
window.CP_VERSIONE = VERSIONE;

const NOVITA = [
  { ver: '2.4.0', voci: [
    'La copia di sicurezza si fa da sola, nel tuo archivio privato. Se cambi telefono o si svuota Chrome, rimetti la chiave nella Centrale e qui torna tutto.'
  ] },
  { ver: '2.3.0', voci: [
    'Altro › Etichette: un numero (S3) e un codice da inquadrare per ogni posto.',
    'In Home scrivi S3 e tocca Cerca.'
  ] },
  { ver: '2.2.0', voci: [
    'Un gruppo è finito tra i posti, o un posto tra i gruppi? Aggiungi oggetti › Cambia gruppi e posti › «Ho scambiato gruppi e posti»: li spunti e l\'app li sposta, oggetti compresi.',
    '«Da completare» mostra le cose senza gruppo o senza posto: ne scegli tante e le sistemi insieme.'
  ] },
  { ver: '2.1.0', voci: [
    'In Home c\'è «Aggiungi oggetti»: scrivi il nome, scegli gruppo e posto, Salva. Gruppo e posto restano scelti per il prossimo.',
    'In «I miei oggetti» li vedi per gruppo o per posto. «Cerca» trova nome, gruppo e posto.',
    'Gruppi e posti li decidi tu: li aggiungi, rinomini e togli. Gli oggetti non si cancellano.',
    'Anche i vestiti si aggiungono così, e ora hanno un posto. «Armadio» nelle schede del Guardaroba si chiama «A posto».',
    '«Fai una foto» ora è dentro «Aggiungi oggetti».'
  ] },
  { ver: '2.0.3', voci: [
    'In Altro c\'è «Ricomincia da capo»: prima scarichi una copia, poi cancelli tutto e riparti. La chiave di Gemini resta.'
  ] },
  { ver: '2.0.2', voci: [
    'Anche in Stanza, «Foto» e «Vocale» ora funzionano dentro l\'app.'
  ] },
  { ver: '2.0.1', voci: [
    'Le foto ora si scattano dentro l\'app: niente più errore "memoria insufficiente".'
  ] },
  { ver: '2.0.0', voci: [
    'L\'app è rifatta come le altre. In basso: Home, Guardaroba, Stanza, Altro.',
    'In Home scrivi cosa cerchi e tocca «Cerca» (prima era «Dov\'è?»).',
    '«Ho spostato», «Fai una foto» e «Metti in ordine» (il Riordino) sono tessere in Home.',
    'Storico, Impostazioni e «Installa sul telefono» sono in Altro.',
    'La prima volta 3 schede ti spiegano tutto. Le rivedi da Altro › Come funziona.',
    'Ogni salvataggio dice «Salvato» e ha «Annulla». Lo storico non si cancella.',
    'Dove non c\'è niente, l\'app dice cosa fare e dà il tasto.',
    'Le Novità non saltano fuori da sole: le segnala un pallino su Altro.'
  ] },
  { ver: '1.2.0', voci: [
    'Nuovo Guardaroba: armadio, a lavare, non so dove.',
    'Nuova pagina Stanza: la camera vista dall\'alto, con cosa c\'è nei mobili.',
    'La copia di sicurezza contiene anche vestiti e foto.'
  ] },
  { ver: '1.0.0', voci: [
    'Camera Perfetta si installa sul telefono, con la sua icona.',
    'La chiave di Gemini si incolla una volta sola.'
  ] }
];

const $ = id => document.getElementById(id);
let eventi = [];      // tutto lo storico (si aggiunge soltanto)
let memoria = [];     // dove sta ogni oggetto adesso (ricavato dallo storico)
let layout = [];      // pianta e mobili (si aggiunge soltanto)
let armadio = [];     // righe del guardaroba (si aggiunge soltanto)
let stanzaSt = { stanza: null, mobili: [], tutti: [] };  // la stanza com'e' adesso (ricavata da layout)

// ---------- utilità
function el(tag, classe, testo) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (testo !== undefined) e.textContent = testo;
  return e;
}
function messaggio(dove, testo, bene) {
  dove.innerHTML = '';
  dove.appendChild(el('div', 'banner' + (bene ? ' ok' : ''), testo));
}
// Stato vuoto del modello comune: una frase che dice perche', cosa fare adesso, un tasto che lo fa.
function statoVuoto(dove, icona, frase, tasto, azione, secondario) {
  dove.innerHTML = '';
  const c = el('div', 'stato-vuoto');
  c.append(el('div', 'ico', icona), el('p', '', frase));
  const b = el('button', secondario ? '' : 'pri', tasto); b.dataset.t = 'vuoto-' + norm(tasto).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
  b.onclick = azione; c.appendChild(b); dove.appendChild(c);
}
const norm = CP.normalizza;
function data(q) {
  if (!q) return '';
  const d = new Date(q);
  if (isNaN(d)) return '';
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}
async function aBottone(b, testoAttesa, lavoro) {
  const prima = b.textContent;
  b.disabled = true; b.textContent = testoAttesa;
  try { await lavoro(); } finally { b.disabled = false; b.textContent = prima; }
}
function zoneNote() { return Catalogo.elenco('posti').slice().sort(); }
function aggiornaDatalist() {
  const d = $('zoneNote'); d.innerHTML = '';
  for (const z of zoneNote()) { const o = document.createElement('option'); o.value = z; d.appendChild(o); }
}
async function ricarica() {
  eventi = await Dati.eventi();
  layout = await Dati.layout();
  armadio = await Dati.vestiti();
  stanzaSt = Mobili.calcolaStanza(layout);
  memoria = CP.calcolaStato(eventi);
  aggiornaDatalist();
}
// Se la chiave manca apre le Impostazioni; restituisce il messaggio da mostrare.
function messaggioErrore(e) {
  Misura.errore((e && (e.codice || e.name)) || 'altro');
  if (e && (e.codice === 'CHIAVE_MANCANTE' || e.codice === 'CHIAVE_NON_VALIDA')) {
    apri('impostazioni'); // dice cosa manca e dove incollarla
    messaggio($('esitoChiave'), e.codice === 'CHIAVE_MANCANTE' ? 'Per leggere le foto serve la chiave di Gemini. Incollala qui e tocca «Salva e prova».' : e.message);
  }
  return (e && e.message) || 'Qualcosa è andato storto. Riprova.';
}

// ---------- conferma con «Annulla» (una riga, 5 secondi) - un solo avviso alla volta
let timerToast = null;
const Avviso = {
  mostra(testo, annulla) {
    const t = $('toast');
    $('toastTesto').textContent = testo;
    $('toastAnnulla').hidden = !annulla;
    t.hidden = false;
    t._annulla = annulla || null;
    clearTimeout(timerToast);
    timerToast = setTimeout(() => { t.hidden = true; t._annulla = null; }, 5000);
  },
  nascondi() { $('toast').hidden = true; $('toast')._annulla = null; clearTimeout(timerToast); }
};
$('toastAnnulla').onclick = async () => {
  const t = $('toast'), f = t._annulla;
  Avviso.nascondi();
  if (!f) return;
  try { await f(); Avviso.mostra('Annullato'); } catch (e) { Avviso.mostra((e && e.message) || 'Non sono riuscito ad annullare.'); }
};

// Annulla = rimette com'era con righe IN PIU': lo storico non si cancella mai.
async function rimettiOggetti(prima, ids) {
  await ricarica();
  const out = [];
  for (const id of ids) {
    const p = prima.find(x => x.id === id), ora = memoria.find(x => x.id === id);
    if (!ora) continue;
    if (!p || !p.presente) { if (ora.presente) { const ev = CP.togli(eventi, id); if (ev) out.push(ev); } continue; }
    const uguale = ora.presente && norm(ora.zona) === norm(p.zona) && ora.nome === p.nome && (ora.mobile || '') === (p.mobile || '') && (ora.parte || '') === (p.parte || '') && (ora.gruppo || '') === (p.gruppo || '');
    if (uguale) continue;
    const tipo = ora.presente && norm(ora.zona) === norm(p.zona) ? 'corretto' : 'spostato';
    out.push(CP.nuovoEvento(tipo, id, p.nome, p.zona, 'a mano', 'annullato', undefined,
      Object.assign({ gruppo: p.gruppo || '' }, p.mobile ? { mobile: p.mobile, parte: p.parte || '' } : null)));
  }
  if (out.length) await Dati.aggiungiEventi(out);
  await ricarica();
}
const fotoMemoria = () => memoria.map(o => Object.assign({}, o));

// ---------- schermate, barra in basso (4 voci) e tasto «Indietro»
const icone = {
  home: '<path d="M3 11l9-8 9 8v10H3z"/><path d="M9 21v-7h6v7"/>',
  stanza: '<path d="M4 4h16v16H4z"/><path d="M4 10h7M15 4v6M20 15h-7v5"/>',
  altro: '<circle cx="5" cy="12" r="1.500"/><circle cx="12" cy="12" r="1.500"/><circle cx="19" cy="12" r="1.500"/>',
  guardaroba: '<path d="M12 9V8c0-1 2-1.300 2-3a2 2 0 10-4 0M12 9l-8.500 6.500c-1 .8-.5 2.500.8 2.500h15.400c1.300 0 1.800-1.700.8-2.500z"/>'
};
// [titolo, voce della barra da accendere]
const PAGINE = {
  home: ['Dov\'è?', 'home'], guardaroba: ['Guardaroba', 'guardaroba'], stanza: ['Stanza', 'stanza'], altro: ['Altro', 'altro'],
  dove: ['I miei oggetti', 'home'], aggiungi: ['Aggiungi oggetti', 'home'], elenchi: ['Gruppi e posti', 'home'], etichette: ['Etichette', 'altro'], etichetta: ['Etichetta', 'altro'], scambia: ['Gruppi e posti scambiati', 'home'], completa: ['Da completare', 'home'], foto: ['Fai una foto', 'home'], voce: ['Ho spostato', 'home'], piano: ['Metti in ordine', 'home'],
  storico: ['Storico e copia', 'altro'], impostazioni: ['Impostazioni', 'altro'], installa: ['Installa', 'altro'], novita: ['Novità', 'altro'], ricomincia: ['Ricomincia da capo', 'altro']
};
const PRINCIPALI = ['home', 'guardaroba', 'stanza', 'altro'];
const PADRE = { dove: 'home', aggiungi: 'home', elenchi: 'aggiungi', scambia: 'elenchi', completa: 'dove', foto: 'home', voce: 'home', piano: 'home', etichette: 'altro', etichetta: 'etichette', storico: 'altro', impostazioni: 'altro', installa: 'altro', novita: 'altro', ricomincia: 'altro' };
const AZIONI = ['aggiungi', 'foto', 'voce', 'piano', 'impostazioni', 'storico', 'ricomincia']; // schermate dove si «fa» qualcosa (per la misura)
for (const [id, nome] of [['home', 'Home'], ['guardaroba', 'Guardaroba'], ['stanza', 'Stanza'], ['altro', 'Altro']]) {
  const t = el('button', 'tab'); t.dataset.pag = id; t.dataset.t = 'barra-' + id;
  t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icone[id] + '</svg>';
  t.appendChild(document.createTextNode(nome));
  if (id === 'altro') { const p = el('i', 'pallino'); p.id = 'pallinoAltro'; p.hidden = true; t.appendChild(p); }
  $('menuTel').appendChild(t);
}
let paginaScelta = false; // se Otto ha gia' toccato una voce mentre l'app si apriva, l'apertura iniziale non gliela cambia
let corrente = '';
let pila = [];
function apri(pag, senzaImpilare) {
  if (!PAGINE[pag]) pag = 'home';
  paginaScelta = true;
  $('avvisoRiavvio').innerHTML = '';
  if (AZIONI.includes(corrente) && corrente !== pag) Misura.abbandona();
  if (PRINCIPALI.includes(pag)) pila = [];
  else if (corrente && corrente !== pag && !senzaImpilare && pila[pila.length - 1] !== corrente) pila.push(corrente);
  corrente = pag;
  const [titolo, voce] = PAGINE[pag];
  $('titolo').textContent = titolo;
  $('indietro').hidden = PRINCIPALI.includes(pag);
  document.querySelectorAll('#menuTel button').forEach(b => {
    if (b.dataset.pag === voce) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  document.querySelectorAll('.pagina').forEach(s => s.classList.toggle('attiva', s.id === 'p-' + pag));
  Misura.schermata(pag);
  if (AZIONI.includes(pag)) Misura.inizia(pag);
  if (pag === 'home') caricaHome();
  if (pag === 'dove') Catalogo.carica();
  if (pag === 'aggiungi') Catalogo.caricaAggiungi();
  if (pag === 'elenchi') Catalogo.caricaElenchi();
  if (pag === 'scambia') Catalogo.caricaScambia();
  if (pag === 'completa') Catalogo.caricaCompleta();
  if (pag === 'etichette') Etichette.caricaLista();
  if (pag === 'etichetta') Etichette.caricaScheda();
  if (pag === 'stanza') Stanza.carica();
  if (pag === 'guardaroba') Guardaroba.carica();
  if (pag === 'piano') caricaPiano();
  if (pag === 'storico') caricaStorico();
  if (pag === 'impostazioni') apriImpostazioni();
  if (pag === 'installa') mostraInstalla();
  if (pag === 'novita') mostraNovita();
  if (pag === 'ricomincia') preparaRicomincia();
  if (pag === 'altro') { $('versione').textContent = 'Versione ' + VERSIONE; }
  mostraAvvisi();
  aggiornaPallino();
  window.scrollTo(0, 0);
}
function indietro() { apri(pila.pop() || PADRE[corrente] || 'home', true); }
$('indietro').addEventListener('click', indietro);
// Ogni elemento con data-pag apre quella schermata; data-az fa un'azione fissa.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-pag],[data-az],[data-t],button[id],a[id],label[id]');
  if (!b) return;
  const nome = b.dataset.t || b.dataset.pag || b.id;
  if (nome && b.id !== 'toastAnnulla') Misura.tasto(String(nome).toLowerCase());
  if (b.dataset.pag) apri(b.dataset.pag);
  else if (b.dataset.az === 'tutorial') mostraTutorial(0);
});
$('aiuto').addEventListener('click', () => mostraTutorial(0));

// ---------- primo avvio: 3 schede (si vedono una volta sola; «Come funziona» in Altro le rimostra)
const SCHEDE = [
  ['🏠', 'A cosa serve', 'Ricordi dove hai messo le cose della camera. Scrivi nome, gruppo e posto.'],
  ['🔎', 'La cosa che fai di più', 'Scrivi un nome in Home e tocca «Cerca»: ti dico dov\'è.'],
  ['⋯', 'Dove trovi il resto', 'Storico, copia di sicurezza e impostazioni sono sotto «Altro».']
];
let schedaT = 0;
function mostraTutorial(i) {
  schedaT = i;
  const s = SCHEDE[i];
  $('tutorial').hidden = false;
  $('tIco').textContent = s[0]; $('tTit').textContent = s[1]; $('tTxt').textContent = s[2];
  $('tPunti').innerHTML = SCHEDE.map((_, k) => '<i class="' + (k === i ? 'on' : '') + '"></i>').join('');
  $('tAvanti').textContent = i === SCHEDE.length - 1 ? 'Ho capito' : 'Avanti';
  $('tSalta').hidden = i === SCHEDE.length - 1;
  if (i === 0) Misura.schermata('tutorial');
}
function chiudiTutorial() { $('tutorial').hidden = true; try { localStorage.setItem('cp-tutorial', '1'); } catch (e) {} }
$('tAvanti').onclick = () => { if (schedaT < SCHEDE.length - 1) mostraTutorial(schedaT + 1); else chiudiTutorial(); };
$('tSalta').onclick = chiudiTutorial;

// ---------- avvisi in alto: UNO solo alla volta (versione nuova, altrimenti copia da fare)
let eventoInstalla = null;
let versioneNuova = false;
const inApp = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const eIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
function giorniDa(q) { const d = new Date(q); return isNaN(d) ? Infinity : (Date.now() - d.getTime()) / 86400000; }
function copiaDaFare() {
  if (copiaAutomatica()) return null;
  const ultima = Dati.ultimaCopiaScaricata();
  const tutti = eventi.concat(layout, armadio.filter(e => !(String(e.vestito).startsWith('esempio-') && e.tipo === 'nuovo')));
  const nuovi = ultima ? tutti.filter(e => String(e.quando) > ultima).length : tutti.length;
  if (!nuovi) return null;
  if (!ultima) return 'Non hai ancora una copia di sicurezza.';
  if (giorniDa(ultima) >= 7) return 'L\'ultima copia è di ' + Math.floor(giorniDa(ultima)) + ' giorni fa.';
  return null;
}
function mostraAvvisi() {
  const box = $('avvisi'); box.innerHTML = '';
  if (corrente !== 'home' && corrente !== 'altro') return;
  if (versioneNuova) {
    const b = el('div', 'banner'); b.appendChild(el('span', '', 'Versione nuova pronta.'));
    const k = el('button', '', 'Aggiorna ora'); k.onclick = () => location.reload();
    b.appendChild(k); box.appendChild(b); return;
  }
  const c = copiaDaFare();
  if (c) {
    const b = el('div', 'banner'); b.appendChild(el('span', '', c));
    const k = el('button', '', 'Scarica la copia'); k.dataset.t = 'avviso-copia'; k.onclick = () => { apri('storico'); $('scaricaCopia').click(); };
    b.appendChild(k); box.appendChild(b);
  }
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); eventoInstalla = e; if (corrente === 'installa') mostraInstalla(); });
window.addEventListener('appinstalled', () => { eventoInstalla = null; if (corrente === 'installa') mostraInstalla(); });
async function installa() {
  if (!eventoInstalla) return;
  eventoInstalla.prompt();
  try { await eventoInstalla.userChoice; } catch (e) {}
  eventoInstalla = null; mostraInstalla();
}
$('installa').onclick = installa;
function mostraInstalla() {
  const t = $('installaTesto');
  $('installa').hidden = true;
  if (inApp()) t.textContent = 'Camera Perfetta è già installata su questo telefono.';
  else if (eventoInstalla) { t.textContent = 'Così ha la sua icona e si apre a schermo intero.'; $('installa').hidden = false; }
  else if (eIos()) t.textContent = 'Tocca Condividi in Safari, poi «Aggiungi alla schermata Home».';
  else t.textContent = 'Apri il menu del browser (i tre puntini) e scegli «Installa app».';
}

// ---------- HOME
async function caricaHome() {
  try { await ricarica(); } catch (e) { /* la Home si apre lo stesso */ }
  const vuoto = $('homeVuoto'); vuoto.innerHTML = '';
  if (!Catalogo.tutto().length) {
    const c = el('div', 'scheda-vuota');
    c.append(el('p', '', 'Non c\'è ancora niente. Scrivi il nome, scegli gruppo e posto: fatto.'));
    const b = el('button', '', 'Aggiungi oggetti'); b.dataset.pag = 'aggiungi'; b.dataset.t = 'home-vuoto-aggiungi';
    c.appendChild(b); vuoto.appendChild(c);
  }
  mostraAvvisi();
}
function cercaDaHome() {
  const q = $('cercaHome').value.trim();
  // un numero di etichetta (es. S3) apre direttamente quel posto; se non c'è si cerca come una parola qualsiasi
  if (Etichette.eCodice(q)) {
    Etichette.apriCodice(q).then(ok => { if (!ok) { $('cerca').value = q; apri('dove'); } });
    return;
  }
  $('cerca').value = q;
  apri('dove');
}
$('cercaVai').addEventListener('click', cercaDaHome);
$('tuttiOggetti').addEventListener('click', () => { $('cerca').value = ''; }); // la tessera apre l'elenco intero
$('cercaHome').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); cercaDaHome(); } });

// ---------- pallino su Altro quando ci sono novità da vedere (il popup non copre mai la Home)
function novitaDaVedere() { try { const v = localStorage.getItem('cp-novita'); return !!v && v !== VERSIONE; } catch (e) { return false; } }
function aggiornaPallino() {
  const si = novitaDaVedere();
  $('pallinoAltro').hidden = !si; $('pallinoRiga').hidden = !si;
}

// ---------- proposte da confermare (foto e voce)
function mostraProposte(dove, oggetti, fonte, dopo) {
  dove.innerHTML = '';
  if (!oggetti.length) { messaggio(dove, 'Non ho trovato oggetti. Riprova con una foto più chiara o altre parole.'); return; }
  const ul = el('ul', 'l');
  const scelte = [];
  for (const o of oggetti) {
    const prima = memoria.find(m => m.presente && norm(m.nome) === norm(o.nome)) || memoria.find(m => norm(m.nome) === norm(o.nome));
    let tipo = 'nuovo';
    if (prima) tipo = (prima.presente && norm(prima.zona) === norm(o.zona)) ? 'uguale' : 'spostato';
    const li = el('li');
    const lab = el('label', 'scelta');
    const cb = el('input'); cb.type = 'checkbox'; cb.checked = tipo !== 'uguale';
    const testo = el('div');
    const titolo = el('div', 'oggetto', o.nome);
    titolo.appendChild(el('span', 'etichetta e-' + tipo, tipo === 'nuovo' ? 'nuovo' : tipo === 'uguale' ? 'già qui' : 'spostato'));
    testo.append(titolo, el('div', 'posizione', o.zona));
    if (tipo === 'spostato') testo.appendChild(el('div', 'info', 'prima: ' + (prima.zona || '—')));
    lab.append(cb, testo); li.appendChild(lab); ul.appendChild(li);
    scelte.push({ cb, o });
  }
  dove.appendChild(el('p', 'nota', 'Togli la spunta a quello che è sbagliato, poi tocca «Ricorda».'));
  dove.appendChild(ul);
  const b = el('button', 'pri grande', 'Ricorda'); b.dataset.t = 'ricorda';
  b.style.width = '100%';
  dove.appendChild(b);
  const pagina = dove.closest('.pagina');
  if (pagina) pagina.classList.add('con-proposte'); // un solo bottone arancione: «Ricorda»
  b.onclick = () => aBottone(b, 'Salvo...', async () => {
    const scelti = scelte.filter(s => s.cb.checked).map(s => s.o);
    if (!scelti.length) { messaggio(dove, 'Nessun oggetto scelto: non ho salvato niente.'); return; }
    try {
      const prima = fotoMemoria();
      const r = CP.ricorda(eventi, scelti, fonte, '', undefined, zoneNote());
      await Dati.aggiungiEventi(r.eventi);
      await ricarica();
      const e = r.esito;
      const ids = r.eventi.map(x => x.oggetto);
      messaggio(dove, 'Fatto! ' + e.nuovi + ' nuovi, ' + e.spostati + ' spostati' + (e.corretti ? ', ' + e.corretti + ' corretti' : '') + '. Li trovi con «Cerca» in Home.', true);
      if (pagina) pagina.classList.remove('con-proposte');
      Misura.completa();
      Avviso.mostra('Salvato: ' + (e.nuovi + e.spostati + e.corretti) + (e.nuovi + e.spostati + e.corretti === 1 ? ' oggetto' : ' oggetti'),
        ids.length ? async () => { await rimettiOggetti(prima, ids); dove.innerHTML = ''; } : null);
      if (dopo) dopo();
    } catch (err) { Misura.errore('salva-proposte'); messaggio(dove, err.message); }
  });
}

// ---------- FOTO (parte da sola appena scatti o scegli la foto)
// Se Android chiude l'app mentre si sceglie un file dalla galleria, al riavvio si torna qui con una riga calma.
function ricordaSchermata() { try { sessionStorage.setItem('cp-schermata', corrente || 'home'); } catch (e) {} }
function dimenticaSchermata() { try { sessionStorage.removeItem('cp-schermata'); } catch (e) {} }
function proteggiGalleria(input) {
  input.addEventListener('click', ricordaSchermata);
  input.addEventListener('change', dimenticaSchermata);
  input.addEventListener('cancel', dimenticaSchermata);
}
// L'app e' tornata in primo piano senza essere stata ricaricata: la schermata salvata non serve piu'.
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(dimenticaSchermata, 1500); });
proteggiGalleria($('foto'));

// Fotocamera dell'app; se manca o il permesso e' negato: messaggio breve e scelta di un file (senza «capture»).
async function scattaOppureGalleria(dove, galleria, lato) {
  try { return await Fotocamera.scatta(lato); }
  catch (e) {
    dove(e.message + ' Scegli una foto dalla galleria.');
    try { galleria.click(); } catch (x) {}
    return null;
  }
}
function mostraAnteprima(base64) {
  const img = $('anteprima'), vecchio = img.src;
  img.src = 'data:image/jpeg;base64,' + base64;
  if (vecchio && vecchio.startsWith('blob:')) URL.revokeObjectURL(vecchio);
  img.style.display = 'block';
}
async function analizzaFotoPronta(base64) {
  mostraAnteprima(base64);
  try {
    await ricarica();
    const lista = await Gemini.analizzaFoto(base64, 'image/jpeg', memoria);
    mostraProposte($('esitoFoto'), CP.pulisciOggetti(lista, zoneNote()), 'foto');
  } catch (e) { messaggio($('esitoFoto'), messaggioErrore(e)); }
}
$('scattaFoto').addEventListener('click', async () => {
  const base64 = await scattaOppureGalleria(t => messaggio($('esitoFoto'), t), $('foto'), 1600);
  if (!base64) return;
  $('p-foto').classList.remove('con-proposte');
  messaggio($('esitoFoto'), 'Sto guardando la foto...');
  await analizzaFotoPronta(base64);
});
$('foto').addEventListener('change', async () => {
  const file = $('foto').files[0];
  $('foto').value = '';
  if (!file) return;
  $('p-foto').classList.remove('con-proposte');
  messaggio($('esitoFoto'), 'Sto guardando la foto...');
  let base64;
  try { base64 = await rimpicciolisci(file, 1600); }
  catch (e) { messaggio($('esitoFoto'), e.message); return; }
  await analizzaFotoPronta(base64);
});

// Lettura veloce delle misure di un JPEG/PNG (senza decodificarlo) per ridimensionare gia' in lettura.
async function misureImmagine(file) {
  try {
    const b = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (b.getUint32(0) === 0x89504e47) return { l: b.getUint32(16), a: b.getUint32(20) };
    if (b.getUint16(0) !== 0xffd8) return null;
    let p = 2;
    while (p + 9 < b.byteLength) {
      if (b.getUint8(p) !== 0xff) { p++; continue; }
      const m = b.getUint8(p + 1);
      if (m === 0xff) { p++; continue; }
      if ((m >= 0xc0 && m <= 0xcf) && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { a: b.getUint16(p + 5), l: b.getUint16(p + 7) };
      if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { p += 2; continue; }
      p += 2 + b.getUint16(p + 2);
    }
  } catch (e) {}
  return null;
}
function tela2jpeg(tela) {
  const base64 = tela.toDataURL('image/jpeg', 0.85).split(',')[1];
  tela.width = 0; tela.height = 0; // libera la memoria della tela
  return base64;
}
async function rimpicciolisci(file, latoMassimo) {
  // Meno memoria: dove c'e' createImageBitmap la foto grande viene ridotta mentre si legge (mai tutta in memoria).
  if (typeof createImageBitmap === 'function') {
    try {
      const mis = await misureImmagine(file);
      if (mis && mis.l > 0 && mis.a > 0) {
        const opz = {};
        if (Math.max(mis.l, mis.a) > latoMassimo) {
          // un solo lato indicato: l'altro segue in proporzione (anche se la foto e' ruotata)
          if (mis.l >= mis.a) opz.resizeWidth = latoMassimo; else opz.resizeHeight = latoMassimo;
          opz.resizeQuality = 'medium';
        }
        const bmp = await createImageBitmap(file, opz);
        try {
          const scala = Math.min(1, latoMassimo / Math.max(bmp.width, bmp.height));
          const tela = document.createElement('canvas');
          tela.width = Math.max(1, Math.round(bmp.width * scala));
          tela.height = Math.max(1, Math.round(bmp.height * scala));
          tela.getContext('2d').drawImage(bmp, 0, 0, tela.width, tela.height);
          return tela2jpeg(tela);
        } finally { bmp.close(); }
      }
    } catch (e) { /* si usa il metodo di prima */ }
  }
  return new Promise((ok, ko) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const scala = Math.min(1, latoMassimo / Math.max(img.width, img.height));
        const tela = document.createElement('canvas');
        tela.width = Math.round(img.width * scala);
        tela.height = Math.round(img.height * scala);
        tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
        ok(tela2jpeg(tela));
      } catch (e) { ko(new Error('Non riesco a leggere questa foto. Prova con un\'altra.')); }
      finally { URL.revokeObjectURL(url); img.src = ''; }
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Non riesco a leggere questa foto. Prova con un\'altra.')); };
    img.src = url;
  });
}

// ---------- VOCE ("ho messo il caricabatterie nel cassetto": cambia solo la zona)
$('capisci').addEventListener('click', () => aBottone($('capisci'), 'Sto capendo...', async () => {
  const testo = $('testoVoce').value.trim();
  if (!testo) { messaggio($('esitoVoce'), 'Scrivi o detta prima cosa hai spostato.'); return; }
  await interpreta({ testo });
}));
$('audio').addEventListener('change', async () => {
  const file = $('audio').files[0];
  if (!file) return;
  $('p-voce').classList.remove('con-proposte');
  messaggio($('esitoVoce'), 'Sto ascoltando il vocale...');
  const audio = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(file); });
  await interpreta({ audio, tipo: file.type || 'audio/mp4' });
  $('audio').value = '';
});
async function interpreta(dati) {
  const box = $('esitoVoce');
  $('p-voce').classList.remove('con-proposte');
  try {
    await ricarica();
    let r;
    try {
      r = await Gemini.capisciMessaggio(dati.testo, dati.audio, dati.tipo, memoria);
    } catch (e) {
      // Senza Gemini (chiave o rete mancanti) le frasi semplici le capisco da solo: Otto controlla prima di salvare.
      const semplici = dati.testo && ['CHIAVE_MANCANTE', 'RETE', 'OCCUPATO'].includes(e.codice) ? CP.capisciFraseSemplice(dati.testo, memoria) : [];
      if (!semplici.length) throw e;
      mostraProposte(box, CP.pulisciOggetti(semplici, zoneNote()), 'scritto', () => { $('testoVoce').value = ''; });
      box.prepend(el('p', 'nota', 'Gemini non è raggiungibile: ho capito la frase da solo. Controlla bene prima di premere Ricorda.'));
      return;
    }
    mostraProposte(box, CP.pulisciOggetti(r.oggetti, zoneNote()), dati.audio ? 'voce' : 'scritto', () => { $('testoVoce').value = ''; });
    if (dati.audio && r.trascrizione) box.prepend(el('p', 'nota', 'Ho capito: "' + r.trascrizione + '"'));
  } catch (e) { messaggio(box, messaggioErrore(e)); }
}

// ---------- PIANO
let piano = null;
async function caricaPiano() {
  try {
    piano = await Dati.leggiPiano(); await ricarica(); mostraPiano(piano);
    // senza oggetti ricordati non si puo' fare un piano: frase + cosa fare + tasto
    const senza = !piano && !memoria.some(o => o.presente);
    $('pianoSenzaOggetti').innerHTML = '';
    if (senza) { $('pianoVuoto').style.display = 'none'; statoVuoto($('pianoSenzaOggetti'), '📋', 'Per fare un piano devo conoscere le tue cose. Aggiungi i primi oggetti.', 'Aggiungi oggetti', () => apri('aggiungi')); }
  } catch (e) { messaggio($('pianoVista'), e.message); }
}
$('faiPiano').addEventListener('click', () => aBottone($('faiPiano'), 'Preparo il piano... (anche 30 secondi)', async () => {
  try {
    await ricarica();
    if (!memoria.some(o => o.presente)) { caricaPiano(); return; }
    const obiettivo = $('obiettivo').value.trim();
    const r = await Gemini.preparaPiano(obiettivo, memoria);
    const p = CP.costruisciPiano(r, obiettivo, zoneNote());
    if (!p.passi.length) { messaggio($('pianoVista'), 'Gemini non ha trovato passi utili. Riprova tra poco.'); return; }
    const pianoPrima = piano;
    await Dati.salvaPiano(p); // il piano di prima non si cancella: va tra i piani vecchi
    piano = p; mostraPiano(piano);
    Misura.completa();
    Avviso.mostra('Piano pronto', pianoPrima ? async () => { await Dati.salvaPiano(pianoPrima); piano = pianoPrima; mostraPiano(piano); } : null);
  } catch (e) { messaggio($('pianoVista'), messaggioErrore(e)); }
}));
function mostraPiano(p) {
  const v = $('pianoVista');
  v.innerHTML = '';
  $('pianoVuoto').style.display = p ? 'none' : 'block';
  if (!p) return;
  const passi = p.passi || [];
  const fatti = passi.filter(x => x.stato !== 'da fare').length;
  v.appendChild(el('h2', '', p.titolo || 'Piano di riordino'));
  if (p.obiettivo) v.appendChild(el('p', 'nota', 'Obiettivo: ' + p.obiettivo));
  v.appendChild(el('div', 'nota num', fatti + ' di ' + passi.length + ' passi fatti'));
  const barra = el('div', 'prog'); const dentro = el('i'); dentro.style.width = (passi.length ? 100 * fatti / passi.length : 0) + '%';
  barra.appendChild(dentro); v.appendChild(barra);
  const esito = el('div');
  for (const s of passi) {
    const c = el('div', 'card passo' + (s.stato === 'fatto' ? ' fatto' : s.stato === 'saltato' ? ' saltato' : '') + (s.decidi ? ' decidi' : ''));
    const t = el('div'); t.appendChild(el('span', 'n num', s.n + '.')); t.appendChild(document.createTextNode(s.testo));
    c.append(t, el('div', 'info', s.perche));
    if (s.decidi) c.appendChild(el('div', 'banner', 'Qui decidi tu. L\'app non butta e non dà via niente senza il tuo sì: se non sei sicuro, salta il passo.'));
    for (const m of (s.spostamenti || [])) c.appendChild(el('div', 'posizione', '→ ' + m.nome + ': ' + (m.zona || CP.pulisciZona(m.posizione) || '')));
    const az = el('div', 'az');
    if (s.stato === 'da fare') {
      const f = el('button', 'ok', s.decidi ? 'Sì, l\'ho deciso io: fatto' : 'Fatto');
      const k = el('button', '', 'Salta');
      f.onclick = () => segnaPasso(s, 'fatto', esito);
      k.onclick = () => segnaPasso(s, 'saltato', esito);
      az.append(f, k);
    } else {
      c.appendChild(el('div', 'info', (s.stato === 'fatto' ? 'Fatto ' : 'Saltato ') + data(s.quando)));
      const r = el('button', '', 'Rimetti da fare');
      r.onclick = () => segnaPasso(s, 'da fare', esito);
      az.appendChild(r);
    }
    c.appendChild(az);
    v.appendChild(c);
  }
  v.appendChild(esito);
  const nuovo = el('button', '', 'Fai un piano nuovo');
  nuovo.onclick = () => {
    if (!confirm('Preparo un piano nuovo? Quello di adesso resta salvato tra i piani vecchi.')) return;
    $('pianoVuoto').style.display = 'block'; v.innerHTML = ''; window.scrollTo(0, 0);
  };
  v.appendChild(nuovo);
}
let passoInCorso = false; // un doppio tocco non deve scrivere due volte nello storico
async function segnaPasso(s, stato, esitoBox) {
  if (passoInCorso) return;
  if (stato === 'fatto' && s.decidi && !confirm('Confermi che questa scelta l\'hai fatta tu?')) return;
  passoInCorso = true;
  try {
    let esito = null, prima = null, ids = [];
    const statoPrima = s.stato, quandoPrima = s.quando;
    if (stato === 'fatto' && s.stato !== 'fatto' && (s.spostamenti || []).length) {
      await ricarica();
      prima = fotoMemoria();
      const r = CP.ricorda(eventi, s.spostamenti, 'riordino', 'passo ' + s.n + ' del piano', undefined, zoneNote());
      await Dati.aggiungiEventi(r.eventi);
      await ricarica();
      esito = r.esito; ids = r.eventi.map(x => x.oggetto);
    }
    s.stato = stato;
    s.quando = CP.adesso();
    await Dati.aggiornaPiano(piano);
    mostraPiano(piano);
    if (stato !== 'da fare') {
      Misura.completa();
      Avviso.mostra(stato === 'fatto' ? 'Passo fatto' : 'Passo saltato', async () => {
        if (prima && ids.length) await rimettiOggetti(prima, ids);
        s.stato = statoPrima; s.quando = quandoPrima;
        await Dati.aggiornaPiano(piano);
        mostraPiano(piano);
      });
    }
    if (esito && (esito.spostati || esito.nuovi || esito.corretti)) {
      const box = $('pianoVista').lastChild.previousSibling;
      messaggio(box, 'Ho aggiornato la memoria: ' + (esito.spostati + esito.nuovi + esito.corretti) + ' oggetti hanno una zona nuova.', true);
    }
  } catch (e) { Misura.errore('passo'); messaggio(esitoBox, e.message); }
  finally { passoInCorso = false; }
}

// ---------- STORICO E COPIE
const parole = { nuovo: 'ricordato', spostato: 'spostato', corretto: 'corretto', tolto: 'tolto dall\'elenco', stato: 'scelta' };
const paroleStato = { tieni: 'tieni', sposta: 'da spostare', butta: 'da buttare (confermato da te)' };
const fonti = { foto: 'da foto', voce: 'da vocale', scritto: 'da messaggio', 'a mano': 'a mano', riordino: 'dal riordino' };
function rigaEvento(e) {
  const li = el('li', 'evento');
  const t = el('div');
  t.appendChild(el('b', '', e.nome));
  if (e.tipo === 'stato') {
    t.appendChild(document.createTextNode(': ' + (paroleStato[e.stato] || e.stato || 'da decidere') +
      (e.stato === 'sposta' && e.dest ? ' → ' + (Mobili.luogo({ mobile: e.dest.mobile, parte: e.dest.parte, zona: e.dest.testo }, stanzaSt) || e.dest.testo || '') : '')));
  } else {
    t.appendChild(document.createTextNode(' ' + (parole[e.tipo] || e.tipo) + (e.tipo === 'tolto' || !e.zona ? '' : ': ')));
    if (e.tipo !== 'tolto' && e.zona) t.appendChild(el('span', 'zona', e.zona + (e.gruppo ? ' · ' + e.gruppo : '')));
  }
  li.append(t, el('div', 'quando', data(e.quando) + ' · ' + (fonti[e.fonte] || e.fonte || '') + (e.nota && e.tipo !== 'tolto' ? ' · ' + e.nota : '')));
  return li;
}
async function caricaStorico() {
  try {
    await ricarica();
    const box = $('eventi'); box.innerHTML = '';
    if (!eventi.length) statoVuoto(box, '🕘', 'Ancora niente. Lo storico comincia dal primo oggetto che aggiungi.', 'Aggiungi oggetti', () => apri('aggiungi'), true);
    const ultimi = eventi.slice().reverse();
    const ul = el('ul', 'l'); ultimi.slice(0, 500).forEach(e => ul.appendChild(rigaEvento(e))); box.appendChild(ul);
    if (ultimi.length > 500) box.appendChild(el('p', 'nota', 'Mostro gli ultimi 500 di ' + ultimi.length + '. Gli altri sono tutti salvati.'));
    const ult = Dati.ultimaCopiaScaricata();
    $('statoCopia').textContent = (ult ? 'Ultima copia scaricata: ' + data(ult) + '.' : 'Non hai ancora scaricato nessuna copia.') +
      ' Copie del giorno dentro il telefono: ' + await Dati.numeroCopieGiorno() + '.';
    mostraArchivio();
    $('condividiCopia').hidden = !(navigator.canShare && navigator.share);
  } catch (e) { messaggio($('eventi'), e.message); }
}
function mostraArchivio() {
  const s = Archivio.stato(), u = Archivio.ultima(), fino = u ? ' Ultima: ' + data(u) + '.' : '';
  $('statoArchivio').textContent = ({
    nochiave: 'Copia automatica spenta: apri la Centrale su questo telefono e metti la sua chiave.',
    chiavescaduta: 'Copia automatica ferma: la chiave della Centrale è scaduta.' + fino,
    noaccesso: 'Copia automatica ferma: la chiave della Centrale non apre l\'archivio.' + fino,
    rete: 'Copia automatica in attesa di internet.' + fino,
    illeggibile: 'Copia automatica ferma: la copia nell\'archivio non si legge e non la tocco.' + fino,
    bloccato: 'Copia automatica ferma per non perdere niente.' + fino
  })[s] || (u ? 'Copia automatica attiva.' + fino : 'Copia automatica: la preparo...');
}
// Copia automatica riuscita da poco: il promemoria della copia a mano non serve.
const copiaAutomatica = () => !!Archivio.ultima() && giorniDa(Archivio.ultima()) < 7;
Archivio.alRitorno(async r => {
  if (r.stato !== 'ok' && r.stato !== 'nochiave' && r.stato !== 'rete') Misura.errore('archivio');
  if (r.rimesse) {
    await ricarica();
    Avviso.mostra('Ripresi i tuoi dati dalla copia automatica');
    if (corrente === 'home' || corrente === 'storico') apri(corrente);
  }
  mostraArchivio(); mostraAvvisi();
});
async function fileCopia() {
  const c = await Dati.copiaCompleta(true);
  const nome = 'camera-perfetta-copia-' + CP.adesso().slice(0, 10) + '.json';
  return new File([JSON.stringify(c)], nome, { type: 'application/json' });
}
$('scaricaCopia').addEventListener('click', () => aBottone($('scaricaCopia'), 'Preparo...', async () => {
  try {
    const f = await fileCopia();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    Dati.segnaCopiaScaricata();
    messaggio($('esitoCopia'), 'Copia scaricata: ' + f.name + '. La trovi nei Download del telefono.', true);
    Misura.completa(); Avviso.mostra('Copia scaricata');
    mostraAvvisi(); caricaStorico();
  } catch (e) { Misura.errore('copia'); messaggio($('esitoCopia'), e.message); }
}));
$('condividiCopia').addEventListener('click', () => aBottone($('condividiCopia'), 'Preparo...', async () => {
  try {
    const f = await fileCopia();
    if (!navigator.canShare || !navigator.canShare({ files: [f] })) { messaggio($('esitoCopia'), 'Questo telefono non può condividere il file: usa «Scarica una copia».'); return; }
    await navigator.share({ files: [f], title: 'Copia di Camera Perfetta' });
    Dati.segnaCopiaScaricata();
    messaggio($('esitoCopia'), 'Copia condivisa.', true);
    Misura.completa(); Avviso.mostra('Copia condivisa');
    mostraAvvisi(); caricaStorico();
  } catch (e) { if (e && e.name !== 'AbortError') messaggio($('esitoCopia'), 'Non sono riuscito a condividere: usa «Scarica una copia».'); }
}));
$('fileCopia').addEventListener('change', async () => {
  const file = $('fileCopia').files[0];
  if (!file) return;
  try {
    const copia = JSON.parse(await file.text());
    const { righe: rimesse, piano: pianoRimesso } = await Archivio.rimetti(copia);
    await ricarica();
    messaggio($('esitoCopia'), rimesse ? 'Fatto: rimesse ' + rimesse + ' righe che mancavano' + (pianoRimesso ? ' e il piano di riordino' : '') + '.'
      : 'Tutto era già al suo posto: non mancava niente.', true);
    Avviso.mostra(rimesse ? 'Rimesse ' + rimesse + ' righe' : 'Non mancava niente');
    caricaStorico();
  } catch (e) { Misura.errore('ripristino'); messaggio($('esitoCopia'), (e instanceof SyntaxError || e.message === 'COPIA_NON_VALIDA') ? 'Questo file non è una copia di Camera Perfetta.' : e.message); }
  $('fileCopia').value = '';
});

// ---------- RICOMINCIA DA CAPO (2.0.3). LINEA ROSSA: lo storico si perde solo se lo decide Otto, e solo dopo una copia.
// Passo 1: scarica la copia (questa volta, in questa pagina). Passo 2: spunta «la copia è nei Download».
// Passo 3: «Cancella tutto» e un secondo tocco entro 6 secondi. Solo allora si cancella.
let rcCopiaFatta = false, rcArmato = 0;
function rcAggiorna() {
  $('rcSpuntaRiga').hidden = !rcCopiaFatta;
  $('rcCancella').disabled = !(rcCopiaFatta && $('rcSpunta').checked);
  if ($('rcCancella').disabled) rcDisarma();
}
function rcDisarma() { clearTimeout(rcArmato); rcArmato = 0; $('rcCancella').textContent = '2. Cancella tutto'; }
function preparaRicomincia() {
  rcCopiaFatta = false; $('rcSpunta').checked = false;
  $('rcEsitoCopia').innerHTML = ''; $('rcEsito').innerHTML = '';
  rcAggiorna();
}
$('rcSpunta').addEventListener('change', rcAggiorna);
$('rcCopia').addEventListener('click', () => aBottone($('rcCopia'), 'Preparo...', async () => {
  try {
    const f = await fileCopia();
    // la copia deve rileggersi e contenere quello che c'e' ora, altrimenti non si va avanti
    const letta = JSON.parse(await f.text());
    if (!letta || !Array.isArray(letta.eventi) || letta.eventi.length !== (await Dati.eventi()).length) throw new Error('La copia non è venuta bene: non cancello niente. Riprova.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    Dati.segnaCopiaScaricata();
    rcCopiaFatta = true;
    messaggio($('rcEsitoCopia'), 'Copia scaricata: ' + f.name + '. Controlla che sia nei Download, poi spunta qui sotto.', true);
  } catch (e) { rcCopiaFatta = false; Misura.errore('copia'); messaggio($('rcEsitoCopia'), e.message); }
  rcAggiorna();
}));
$('rcCancella').addEventListener('click', async () => {
  if ($('rcCancella').disabled) return;
  if (!rcArmato) {
    $('rcCancella').textContent = 'Tocca ancora: cancello tutto';
    rcArmato = setTimeout(rcDisarma, 6000);
    return;
  }
  rcDisarma(); $('rcCancella').disabled = true;
  messaggio($('rcEsito'), 'Cancello...');
  try {
    await Dati.cancellaTutto();
    Misura.completa();
    messaggio($('rcEsito'), 'Fatto: la memoria è vuota. Riparto da capo...', true);
    setTimeout(() => { location.hash = 'home'; location.reload(); }, 1200);
  } catch (e) { Misura.errore('ricomincia'); messaggio($('rcEsito'), e.message); rcAggiorna(); }
});

// ---------- Impostazioni (chiave di Gemini)
function mostraStatoChiave() {
  const k = Gemini.chiave();
  $('statoChiave').textContent = k ? 'Chiave salvata su questo telefono (finisce con ' + k.slice(-4) + ').' : 'Nessuna chiave: incollala qui sotto, una volta sola.';
  $('togliChiave').hidden = !k;
}
function apriImpostazioni() {
  mostraStatoChiave();
  $('campoChiave').value = ''; $('esitoChiave').innerHTML = '';
  $('statoMemoria').textContent = $('statoMemoria').dataset.testo || '';
}
$('salvaChiave').addEventListener('click', () => aBottone($('salvaChiave'), 'Provo...', async () => {
  const k = $('campoChiave').value.trim();
  if (k.length < 20 || /\s/.test(k)) { messaggio($('esitoChiave'), 'Questa non sembra una chiave: incollala tutta, senza spazi.'); return; }
  const prima = Gemini.chiave();
  Gemini.salvaChiave(k);
  try {
    await Gemini.provaChiave();
    $('campoChiave').value = '';
    mostraStatoChiave();
    messaggio($('esitoChiave'), 'Chiave salvata e funziona.', true);
    Misura.completa();
    Avviso.mostra('Chiave salvata', async () => { if (prima) Gemini.salvaChiave(prima); else Gemini.togliChiave(); mostraStatoChiave(); $('esitoChiave').innerHTML = ''; });
  } catch (e) {
    if (e.codice === 'CHIAVE_NON_VALIDA' || e.codice === 'RIFIUTATA') { // chiave sbagliata: si torna a quella di prima
      if (prima) Gemini.salvaChiave(prima); else Gemini.togliChiave();
      mostraStatoChiave();
    }
    messaggio($('esitoChiave'), e.codice === 'RETE' ? 'Chiave salvata, ma non riesco a provarla: controlla internet.' : e.message);
  }
}));
$('togliChiave').addEventListener('click', () => {
  const chiave = Gemini.chiave();
  Gemini.togliChiave(); mostraStatoChiave(); $('esitoChiave').innerHTML = '';
  Avviso.mostra('Chiave tolta da questo telefono', async () => { if (chiave) Gemini.salvaChiave(chiave); mostraStatoChiave(); });
});

// ---------- Novità: una pagina sotto Altro (mai un popup sopra la Home); un pallino su Altro dice che ce ne sono
function mostraNovita() {
  let vista = '';
  try { vista = localStorage.getItem('cp-novita') || ''; } catch (e) {}
  const box = $('elencoNovita'); box.innerHTML = '';
  NOVITA.forEach((n, i) => {
    box.appendChild(el('h3', '', 'Versione ' + n.ver));
    n.voci.forEach(t => box.appendChild(el('div', 'novita-voce' + (i === 0 && vista !== VERSIONE ? ' nuova' : ''), t)));
  });
  try { localStorage.setItem('cp-novita', VERSIONE); } catch (e) {}
  aggiornaPallino();
}

// ---------- avvio
$('versione').textContent = 'Versione ' + VERSIONE;
window.addEventListener('error', () => Misura.errore('js'));
(async function avvio() {
  // le altre parti dell'app (stanza, guardaroba, catalogo) sono nei file dopo questo
  if (document.readyState === 'loading') await new Promise(ok => document.addEventListener('DOMContentLoaded', ok, { once: true }));
  const stabile = await Dati.chiediMemoriaStabile();
  $('statoMemoria').dataset.testo = stabile
    ? 'La memoria dell\'app è protetta: il telefono non la cancella da solo.'
    : 'Ogni tanto scarica una copia (Altro › Storico e copia): è la tua sicurezza.';
  let primaApertura = false;
  try {
    const vista = localStorage.getItem('cp-novita');
    const vuota = !Gemini.chiave() && !(await Dati.eventi()).length;
    // primissima apertura (memoria vuota): niente pallino. Chi aggiorna da una versione vecchia vede il pallino su Altro.
    if (!vista) localStorage.setItem('cp-novita', vuota ? VERSIONE : '1.2.0');
    primaApertura = !localStorage.getItem('cp-tutorial');
  } catch (e) {}
  // Android puo' aver chiuso l'app mentre si sceglieva un file: si torna dove si era, con una riga calma.
  let ripresa = '';
  try { ripresa = sessionStorage.getItem('cp-schermata') || ''; sessionStorage.removeItem('cp-schermata'); } catch (e) {}
  if (ripresa && !PAGINE[ripresa]) ripresa = 'home';
  const inizio = ripresa || location.hash.slice(1);
  const giaToccata = paginaScelta;
  const codiceQr = Etichette.codiceDaUrl();   // aperta dal codice di un'etichetta (?e=S3)
  if (codiceQr) Etichette.pulisciUrl();
  if (!paginaScelta) apri(PAGINE[inizio] ? inizio : 'home');
  if (codiceQr && !giaToccata) Etichette.apriCodice(codiceQr).then(ok => { if (!ok) messaggio($('avvisoRiavvio'), 'Non trovo l\'etichetta ' + codiceQr + ' su questo telefono. Apri l\'app dalla sua icona e scrivi ' + codiceQr + ' in Home.'); });
  if (ripresa && !giaToccata) messaggio($('avvisoRiavvio'), 'Il telefono ha chiuso l\'app per liberare memoria. Riprova: ora la foto si fa dentro l\'app.');
  aggiornaPallino();
  Archivio.sincronizza();
  if (primaApertura) mostraTutorial(0);   // al primo avvio: 3 schede, con «Salta»
})();

if ('serviceWorker' in navigator) {
  const eraControllata = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (eraControllata) { versioneNuova = true; mostraAvvisi(); } });
}

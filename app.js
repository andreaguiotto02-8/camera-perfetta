'use strict';
// Camera Perfetta (app installabile). Tutto sta sul telefono: memoria, storico, piano.
// Le foto e i vocali vanno solo a Gemini e non vengono salvati.
const VERSIONE = '1.2.0';
window.CP_VERSIONE = VERSIONE;

const NOVITA = [
  { ver: '1.2.0', voci: [
    'Nuovo «Guardaroba»: i tuoi vestiti in tre gruppi, Nell\'armadio, A lavare, Non so dove sia. Un tocco sulla riga per cambiare.',
    '«+ Nuovo vestito»: foto (se vuoi), tipo e Salva. Con la chiave di Gemini il nome te lo propone lui.',
    '«Seleziona» sposta tanti vestiti insieme; in A lavare c\'è «Tutto lavato».',
    'C\'è anche la pagina «Stanza»: la camera vista dall\'alto, con cosa c\'è in ogni mobile. Niente si segna «butta» senza il tuo sì.',
    'Lo Storico si apre dall\'orologio in alto. La copia di sicurezza contiene anche vestiti e foto.'
  ] },
  { ver: '1.1.0', voci: [
    'Nuova pagina «Stanza»: la camera vista dall\'alto, con i mobili come rettangoli. Trascinali per spostarli, «Ruota» e le misure si cambiano con pochi tocchi.',
    'Tocca un mobile e vedi cosa c\'è in ogni cassetto, anta o ripiano. Aggiungi cose scrivendo, a voce o con una foto: Gemini propone la lista e tu confermi.',
    'Per ogni cosa: Tieni, Sposta (con il nuovo posto) o Butta. «Butta» si segna solo dopo il tuo sì e non cancella niente: resta tutto nello storico.',
    'I mobili di esempio hanno misure inventate (bordo tratteggiato): correggile con quelle vere, senza perdere niente.',
    'Mobili e contenuto stanno sul telefono, nella copia di sicurezza e si scaricano per fare il modello 3D della stanza.'
  ] },
  { ver: '1.0.1', voci: [
    'In «Dov\'è?» puoi dettare la domanda intera: «dove sono le chiavi?».',
    'La copia di sicurezza si scarica con un tocco dall\'avviso, e in Storico sta in cima.',
    'Se Gemini è occupato, l\'app riprova da sola e te lo dice chiaramente.',
    'Un doppio tocco sui passi del Riordino non conta più due volte.'
  ] },
  { ver: '1.0.0', voci: [
    'Ora Camera Perfetta si installa sul telefono con la sua icona, come le altre app.',
    'Il computer di casa non serve più: funziona dove vuoi tu, anche fuori casa.',
    'La chiave di Gemini la incolli una volta sola nelle Impostazioni (l\'ingranaggio in alto) e resta solo sul telefono.',
    'Ogni oggetto ha solo una zona semplice: «scrivania», «cassetto», «letto». Se scrivi «ho messo il caricabatterie nel cassetto» cambia solo la zona.',
    'Foto, Ho spostato, Riordino, Storico e Dov\'è? funzionano come prima. Per portare qui quello che avevi sul computer: Storico → Rimetti da una copia.',
    'La copia dello Storico si scarica o si condivide dal telefono; l\'app ti ricorda quando è ora di farla.'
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
function zoneNote() { return Array.from(new Set(memoria.filter(o => o.presente && o.zona).map(o => o.zona))).sort(); }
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
  if (e && (e.codice === 'CHIAVE_MANCANTE' || e.codice === 'CHIAVE_NON_VALIDA')) apriImpostazioni();
  return (e && e.message) || 'Qualcosa è andato storto. Riprova.';
}

// ---------- menu (in alto sul PC, in basso sul telefono)
const icone = {
  stanza: '<path d="M4 4h16v16H4z"/><path d="M4 10h7M15 4v6M20 15h-7v5"/>',
  dove: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  foto: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  voce: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  piano: '<path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
  storico: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  guardaroba: '<path d="M12 9V8c0-1 2-1.300 2-3a2 2 0 10-4 0M12 9l-8.500 6.500c-1 .8-.5 2.500.8 2.500h15.400c1.300 0 1.800-1.700.8-2.500z"/>'
};
const voci = [['dove', 'Dov\'è?'], ['guardaroba', 'Guardaroba'], ['stanza', 'Stanza'], ['foto', 'Foto'], ['voce', 'Ho spostato'], ['piano', 'Riordino'], ['storico', 'Storico']];
for (const [id, nome] of voci) {
  const a = el('button', '', nome); a.dataset.pag = id; $('menuPc').appendChild(a);
  if (id === 'storico') continue; // sul telefono lo Storico sta in alto (orologio): in basso non c'e' posto
  const t = el('button', 'tab'); t.dataset.pag = id;
  t.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icone[id] + '</svg>';
  t.appendChild(document.createTextNode(nome)); $('menuTel').appendChild(t);
}
document.querySelectorAll('[data-pag]').forEach(b => b.addEventListener('click', () => apri(b.dataset.pag)));
let paginaScelta = false; // se Otto ha gia' toccato una voce mentre l'app si apriva, l'apertura iniziale non gliela cambia
function apri(pag) {
  paginaScelta = true;
  document.querySelectorAll('#menuPc button').forEach(b => b.classList.toggle('act', b.dataset.pag === pag));
  document.querySelectorAll('#menuTel button').forEach(b => {
    if (b.dataset.pag === pag) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  $('apriStorico').classList.toggle('act', pag === 'storico');
  document.querySelectorAll('.pagina').forEach(s => s.classList.toggle('attiva', s.id === 'p-' + pag));
  if (pag === 'dove') caricaMemoria();
  if (pag === 'stanza') Stanza.carica();
  if (pag === 'guardaroba') Guardaroba.carica();
  if (pag === 'piano') caricaPiano();
  if (pag === 'storico') caricaStorico();
  mostraAvvisi();
  window.scrollTo(0, 0);
}

// ---------- avvisi in alto (installa, versione nuova, copia da fare)
let eventoInstalla = null;
let versioneNuova = false;
const inApp = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
const eIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
function giorniDa(q) { const d = new Date(q); return isNaN(d) ? Infinity : (Date.now() - d.getTime()) / 86400000; }
function copiaDaFare() {
  const ultima = Dati.ultimaCopiaScaricata();
  const tutti = eventi.concat(layout, armadio.filter(e => !(String(e.vestito).startsWith('esempio-') && e.tipo === 'nuovo')));
  const nuovi = ultima ? tutti.filter(e => String(e.quando) > ultima).length : tutti.length;
  if (!nuovi) return null;
  if (!ultima) return 'Non hai ancora scaricato una copia dello Storico. Fallo ora: se perdi il telefono, la copia salva tutto.';
  if (giorniDa(ultima) >= 7) return 'Sono passati ' + Math.floor(giorniDa(ultima)) + ' giorni dall\'ultima copia dello Storico, e da allora ci sono ' + nuovi + ' novità.';
  return null;
}
function mostraAvvisi() {
  const box = $('avvisi'); box.innerHTML = '';
  if (versioneNuova) {
    const b = el('div', 'banner', 'Versione nuova pronta. ');
    const k = el('button', 'pri', 'Aggiorna ora'); k.onclick = () => location.reload();
    b.append(el('br'), k); box.appendChild(b);
  }
  const c = copiaDaFare();
  if (c) {
    const b = el('div', 'banner', c + ' ');
    const k = el('button', 'pri', 'Scarica la copia'); k.onclick = () => { apri('storico'); $('scaricaCopia').click(); };
    if (!$('p-storico').classList.contains('attiva')) { b.append(el('br'), k); box.appendChild(b); }
  }
  if (!inApp() && !sessionStorage.getItem('cp-no-installa') && $('p-dove').classList.contains('attiva')) {
    if (eventoInstalla) {
      const b = el('div', 'banner', 'Installa Camera Perfetta sul telefono: avrà la sua icona. ');
      const k = el('button', 'pri', 'Installa'); k.onclick = installa;
      const n = el('button', '', 'Non ora'); n.onclick = () => { sessionStorage.setItem('cp-no-installa', '1'); mostraAvvisi(); };
      const az = el('div', 'az'); az.append(k, n); b.append(el('br'), az); box.appendChild(b);
    } else if (eIos()) {
      const b = el('div', 'banner', 'Per avere l\'icona: tocca il tasto Condividi di Safari e poi «Aggiungi alla schermata Home». ');
      const n = el('button', '', 'Ho capito'); n.onclick = () => { sessionStorage.setItem('cp-no-installa', '1'); mostraAvvisi(); };
      b.append(el('br'), n); box.appendChild(b);
    }
  }
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); eventoInstalla = e; $('installa').hidden = false; mostraAvvisi(); });
window.addEventListener('appinstalled', () => { eventoInstalla = null; $('installa').hidden = true; mostraAvvisi(); });
async function installa() {
  if (!eventoInstalla) return;
  eventoInstalla.prompt();
  try { await eventoInstalla.userChoice; } catch (e) {}
  eventoInstalla = null; $('installa').hidden = true; mostraAvvisi();
}
$('installa').onclick = installa;

// ---------- DOV'E' (solo la zona)
async function caricaMemoria() {
  try { await ricarica(); mostraMemoria(); mostraAvvisi(); }
  catch (e) { messaggio($('elenco'), e.message); }
}
$('cerca').addEventListener('input', mostraMemoria);
function mostraMemoria() {
  const box = $('elenco');
  box.innerHTML = '';
  const presenti = memoria.filter(o => o.presente);
  if (presenti.length === 0) {
    const m = el('div', 'banner', 'Non ricordo ancora nessun oggetto. ');
    const vai = el('button', 'pri', 'Fotografa la camera');
    vai.style.marginTop = '.5em'; vai.onclick = () => apri('foto');
    m.append(el('br'), vai); box.appendChild(m);
    return;
  }
  const trovati = CP.cerca(presenti, $('cerca').value);
  if (trovati.length === 0) { messaggio(box, 'Non trovo "' + $('cerca').value + '". Prova un\'altra parola.'); return; }
  const zone = new Map();
  for (const o of trovati) {
    const k = norm(o.zona) || 'altro';
    if (!zone.has(k)) zone.set(k, { nome: o.zona || 'altro', lista: [] });
    zone.get(k).lista.push(o);
  }
  box.appendChild(el('p', 'nota num', trovati.length + (trovati.length === 1 ? ' oggetto' : ' oggetti')));
  for (const z of Array.from(zone.values()).sort((a, b) => a.nome.localeCompare(b.nome))) {
    box.appendChild(el('h3', '', z.nome));
    const ul = el('ul', 'l');
    z.lista.sort((a, b) => a.nome.localeCompare(b.nome)).forEach(o => ul.appendChild(vocePosto(o)));
    box.appendChild(ul);
  }
}
function vocePosto(o) {
  const li = el('li', 'tocca');
  li.append(el('div', 'oggetto', o.nome));
  const dove = Mobili.luogo(o, stanzaSt);
  if (o.mobile && dove && norm(dove) !== norm(o.zona)) li.appendChild(el('div', 'posizione', dove)); // es. «Armadio › cassetto 1»
  if (o.stato) li.appendChild(el('div', 'info', Mobili.descriviStato(o, stanzaSt)));
  li.append(
    el('div', 'info', 'aggiornato ' + data(o.aggiornato) + (o.spostamenti ? ' · spostato ' + o.spostamenti + (o.spostamenti === 1 ? ' volta' : ' volte') : '')));
  li.addEventListener('click', ev => {
    if (ev.target.closest('.dettagli')) return;
    const aperto = li.querySelector('.dettagli');
    if (aperto) { aperto.remove(); return; }
    li.appendChild(dettagliOggetto(o));
  });
  return li;
}
function dettagliOggetto(o) {
  const d = el('div', 'dettagli');
  const zona = el('input'); zona.type = 'text'; zona.value = o.zona; zona.setAttribute('list', 'zoneNote');
  const nome = el('input'); nome.type = 'text'; nome.value = o.nome;
  const salva = el('button', 'pri', 'Salva');
  const storia = el('button', '', 'Dove è stato');
  const togli = el('button', '', 'Togli dall\'elenco');
  const az = el('div', 'az'); az.append(salva, storia, togli);
  const esito = el('div');
  d.append(el('div', 'nota', 'Zona:'), zona, el('div', 'nota', 'Nome:'), nome, az, esito);
  salva.onclick = () => aBottone(salva, 'Salvo...', async () => {
    try {
      const r = CP.ricorda(eventi, [{ id: o.id, nome: nome.value, zona: zona.value }], 'a mano', '');
      await Dati.aggiungiEventi(r.eventi);
      await ricarica(); mostraMemoria();
    } catch (e) { messaggio(esito, e.message); }
  });
  storia.onclick = () => {
    esito.innerHTML = '';
    const ul = el('ul', 'l');
    eventi.filter(e => e.oggetto === o.id).reverse().forEach(e => ul.appendChild(rigaEvento(e)));
    esito.appendChild(ul);
  };
  togli.onclick = async () => {
    if (!confirm('Tolgo "' + o.nome + '" dall\'elenco? Non butto niente: resta nello storico e torna se lo rifotografi.')) return;
    try {
      const ev = CP.togli(eventi, o.id);
      if (ev) await Dati.aggiungiEventi([ev]);
      await ricarica(); mostraMemoria();
    } catch (e) { messaggio(esito, e.message); }
  };
  return d;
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
  dove.appendChild(el('p', 'nota', 'Togli la spunta a quello che è sbagliato, poi premi Ricorda.'));
  dove.appendChild(ul);
  const b = el('button', 'pri grande', 'Ricorda');
  b.style.width = '100%';
  dove.appendChild(b);
  b.onclick = () => aBottone(b, 'Salvo...', async () => {
    const scelti = scelte.filter(s => s.cb.checked).map(s => s.o);
    if (!scelti.length) { messaggio(dove, 'Nessun oggetto scelto: non ho salvato niente.'); return; }
    try {
      const r = CP.ricorda(eventi, scelti, fonte, '');
      await Dati.aggiungiEventi(r.eventi);
      await ricarica();
      const e = r.esito;
      messaggio(dove, 'Fatto! ' + e.nuovi + ' nuovi, ' + e.spostati + ' spostati' + (e.corretti ? ', ' + e.corretti + ' corretti' : '') + '. Li trovi in Dov\'è?', true);
      if (dopo) dopo();
    } catch (err) { messaggio(dove, err.message); }
  });
}

// ---------- FOTO (parte da sola appena scegli la foto)
$('foto').addEventListener('change', async () => {
  const file = $('foto').files[0];
  if (!file) return;
  $('anteprima').src = URL.createObjectURL(file);
  $('anteprima').style.display = 'block';
  messaggio($('esitoFoto'), 'Sto guardando la foto...');
  try {
    await ricarica();
    const immagine = await rimpicciolisci(file, 1600);
    const lista = await Gemini.analizzaFoto(immagine, 'image/jpeg', memoria);
    mostraProposte($('esitoFoto'), CP.pulisciOggetti(lista, zoneNote()), 'foto');
  } catch (e) { messaggio($('esitoFoto'), messaggioErrore(e)); }
  $('foto').value = '';
});
function rimpicciolisci(file, latoMassimo) {
  return new Promise((ok, ko) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scala = Math.min(1, latoMassimo / Math.max(img.width, img.height));
      const tela = document.createElement('canvas');
      tela.width = Math.round(img.width * scala);
      tela.height = Math.round(img.height * scala);
      tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
      URL.revokeObjectURL(url);
      ok(tela.toDataURL('image/jpeg', 0.85).split(',')[1]);
    };
    img.onerror = () => ko(new Error('Non riesco a leggere questa foto. Prova con un\'altra.'));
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
  messaggio($('esitoVoce'), 'Sto ascoltando il vocale...');
  const audio = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(file); });
  await interpreta({ audio, tipo: file.type || 'audio/mp4' });
  $('audio').value = '';
});
async function interpreta(dati) {
  const box = $('esitoVoce');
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
  try { piano = await Dati.leggiPiano(); mostraPiano(piano); }
  catch (e) { messaggio($('pianoVista'), e.message); }
}
$('faiPiano').addEventListener('click', () => aBottone($('faiPiano'), 'Preparo il piano... (anche 30 secondi)', async () => {
  try {
    await ricarica();
    if (!memoria.some(o => o.presente)) { messaggio($('pianoVista'), 'Prima fai almeno una foto della camera e premi "Ricorda".'); return; }
    const obiettivo = $('obiettivo').value.trim();
    const r = await Gemini.preparaPiano(obiettivo, memoria);
    const p = CP.costruisciPiano(r, obiettivo, zoneNote());
    if (!p.passi.length) { messaggio($('pianoVista'), 'Gemini non ha trovato passi utili. Riprova tra poco.'); return; }
    await Dati.salvaPiano(p); // il piano di prima non si cancella: va tra i piani vecchi
    piano = p; mostraPiano(piano);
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
    let esito = null;
    if (stato === 'fatto' && s.stato !== 'fatto' && (s.spostamenti || []).length) {
      await ricarica();
      const r = CP.ricorda(eventi, s.spostamenti, 'riordino', 'passo ' + s.n + ' del piano');
      await Dati.aggiungiEventi(r.eventi);
      await ricarica();
      esito = r.esito;
    }
    s.stato = stato;
    s.quando = CP.adesso();
    await Dati.aggiornaPiano(piano);
    mostraPiano(piano);
    if (esito && (esito.spostati || esito.nuovi || esito.corretti)) {
      const box = $('pianoVista').lastChild.previousSibling;
      messaggio(box, 'Ho aggiornato la memoria: ' + (esito.spostati + esito.nuovi + esito.corretti) + ' oggetti hanno una zona nuova.', true);
    }
  } catch (e) { messaggio(esitoBox, e.message); }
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
    if (e.tipo !== 'tolto' && e.zona) t.appendChild(el('span', 'zona', e.zona));
  }
  li.append(t, el('div', 'quando', data(e.quando) + ' · ' + (fonti[e.fonte] || e.fonte || '') + (e.nota && e.tipo !== 'tolto' ? ' · ' + e.nota : '')));
  return li;
}
async function caricaStorico() {
  try {
    await ricarica();
    const box = $('eventi'); box.innerHTML = '';
    if (!eventi.length) messaggio(box, 'Ancora niente: lo storico comincia dalla prima foto salvata.');
    const ultimi = eventi.slice().reverse();
    const ul = el('ul', 'l'); ultimi.slice(0, 500).forEach(e => ul.appendChild(rigaEvento(e))); box.appendChild(ul);
    if (ultimi.length > 500) box.appendChild(el('p', 'nota', 'Mostro gli ultimi 500 di ' + ultimi.length + '. Gli altri sono tutti salvati.'));
    const ult = Dati.ultimaCopiaScaricata();
    $('statoCopia').textContent = (ult ? 'Ultima copia scaricata: ' + data(ult) + '.' : 'Non hai ancora scaricato nessuna copia.') +
      ' Copie del giorno dentro il telefono: ' + await Dati.numeroCopieGiorno() + '.';
    $('condividiCopia').hidden = !(navigator.canShare && navigator.share);
  } catch (e) { messaggio($('eventi'), e.message); }
}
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
    mostraAvvisi(); caricaStorico();
  } catch (e) { messaggio($('esitoCopia'), e.message); }
}));
$('condividiCopia').addEventListener('click', () => aBottone($('condividiCopia'), 'Preparo...', async () => {
  try {
    const f = await fileCopia();
    if (!navigator.canShare || !navigator.canShare({ files: [f] })) { messaggio($('esitoCopia'), 'Questo telefono non può condividere il file: usa «Scarica una copia».'); return; }
    await navigator.share({ files: [f], title: 'Copia di Camera Perfetta' });
    Dati.segnaCopiaScaricata();
    messaggio($('esitoCopia'), 'Copia condivisa.', true);
    mostraAvvisi(); caricaStorico();
  } catch (e) { if (e && e.name !== 'AbortError') messaggio($('esitoCopia'), 'Non sono riuscito a condividere: usa «Scarica una copia».'); }
}));
$('fileCopia').addEventListener('change', async () => {
  const file = $('fileCopia').files[0];
  if (!file) return;
  try {
    const copia = JSON.parse(await file.text());
    await ricarica();
    const mancanti = CP.mancantiDaCopia(eventi, copia);
    await Dati.aggiungiEventi(mancanti);
    // pianta e mobili della copia: si aggiunge solo quello che manca (copie vecchie, senza mobili, vanno bene lo stesso)
    const layoutPrima = await Dati.layout();
    const layoutMancante = Mobili.mancantiLayout(layoutPrima, copia);
    await Dati.aggiungiLayout(layoutMancante.concat(Mobili.riconciliaDopoRipristino(layoutPrima, layoutMancante)));
    const g = Guardaroba.mancanti(await Dati.vestiti(), await Dati.fotoVestiti(), copia);
    await Dati.aggiungiVestiti(g.eventi, g.foto);
    let pianoRimesso = false;
    if (copia.piano && Array.isArray(copia.piano.passi) && !(await Dati.leggiPiano())) { await Dati.salvaPiano(copia.piano); pianoRimesso = true; }
    await ricarica();
    const rimesse = mancanti.length + layoutMancante.length + g.eventi.length;
    messaggio($('esitoCopia'), rimesse ? 'Fatto: rimesse ' + rimesse + ' righe che mancavano' + (pianoRimesso ? ' e il piano di riordino' : '') + '.'
      : 'Tutto era già al suo posto: non mancava niente.', true);
    caricaStorico();
  } catch (e) { messaggio($('esitoCopia'), (e instanceof SyntaxError || e.message === 'COPIA_NON_VALIDA') ? 'Questo file non è una copia di Camera Perfetta.' : e.message); }
  $('fileCopia').value = '';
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
  $('impostazioni').hidden = false;
}
$('apriImpostazioni').onclick = apriImpostazioni;
$('chiudiImpostazioni').onclick = () => { $('impostazioni').hidden = true; };
$('impostazioni').addEventListener('click', e => { if (e.target === $('impostazioni')) $('impostazioni').hidden = true; });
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
  } catch (e) {
    if (e.codice === 'CHIAVE_NON_VALIDA' || e.codice === 'RIFIUTATA') { // chiave sbagliata: si torna a quella di prima
      if (prima) Gemini.salvaChiave(prima); else Gemini.togliChiave();
      mostraStatoChiave();
    }
    messaggio($('esitoChiave'), e.codice === 'RETE' ? 'Chiave salvata, ma non riesco a provarla: controlla internet.' : e.message);
  }
}));
$('togliChiave').addEventListener('click', () => {
  if (!confirm('Tolgo la chiave da questo telefono? Per usare le foto dovrai incollarla di nuovo.')) return;
  Gemini.togliChiave(); mostraStatoChiave(); $('esitoChiave').innerHTML = '';
});
$('vediNovita').onclick = () => { $('impostazioni').hidden = true; mostraNovita(); };

// ---------- Novità (una volta per versione)
function mostraNovita() {
  const n = NOVITA[0];
  $('novitaVersione').textContent = 'v' + n.ver;
  const ul = $('elencoNovita'); ul.innerHTML = '';
  n.voci.forEach(t => ul.appendChild(el('li', '', t)));
  $('novita').hidden = false;
}
function chiudiNovita() { $('novita').hidden = true; try { localStorage.setItem('cp-novita', VERSIONE); } catch (e) {} }
$('okNovita').onclick = chiudiNovita;
$('novita').addEventListener('click', e => { if (e.target === $('novita')) chiudiNovita(); });
document.addEventListener('keydown', e => {
  if (!$('novita').hidden && (e.key === 'Escape' || e.key === 'Enter')) { e.preventDefault(); chiudiNovita(); }
  else if (!$('impostazioni').hidden && e.key === 'Escape') $('impostazioni').hidden = true;
});

// ---------- avvio
$('versione').textContent = 'v' + VERSIONE;
(async function avvio() {
  const stabile = await Dati.chiediMemoriaStabile();
  $('statoMemoria').dataset.testo = stabile
    ? 'La memoria dell\'app è protetta: il telefono non la cancella da solo.'
    : 'Ogni tanto scarica una copia dello Storico (nella pagina Storico): è la tua sicurezza.';
  // Alla primissima apertura (appena installata, memoria vuota) le Novità non compaiono.
  try {
    const vista = localStorage.getItem('cp-novita');
    if (!vista && !Gemini.chiave() && !(await Dati.eventi()).length) localStorage.setItem('cp-novita', VERSIONE);
    else if (vista !== VERSIONE) mostraNovita();
  } catch (e) {}
  const inizio = location.hash.slice(1);
  if (!paginaScelta) apri(['dove', 'guardaroba', 'stanza', 'foto', 'voce', 'piano', 'storico'].includes(inizio) ? inizio : 'dove');
})();

if ('serviceWorker' in navigator) {
  const eraControllata = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (eraControllata) { versioneNuova = true; mostraAvvisi(); } });
}

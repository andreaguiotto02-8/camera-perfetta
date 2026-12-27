'use strict';
/*
 * Camera Perfetta - GUARDAROBA: tutti i vestiti e dove sono (armadio, a lavare, non so).
 * Come il resto dell'app: ogni cambiamento e' una riga IN PIU' (niente si riscrive o si cancella).
 * Le foto dei vestiti (piccole) stanno a parte, solo sul telefono, e finiscono nella copia scaricata.
 */
(function (g) {
  const TIPI = ['Maglia', 'Pantaloni', 'Felpa', 'Giacca', 'Scarpe', 'Maglione', 'Camicia', 'Pantaloncini', 'Intimo e calze', 'Accessorio', 'Altro'];
  // chiave, nome intero, nome corto (sulla riga)
  const POSTI = [['armadio', 'Al suo posto', 'A posto'], ['lavare', 'A lavare', 'A lavare'], ['perso', 'Non so dove sia', 'Non so']];
  const nomePosto = k => (POSTI.find(p => p[0] === k) || POSTI[0])[1];
  const eEsempio = id => String(id).startsWith('esempio-');

  // ---------- logica (senza schermo)
  const evento = (tipo, vestito, campi) => Object.assign({ id: CP.nuovoId(), quando: CP.adesso(), tipo, vestito }, campi || {});

  // Identificativi e data fissi: rimettendo una copia gli esempi non raddoppiano e quelli tolti restano tolti.
  function esempi() {
    return [['Maglietta bianca', 'Maglia', 'armadio'], ['Jeans blu', 'Pantaloni', 'armadio'], ['Felpa grigia', 'Felpa', 'lavare'], ['Scarpe da ginnastica', 'Scarpe', 'perso']]
      .map((v, i) => ({ id: 'esempio-' + (i + 1) + '-nuovo', quando: '2000-01-01T00:00:00', tipo: 'nuovo', vestito: 'esempio-' + (i + 1),
        nome: v[0], categoria: v[1], situazione: v[2], foto: '' }));
  }

  function calcola(eventi) {
    const m = new Map();
    const inOrdine = (eventi || []).map((e, i) => [e, i]).sort((a, b) => String(a[0].quando).localeCompare(String(b[0].quando)) || a[1] - b[1]);
    for (const [e] of inOrdine) {
      let v = m.get(e.vestito);
      if (e.tipo === 'nuovo') {
        if (!v) m.set(e.vestito, v = { id: e.vestito, nome: '', categoria: 'Altro', situazione: 'armadio', luogo: '', foto: '', presente: true, aggiornato: e.quando });
      }
      if (!v) continue;
      if (e.nome) v.nome = String(e.nome);
      if (e.categoria) v.categoria = String(e.categoria);
      if (e.situazione && POSTI.some(p => p[0] === e.situazione)) v.situazione = e.situazione;
      if (e.luogo) v.luogo = String(e.luogo); // dove sta quando e' a posto: scritto da Otto, se manca e' l'armadio
      if (typeof e.foto === 'string' && (e.foto || e.tipo === 'modifica')) v.foto = e.foto;
      if (e.tipo === 'tolto') v.presente = false;
      if (e.tipo === 'ripristinato') v.presente = true;
      v.aggiornato = e.quando;
    }
    return Array.from(m.values());
  }

  // Da una copia di sicurezza: solo le righe e le foto che mancano.
  function mancanti(eventi, foto, copia) {
    const nuovi = (lista, presenti, valido) => {
      const visti = new Set(presenti);
      return (Array.isArray(lista) ? lista : []).filter(x => {
        if (!x || !x.id || !valido(x) || visti.has(String(x.id))) return false;
        visti.add(String(x.id));
        return true;
      });
    };
    return {
      eventi: nuovi(copia && copia.guardaroba, (eventi || []).map(e => String(e.id)), e => e.vestito && e.tipo),
      foto: nuovi(copia && copia.fotoVestiti, (foto || []).map(f => String(f.id)), f => /^data:image\/(jpeg|png|webp);base64,/.test(f.dati || ''))
    };
  }

  g.Guardaroba = { TIPI, POSTI, calcola, esempi, mancanti, eEsempio, evento, carica, modifica };

  // ---------- schermo
  let eventi = [], vestiti = [], foto = new Map();
  let posto = 'armadio';
  let scelti = null;          // Set quando si sta selezionando
  let occupato = false;       // un doppio tocco non deve scrivere due volte

  async function leggi() {
    eventi = await Dati.vestiti();
    if (!eventi.length) { // prima apertura: 4 esempi, che si tolgono con un tocco
      try { await Dati.aggiungiVestiti(esempi()); } catch (e) { /* gia' messi */ }
      eventi = await Dati.vestiti();
    }
    foto = new Map((await Dati.fotoVestiti()).map(f => [f.id, f.dati]));
    vestiti = calcola(eventi).filter(v => v.presente);
  }

  async function carica() {
    try { await leggi(); disegna(); mostraAvvisi(); }
    catch (e) { messaggio($('gElenco'), e.message); }
  }

  async function scrivi(lista, nuoveFoto) {
    await Dati.aggiungiVestiti(lista, nuoveFoto);
    await leggi();
    disegna();
    mostraAvvisi();
    if (corrente !== 'guardaroba') await Catalogo.aggiorna(); // scheda aperta da «I miei oggetti»
  }
  // Apre la scheda di un vestito da un'altra pagina.
  async function modifica(id) {
    try { await ricarica(); await leggi(); const v = vestiti.find(x => x.id === id); if (v) apriScheda(v); }
    catch (e) { avvisa(e.message); }
  }

  // Avviso piccolo in basso, con "Annulla".
  function avvisa(testo, annulla) { Avviso.mostra(testo, annulla); }

  async function sposta(lista, dove) {
    if (occupato) return;
    const cambiano = lista.filter(v => v.situazione !== dove);
    if (!cambiano.length) return;
    occupato = true;
    try {
      const prima = cambiano.map(v => [v.id, v.situazione]);
      await scrivi(cambiano.map(v => evento('stato', v.id, { situazione: dove })));
      avvisa((cambiano.length === 1 ? '«' + cambiano[0].nome + '»' : cambiano.length + ' vestiti') + ' → ' + nomePosto(dove),
        () => scrivi(prima.map(([id, s]) => evento('stato', id, { situazione: s }))));
    } catch (e) { avvisa(e.message); }
    finally { occupato = false; }
  }

  const GRUCCIA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.5V7.8c0-.9 2-1.2 2-2.8a2 2 0 10-4 0M12 8.5L3.5 15c-1 .8-.5 2.5.8 2.5h15.400c1.300 0 1.800-1.700.8-2.5z"/></svg>';
  function miniatura(src) {
    const d = el('div', 'gfoto');
    if (src) { const i = el('img'); i.src = src; i.alt = ''; i.loading = 'lazy'; d.appendChild(i); }
    else d.innerHTML = GRUCCIA;
    return d;
  }

  function riga(v) {
    const li = el('li', 'vestito p-' + v.situazione);
    const testa = el('div', 'gtesta');
    const testo = el('div', 'gtesto');
    testo.append(el('div', 'oggetto', v.nome), el('div', 'info', v.categoria + ' · ' + (postoDi(v) || 'Da sistemare') + (eEsempio(v.id) ? ' · esempio' : '')));
    if (scelti) {
      const cb = el('input'); cb.type = 'checkbox'; cb.checked = scelti.has(v.id); cb.setAttribute('aria-label', v.nome);
      testo.appendChild(el('div', 'info', nomePosto(v.situazione)));
      testa.append(cb, miniatura(foto.get(v.foto)), testo);
      li.classList.add('tocca');
      li.onclick = () => { if (scelti.has(v.id)) scelti.delete(v.id); else scelti.add(v.id); disegna(); };
      li.appendChild(testa);
      return li;
    }
    testa.append(miniatura(foto.get(v.foto)), testo, el('span', 'freccia', '›'));
    testa.setAttribute('role', 'button'); testa.tabIndex = 0;
    testa.onclick = () => apriScheda(v);
    testa.onkeydown = e => { if (e.key === 'Enter') apriScheda(v); };
    const seg = el('div', 'seg posti');
    for (const [k, , corto] of POSTI) {
      const b = el('button', k + (v.situazione === k ? ' on' : ''), corto);
      b.dataset.posto = k; b.setAttribute('aria-pressed', v.situazione === k ? 'true' : 'false');
      b.onclick = () => sposta([v], k);
      seg.appendChild(b);
    }
    li.append(testa, seg);
    return li;
  }
  function elenco(lista) { const ul = el('ul', 'l'); lista.forEach(v => ul.appendChild(riga(v))); return ul; }

  const postoDi = v => { const p = Catalogo.postoVestito(v); return p && (Catalogo.elenco('posti').find(x => norm(x) === norm(p)) || p); };
  const perNome = (a, b) => a.nome.localeCompare(b.nome, 'it');

  // I vestiti che si vedono adesso (scheda o ricerca, piu' filtro per tipo).
  function visibili() {
    const domanda = $('gCerca').value.trim().toLowerCase();
    const tipo = $('gTipo').value;
    const parole = domanda.split(/\s+/).filter(Boolean);
    return vestiti.filter(v => (!tipo || v.categoria === tipo) &&
      (parole.length ? parole.every(p => (v.nome + ' ' + v.categoria + ' ' + postoDi(v)).toLowerCase().includes(p)) : v.situazione === posto)).sort(perNome);
  }

  function disegna() {
    // le tre schede con il numero
    const schede = $('gSchede'); schede.innerHTML = '';
    for (const [k, nome] of POSTI) {
      const n = vestiti.filter(v => v.situazione === k).length;
      const b = el('button', 'gscheda ' + k + (n ? ' pieno' : ''));
      b.dataset.posto = k; b.setAttribute('aria-pressed', posto === k ? 'true' : 'false');
      b.append(el('b', 'num', String(n)), el('span', '', nome));
      b.onclick = () => { posto = k; $('gCerca').value = ''; if (scelti) scelti.clear(); disegna(); };
      schede.appendChild(b);
    }
    // filtro per tipo: solo i tipi che ci sono
    const sel = $('gTipo'), tipo = sel.value;
    sel.innerHTML = '';
    sel.add(new Option('Tutti i tipi', ''));
    TIPI.filter(t => vestiti.some(v => v.categoria === t)).forEach(t => sel.add(new Option(t, t)));
    sel.value = Array.from(sel.options).some(o => o.value === tipo) ? tipo : '';

    const intro = $('gIntro'); intro.innerHTML = '';
    if (!vestiti.some(v => !eEsempio(v.id))) {
      const c = el('div', 'banner');
      c.append(el('div', '', 'Non hai ancora aggiunto vestiti. Tocca «Aggiungi un vestito»: foto, tipo e Salva.'));
      if (vestiti.length) {
        c.append(el('div', '', 'Quelli qui sotto sono solo esempi.'));
        const b = el('button', '', 'Togli gli esempi');
        b.id = 'gTogliEsempi';
        b.onclick = togliEsempi;
        c.appendChild(b);
      }
      intro.appendChild(c);
    } else if (vestiti.some(v => eEsempio(v.id))) {
      const b = el('button', 'gpiccolo', 'Togli gli esempi');
      b.id = 'gTogliEsempi';
      b.onclick = togliEsempi;
      intro.appendChild(b);
    }

    const cercando = !!$('gCerca').value.trim();
    const lista = visibili();

    // i "non so dove sia" restano in vista anche nelle altre schede
    const persi = $('gPersi'); persi.innerHTML = '';
    const lostList = vestiti.filter(v => v.situazione === 'perso').sort(perNome);
    if (lostList.length && posto !== 'perso' && !cercando && !scelti) {
      const c = el('button', 'gpersi');
      c.append(el('b', '', 'Non so dove sia: ' + lostList.length),
        el('span', '', lostList.slice(0, 4).map(v => v.nome).join(', ') + (lostList.length > 4 ? '…' : '')));
      c.onclick = () => { posto = 'perso'; disegna(); };
      persi.appendChild(c);
    }

    const az = $('gAzioni'); az.innerHTML = '';
    if (vestiti.length) {
      if (scelti) {
        const tutti = el('button', '', 'Seleziona tutti (' + lista.length + ')'); tutti.id = 'gTutti';
        tutti.onclick = () => { lista.forEach(v => scelti.add(v.id)); disegna(); };
        const fine = el('button', '', 'Fine'); fine.id = 'gFine';
        fine.onclick = () => { scelti = null; disegna(); };
        az.append(tutti, fine);
      } else {
        const s = el('button', '', 'Seleziona'); s.id = 'gSeleziona';
        s.onclick = () => { scelti = new Set(); disegna(); };
        az.appendChild(s);
        const molti = el('button', '', 'Aggiungine tanti di fila'); molti.id = 'gMolti';
        molti.onclick = () => Catalogo.apriAggiungi({ gruppo: Catalogo.GUARDAROBA });
        az.appendChild(molti);
        if (posto === 'lavare' && !cercando && lista.length) {
          const l = el('button', 'ok', 'Tutto lavato: a posto (' + lista.length + ')'); l.id = 'gLavati';
          l.onclick = () => sposta(lista, 'armadio');
          az.appendChild(l);
        }
      }
    }

    const box = $('gElenco'); box.innerHTML = '';
    if (lista.length) box.appendChild(elenco(lista));
    else {
      const c = el('div', 'scheda-vuota');
      c.appendChild(el('p', '', cercando ? 'Nessun vestito trovato. Controlla le lettere o aggiungilo.' : $('gTipo').value ? 'Nessun vestito di questo tipo qui. Cambia il tipo o aggiungine uno.' : 'Qui non c\'è niente. Sposta un vestito qui, o aggiungine uno.'));
      const b = el('button', '', 'Aggiungi un vestito'); b.id = 'gVuotoAggiungi'; b.onclick = () => apriScheda(null);
      c.appendChild(b); box.appendChild(c);
    }

    // barra per spostare in blocco
    const blocco = $('gBlocco'); blocco.innerHTML = '';
    blocco.hidden = !scelti;
    $('gNuovo').hidden = !!scelti;
    if (scelti) {
      const presi = vestiti.filter(v => scelti.has(v.id));
      blocco.appendChild(el('div', 'nota num', presi.length + (presi.length === 1 ? ' scelto' : ' scelti') + '. Sposta in:'));
      const seg = el('div', 'seg');
      for (const [k, , corto] of POSTI) {
        const b = el('button', k, corto); b.dataset.posto = k; b.disabled = !presi.length;
        b.onclick = async () => { scelti = null; await sposta(presi, k); disegna(); };
        seg.appendChild(b);
      }
      blocco.appendChild(seg);
    }
  }

  async function togliEsempi() {
    if (occupato) return;
    occupato = true;
    try {
      const ids = vestiti.filter(v => eEsempio(v.id)).map(v => v.id);
      await scrivi(ids.map(id => evento('tolto', id)));
      avvisa('Esempi tolti.', () => scrivi(ids.map(id => evento('ripristinato', id))));
    } catch (e) { avvisa(e.message); }
    finally { occupato = false; }
  }

  // ---------- scheda "nuovo vestito" / modifica
  let scheda = null; // { v, nuovaFoto, tipo, posto, giro, toccatoNome, toccatoTipo }

  function disegnaScelte() {
    const t = $('gfTipi'); t.innerHTML = '';
    for (const nome of TIPI) {
      const b = el('button', 'chip' + (scheda.tipo === nome ? ' on' : ''), nome);
      b.type = 'button'; b.setAttribute('aria-pressed', scheda.tipo === nome ? 'true' : 'false');
      b.onclick = () => { scheda.tipo = nome; scheda.toccatoTipo = true; $('gfEsito').textContent = ''; disegnaScelte(); };
      t.appendChild(b);
    }
    const s = $('gfPosti'); s.innerHTML = '';
    for (const [k, , corto] of POSTI) {
      const b = el('button', k + (scheda.posto === k ? ' on' : ''), corto);
      b.type = 'button'; b.dataset.posto = k;
      b.onclick = () => { scheda.posto = k; disegnaScelte(); };
      s.appendChild(b);
    }
    Catalogo.scelta($('gfLuogo'), 'posti', scheda.luogo, v => { if (scheda) { scheda.luogo = v; disegnaScelte(); } });
  }
  let ultimoLuogo = 'Armadio'; // resta scelto con «Salva e un altro»
  function mostraAnteprima() {
    const src = scheda.nuovaFoto || (scheda.v && foto.get(scheda.v.foto)) || '';
    const i = $('gfAnteprima');
    i.hidden = !src;
    if (src) i.src = src; else i.removeAttribute('src');
  }

  function apriScheda(v) {
    scheda = { v: v || null, nuovaFoto: '', tipo: v ? v.categoria : '', posto: v ? v.situazione : 'armadio', luogo: v ? postoDi(v) : ultimoLuogo, giro: 0, toccatoNome: !!v, toccatoTipo: !!v };
    $('gfTitolo').textContent = v ? 'Modifica vestito' : 'Nuovo vestito';
    $('gfNome').value = v ? v.nome : '';
    $('gfEsito').textContent = '';
    $('gfAltro').hidden = !!v;
    $('gfTogli').hidden = !v;
    const storia = $('gfStoria');
    storia.hidden = !v; storia.open = false;
    const ul = $('gfRighe'); ul.innerHTML = '';
    if (v) eventi.filter(e => e.vestito === v.id).reverse().forEach(e => {
      const cosa = e.tipo === 'nuovo' ? 'aggiunto' : e.tipo === 'stato' ? nomePosto(e.situazione) : e.tipo === 'modifica' ? 'modificato' : e.tipo === 'tolto' ? 'tolto' : 'rimesso';
      ul.appendChild(el('li', 'info', (eEsempio(v.id) && e.tipo === 'nuovo' ? 'esempio' : data(e.quando)) + ' · ' + cosa));
    });
    disegnaScelte();
    mostraAnteprima();
    $('gScheda').hidden = false;
    $('gfCorpo').scrollTop = 0;
  }
  function chiudiScheda() { $('gScheda').hidden = true; scheda = null; }

  async function fotoScelta(input) {
    const file = input.files[0];
    input.value = '';
    if (!file || !scheda) return;
    const mia = scheda, giro = ++mia.giro;
    try {
      await fotoPronta(mia, giro, await rimpicciolisci(file, 480));
    } catch (e) {
      if (scheda === mia && mia.giro === giro) $('gfEsito').textContent = e.codice ? 'Non riesco a proporre il nome: scrivilo tu.' : e.message;
    }
  }
  // Foto della fotocamera dell'app (stessa funzione della pagina Foto): gia' ridotta a 480 come le foto dei vestiti.
  async function scattaVestito() {
    if (!scheda) return;
    const mia = scheda;
    const base64 = await scattaOppureGalleria(t => { if (scheda === mia) $('gfEsito').textContent = t; }, $('gfGalleria'), 480);
    if (!base64 || scheda !== mia) return;
    const giro = ++mia.giro;
    try { await fotoPronta(mia, giro, base64); }
    catch (e) { if (scheda === mia && mia.giro === giro) $('gfEsito').textContent = e.codice ? 'Non riesco a proporre il nome: scrivilo tu.' : e.message; }
  }
  async function fotoPronta(mia, giro, base64) {
    const ancora = () => scheda === mia && mia.giro === giro; // la scheda puo' essere stata chiusa o la foto cambiata
    if (!ancora()) return;
    mia.nuovaFoto = 'data:image/jpeg;base64,' + base64;
    mostraAnteprima();
    if (!Gemini.chiave() || (mia.toccatoNome && mia.toccatoTipo)) return;
    $('gfEsito').textContent = 'Guardo la foto...';
    const r = await Gemini.vestitoDaFoto(base64, TIPI);
    if (!ancora()) return;
    if (!mia.toccatoNome && r.nome) $('gfNome').value = r.nome;
    if (!mia.toccatoTipo && r.tipo) { mia.tipo = r.tipo; disegnaScelte(); }
    $('gfEsito').textContent = r.nome || r.tipo ? 'Proposti dalla foto: cambia quello che non va.' : '';
  }

  function nomeAutomatico(tipo) {
    for (let n = 1; ; n++) {
      const nome = tipo + ' ' + n;
      if (!vestiti.some(v => v.nome.toLowerCase() === nome.toLowerCase())) return nome;
    }
  }

  async function salva(unAltro) {
    if (!scheda || occupato) return;
    if (!scheda.tipo) { $('gfEsito').textContent = 'Tocca il tipo di vestito.'; $('gfTipi').scrollIntoView({ block: 'nearest' }); return; }
    occupato = true;
    const mia = scheda;
    try {
      const nome = $('gfNome').value.trim() || (mia.v ? mia.v.nome : nomeAutomatico(mia.tipo));
      const nuove = mia.nuovaFoto ? [{ id: 'f-' + CP.nuovoId(), dati: mia.nuovaFoto }] : [];
      const campi = { nome, categoria: mia.tipo, situazione: mia.posto, luogo: mia.luogo || CP.ZONA_VUOTA, foto: nuove.length ? nuove[0].id : (mia.v ? mia.v.foto : '') };
      const v = mia.v;
      let annullaSalva = null;
      const altroLuogo = v && norm(mia.luogo) !== norm(postoDi(v));
      if (!v) {
        const nuovo = evento('nuovo', CP.nuovoId(), campi);
        ultimoLuogo = mia.luogo;
        await scrivi([nuovo], nuove);
        annullaSalva = () => scrivi([evento('tolto', nuovo.vestito)]);
        posto = mia.posto; $('gCerca').value = ''; $('gTipo').value = ''; disegna();
      } else if (nome !== v.nome || mia.tipo !== v.categoria || nuove.length || altroLuogo || mia.posto !== v.situazione) {
        annullaSalva = () => scrivi([evento('modifica', v.id, { nome: v.nome, categoria: v.categoria, luogo: postoDi(v) || CP.ZONA_VUOTA, foto: v.foto }), evento('stato', v.id, { situazione: v.situazione })]);
        const righe = [];
        if (nome !== v.nome || mia.tipo !== v.categoria || nuove.length || altroLuogo) righe.push(evento('modifica', v.id, { nome, categoria: mia.tipo, luogo: campi.luogo, foto: campi.foto }));
        if (mia.posto !== v.situazione) righe.push(evento('stato', v.id, { situazione: mia.posto }));
        await scrivi(righe, nuove);
      }
      chiudiScheda();
      if (unAltro) apriScheda(null);
      avvisa('Salvato: ' + nome, annullaSalva);
    } catch (e) { $('gfEsito').textContent = e.message; }
    finally { occupato = false; }
  }

  async function togli() {
    const v = scheda && scheda.v;
    if (!v || occupato) return;
    if (!confirm('Tolgo "' + v.nome + '" dal guardaroba? Il vestito resta nella memoria dell\'app: non si perde niente.')) return;
    occupato = true;
    try {
      await scrivi([evento('tolto', v.id)]);
      chiudiScheda();
      avvisa('Tolto: ' + v.nome, () => scrivi([evento('ripristinato', v.id)]));
    } catch (e) { $('gfEsito').textContent = e.message; }
    finally { occupato = false; }
  }

  $('gCerca').addEventListener('input', disegna);
  $('gTipo').addEventListener('change', disegna);
  $('gNuovo').onclick = () => apriScheda(null);
  $('gfFotocamera').addEventListener('click', scattaVestito);
  proteggiGalleria($('gfGalleria'));
  $('gfGalleria').addEventListener('change', () => fotoScelta($('gfGalleria')));
  $('gfNome').addEventListener('input', () => { if (scheda) scheda.toccatoNome = true; });
  $('gfNome').addEventListener('keydown', e => { if (e.key === 'Enter') salva(false); });
  $('gfSalva').onclick = () => salva(false);
  $('gfAltro').onclick = () => salva(true);
  $('gfChiudi').onclick = chiudiScheda;
  $('gfTogli').onclick = togli;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('gScheda').hidden) chiudiScheda(); });
  $('gScarica').onclick = () => { apri('storico'); $('scaricaCopia').click(); };
  $('gRimetti').onclick = () => { apri('storico'); $('fileCopia').click(); };
})(typeof globalThis !== 'undefined' ? globalThis : this);

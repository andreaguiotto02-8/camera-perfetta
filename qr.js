'use strict';
/*
 * Camera Perfetta - CODICE QR fatto in casa (nessuna libreria esterna).
 * Scrive un testo corto (byte, correzione errori M, versioni 1-6: fino a 106 caratteri) come quadrato di moduli.
 * QR.matrice(testo) -> righe di true/false; QR.svg(testo) -> disegno pronto da mettere in pagina o stampare.
 * Il codice delle etichette contiene solo l'indirizzo dell'app e un numero corto, mai dati personali.
 */
(function (g) {
  // versione: [byte di correzione per blocco, blocchi, byte di dati per blocco]  (livello M)
  const EC = { 1: [10, 1, 16], 2: [16, 1, 28], 3: [26, 1, 44], 4: [18, 2, 32], 5: [24, 2, 43], 6: [16, 4, 27] };
  const ALLINEA = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34] };

  const EXP = new Array(512), LOG = new Array(256);
  (function () { let x = 1; for (let i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
  const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
  function generatore(n) {
    let p = [1];
    for (let i = 0; i < n; i++) {
      const q = new Array(p.length + 1).fill(0);
      for (let j = 0; j < p.length; j++) { q[j] ^= p[j]; q[j + 1] ^= mul(p[j], EXP[i]); }
      p = q;
    }
    return p;
  }
  function resto(dati, n) {
    const gen = generatore(n), r = new Array(n).fill(0);
    for (const d of dati) {
      const f = d ^ r[0];
      r.shift(); r.push(0);
      if (f) for (let i = 0; i < n; i++) r[i] ^= mul(gen[i + 1], f);
    }
    return r;
  }

  function utf8(testo) { return Array.from(new TextEncoder().encode(String(testo))); }

  function parole(byte, ver) {
    const [ecN, blocchi, perBlocco] = EC[ver], totale = blocchi * perBlocco;
    const bit = [];
    const metti = (v, n) => { for (let i = n - 1; i >= 0; i--) bit.push((v >> i) & 1); };
    metti(4, 4); metti(byte.length, 8);
    for (const b of byte) metti(b, 8);
    for (let i = 0; i < 4 && bit.length < totale * 8; i++) bit.push(0);
    while (bit.length % 8) bit.push(0);
    const cw = [];
    for (let i = 0; i < bit.length; i += 8) { let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bit[i + j]; cw.push(v); }
    for (let k = 0; cw.length < totale; k++) cw.push(k % 2 ? 0x11 : 0xec);
    const dati = [], ecc = [];
    for (let b = 0; b < blocchi; b++) { const d = cw.slice(b * perBlocco, (b + 1) * perBlocco); dati.push(d); ecc.push(resto(d, ecN)); }
    const out = [];
    for (let i = 0; i < perBlocco; i++) for (let b = 0; b < blocchi; b++) out.push(dati[b][i]);
    for (let i = 0; i < ecN; i++) for (let b = 0; b < blocchi; b++) out.push(ecc[b][i]);
    return out;
  }

  const MASCHERE = [
    (i, j) => (i + j) % 2 === 0, (i, j) => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0,
    (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => (i * j) % 2 + (i * j) % 3 === 0,
    (i, j) => ((i * j) % 2 + (i * j) % 3) % 2 === 0, (i, j) => ((i * j) % 3 + (i + j) % 2) % 2 === 0
  ];
  function infoFormato(maschera) { // livello M = 00
    const d = maschera; let r = d << 10;
    for (let i = 14; i >= 10; i--) if ((r >> i) & 1) r ^= 0x537 << (i - 10);
    return ((d << 10) | r) ^ 0x5412;
  }

  function costruisci(cw, ver, maschera) {
    const n = 17 + 4 * ver;
    const m = Array.from({ length: n }, () => new Array(n).fill(null));
    const cerchio = (r0, c0) => { // segnale di posizione + bordo chiaro
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c; if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
        m[rr][cc] = r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      }
    };
    cerchio(0, 0); cerchio(n - 7, 0); cerchio(0, n - 7);
    for (let i = 8; i < n - 8; i++) { m[6][i] = i % 2 === 0; m[i][6] = i % 2 === 0; }
    const pos = ALLINEA[ver];
    for (const r of pos) for (const c of pos) {
      if (m[r][c] !== null) continue; // cade sopra un segnale di posizione
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) m[r + i][c + j] = Math.max(Math.abs(i), Math.abs(j)) !== 1;
    }
    // zone riservate al formato (poi riempite): le segno chiare per ora
    const riservata = Array.from({ length: n }, () => new Array(n).fill(false));
    for (let i = 0; i < 9; i++) { riservata[8][i] = true; riservata[i][8] = true; }
    for (let i = 0; i < 8; i++) { riservata[8][n - 1 - i] = true; riservata[n - 1 - i][8] = true; }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (riservata[r][c] && m[r][c] === null) m[r][c] = false;
    m[n - 8][8] = true; // modulo scuro fisso
    const fisso = m.map(riga => riga.map(v => v !== null));
    // dati a zig-zag dal basso a destra
    let bitIdx = 0, su = true;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let k = 0; k < n; k++) {
        const r = su ? n - 1 - k : k;
        for (let c = 0; c < 2; c++) {
          const cc = col - c; if (fisso[r][cc]) continue;
          let b = bitIdx < cw.length * 8 ? ((cw[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1 : false; bitIdx++;
          if (MASCHERE[maschera](r, cc)) b = !b;
          m[r][cc] = b;
        }
      }
      su = !su;
    }
    // formato
    const f = infoFormato(maschera);
    for (let i = 0; i < 15; i++) {
      const b = ((f >> i) & 1) === 1;
      if (i < 6) m[i][8] = b; else if (i < 8) m[i + 1][8] = b; else m[n - 15 + i][8] = b;
      if (i < 8) m[8][n - i - 1] = b; else if (i < 9) m[8][15 - i] = b; else m[8][14 - i] = b;
    }
    return m;
  }

  function penalita(m) {
    const n = m.length; let p = 0;
    for (let a = 0; a < n; a++) for (const rigaPrimo of [true, false]) {
      let corsa = 1;
      for (let b = 1; b < n; b++) {
        const x = rigaPrimo ? m[a][b] === m[a][b - 1] : m[b][a] === m[b - 1][a];
        if (x) { corsa++; if (corsa === 5) p += 3; else if (corsa > 5) p++; } else corsa = 1;
      }
    }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) if (m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) p += 3;
    const modello = [true, false, true, true, true, false, true];
    const cerca = (get) => {
      for (let a = 0; a < n; a++) for (let b = 0; b + 6 < n; b++) {
        if (modello.every((v, k) => get(a, b + k) === v)) {
          const prima = [1, 2, 3, 4].every(k => b - k < 0 || !get(a, b - k)), dopo = [7, 8, 9, 10].every(k => b + k >= n || !get(a, b + k));
          if (prima || dopo) p += 40;
        }
      }
    };
    cerca((a, b) => m[a][b]); cerca((a, b) => m[b][a]);
    let scuri = 0; for (const riga of m) for (const v of riga) if (v) scuri++;
    p += Math.floor(Math.abs(scuri * 100 / (n * n) - 50) / 5) * 10;
    return p;
  }

  function matrice(testo) {
    const byte = utf8(testo);
    let ver = 0;
    for (let v = 1; v <= 6; v++) if (byte.length <= EC[v][1] * EC[v][2] - 2) { ver = v; break; }
    if (!ver) throw new Error('Testo troppo lungo per il codice QR');
    const cw = parole(byte, ver);
    let migliore = null, punti = Infinity;
    for (let k = 0; k < 8; k++) { const m = costruisci(cw, ver, k), p = penalita(m); if (p < punti) { punti = p; migliore = m; } }
    return migliore;
  }

  // Disegno SVG (con il bordo chiaro di 4 moduli richiesto dagli scanner).
  function svg(testo, opz) {
    opz = opz || {};
    const m = matrice(testo), n = m.length, t = n + 8;
    let d = '';
    for (let r = 0; r < n; r++) {
      let c = 0;
      while (c < n) { if (!m[r][c]) { c++; continue; } let f = c; while (f < n && m[r][f]) f++; d += 'M' + (c + 4) + ' ' + (r + 4) + 'h' + (f - c) + 'v1h-' + (f - c) + 'z'; c = f; }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + ' ' + t + '" shape-rendering="crispEdges" role="img" aria-label="' + (opz.etichetta || 'Codice QR') + '"><rect width="' + t + '" height="' + t + '" fill="#fff"/><path d="' + d + '" fill="#000"/></svg>';
  }

  g.QR = { matrice, svg };
})(typeof globalThis !== 'undefined' ? globalThis : this);

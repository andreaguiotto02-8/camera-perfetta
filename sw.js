'use strict';
// Rende l'app utilizzabile anche senza rete. Cambiare VERSIONE a ogni aggiornamento dei file (come in app.js).
const VERSIONE = 'camera-perfetta-v2.4.0';
const FILE = ['./', './index.html', './style.css', './logica.js', './mobili.js', './stanza.js', './guardaroba.js', './catalogo.js', './qr.js', './etichette.js', './stanza-esempio.json', './dati.js', './archivio.js', './gemini.js', './misura.js', './camera.js', './voce.js', './app.js',
  './manifest.webmanifest', './icona.svg', './icona-192.png', './icona-512.png', './icona-maschera-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    // Solo le vecchie copie di questa app: sullo stesso sito vivono anche altre app della Centrale.
    .then(chiavi => Promise.all(chiavi.filter(k => k.startsWith('camera-perfetta-') && k !== VERSIONE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Solo i file dell'app (mai Gemini): prima la rete (versione aggiornata), se manca la rete la copia salvata.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSIONE).then(c => c.put(e.request, copia)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

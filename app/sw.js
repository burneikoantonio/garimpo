// Recebe as notificações do Achei (enviadas pelo robô na nuvem) e abre o app no lugar certo ao tocar.
// Não guarda nada em cache: o app continua sempre carregando a versão mais nova.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'Achei', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Achei', {
    body: d.body || '',
    icon: 'achei5-192.png',
    badge: 'achei5-192.png',
    tag: d.tag || undefined,
    data: { url: d.url || './' },
  }));
});

// Ao tocar: o destino (ex.: #lista=..., #produto=...) fica guardado por alguns minutos num cache próprio.
// No iPhone o app às vezes abre pelo endereço inicial (sem o #) ou não recebe a mensagem, e o focus() pode falhar;
// por isso o app também confere esse "destino pendente" sempre que aparece na tela.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const alvo = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil((async () => {
    try {
      const c = await caches.open('achei-abrir');
      await c.put('pendente', new Response(JSON.stringify({ url: alvo, em: Date.now() }), { headers: { 'Content-Type': 'application/json' } }));
    } catch (_) {}
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const app = abertas.find(c => c.url.startsWith(self.registration.scope));
    if (app) {
      try { app.postMessage({ abrir: alvo }); } catch (_) {}
      try { await app.focus(); } catch (_) {}
      return;
    }
    try { await self.clients.openWindow(alvo); } catch (_) {}
  })());
});

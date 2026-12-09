// CORPUS CONNECT · Service worker da Área do Paciente: só recebe e mostra os lembretes.
// Não guarda cache nem intercepta páginas (dados de saúde nunca ficam salvos no aparelho por aqui).
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("push", e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { texto: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "Clínica Corpus", {
    body: d.texto || "", tag: d.tag || "corpus", renotify: true, icon: "/clinica/img/icone-192.png", badge: "/clinica/img/icone-192.png",
    data: { url: d.url && d.url.startsWith("/clinica/paciente/") ? d.url : "/clinica/paciente/dashboard/" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = e.notification.data?.url || "/clinica/paciente/dashboard/";
  e.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const c = abertas.find(x => x.url.includes("/clinica/paciente/"));
    if (c) { await c.focus(); return c.navigate(url).catch(() => {}); }
    return self.clients.openWindow(url);
  })());
});

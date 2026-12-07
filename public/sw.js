// Lightweight Notification Service Worker for ToDoList (Web / Desktop / PWA)
// Intentionally does NOT intercept fetch requests so deployments & updates are always fresh.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'SHOW_NOTIFICATION') {
    const title = msg.title || 'ToDoList';
    const options = {
      body: msg.body || '',
      icon: '/apple-touch-icon.png',
      badge: '/apple-touch-icon.png',
      tag: msg.tag || 'todolist-alarm',
      renotify: true,
      requireInteraction: msg.requireInteraction !== false,
      silent: !!msg.silent,
      vibrate: [260, 120, 260, 120, 380],
      data: msg.data || {},
      actions: Array.isArray(msg.actions) ? msg.actions : undefined,
    };
    event.waitUntil(self.registration.showNotification(title, options));
  }
});

self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action || 'open';
  const data = notification.data || {};
  notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({
            type: 'TODOLIST_NOTIFICATION_ACTION',
            action,
            data,
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});

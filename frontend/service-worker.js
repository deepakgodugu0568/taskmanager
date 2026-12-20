self.addEventListener("push", (event) => {
  let payload = {};
  const text = event.data ? event.data.text() : "";
  try {
    payload = text ? JSON.parse(text) : {};
  } catch (error) {
    payload = { body: text };
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || "TaskFlow reminder", {
      body: payload.body || "An assignment is due soon.",
      tag: payload.tag || "taskflow-due-reminder",
      data: { url: payload.url || "/tasks.html" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data.url || "/tasks.html", self.location.origin);
  if (target.origin !== self.location.origin) return;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existingClient = clients.find((client) => new URL(client.url).origin === target.origin);
      if (existingClient) {
        return existingClient.navigate(target.href).then(() => existingClient.focus());
      }
      return self.clients.openWindow(target.href);
    })
  );
});

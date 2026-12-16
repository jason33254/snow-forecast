self.addEventListener("push", (e) => {
  const { at, id, kind, lang } = e.data.json();
  const names = {
    zh: ["去程", "回程", "尾班車", "回程尾班車"],
    en: ["Outbound", "Return", "Last bus", "Last return"],
    ja: ["往路", "復路", "最終便", "復路最終便"],
  };
  const time = new Date(at + 9 * 3600000).toISOString().slice(11, 16);
  e.waitUntil(
    self.registration.showNotification(
      names[lang][["out", "back", "last", "both"].indexOf(kind)] +
        " · " +
        time +
        " JST",
      {
        body: id.replaceAll("_", " ").toUpperCase(),
        data: { day: new Date(at + 32400000).toISOString().slice(0, 10) },
        tag: id + at,
        icon: "bus-icon.png",
      },
    ),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    clients.openWindow(
      new URL(
        "./?open=my-trips&day=" + e.notification.data.day,
        self.registration.scope,
      ).href,
    ),
  );
});

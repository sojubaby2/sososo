// public/sw.js
//
// [2026-12-08 신설] 뉴스매매를 "앱처럼" 쓰기 위한 작은 도우미(서비스 워커)
//   재성님: "앱으로 만들까 모바일버전은" → 진짜 앱 대신 "홈 화면에 설치되는 사이트"부터 만들기로 함.
//
// 이 파일이 하는 일은 딱 두 가지입니다.
//   ① 휴대폰에서도 화면 알림을 띄울 수 있게 해 줌(휴대폰 크롬은 이 도우미를 거쳐야만 알림이 뜹니다)
//   ② 알림을 누르면 뉴스매매 화면을 앞으로 가져옴
//
// ★ 일부러 하지 않는 일: 화면·속보를 저장해 뒀다가 보여 주기(캐시).
//   속보 사이트라 "옛날 화면이 잠깐 보이는 일"이 생기면 안 되므로, 이 도우미는 사이트가 주고받는 내용에
//   전혀 끼어들지 않습니다(fetch 를 가로채지 않음). 그래서 속보 속도·광고에는 아무 영향이 없습니다.
//
// 나중에 "사이트를 안 열어 둬도 오는 속보 알림"(푸시)을 붙일 때는 아래 push 부분이 그대로 쓰입니다.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// 서버가 보낸 알림(푸시) — 지금은 보내는 곳이 없어서 실행되지 않습니다. 나중을 위한 자리.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: "뉴스매매", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "뉴스매매 속보";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon-192.png",
      badge: "/badge-72.png",
      tag: data.tag || "newsmeme-feed",
      renotify: true,
      data: { url: data.url || "/" },
    })
  );
});

// 알림을 눌렀을 때: 이미 열린 뉴스매매 화면이 있으면 그걸 앞으로, 없으면 새로 엽니다.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          if (url !== "/" && "navigate" in c) c.navigate(url).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow ? self.clients.openWindow(url) : undefined;
    })
  );
});

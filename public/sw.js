"use strict";

// Bump this whenever the app shell changes so installed PWAs fetch current styles.
const CACHE_NAME = "airshell-static-v22";
const STATIC_ASSETS = [
  "/assets/app.css",
  "/assets/app.js",
  "/assets/mobile-pwa.css?v=1",
  "/assets/arlen-theme.css?v=2",
  "/assets/pwa.js?v=1",
  "/assets/home.js?v=native-12",
  "/assets/home-reference.css?v=13",
  "/assets/ios-chat-refinement.css?v=mobile-ergonomics-3",
  "/assets/sidebar-modern.css?v=3",
  "/assets/sidebar-modern.js?v=1",
  "/assets/favicon.svg",
  "/assets/icon-maskable.svg",
  "/assets/favicon.png",
  "/assets/offline.html",
  "/manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("airshell-static-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
      .then(() => self.registration.navigationPreload && self.registration.navigationPreload.enable())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Never cache APIs, login/logout, or terminal traffic.
  if (url.pathname.startsWith("/api/") ||
      url.pathname === "/login" || url.pathname === "/logout" || url.pathname === "/ws") return;

  // Navigations are network-only (authenticated HTML), with an offline page
  // instead of the browser error when the phone has no connection.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const preload = await event.preloadResponse;
        if (preload) return preload;
        return await fetch(request);
      } catch (error) {
        const cache = await caches.open(CACHE_NAME);
        const offline = await cache.match("/assets/offline.html");
        if (offline) return offline;
        throw error;
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/assets/") || url.pathname === "/manifest.webmanifest") {
    // Stale-while-revalidate: instant from cache on mobile, refreshed in the
    // background so the next launch has the current shell.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const network = fetch(request, { cache: "no-cache" })
        .then((response) => {
          if (response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch((error) => {
          if (cached) return cached;
          throw error;
        });
      return cached || network;
    })());
  }
});

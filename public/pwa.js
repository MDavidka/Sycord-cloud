(function () {
  "use strict";

  var mobile = window.matchMedia("(max-width: 820px)");
  var standalone = window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  document.documentElement.classList.toggle("pwa-standalone", standalone);

  /* Track the visible viewport so fixed composers stay above the keyboard. */
  function syncViewport() {
    var vv = window.visualViewport;
    var height = vv ? vv.height : window.innerHeight;
    var keyboard = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    if (keyboard < 80) keyboard = 0; /* browser chrome resizing, not a keyboard */
    document.documentElement.style.setProperty("--app-height", height + "px");
    document.documentElement.style.setProperty("--keyboard-inset", keyboard + "px");
    document.body.classList.toggle("keyboard-open", keyboard > 0);
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncViewport);
    window.visualViewport.addEventListener("scroll", syncViewport);
  }
  window.addEventListener("orientationchange", function () { setTimeout(syncViewport, 120); });
  syncViewport();

  function pill(text, actionLabel, onAction, onDismiss) {
    if (!mobile.matches || document.querySelector(".pwa-pill")) return;
    var el = document.createElement("div");
    el.className = "pwa-pill";
    el.setAttribute("role", "status");
    var label = document.createElement("span");
    label.textContent = text;
    el.appendChild(label);
    if (actionLabel) {
      var action = document.createElement("button");
      action.type = "button";
      action.textContent = actionLabel;
      action.addEventListener("click", function () { el.remove(); if (onAction) onAction(); });
      el.appendChild(action);
    }
    var dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "pwa-pill-dismiss";
    dismiss.setAttribute("aria-label", "Dismiss");
    dismiss.textContent = "✕";
    dismiss.addEventListener("click", function () { el.remove(); if (onDismiss) onDismiss(); });
    el.appendChild(dismiss);
    document.body.appendChild(el);
    return el;
  }

  /* Offline / back-online notice. */
  window.addEventListener("offline", function () { pill("You are offline"); });
  window.addEventListener("online", function () {
    var el = document.querySelector(".pwa-pill");
    if (el) el.remove();
  });

  /* Install prompt (Android/Chrome) and Add to Home Screen hint (iOS). */
  var installEvent = null;
  var dismissedAt = 0;
  try { dismissedAt = Number(localStorage.getItem("airshell-install-dismissed") || 0); } catch (e) {}
  var recentlyDismissed = Date.now() - dismissedAt < 14 * 24 * 60 * 60 * 1000;
  function rememberDismissal() {
    try { localStorage.setItem("airshell-install-dismissed", String(Date.now())); } catch (e) {}
  }
  window.addEventListener("beforeinstallprompt", function (event) {
    event.preventDefault();
    installEvent = event;
    if (standalone || recentlyDismissed) return;
    pill("Install Airshell", "Install", function () {
      if (installEvent) installEvent.prompt();
      installEvent = null;
    }, rememberDismissal);
  });
  var isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
  if (isIOS && !standalone && !recentlyDismissed && mobile.matches) {
    setTimeout(function () {
      pill("Add to Home Screen for the app", null, null, rememberDismissal);
    }, 2500);
  }

  /* Service worker registration with a tap-to-refresh update notice,
     so an update never reloads a live terminal or upload unannounced. */
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").then(function (registration) {
        registration.addEventListener("updatefound", function () {
          var worker = registration.installing;
          if (!worker) return;
          worker.addEventListener("statechange", function () {
            if (worker.state === "installed" && navigator.serviceWorker.controller) {
              pill("Update available", "Refresh", function () { window.location.reload(); });
            }
          });
        });
        /* Check for a new shell when the installed app returns to foreground. */
        document.addEventListener("visibilitychange", function () {
          if (document.visibilityState === "visible") registration.update().catch(function () {});
        });
      }).catch(function () {});
    });
  }
})();

/*! coi-serviceworker v0.1.7 - Guido Zuidhof and contributors, licensed under MIT */
let coepCredentialless = false;
if (typeof window === 'undefined') {
    self.addEventListener("install", () => self.skipWaiting());
    self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

    self.addEventListener("message", (ev) => {
        if (!ev.data) {
            return;
        } else if (ev.data.type === "deregister") {
            self.registration
                .unregister()
                .then(() => {
                    return self.clients.matchAll();
                })
                .then(clients => {
                    clients.forEach((client) => client.navigate(client.url));
                });
        } else if (ev.data.type === "coepCredentialless") {
            coepCredentialless = ev.data.value;
        }
    });

    self.addEventListener("fetch", function (event) {
        const r = event.request;
        if (r.cache === "only-if-cached" && r.mode !== "same-origin") {
            return;
        }

        const request = (coepCredentialless && r.mode === "no-cors")
            ? new Request(r, {
                credentials: "omit",
            })
            : r;
        event.respondWith(
            fetch(
    new URL(request.url).origin === self.location.origin
      ? new Request(request, { cache: "no-cache" })
      : request
  )
                .then((response) => {
                    if (response.status === 0) {
                        return response;
                    }

                    const newHeaders = new Headers(response.headers);
                    newHeaders.set("Cross-Origin-Embedder-Policy",
                        coepCredentialless ? "credentialless" : "require-corp"
                    );
                    if (!coepCredentialless) {
                        newHeaders.set("Cross-Origin-Resource-Policy", "cross-origin");
                    }
                    newHeaders.set("Cross-Origin-Opener-Policy", "same-origin");

                    return new Response(response.body, {
                        status: response.status,
                        statusText: response.statusText,
                        headers: newHeaders,
                    });
                })
                .catch((e) => console.error(e))
        );
    });

} else {
  (() => {
    const serviceWorker = navigator.serviceWorker;
    // An isolated page controlled by our worker must still check for upgrades.
    if (!serviceWorker || !window.isSecureContext ||
        (window.crossOriginIsolated !== false && !serviceWorker.controller)) return;
    const config = window.coi || {};
    let reloading = false;
    serviceWorker.addEventListener("controllerchange", () => {
      if (reloading) return;
      reloading = true;
      (config.doReload || (() => location.reload()))();
    });
    serviceWorker.controller?.postMessage({
      type: "coepCredentialless", value: config.coepCredentialless?.() ?? false,
    });
    serviceWorker.register(document.currentScript.src, { updateViaCache: "none" })
      .catch((error) => console.error("Isolation worker registration failed", error));
  })();
}

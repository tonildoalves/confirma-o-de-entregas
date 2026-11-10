export function offlineDisabled(hostname: string, production: boolean, framed: boolean, search: string) {
  const host = hostname.toLowerCase();
  const platform = /\.(lovable\.app|gpt-eng\.com|gptengineer\.run)$/.test(host);
  const label = host.split(".")[0] ?? "";
  return !production || framed || new URLSearchParams(search).get("sw") === "off"
    || (platform && (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label)))
    || ["lovableproject.com", "lovableproject-dev.com", "beta.lovable.dev"].some(domain => host === domain || host.endsWith(`.${domain}`));
}

export async function initializeOffline() {
  if (!("serviceWorker" in navigator)) return;
  if (offlineDisabled(window.location.hostname, import.meta.env.PROD, window.self !== window.top, window.location.search)) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(registration => [registration.active, registration.waiting, registration.installing].some(worker => worker && new URL(worker.scriptURL).pathname === "/sw.js")).map(registration => registration.unregister()));
    return;
  }
  await navigator.serviceWorker.register("/sw.js");
}
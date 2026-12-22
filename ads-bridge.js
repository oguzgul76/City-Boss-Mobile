/* City Boss Web: a real second, user-activated link for strict WebKit policies. */
(() => {
  "use strict";
  const fixed = new Set([
    "https://heyares.com.tr/",
    "https://apps.microsoft.com/detail/9NMJPDBHWB0F"
  ]);
  const book = /^https:\/\/www\.kitapyurdu\.com\/kitap\/[a-z0-9-]+\/[0-9]+\.html$/;
  const clean = (value) => {
    if (typeof value !== "string" || value.length > 240 || value !== value.trim() || /[\u0000-\u001f\u007f]/.test(value)) return null;
    let parsed;
    try { parsed = new URL(value); } catch (_) { return null; }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port ||
        parsed.search || parsed.hash || (!fixed.has(value) && !book.test(value))) return null;
    return parsed;
  };
  window.cityBossOpenApprovedLink = (url, locale) => {
    const verified = clean(url);
    if (!verified || !document.body) return false;
    const previousDialog = document.getElementById("city-boss-approved-sponsor-link");
    if (previousDialog) return false;
    const dialog = document.createElement("dialog");
    if (typeof dialog.showModal !== "function") return false;
    const turkish = locale === "tr" || (typeof locale !== "string" && document.documentElement.lang.toLowerCase().startsWith("tr"));
    dialog.id = "city-boss-approved-sponsor-link";
    dialog.setAttribute("aria-labelledby", "city-boss-approved-sponsor-title");
    const title = document.createElement("h2");
    title.id = "city-boss-approved-sponsor-title";
    title.textContent = turkish ? "Harici siteyi aç" : "Open external site";
    const detail = document.createElement("p");
    detail.textContent = verified.hostname;
    const actions = document.createElement("p");
    const link = document.createElement("a");
    link.textContent = turkish ? "Yeni sekmede aç" : "Open in new tab";
    link.href = verified.href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.referrerPolicy = "no-referrer";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = turkish ? "Kapat" : "Close";
    close.autofocus = true;
    const previousFocus = document.activeElement;
    close.addEventListener("click", () => dialog.close());
    link.addEventListener("click", () => setTimeout(() => dialog.close(), 0), {once: true});
    dialog.addEventListener("close", () => {
      dialog.remove();
      if (previousFocus && typeof previousFocus.focus === "function" && previousFocus.isConnected) previousFocus.focus();
    }, {once: true});
    actions.append(link, document.createTextNode("  "), close);
    dialog.append(title, detail, actions);
    document.body.append(dialog);
    dialog.showModal();
    close.focus();
    return true;
  };
})();


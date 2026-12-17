/* LOOK — shared UI: sidebar shell + interactions */

(function () {
  const root = document.documentElement;
  const THEME_KEY = "look-theme";

  const page = (location.pathname.split("/").pop() || "index.html").toLowerCase();

  const links = [
    { group: "Overview", items: [
      { href: "index.html", label: "At a glance", match: ["index.html", ""] },
      { href: "news.html", label: "News", match: ["news.html"] },
      { href: "markets.html", label: "Markets", match: ["markets.html"] },
      { href: "events.html", label: "Events", match: ["events.html"] },
    ]},
    { group: "Personal", items: [
      { href: "portfolio.html", label: "Portfolio", match: ["portfolio.html"] },
    ]},
    { group: "Platform", items: [
      { href: "india.html", label: "LOOK India", match: ["india.html"] },
      { href: "ai.html", label: "Ask Crypto", match: ["ai.html"] },
      { href: "learn.html", label: "Learn", match: ["learn.html"] },
      { href: "community.html", label: "Community", match: ["community.html"] },
    ]},
  ];

  const titles = {
    "index.html": "Crypto at a glance",
    "": "Crypto at a glance",
    "news.html": "News",
    "markets.html": "Markets",
    "portfolio.html": "Portfolio",
    "events.html": "Events",
    "community.html": "Community",
    "learn.html": "Learn",
    "ai.html": "Ask Crypto",
    "india.html": "LOOK India",
  };

  function isActive(match) {
    return match.includes(page);
  }

  function navHtml() {
    return links
      .map((g) => {
        const items = g.items
          .map((item) => {
            const active = isActive(item.match) ? " active" : "";
            return `<a href="${item.href}" class="${active.trim()}">${item.label}</a>`;
          })
          .join("");
        return `<p class="nav-label">${g.group}</p>${items}`;
      })
      .join("");
  }

  function mountShell() {
    const oldHeader = document.querySelector(".site-header");
    const shell = document.createElement("div");
    shell.innerHTML = `
      <aside class="sidebar" id="sidebar" aria-label="Main navigation">
        <div class="sidebar-brand">
          <a href="index.html" class="logo">LOOK<span>.</span></a>
          <p class="sidebar-tagline">Crypto at a glance</p>
        </div>
        <nav class="sidebar-nav" id="navLinks">${navHtml()}</nav>
        <div class="sidebar-foot">
          <div class="sidebar-foot-row">
            <button class="icon-btn" id="themeToggle" type="button" aria-label="Toggle dark mode" title="Toggle theme">
              <svg id="iconSun" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" hidden><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>
              <svg id="iconMoon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
            </button>
            <button class="icon-btn" type="button" aria-label="Search" title="Search">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            </button>
          </div>
          <a href="portfolio.html" class="btn btn-primary">Sign in</a>
        </div>
      </aside>
      <div class="sidebar-backdrop" id="sidebarBackdrop" hidden></div>
      <div class="topbar">
        <button class="icon-btn menu-toggle" id="menuToggle" type="button" aria-label="Open menu" aria-expanded="false">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        </button>
        <div class="topbar-title">${titles[page] || "LOOK"}</div>
        <div class="topbar-actions">
          <button class="btn btn-ghost" id="currencyToggle" type="button" data-mode="USD" ${page === "markets.html" || page === "india.html" ? "" : "hidden"}>View in INR</button>
          <button class="icon-btn" type="button" aria-label="Watchlist" title="Watchlist">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
          </button>
          <button class="icon-btn" type="button" aria-label="Notifications" title="Notifications">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          </button>
        </div>
      </div>
    `;

    const nodes = Array.from(shell.children);
    const banner = document.querySelector(".demo-banner");
    const insertAfter = banner || null;

    if (oldHeader) {
      oldHeader.replaceWith(...nodes);
    } else if (insertAfter) {
      insertAfter.after(...nodes);
    } else {
      document.body.prepend(...nodes);
    }

    // Remove duplicate currency toggles from old page headers if any remain
    document.querySelectorAll("body > .nav-actions, .site-header").forEach((el) => el.remove());
  }

  mountShell();

  function getPreferredTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    localStorage.setItem(THEME_KEY, theme);
    const sun = document.getElementById("iconSun");
    const moon = document.getElementById("iconMoon");
    if (sun && moon) {
      const isDark = theme === "dark";
      sun.hidden = !isDark;
      moon.hidden = isDark;
    }
  }

  applyTheme(getPreferredTheme());

  const themeToggle = document.getElementById("themeToggle");
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      applyTheme(next);
    });
  }

  const sidebar = document.getElementById("sidebar");
  const backdrop = document.getElementById("sidebarBackdrop");
  const menuToggle = document.getElementById("menuToggle");

  function setSidebar(open) {
    if (!sidebar) return;
    sidebar.classList.toggle("open", open);
    if (backdrop) {
      backdrop.hidden = !open;
      backdrop.classList.toggle("show", open);
    }
    if (menuToggle) menuToggle.setAttribute("aria-expanded", String(open));
  }

  if (menuToggle) {
    menuToggle.addEventListener("click", () => {
      setSidebar(!sidebar.classList.contains("open"));
    });
  }
  if (backdrop) {
    backdrop.addEventListener("click", () => setSidebar(false));
  }

  document.querySelectorAll("[data-explain]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const card = btn.closest(".news-card");
      if (!card) return;
      let panel = card.querySelector(".explain-panel");
      if (panel) {
        panel.remove();
        btn.textContent = "Explain like I'm new";
        return;
      }
      panel = document.createElement("div");
      panel.className = "why-matters explain-panel";
      panel.innerHTML =
        "<strong>Beginner explanation</strong>" +
        "This is a simplified take on the story above — what happened, why people care, and what it does <em>not</em> prove about future prices. Always separate facts from opinions.";
      card.insertBefore(panel, card.querySelector(".news-actions"));
      btn.textContent = "Hide explanation";
    });
  });

  const currencyToggle = document.getElementById("currencyToggle");
  if (currencyToggle && !currencyToggle.hidden) {
    currencyToggle.addEventListener("click", () => {
      const mode = currencyToggle.getAttribute("data-mode") === "INR" ? "USD" : "INR";
      currencyToggle.setAttribute("data-mode", mode);
      currencyToggle.textContent = mode === "INR" ? "View in USD" : "View in INR";
      document.querySelectorAll("[data-usd]").forEach((el) => {
        el.textContent = mode === "INR" ? el.getAttribute("data-inr") : el.getAttribute("data-usd");
      });
    });
  }
})();

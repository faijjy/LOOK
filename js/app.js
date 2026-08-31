/* LOOK — shared UI behavior */

(function () {
  const root = document.documentElement;
  const THEME_KEY = "look-theme";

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

  const menuToggle = document.getElementById("menuToggle");
  const navLinks = document.getElementById("navLinks");
  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
      const open = navLinks.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(open));
    });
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

  // Currency toggle for India / portfolio pages
  const currencyToggle = document.getElementById("currencyToggle");
  if (currencyToggle) {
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

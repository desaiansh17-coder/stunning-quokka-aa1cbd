/* ============================================================
   NOVA AI  ·  script.js
   Refactored — single namespace, modular inits, clean state
   ============================================================ */

"use strict";

/* ============================================================
   STORE  —  thin localStorage wrapper
   ============================================================ */

const Store = {
  get(key, fallback = null) {
    const raw = localStorage.getItem(key);
    return raw !== null ? raw : fallback;
  },
  set(key, value) {
    localStorage.setItem(key, String(value));
  },
  getInt(key, fallback = 0) {
    const n = parseInt(this.get(key), 10);
    return isNaN(n) ? fallback : n;
  },
};


/* ============================================================
   STATE  —  single source of truth
   ============================================================ */

const State = {
  billing:         Store.get("billing", "monthly"),   // "monthly" | "yearly"
  currency:        Store.get("currency", "usd"),       // "usd" | "inr" | "eur"
  activeBento:     Store.getInt("bento", 0),
  activeFaq:       Store.getInt("accordion", -1),     // -1 = none saved
  isMobile:        false,                             // set by layout detector
  counterStarted:  false,
  rafId:           null,
};


/* ============================================================
   CONSTANTS
   ============================================================ */

const MOBILE_BP = 768;

const PRICES = { starter: 19, pro: 49, enterprise: 99 };

const CURRENCY_RATE   = { usd: 1,    inr: 84,   eur: 0.92 };
const CURRENCY_SYMBOL = { usd: "$",  inr: "₹",  eur: "€"  };

const PLAN_KEYS = ["starter", "pro", "enterprise"];


/* ============================================================
   HELPERS
   ============================================================ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function debounce(fn, delay) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), delay); };
}


/* ============================================================
   1.  SMOOTH NAVIGATION
   ============================================================ */

function initSmoothNav() {
  $$('a[href^="#"]').forEach(link => {
    link.addEventListener("click", e => {
      const target = $(link.getAttribute("href"));
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth" });
    });
  });
}


/* ============================================================
   2.  ACTIVE NAVBAR  (scroll spy)
   ============================================================ */

function initNavSpy() {
  const sections  = $$("section");
  const navLinks  = $$(".nav-links a");
  if (!sections.length || !navLinks.length) return;

  function update() {
    let current = "";
    sections.forEach(sec => {
      if (scrollY >= sec.offsetTop - 120) current = sec.id;
    });
    navLinks.forEach(link => {
      link.classList.toggle("active", link.getAttribute("href") === `#${current}`);
    });
  }

  window.addEventListener("scroll", update, { passive: true });
  update();
}


/* ============================================================
   3.  SCROLL REVEAL
   ============================================================ */

function initScrollReveal() {
  const targets = $$(
    ".bento-card,.feature-box,.stat,.price-card,.faq-item,.cta-box"
  );
  if (!targets.length) return;

  const observer = new IntersectionObserver(
    entries => entries.forEach(e => {
      if (e.isIntersecting) e.target.classList.add("show");
    }),
    { threshold: 0.15 }
  );

  targets.forEach(el => {
    el.classList.add("hidden");
    observer.observe(el);
  });
}


/* ============================================================
   4.  FAQ ACCORDION
   ============================================================ */

function initFaq() {
  const items   = $$(".faq-item");
  const buttons = $$(".faq-question");
  if (!items.length) return;

  function closeAll() {
    items.forEach(item => {
      item.classList.remove("open");
      const ans = $(".faq-answer", item);
      if (ans) ans.style.maxHeight = null;
    });
  }

  function open(index) {
    const item = items[index];
    if (!item) return;
    const ans = $(".faq-answer", item);
    item.classList.add("open");
    if (ans) ans.style.maxHeight = ans.scrollHeight + "px";
    State.activeFaq = index;
    Store.set("accordion", index);
  }

  buttons.forEach((btn, i) => {
    btn.addEventListener("click", () => {
      const isOpen = items[i].classList.contains("open");
      closeAll();
      if (!isOpen) open(i);
    });
  });

  // restore saved state
  if (State.activeFaq >= 0 && buttons[State.activeFaq]) {
    buttons[State.activeFaq].click();
  }
}


/* ============================================================
   5.  PRICING — toggle & currency
   ============================================================ */

function initPricing() {
  const monthlyBtn    = document.getElementById("monthlyBtn");
  const yearlyBtn     = document.getElementById("yearlyBtn");
  const currencySelect = document.getElementById("currency");
  const priceEls      = $$(".price");

  if (!monthlyBtn || !yearlyBtn || !currencySelect) return;

  function computePrice(base) {
    let v = base;
    if (State.billing === "yearly") v = v * 12 * 0.8;
    v *= CURRENCY_RATE[State.currency];
    return State.currency === "inr" ? Math.round(v) : Number(v).toFixed(0);
  }

  function renderPrices() {
    priceEls.forEach((el, i) => {
      const sym = CURRENCY_SYMBOL[State.currency];
      el.textContent = sym + computePrice(PRICES[PLAN_KEYS[i]]);
    });
  }

  function setBilling(mode) {
    State.billing = mode;
    Store.set("billing", mode);
    monthlyBtn.classList.toggle("active", mode === "monthly");
    yearlyBtn.classList.toggle("active",  mode === "yearly");
    renderPrices();
  }

  function setCurrency(code) {
    State.currency = code;
    Store.set("currency", code);
    renderPrices();
  }

  monthlyBtn.addEventListener("click",  () => setBilling("monthly"));
  yearlyBtn.addEventListener("click",   () => setBilling("yearly"));
  currencySelect.addEventListener("change", () => setCurrency(currencySelect.value));

  // restore persisted state
  currencySelect.value = State.currency;
  setBilling(State.billing);
}


/* ============================================================
   6.  PRICE CARD HOVER LIFT
   ============================================================ */

function initPriceCardHover() {
  $$(".price-card").forEach(card => {
    card.addEventListener("mouseenter", () => {
      card.style.transform = "translateY(-12px) scale(1.02)";
    });
    card.addEventListener("mouseleave", () => {
      card.style.transform = "translateY(0) scale(1)";
    });
  });
}


/* ============================================================
   7.  COUNTER ANIMATION
   ============================================================ */

function initCounters() {
  const counters = $$(".stat h2");
  const stats    = $(".stats");
  if (!counters.length || !stats) return;

  function animate() {
    if (State.counterStarted) return;
    State.counterStarted = true;

    counters.forEach(el => {
      const raw    = el.innerText.trim();
      // Extract numeric part and preserve everything after it (K+, %+, ★ etc.)
      const match  = raw.match(/^([\d.]+)(.*)$/);
      if (!match) return;

      const target = parseFloat(match[1]);   // e.g. 500, 99.99, 4.9
      const suffix = match[2];               // e.g. "K+", ".99%", ".9★"
      if (isNaN(target)) return;

      // For values like "500K+" we animate 0→500 then append "K+"
      // For "99.99%" we animate 0→99.99 then append "%"
      // For "4.9★"  we animate 0→4.9   then append "★"
      const isDecimal = target % 1 !== 0;
      let current = 0;
      const step  = target / 100;

      const id = setInterval(() => {
        current += step;
        if (current >= target) {
          el.innerText = (isDecimal ? target : Math.floor(target)) + suffix;
          clearInterval(id);
        } else {
          el.innerText = (isDecimal ? current.toFixed(1) : Math.floor(current)) + suffix;
        }
      }, 15);
    });
  }

  window.addEventListener("scroll", () => {
    if (State.counterStarted) return;
    if (stats.getBoundingClientRect().top < window.innerHeight - 100) animate();
  }, { passive: true });
}


/* ============================================================
   8.  BENTO GRID
        — desktop: hover highlight + scroll spy
        — mobile:  single-open accordion
        — floating mouse effect (desktop only)
   ============================================================ */

function initBento() {
  const grid    = $(".bento-grid");
  const cards   = $$(".bento-card");
  const headers = $$(".accordion-header");
  if (!cards.length) return;

  /* ---------- layout detection ---------- */

  function detectMobile() {
    return window.innerWidth <= MOBILE_BP;
  }

  function saveActive(i) {
    State.activeBento = i;
    Store.set("bento", i);
  }

  /* ---------- shared: highlight ---------- */

  function clearActive() {
    cards.forEach(c => c.classList.remove("active"));
  }

  function setActive(i) {
    if (!cards[i]) return;
    clearActive();
    cards[i].classList.add("active");
    saveActive(i);
  }

  /* ---------- mobile accordion ---------- */

  function closeMobileAll() {
    cards.forEach(card => {
      card.classList.remove("open");
      const content = $(".accordion-content", card);
      if (content) content.style.maxHeight = null;
    });
  }

  function openMobile(i) {
    if (!State.isMobile || !cards[i]) return;
    closeMobileAll();
    const card    = cards[i];
    const content = $(".accordion-content", card);
    card.classList.add("open");
    if (content) content.style.maxHeight = content.scrollHeight + "px";
    setActive(i);
  }

  /* ---------- resize: update open card height ---------- */

  function refreshOpenHeight() {
    const opened  = $(".bento-card.open");
    const content = opened && $(".accordion-content", opened);
    if (content) content.style.maxHeight = content.scrollHeight + "px";
  }

  /* ---------- mode switch ---------- */

  function applyLayout() {
    const mobile = detectMobile();

    if (mobile === State.isMobile) {
      // same mode: just refresh
      mobile ? refreshOpenHeight() : setActive(State.activeBento);
      return;
    }

    State.isMobile = mobile;

    if (mobile) {
      clearActive();
      openMobile(State.activeBento);
    } else {
      closeMobileAll();
      setActive(State.activeBento);
    }
  }

  /* ---------- scroll spy (desktop) ---------- */

  const bentoObserver = new IntersectionObserver(
    entries => entries.forEach(e => {
      if (!e.isIntersecting || State.isMobile) return;
      const i = cards.indexOf(e.target);
      if (i !== -1) setActive(i);
    }),
    { threshold: 0.65 }
  );
  cards.forEach(c => bentoObserver.observe(c));

  /* ---------- desktop hover ---------- */

  cards.forEach((card, i) => {
    card.addEventListener("mouseenter", () => {
      if (!State.isMobile) setActive(i);
    });
  });

  /* ---------- mobile accordion toggle ---------- */

  let accordionBusy = false;

  headers.forEach((header, i) => {
    header.addEventListener("click", () => {
      if (!State.isMobile || accordionBusy) return;

      const isOpen = cards[i].classList.contains("open");
      accordionBusy = true;

      if (isOpen) {
        closeMobileAll();
      } else {
        openMobile(i);
      }

      setTimeout(() => { accordionBusy = false; }, 250);
    });
  });

  /* ---------- floating mouse glow (desktop) ---------- */

  window.addEventListener("mousemove", e => {
    if (State.isMobile) return;

    if (State.rafId) cancelAnimationFrame(State.rafId);

    State.rafId = requestAnimationFrame(() => {
      const { clientX: x, clientY: y } = e;
      cards.forEach(card => {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", (x - r.left) + "px");
        card.style.setProperty("--my", (y - r.top)  + "px");
      });
    });
  }, { passive: true });

  /* ---------- persist on scroll & unload ---------- */

  window.addEventListener("scroll", debounce(() => {
    Store.set("bento", State.activeBento);
  }, 120), { passive: true });

  window.addEventListener("beforeunload", () => {
    Store.set("bento", State.activeBento);
  });

  /* ---------- resize (single debounced listener) ---------- */

  window.addEventListener("resize", debounce(applyLayout, 180), { passive: true });

  /* ---------- initial render ---------- */

  State.isMobile = detectMobile();

  if (State.isMobile) {
    openMobile(State.activeBento);
  } else {
    setActive(State.activeBento);
  }
}


/* ============================================================
   BOOT
   ============================================================ */

function boot() {
  initSmoothNav();
  initNavSpy();
  initScrollReveal();
  initFaq();
  initPricing();
  initPriceCardHover();
  initCounters();
  initBento();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
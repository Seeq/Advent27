/* ——— Тридцать два утра: логика календаря ———
   Окошко дня открывается в 00:00 UTC = 08:00 на Бали (GMT+8).
   Режим предпросмотра для автора: добавь к адресу ?preview — все окна открыты. */

(function () {
  "use strict";

  const PREVIEW = new URLSearchParams(location.search).has("preview");
  const PHOTO_EXTS = ["jpg", "jpeg", "png", "webp"];
  const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня",
    "июля", "августа", "сентября", "октября", "ноября", "декабря"];
  const MONTHS_NOM = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь",
    "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

  let config = null;
  let dates = [];          // ["2026-12-15", ...]
  let renderedDay = null;  // какой "сегодняшний" день сейчас отрисован

  // ——— утилиты ———

  function parseISO(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return { y, m, d };
  }

  function unlockTimeUTC(iso) {
    const { y, m, d } = parseISO(iso);
    return Date.UTC(y, m - 1, d); // 00:00 UTC = 08:00 Бали
  }

  function isUnlocked(iso) {
    return PREVIEW || Date.now() >= unlockTimeUTC(iso);
  }

  // последняя уже открытая дата (для подсветки "сегодня")
  function currentDayISO() {
    let cur = null;
    for (const iso of dates) {
      if (Date.now() >= unlockTimeUTC(iso)) cur = iso;
      else break;
    }
    return cur;
  }

  function plural(n, one, few, many) {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
    return many;
  }

  function fmtDate(iso) {
    const { m, d } = parseISO(iso);
    return d + " " + MONTHS_GEN[m - 1];
  }

  function buildDates(startISO, endISO) {
    const out = [];
    const s = parseISO(startISO), e = parseISO(endISO);
    const cur = new Date(Date.UTC(s.y, s.m - 1, s.d));
    const end = Date.UTC(e.y, e.m - 1, e.d);
    while (cur.getTime() <= end) {
      out.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    return out;
  }

  // ——— локальное "просмотрено" ———

  function getViewed() {
    try { return JSON.parse(localStorage.getItem("advent27.viewed") || "[]"); }
    catch { return []; }
  }
  function markViewed(iso) {
    try {
      const v = getViewed();
      if (!v.includes(iso)) {
        v.push(iso);
        localStorage.setItem("advent27.viewed", JSON.stringify(v));
      }
    } catch { /* приватный режим — не страшно */ }
  }

  // ——— фото с перебором расширений ———

  // перебирает варианты имени по порядку (photos/<дата><суффикс>.<расширение>),
  // пока картинка не загрузится; onFound получает найденный суффикс
  function attachPhoto(img, iso, onFound, onMissing, suffixes = [""]) {
    const candidates = suffixes.flatMap((suffix) =>
      PHOTO_EXTS.map((ext) => ({ suffix, src: "photos/" + iso + suffix + "." + ext })));
    let i = 0;
    function tryNext() {
      if (i >= candidates.length) { onMissing && onMissing(); return; }
      img.onerror = () => { i++; tryNext(); };
      img.onload = () => { onFound && onFound(candidates[i].suffix); };
      img.src = candidates[i].src;
    }
    tryNext();
  }

  // ——— рендер ———

  function renderHero() {
    document.getElementById("heroEyebrow").textContent = config.eyebrow || "";
    document.getElementById("heroTitle").textContent = config.title || "Наш календарь";
    document.getElementById("heroSub").textContent = config.subtitle || "";
    document.getElementById("footNote").textContent = config.footer || "";
    document.title = config.title || "Наш календарь";
  }

  function renderCountdown() {
    const el = document.getElementById("countdown");
    const first = unlockTimeUTC(dates[0]);
    if (PREVIEW || Date.now() >= first) { el.classList.add("hidden"); return; }
    const daysLeft = Math.ceil((first - Date.now()) / 86400000);
    document.getElementById("countdownNum").textContent = daysLeft;
    document.getElementById("countdownTail").textContent =
      plural(daysLeft, "день", "дня", "дней") + " — первое откроется " +
      fmtDate(dates[0]) + " в 8 утра";
    el.classList.remove("hidden");
  }

  function renderCalendar() {
    const root = document.getElementById("calendar");
    root.innerHTML = "";
    const viewed = getViewed();
    const today = currentDayISO();
    renderedDay = today;

    let curMonthKey = "";
    let grid = null;

    dates.forEach((iso) => {
      const { y, m, d } = parseISO(iso);
      const monthKey = y + "-" + m;
      if (monthKey !== curMonthKey) {
        curMonthKey = monthKey;
        const label = document.createElement("h2");
        label.className = "month-label";
        label.textContent = MONTHS_NOM[m - 1];
        root.appendChild(label);
        grid = document.createElement("div");
        grid.className = "month-grid";
        root.appendChild(grid);
      }

      const day = (config.days && config.days[iso]) || {};
      const unlocked = isUnlocked(iso);

      const btn = document.createElement("button");
      btn.className = "window " + (unlocked ? "open" : "locked");
      btn.disabled = !unlocked;
      if (iso === today && !PREVIEW) btn.classList.add("today");
      if (viewed.includes(iso)) btn.classList.add("viewed");
      btn.setAttribute("aria-label",
        fmtDate(iso) + (unlocked ? "" : " — откроется позже"));

      if (unlocked) {
        const img = document.createElement("img");
        img.className = "thumb";
        img.alt = "";
        img.loading = "lazy";
        // обложка карточки: photos/<дата>-cover.*, иначе — фото дня
        attachPhoto(img, iso, (suffix) => {
          img.classList.add("loaded");
          if (suffix === "-cover") img.classList.add("cover-art");
          btn.classList.add("has-thumb");
        }, null, ["-cover", ""]);
        btn.appendChild(img);
        if (day.surprise) {
          const g = document.createElement("span");
          g.className = "gift";
          g.textContent = "🎁";
          btn.appendChild(g);
        }
        btn.addEventListener("click", () => openModal(iso));
      }

      const num = document.createElement("span");
      num.className = "num";
      num.textContent = d;
      btn.appendChild(num);

      grid.appendChild(btn);
    });
  }

  function renderPuzzle() {
    const el = document.getElementById("puzzle");
    const row = document.getElementById("puzzleRow");
    const withWords = dates.filter(
      (iso) => config.days && config.days[iso] && config.days[iso].puzzleWord
    );
    if (!withWords.length) { el.classList.add("hidden"); return; }

    document.getElementById("puzzleTitle").textContent =
      config.puzzleTitle || "Послание собирается по слову в день";
    row.innerHTML = "";
    withWords.forEach((iso) => {
      const span = document.createElement("span");
      if (isUnlocked(iso)) {
        span.className = "pz got";
        span.textContent = config.days[iso].puzzleWord;
      } else {
        span.className = "pz pending";
        span.textContent = "···";
      }
      row.appendChild(span);
    });
    el.classList.remove("hidden");
  }

  // ——— модалка ———

  const backdrop = document.getElementById("modalBackdrop");

  function openModal(iso) {
    const day = (config.days && config.days[iso]) || {};
    const { y } = parseISO(iso);

    document.getElementById("modalDate").textContent = fmtDate(iso);

    // фото + подпись "в этот день N лет назад"
    const img = document.getElementById("modalPhoto");
    const missing = document.getElementById("photoMissing");
    img.classList.add("hidden");
    missing.classList.add("hidden");
    attachPhoto(img, iso,
      () => { img.classList.remove("hidden"); },
      () => { missing.classList.remove("hidden"); });

    const cap = document.getElementById("modalCaption");
    if (day.photoYear) {
      const n = y - day.photoYear;
      cap.textContent = n > 0
        ? "в этот день, " + n + " " + plural(n, "год", "года", "лет") + " назад"
        : "в этот день";
      cap.classList.remove("hidden");
    } else {
      cap.textContent = "в этот день";
    }

    document.getElementById("modalNote").textContent = day.note || "";

    const sur = document.getElementById("modalSurprise");
    if (day.surprise) {
      document.getElementById("modalSurpriseText").textContent = day.surprise;
      sur.classList.remove("hidden");
    } else sur.classList.add("hidden");

    const word = document.getElementById("modalWord");
    if (day.puzzleWord) {
      document.getElementById("modalWordText").textContent = day.puzzleWord;
      word.classList.remove("hidden");
    } else word.classList.add("hidden");

    backdrop.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    markViewed(iso);
    renderCalendar(); // обновить метку "просмотрено"
  }

  function closeModal() {
    backdrop.classList.add("hidden");
    document.body.style.overflow = "";
  }

  document.getElementById("modalClose").addEventListener("click", closeModal);
  backdrop.addEventListener("click", (e) => { if (e.target === backdrop) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  // ——— светлячки ———

  function renderSky() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sky = document.getElementById("sky");
    for (let i = 0; i < 26; i++) {
      const f = document.createElement("span");
      f.className = "firefly";
      f.style.left = Math.random() * 100 + "%";
      f.style.top = 55 + Math.random() * 45 + "%";
      f.style.setProperty("--dur", 12 + Math.random() * 16 + "s");
      f.style.setProperty("--delay", -Math.random() * 20 + "s");
      f.style.setProperty("--dx", (Math.random() * 120 - 60) + "px");
      f.style.setProperty("--dy", -(30 + Math.random() * 55) + "vh");
      f.style.setProperty("--peak", (0.35 + Math.random() * 0.5).toFixed(2));
      sky.appendChild(f);
    }
  }

  // ——— старт ———

  function renderAll() {
    renderHero();
    renderCountdown();
    renderCalendar();
    renderPuzzle();
  }

  fetch("content.json?v=" + Date.now())
    .then((r) => {
      if (!r.ok) throw new Error("content.json: " + r.status);
      return r.json();
    })
    .then((cfg) => {
      config = cfg;
      dates = buildDates(cfg.startDate, cfg.endDate);
      renderSky();
      renderAll();
      // раз в минуту проверяем, не наступило ли новое утро
      setInterval(() => {
        if (currentDayISO() !== renderedDay) renderAll();
      }, 60000);
    })
    .catch((err) => {
      document.getElementById("heroTitle").textContent = "Календарь не загрузился";
      document.getElementById("heroSub").textContent =
        "Проверь, что content.json лежит рядом с index.html (" + err.message + ")";
    });
})();

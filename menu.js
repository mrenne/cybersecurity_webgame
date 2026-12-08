// ============================================================
// CTRL-C, CTRL-V — main menu
// game.js calls createMenu(api) and opens it on load; the `menu`
// command and the ^C logo bring it back mid-game.
//   api.info()           -> { agent, playing, next, chapters, inSession, hasLocked }
//   api.resume(), api.newGame(), api.play(index), api.unlock(code)
//   api.settings, api.saveSettings()
// ============================================================
window.createMenu = function (api) {
  "use strict";
  const GEO = window.MAP_GEO, CH = window.CHARACTERS || {};
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const root = document.createElement("div");
  root.id = "menu";
  root.hidden = true;

  const face = (id, mood) => CH[id] ? '<div class="mn-fig"><img alt="" src="' + CH[id].moods[mood] +
    '"><img class="lit" alt="" src="' + CH[id].moods[mood] + '"></div>' : "";
  const city = GEO ? '<svg viewBox="30 96 150 100" preserveAspectRatio="xMidYMid slice"><rect class="w" x="-50" y="-50" width="500" height="400"/>' +
    '<path class="l" fill-rule="evenodd" d="' + GEO.land.join("") + '"/><path class="s" d="' + (GEO.streets || "") + '"/>' +
    (GEO.named || []).map(n => '<path class="r" d="' + n.d + '"/>').join("") + "</svg>" : "";
  const ITEMS = [
    ["continue", "Right01", "Continue"], ["new", "Star", "New game"], ["chapters", "Map", "Chapters"],
    ["how", "Help", "How to play"], ["settings", "Computer", "Settings"], ["teachers", "Books", "For teachers"],
    ["credits", "IDcard", "Credits"]
  ];
  root.innerHTML =
    '<div class="mn-art" aria-hidden="true"><div class="mn-city">' + city + '</div><div class="mn-sky"></div><div class="mn-shade"></div>' +
    '<div class="mn-cast">' + face("theo", "neutral") + face("vale", "stern") + face("dana", "worried") + "</div><canvas></canvas></div>" +
    '<div class="mn-left"><div class="mn-col"><h1>CTRL-C,<br>CTRL-V</h1><p>An interactive-fiction web game for AP Cybersecurity students</p><nav aria-label="Main menu">' +
    ITEMS.map(([id, ic, t]) => '<button type="button" class="mn-item" data-id="' + id + '"><img src="assets/icons/' + ic +
      '.png" alt=""><span>' + t + (id === "continue" ? "<small></small>" : "") + "</span></button>").join("") +
    '</nav></div></div><section class="mn-pane panel" role="region" aria-live="polite" hidden></section>' +
    '<div class="mn-crawl" aria-hidden="true"><span>HURRICANE IMELDA STRENGTHENS, LANDFALL NEAR PORT CALDER POSSIBLE BY SUNDAY &nbsp; · &nbsp; ' +
    '"CTRL-C" GROUP RELEASES WATER DEPARTMENT EMAILS &nbsp; · &nbsp; CITY SAYS TAP WATER IS SAFE TO DRINK</span></div>';
  document.body.appendChild(root);

  const pane = root.querySelector(".mn-pane");
  const items = Array.from(root.querySelectorAll(".mn-item"));
  const item = id => items.find(b => b.dataset.id === id);
  let openId = null;

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function button(text, fn, cls) {
    const b = el("button", "mn-btn " + (cls || ""), text);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function row(name, right, cls) {
    const r = el("div", "mn-row " + (cls || ""));
    r.appendChild(el("span", "", name));
    r.appendChild(typeof right === "string" ? el("span", "mn-dim", right) : right);
    pane.appendChild(r);
    return r;
  }
  function text(t, cls) { const p = el("p", cls, t); pane.appendChild(p); return p; }
  function foot(...btns) {
    const f = el("div", "mn-foot");
    btns.forEach(b => f.appendChild(b));
    f.appendChild(button("Go back", closePane));
    pane.appendChild(f);
  }

  const PANES = {
    new() {
      const i = api.info();
      pane.appendChild(el("h2", "", "Start a new game?"));
      text("This erases " + i.agent + "'s saved game on this computer, including any unlocked acts.");
      foot(button("Erase and start over", () => api.newGame()));
    },
    chapters() {
      const i = api.info();
      pane.appendChild(el("h2", "", "Chapters"));
      i.chapters.forEach(c => {
        if (c.action) {
          const b = button(c.action, () => { if (c.index === undefined || c.playing) go(); else { hide(); api.play(c.index); } });
          b.setAttribute("aria-label", c.action + ": " + c.title);
          const go = () => { if (i.agent) { hide(); api.resume(); } else { hide(); api.newGame(); } };
          row(c.title, b).firstChild.appendChild(el("small", "", c.note));
        } else row(c.title, c.status, "lock").firstChild.appendChild(el("small", "", c.note));
      });
      if (i.hasLocked && i.agent) {
        const f = el("form", "mn-foot");
        const inp = el("input", "mn-code");
        inp.placeholder = "Code from your teacher";
        inp.setAttribute("aria-label", "Unlock code");
        const b = button("Unlock", () => {});
        b.type = "submit";
        f.append(inp, b);
        const msg = el("p", "mn-msg");
        f.addEventListener("submit", async e => {
          e.preventDefault();
          if (!inp.value.trim()) return;
          b.disabled = true;
          msg.textContent = "Checking the code...";
          const r = await api.unlock(inp.value);
          b.disabled = false;
          if (openId !== "chapters") return;
          if (r.ok) { show("chapters"); text(r.message, "mn-msg"); } else msg.textContent = r.message;
        });
        pane.append(f, msg);
      }
      text(i.hasLocked && !i.agent ? "Start a new game before entering a teacher's unlock code."
        : "Each act opens when you finish the one before it, or with a code from your teacher.", "mn-note");
      foot();
    },
    how() {
      pane.appendChild(el("h2", "", "How to play"));
      [["Read the story", "Press Enter or click"], ["Make a choice", "Click it, or type its number or letter"],
       ["Use the terminal", "Type a command like `mail`, then press Enter"], ["Get unstuck", "Type `hint`, or `help` for all commands"],
       ["See where you are", "Type `map`"], ["Come back here", "Type `menu`, or click the ^C logo"]].forEach(r => {
        const s = el("span", "mn-dim");
        s.innerHTML = r[1].replace(/`([^`]+)`/g, "<code>$1</code>");
        row(r[0], s);
      });
      text("You can't break anything. It's a pretend computer, so try things. Your progress saves as you go.", "mn-note");
      foot();
    },
    settings() {
      pane.appendChild(el("h2", "", "Settings"));
      [["Text size", "text", [["normal", "Normal"], ["large", "Large"]]],
       ["High contrast", "contrast", [["off", "Off"], ["on", "On"]]],
       ["Typed messages", "typing", [["typed", "Typed out"], ["instant", "Instant"]]],
       ["Rain and lightning", "weather", [["on", "On"], ["off", "Off"]]]].forEach(([name, key, opts]) => {
        const g = el("div", "mn-opts");
        g.setAttribute("role", "group");
        g.setAttribute("aria-label", name);
        opts.forEach(([v, label]) => {
          const b = button(label, () => {
            api.settings[key] = v;
            api.saveSettings();
            Array.from(g.children).forEach(c => { c.classList.toggle("sel", c === b); c.setAttribute("aria-pressed", c === b); });
            startRain();
          }, api.settings[key] === v ? "sel" : "");
          b.setAttribute("aria-pressed", api.settings[key] === v);
          g.appendChild(b);
        });
        row(name, g);
      });
      foot();
    },
    teachers() {
      pane.appendChild(el("h2", "", "For teachers"));
      text("The story follows the AP Cybersecurity course in order. The Prologue covers Unit 1, and each act covers the next unit. Training simulations cover Units 2 to 5.");
      text("Students open an act by finishing the one before it, or with an unlock code you give them. Codes come with the teacher materials.");
      text("Progress is saved in the browser on each computer, so students should keep using the same one. Nothing is sent anywhere, and the game works without an internet connection.");
      foot();
    },
    credits() {
      pane.appendChild(el("h2", "", "Credits"));
      text("Story by Mike Renne with help from generative AI technologies.");
      text("Characters: 2D Character Creator by Pablo Anaya, MIT License.");
      text("Map: Fantasy Map Generator by Max Haniyeu (Azgaar), MIT License.");
      text("Interface style and icons: Minimalist UI by Hazestorm Studio.");
      text("Font: League Spartan, SIL Open Font License.");
      foot();
    }
  };

  function show(id) {
    openId = id;
    pane.innerHTML = "";
    PANES[id]();
    pane.hidden = false;
    pane.scrollTop = 0;
    root.classList.add("open");
    items.forEach(b => b.classList.toggle("on", b.dataset.id === id));
    const f = pane.querySelector("button, input");
    if (f) f.focus({ preventScroll: true });
  }
  function closePane() {
    if (!openId) return;
    const b = item(openId);
    openId = null;
    pane.hidden = true;
    root.classList.remove("open");
    items.forEach(x => x.classList.remove("on"));
    b.focus();
  }

  items.forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.id;
    if (id === "continue") { hide(); api.resume(); }
    else if (id === "new" && !api.info().agent) { hide(); api.newGame(); }
    else show(id);
  }));
  root.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (openId) closePane();
      else if (api.info().inSession) { hide(); api.resume(); }
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (e.target.tagName === "INPUT") return;
      const list = openId && pane.contains(document.activeElement)
        ? Array.from(pane.querySelectorAll("button, input")) : items.filter(b => !b.hidden);
      const at = list.indexOf(document.activeElement);
      list[(at + (e.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1) + list.length) % list.length].focus();
      e.preventDefault();
    }
  });

  // ---------------- rain ----------------
  const cv = root.querySelector("canvas"), cx = cv.getContext("2d");
  let drops = [], raf = 0;
  function sizeRain() {
    cv.width = window.innerWidth; cv.height = window.innerHeight;
    drops = Array.from({ length: Math.round(cv.width / 7) }, () => ({
      x: Math.random() * cv.width * 1.2, y: Math.random() * cv.height, l: 9 + Math.random() * 16, v: 540 + Math.random() * 540
    }));
  }
  function startRain() {
    cancelAnimationFrame(raf);
    cx.clearRect(0, 0, cv.width, cv.height);
    if (root.hidden || api.settings.weather === "off") return;
    sizeRain();
    let last = 0;
    (function frame(t) {
      const dt = last && t ? Math.min(0.05, (t - last) / 1000) : 0;
      last = t || 0;
      cx.clearRect(0, 0, cv.width, cv.height);
      cx.strokeStyle = "rgba(200, 212, 220, .2)";
      cx.beginPath();
      drops.forEach(d => {
        d.y += d.v * dt; d.x -= d.v * dt * 0.22;
        if (d.y > cv.height) { d.y = -20; d.x = Math.random() * cv.width * 1.2; }
        cx.moveTo(d.x, d.y); cx.lineTo(d.x - d.l * 0.22, d.y + d.l);
      });
      cx.stroke();
      if (!still.matches) raf = requestAnimationFrame(frame);
    })();
  }
  window.addEventListener("resize", () => { if (!root.hidden) startRain(); });

  // ---------------- open / close ----------------
  const behind = [document.querySelector("header"), document.querySelector("main")];
  function open() {
    const i = api.info();
    openId = null;
    pane.hidden = true;
    root.classList.remove("open");
    items.forEach(b => b.classList.remove("on"));
    const c = item("continue");
    c.hidden = !i.agent && !i.inSession;
    c.querySelector("small").textContent = [i.agent, i.playing || i.next].filter(Boolean).join(", ");
    root.hidden = false;
    behind.forEach(e => { e.inert = true; });
    startRain();
    (c.hidden ? item("new") : c).focus();
  }
  function hide() {
    root.hidden = true;
    cancelAnimationFrame(raf);
    behind.forEach(e => { e.inert = false; });
  }
  return { open, hide };
};

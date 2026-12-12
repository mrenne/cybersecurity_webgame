// ============================================================
// CTRL-C, CTRL-V — game engine
// Simulated Linux terminal + interactive-fiction layer
// (scenes, choices, tracked relationships) + AP-style scoring.
// ============================================================
(function () {
  "use strict";

  const outputEl = document.getElementById("output");
  // where new output goes (normally the feed; the boot sequence and
  // title screen collect their lines in their own containers)
  let sinkEl = null;
  function sink() { return sinkEl || outputEl; }
  const inputEl = document.getElementById("cmd");
  const promptEl = document.getElementById("prompt");
  const termEl = document.getElementById("terminal");

  const SAVE_KEY = "ctrlc-ctrlv-v1";

  // ---------------- state ----------------
  const state = {
    agent: null,
    mode: "boot",           // boot | name | shell | mcq | answer | continue | choice | busy
    user: "fellow",
    host: "fellow-laptop",
    cwd: "/home/fellow",
    fs: null,
    mail: [],
    reported: [],
    firewall: [],
    env: {},                // per-chapter environment (wifi, argo alerts, mfa ...)
    history: [],
    histIdx: -1,
    xp: 0,
    scoredTotal: 0,         // scored items attempted (mcq + answer)
    scoredFirstTry: 0,      // correct on first attempt
    unitStats: {},          // unit -> { t: attempted, f: first-try correct }
    completed: [],          // ids
    keys: {},               // act id -> unlock code (encrypted acts)
    missionIdx: -1,         // index into MISSIONS of the active item (-1 = none)
    savedMissionId: null,   // from the save file, resolved after acts unlock
    stepIdx: -1,
    checkpoint: -1,         // step to resume from after a reload
    attempts: 0,
    hintIdx: 0,
    missionActive: false,
    story: { vale: 0, dana: 0, kestrel: 0, integrity: 0, evidence: 0, impact: 0 },
    flags: {},
    map: { here: null, seen: [], storm: null, taught: false },   // Port Calder map
    pending: null,          // continuation while waiting for Enter
    typing: null            // typewriter control
  };

  // XP needed for each rank. The Prologue and the training are worth 735 XP in
  // all; raise the upper ranks as new acts add more.
  const RANKS = [["FELLOW", 0], ["JUNIOR ANALYST", 100], ["ANALYST", 250], ["FIELD ANALYST", 400], ["AGENT", 525], ["SPECIALIST", 650]];

  // ---------------- persistence ----------------
  function save() {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      agent: state.agent, xp: state.xp, scoredTotal: state.scoredTotal,
      scoredFirstTry: state.scoredFirstTry, unitStats: state.unitStats,
      completed: state.completed, keys: state.keys,
      story: state.story, flags: state.flags, map: state.map,
      // until the player presses Continue, the chapter in progress is savedMissionId
      missionActive: state.missionActive || !!state.savedMissionId,
      missionId: state.missionActive && cur() ? cur().id : state.savedMissionId,
      checkpoint: state.checkpoint
    }));
  }
  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      if (!d.agent) return false;
      Object.assign(state, {
        agent: d.agent, xp: d.xp || 0, scoredTotal: d.scoredTotal || 0,
        scoredFirstTry: d.scoredFirstTry || 0, unitStats: d.unitStats || {},
        completed: d.completed || [], keys: d.keys || {},
        story: Object.assign({}, state.story, d.story || {}), flags: d.flags || {},
        map: Object.assign({}, state.map, d.map || {}),
        missionActive: false,
        savedMissionId: d.missionActive ? d.missionId : null,
        checkpoint: d.checkpoint === undefined ? -1 : d.checkpoint
      });
      return true;
    } catch (e) { return false; }
  }

  // settings live apart from the save, so starting over keeps them
  const SETTINGS_KEY = "ctrlc-ctrlv-settings";
  const settings = { text: "normal", contrast: "off", typing: "typed", weather: "on" };
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}); } catch (e) { /* defaults */ }
  function applySettings() {
    const c = document.documentElement.classList;
    c.toggle("text-large", settings.text === "large");
    c.toggle("contrast", settings.contrast === "on");
    c.toggle("weather-off", settings.weather === "off");
  }
  applySettings();

  // ---------------- text helpers ----------------
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  // fill story placeholders
  function fmt(s) {
    return String(s)
      .replace(/\{CODENAME\}/g, state.agent || "FELLOW")
      .replace(/\{user\}/g, state.user);
  }
  function resolve(v) { return typeof v === "function" ? v(state) : v; }

  function scrollDown() { termEl.scrollTop = termEl.scrollHeight; }

  function line(text, cls) {
    const div = document.createElement("div");
    div.className = "line" + (cls ? " " + cls : "");
    div.innerHTML = text === "" ? "&nbsp;" : text;
    sink().appendChild(div);
    scrollDown();
    return div;
  }
  function plain(text, cls) { return line(esc(text), cls); }
  function lines(arr, cls) { arr.forEach(t => plain(t, cls)); }

  // icons from the Minimalist UI kit (assets/icons)
  function icon(name) { return '<img class="ico" src="assets/icons/' + name + '.png" alt="">'; }
  const BLOCK_ICONS = {
    scene: "Location", choice: "Message", mcq: "Idea", askview: "FilesSearch",
    explain: "Tick", mailview: "Mail", manview: "Books", hq: "Notification",
    intel: "Books", debrief: "Flag", scoreview: "IDcard", argo: "EyeWatching",
    transmission: "WalkieTalkie"
  };

  function makeBlock(cls, label, iconName) {
    const wrap = document.createElement("div");
    wrap.className = "block " + (cls || "");
    if (label) {
      const lab = document.createElement("div");
      lab.className = "block-label";
      const ic = iconName || BLOCK_ICONS[(cls || "").split(" ")[0]];
      lab.innerHTML = (ic ? icon(ic) : "") + "<span>" + esc(fmt(label)) + "</span>";
      wrap.appendChild(lab);
    }
    sink().appendChild(wrap);
    return wrap;
  }

  function block(arr, cls, label) {
    const wrap = makeBlock(cls, label);
    arr.forEach(t => {
      const d = document.createElement("div");
      d.className = "line";
      d.innerHTML = t === "" ? "&nbsp;" : esc(fmt(t));
      wrap.appendChild(d);
    });
    scrollDown();
    return wrap;
  }

  // narrative prose: ">> " lines are messages (texts, chat, terminal),
  // *word* is emphasis
  // A line may start with a speaker tag: "@dana ..." or "@vale:stern ...".
  function parseTagged(t) {
    const m = /^@([a-z]+)(?::([a-z]+))?\s+/.exec(t);
    return m ? { who: m[1], mood: m[2] || null, text: t.slice(m[0].length) } : { who: null, mood: null, text: t };
  }
  function proseLine(t) {
    const d = document.createElement("div");
    if (t === "") { d.className = "line gap"; d.innerHTML = "&nbsp;"; return d; }
    const tagged = parseTagged(t);
    let cls = "prose", s = fmt(tagged.text);
    if (s.startsWith(">> ")) { cls = "msg"; s = s.slice(3); }
    d.className = "line " + cls;
    d.innerHTML = (tagged.who ? '<span class="spk">' + esc(speakerTag(tagged.who)) + "</span>" : "") +
      esc(s).replace(/\*([^*]+)\*/g, "<em>$1</em>");
    return d;
  }
  function prose(arr, label, cls, iconName) {
    const wrap = makeBlock("scene " + (cls || ""), label, iconName);
    arr.forEach(t => wrap.appendChild(proseLine(t)));
    scrollDown();
    return wrap;
  }

  // typewriter (Enter skips)
  function typeLines(container, arr, done) {
    const ctl = { skip: settings.typing === "instant" };
    state.typing = ctl;
    let li = 0, ci = 0, div = null;
    (function tick() {
      if (li >= arr.length) { state.typing = null; return done(); }
      const s = arr[li];
      if (!div) { div = document.createElement("div"); div.className = "line"; container.appendChild(div); }
      if (ctl.skip) {
        div.textContent = s; if (!s) div.innerHTML = "&nbsp;";
        li++; div = null; ci = 0; scrollDown(); return tick();
      }
      if (ci < s.length) {
        div.textContent = s.slice(0, ++ci);
        scrollDown();
        setTimeout(tick, 24);
      } else {
        if (!s) div.innerHTML = "&nbsp;";
        li++; ci = 0; div = null;
        setTimeout(tick, s ? 320 : 120);
      }
    })();
  }

  // ---------------- character stage ----------------
  // Visual-novel layer over the terminal. A scene or choice opts in with
  //   cast: { left: "vale", right: "dana" }
  // An mcq opts in with `cast` plus `replies` (what the character says to each
  // option): it becomes part of the conversation, and is still scored.
  // Its lines then play one paragraph per Enter in a dialogue box, with the
  // speaker lit and everyone else dimmed. A task can use `cast` for its
  // onComplete lines. Untagged lines are narration. Portraits and names come
  // from assets/characters/characters.js (tools/make-characters.py); other
  // speakers get a name tag only. Every line is also logged to the feed.
  const CHARACTERS = window.CHARACTERS || {};
  const SPEAKERS = { argo: "ARGO" };
  Object.values(CHARACTERS).forEach(c => Object.values(c.moods).forEach(src => { new Image().src = src; }));
  function speakerTag(who) {
    return (CHARACTERS[who] && CHARACTERS[who].tag) || SPEAKERS[who] || String(who).toUpperCase();
  }
  function hasPortraits(cast) { return !!cast && Object.values(cast).some(id => CHARACTERS[id]); }

  const wrapEl = document.getElementById("terminal-wrap");
  const stageEl = document.createElement("div");
  stageEl.className = "stage";
  stageEl.setAttribute("aria-hidden", "true");
  const dlgEl = document.createElement("div");
  dlgEl.className = "dialogue";
  dlgEl.setAttribute("aria-live", "polite");
  wrapEl.appendChild(stageEl);
  wrapEl.appendChild(dlgEl);
  const slots = {};
  ["left", "right"].forEach(side => {
    const el = document.createElement("div");
    el.className = "sprite " + side;
    const img = document.createElement("img");
    img.alt = "";
    el.appendChild(img);
    stageEl.appendChild(el);
    slots[side] = { el, img, who: null, mood: null };
  });
  dlgEl.addEventListener("click", (e) => {
    if (state.mode === "continue" && state.pending && !e.target.closest(".choice-opt")) doContinue();
    inputEl.focus();
  });
  let player = null;   // the line player currently using the stage

  function staged() { return wrapEl.classList.contains("staged"); }
  // keep the stage just above the input line and the feed clear of the dialogue box
  function placeStage() {
    if (!staged()) return;
    const inp = document.getElementById("inputline");
    const above = wrapEl.clientHeight - inp.offsetTop;
    stageEl.style.bottom = above + "px";
    dlgEl.style.bottom = (above + 10) + "px";
    // cut the portraits off behind the dialogue box so nothing shows below it
    stageEl.style.clipPath = "inset(0 0 " + Math.max(0, dlgEl.offsetHeight + 10 - 22) + "px 0)";
    termEl.style.paddingBottom = (dlgEl.offsetHeight + 28) + "px";
    scrollDown();
  }
  window.addEventListener("resize", placeStage);

  function setCast(cast) {
    ["left", "right"].forEach(side => {
      const s = slots[side], id = cast[side];
      if (id && CHARACTERS[id]) {
        // each new step starts everyone on their default face
        if (s.who !== id || s.mood !== CHARACTERS[id].mood) {
          s.who = id; s.mood = CHARACTERS[id].mood; s.img.src = CHARACTERS[id].moods[s.mood];
        }
        s.el.classList.add("on");
      } else {
        s.who = null;
        s.el.classList.remove("on", "speaking");
      }
    });
    wrapEl.classList.add("staged");
  }
  function hideStage() {
    player = null;
    if (!staged()) return;
    wrapEl.classList.remove("staged");
    ["left", "right"].forEach(side => {
      slots[side].el.classList.remove("on", "speaking");
      slots[side].who = null;
    });
    dlgEl.innerHTML = "";
    dlgEl.className = "dialogue";
    termEl.style.paddingBottom = "";
    scrollDown();
  }
  function setSpeaker(who, mood) {
    ["left", "right"].forEach(side => {
      const s = slots[side];
      const speaking = !!who && s.who === who;
      s.el.classList.toggle("speaking", speaking);
      if (speaking && mood && CHARACTERS[who].moods[mood] && mood !== s.mood) {
        s.mood = mood;
        s.img.src = CHARACTERS[who].moods[mood];
      }
    });
  }
  // a character with a portrait who speaks without being in the cast walks on
  // into an empty side (if there is one)
  function walkOn(who) {
    if (!who || !CHARACTERS[who] || slots.left.who === who || slots.right.who === who) return;
    const side = !slots.left.who ? "left" : !slots.right.who ? "right" : null;
    if (!side) return;
    const s = slots[side];
    s.who = who; s.mood = CHARACTERS[who].mood; s.img.src = CHARACTERS[who].moods[s.mood];
    s.el.classList.add("on");
  }
  function speakerSide(who) { return slots.right.who === who ? "right" : "left"; }

  function renderDialogue(beat) {
    dlgEl.innerHTML = "";
    dlgEl.className = "dialogue panel show" + (beat.who && speakerSide(beat.who) === "right" ? " right-speaker" : "") +
      (beat.note ? " note-beat" : beat.who ? "" : " narration");
    if (beat.who) {
      const tag = document.createElement("div");
      tag.className = "nametag";
      tag.textContent = speakerTag(beat.who);
      dlgEl.appendChild(tag);
    }
    let body;
    if (beat.note) {
      body = document.createElement("div");
      body.className = "line note";
      body.innerHTML = icon("Exclamation") + "<span>" + esc(fmt(beat.note)) + "</span>";
    } else {
      body = proseLine(beat.text);
      const spk = body.querySelector(".spk");
      if (spk) spk.remove();
    }
    body.classList.add("say");
    dlgEl.appendChild(body);
    const nx = document.createElement("div");
    nx.className = "dlg-next";
    nx.innerHTML = "ENTER " + icon("Right01");
    dlgEl.appendChild(nx);
    placeStage();
  }

  // Play lines on the stage, one paragraph per Enter; then call done().
  // opts: { cast, label, icon, cls, note }
  function playLines(arr, opts, done) {
    setCast(opts.cast);
    setSpeaker(null);
    const log = makeBlock("scene " + (opts.cls || ""), opts.label, opts.icon);
    if (opts.place) mapTag(log);
    const beats = arr.filter(t => t !== "").map(t => {
      const b = parseTagged(t);
      b.raw = t;
      return b;
    });
    if (opts.note) beats.push({ note: opts.note });
    let i = 0;
    const me = {
      // skip ahead (a command was typed): log the rest and finish
      flush() {
        while (i < beats.length) logBeat(beats[i++]);
        player = null;
        state.pending = done;
      }
    };
    player = me;
    function logBeat(b) {
      if (b.note) line(icon("Exclamation") + "<span>" + esc(fmt(b.note)) + "</span>", "note");
      else log.appendChild(proseLine(b.raw));
    }
    function next() {
      if (player !== me) return;
      if (i >= beats.length) { player = null; return done(); }
      const b = beats[i++];
      logBeat(b);
      walkOn(b.who);
      setSpeaker(b.who, b.mood);
      renderDialogue(b);
      waitContinue(next, true);
    }
    next();
  }

  // ---------------- Port Calder map ----------------
  // Geography from Azgaar's Fantasy Map Generator (assets/map/map-data.js);
  // places come from the story (PLACES). Places appear once you've been
  // there (or heard about them), and the pulse marks where you are now.
  const GEO = window.MAP_GEO || null;
  const PLACE_INFO = typeof PLACES !== "undefined" ? PLACES : {};
  const MAP_TEXT = typeof MAP_LABELS !== "undefined" ? MAP_LABELS : [];

  function mapSvg(full) {
    const W = GEO.width, H = GEO.height;
    let s = '<svg class="map-svg' + (full ? " full" : " mini") + '" viewBox="0 0 ' + W + " " + H +
      '" role="img" aria-label="Map of Port Calder' + (state.map.here && PLACE_INFO[state.map.here]
        ? ". You are at " + esc(PLACE_INFO[state.map.here].name) : "") + '">';
    s += '<rect class="m-water" width="' + W + '" height="' + H + '"/>';
    if (full) {
      let g = "";
      for (let x = 20; x < W; x += 20) g += "M" + x + " 0V" + H;
      for (let y = 20; y < H; y += 20) g += "M0 " + y + "H" + W;
      s += '<path class="m-grid" d="' + g + '"/>';
    }
    s += '<path class="m-land" fill-rule="evenodd" d="' + GEO.land.join("") + '"/>';
    GEO.rivers.forEach(r => {
      s += '<path class="m-river" d="' + r.d + '" stroke-width="' + (0.5 + r.w * 6).toFixed(2) + '"/>';
    });
    // streets: the full map shows every block, the mini-map only the main roads
    if (full && GEO.streets) s += '<path class="m-street" d="' + GEO.streets + '"/>';
    (GEO.named || []).forEach((st, i) => {
      s += '<path class="m-road"' + (full ? ' id="road-' + i + '"' : "") + ' d="' + st.d + '"/>';
    });
    if (full) (GEO.named || []).forEach((st, i) => {
      s += '<text class="m-roadname" dy="-1.2"><textPath href="#road-' + i + '" startOffset="28%" text-anchor="middle">' +
        esc(st.name) + "</textPath></text>";
    });
    if (full) MAP_TEXT.forEach(l => {
      s += '<text class="m-label' + (l.water ? " water" : "") + '" x="' + l.x + '" y="' + l.y + '">' + esc(l.text) + "</text>";
    });
    state.map.seen.forEach(id => {
      const p = PLACE_INFO[id];
      if (!p) return;
      const here = id === state.map.here;
      s += '<g class="m-place' + (here ? " here" : "") + '">';
      if (here) s += '<circle class="m-pulse" cx="' + p.x + '" cy="' + p.y + '" r="' + (full ? 4 : 6) + '"/>';
      s += '<circle class="m-dot" cx="' + p.x + '" cy="' + p.y + '" r="' + (full ? 2.6 : 4.5) + '"/>';
      if (full) {
        const right = p.x > W * 0.62;
        s += '<text class="m-pname" x="' + (right ? p.x - 5 : p.x + 5) + '" y="' + (p.y + 2) +
          '" text-anchor="' + (right ? "end" : "start") + '">' + esc(p.name) + "</text>";
      }
      s += "</g>";
    });
    return s + "</svg>";
  }

  function stormText() {
    const d = state.map.storm;
    if (d === null || d === undefined) return null;
    return d <= 0 ? "Landfall" : d === 1 ? "1 day out" : d + " days out";
  }

  // build the full-map dialog once
  const mapEl = document.createElement("div");
  mapEl.className = "map-overlay";
  mapEl.hidden = true;
  mapEl.innerHTML =
    '<div class="map-panel panel" role="dialog" aria-modal="true" aria-labelledby="map-title">' +
      '<div class="map-head">' +
        '<h2 id="map-title">' + icon("Map") + "<span>PORT CALDER · FIELD MAP</span></h2>" +
        '<span class="map-storm">' + icon("WeatherThunderstorm") + "<span></span></span>" +
        '<span class="map-views" role="group" aria-label="Map view">' +
          '<button type="button" data-view="city">CITY</button><button type="button" data-view="region">REGION</button>' +
        "</span>" +
        '<button type="button" class="map-close" aria-label="Close map">ESC</button>' +
      "</div>" +
      '<div class="map-body"><div class="map-art"></div>' +
        '<div class="map-side"><h3>PLACES</h3><ul class="map-list"></ul>' +
        '<p class="map-fog">More of the city appears as you visit it.</p></div>' +
      "</div>" +
      '<div class="map-credit">Geography made with Azgaar\'s Fantasy Map Generator (MIT License).</div>' +
    "</div>";
  document.body.appendChild(mapEl);
  mapEl.addEventListener("click", (e) => { if (e.target === mapEl) closeMap(); });
  mapEl.querySelector(".map-close").addEventListener("click", closeMap);
  mapEl.querySelectorAll(".map-views button").forEach(b => b.addEventListener("click", () => setMapView(b.dataset.view)));
  document.addEventListener("keydown", (e) => {
    if (mapEl.hidden) return;
    // Enter on a button presses it; anywhere else Enter (like Esc) closes the map
    if (e.key === "Escape" || (e.key === "Enter" && e.target !== inputEl && e.target.tagName !== "BUTTON")) { e.preventDefault(); closeMap(); }
  });

  // CITY zooms to the west shore, where the streets are; REGION shows the whole bay
  const CITY_VIEW = [26, 104, 136, 102];
  let mapView = "city";
  function setMapView(v) {
    mapView = v;
    const svg = mapEl.querySelector(".map-art svg");
    if (svg) {
      svg.setAttribute("viewBox", (v === "city" ? CITY_VIEW : [0, 0, GEO.width, GEO.height]).join(" "));
      svg.classList.toggle("zoomed", v === "city");
    }
    mapEl.querySelectorAll(".map-views button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.view === v)));
  }

  function mapOpen() { return !mapEl.hidden; }
  function openMap() {
    if (!GEO) return plain("map: map data not found (assets/map/map-data.js).", "err");
    mapEl.querySelector(".map-art").innerHTML = mapSvg(true);
    setMapView(mapView);
    const storm = stormText();
    const st = mapEl.querySelector(".map-storm");
    st.hidden = !storm;
    if (storm) st.querySelector("span").textContent = "HURRICANE IMELDA · " + storm.toUpperCase();
    const list = mapEl.querySelector(".map-list");
    list.innerHTML = "";
    state.map.seen.forEach(id => {
      const p = PLACE_INFO[id];
      if (!p) return;
      const li = document.createElement("li");
      if (id === state.map.here) li.className = "here";
      li.innerHTML = "<b>" + esc(p.name) + "</b><span>" + esc(p.where) +
        (id === state.map.here ? " · you are here" : "") + "</span>";
      list.appendChild(li);
    });
    if (!list.children.length) list.innerHTML = '<li class="none"><span>Nowhere yet.</span></li>';
    mapEl.hidden = false;
    mapEl.querySelector(".map-close").focus();
  }
  function closeMap() {
    if (mapEl.hidden) return;
    mapEl.hidden = true;
    inputEl.focus();
  }

  const mapCard = document.getElementById("sb-map");
  if (mapCard) {
    mapCard.addEventListener("click", openMap);
    mapCard.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMap(); }
    });
  }

  function updateMap() {
    const art = document.getElementById("sb-mapart");
    if (!art || !GEO) return;
    art.innerHTML = mapSvg(false);
    const p = PLACE_INFO[state.map.here];
    document.getElementById("sb-here").textContent = p ? p.name : "—";
    document.documentElement.dataset.place = state.missionActive && state.map.here ? state.map.here : "";
    const storm = stormText();
    document.getElementById("sb-storm-row").hidden = !storm;
    if (storm) document.getElementById("sb-storm").textContent = storm;
  }

  // a step can move you somewhere (place) or put places on the map (reveal)
  function mapStep(step) {
    let added = false;
    const add = id => {
      if (PLACE_INFO[id] && !state.map.seen.includes(id)) { state.map.seen.push(id); added = true; }
    };
    if (step.place) { add(step.place); state.map.here = step.place; }
    (step.reveal || []).forEach(add);
    if (!added) return;
    const card = document.getElementById("sb-map");
    if (card) { card.classList.remove("fresh"); void card.offsetWidth; card.classList.add("fresh"); }
    if (!state.map.taught && GEO) {
      state.map.taught = true;
      line(icon("Location") + "<span>New place on your map. Type <b>map</b> or click the map in the sidebar.</span>", "note map-note");
    }
  }

  // a small MAP button on a scene's label
  function mapTag(wrap) {
    const lab = wrap && wrap.querySelector(".block-label");
    if (!lab || !GEO) return;
    const b = document.createElement("button");
    b.type = "button";
    b.className = "map-tag";
    b.innerHTML = icon("Location") + "MAP";
    b.setAttribute("aria-label", "Open the map");
    b.addEventListener("click", (e) => { e.stopPropagation(); openMap(); });
    lab.appendChild(b);
  }

  function echoCommand(cmdText) {
    line('<span class="p-user">' + esc(state.user) + "@" + esc(state.host) + '</span><span class="p-dim">:</span><span class="p-path">' + esc(shortCwd()) + '</span><span class="p-dim">$</span> ' + esc(cmdText), "echo");
  }

  // ---------------- prompt ----------------
  function shortCwd() {
    const home = "/home/" + state.user;
    if (state.cwd === home) return "~";
    if (state.cwd.startsWith(home + "/")) return "~" + state.cwd.slice(home.length);
    return state.cwd;
  }
  function refreshPrompt() {
    const p = {
      name: "codename&gt;",
      mcq: "answer [A-D]&gt;",
      answer: "answer&gt;",
      continue: "[enter] continue ▸",
      busy: "···"
    };
    if (state.mode === "choice") {
      const st = curStep();
      const n = st && st.options ? st.options.length : 3;
      promptEl.innerHTML = '<span class="p-accent">choose [1-' + n + ']&gt;</span>';
    } else if (p[state.mode]) {
      promptEl.innerHTML = '<span class="p-accent">' + p[state.mode] + "</span>";
    } else {
      promptEl.innerHTML = '<span class="p-user">' + esc(state.user) + "@" + esc(state.host) +
        '</span><span class="p-dim">:</span><span class="p-path">' + esc(shortCwd()) +
        '</span><span class="p-dim">$</span>';
    }
  }

  // ---------------- virtual filesystem ----------------
  function normalize(path) {
    const abs = path.startsWith("/") ? path : state.cwd + "/" + path;
    const out = [];
    for (const p of abs.split("/")) {
      if (p === "" || p === ".") continue;
      if (p === "..") out.pop();
      else out.push(p);
    }
    return "/" + out.join("/");
  }
  function getNode(path) {
    const norm = normalize(path);
    if (norm === "/") return state.fs;
    let node = state.fs;
    for (const part of norm.slice(1).split("/")) {
      if (!node || node.type !== "dir" || !node.children[part]) return null;
      node = node.children[part];
    }
    return node;
  }
  function modeString(node) {
    let s = node.type === "dir" ? "d" : "-";
    for (const shift of [6, 3, 0]) {
      const bits = (node.mode >> shift) & 7;
      s += (bits & 4 ? "r" : "-") + (bits & 2 ? "w" : "-") + (bits & 1 ? "x" : "-");
    }
    return s;
  }
  function defaultFs() {
    const u = state.user;
    return { type: "dir", mode: 0o755, owner: "root", group: "root", children: {
      home: { type: "dir", mode: 0o755, owner: "root", group: "root", children: {
        [u]: { type: "dir", mode: 0o755, owner: u, group: u, children: {} } } } } };
  }

  // ---------------- commands ----------------
  const COMMANDS = {
    help: {
      desc: "show available commands",
      run: function () {
        lines([
          "NCDF SecureShell — available commands",
          "",
          "  FILES        ls [-l] [dir] · cd <dir> · pwd · cat <file>",
          "               head/tail [-n N] <file> · grep [-i] <pattern> <file>",
          "  NETWORK      wifi scan · wifi status · firewall list|deny|allow <ip>",
          "  SECURITY     chmod <mode> <file> · sha256sum <file...> · mfa status|enable",
          "  COMMS        mail [n] · report <n> · argo alerts",
          "  REFERENCE    man <topic> · man (list topics)",
          "  GAME         brief · chapters · start · score · hint · map · menu · clear · reset",
        ], "dim2");
      }
    },
    clear: { desc: "clear the screen", run: function () { outputEl.innerHTML = ""; } },
    pwd: { desc: "print working directory", run: function () { plain(state.cwd); } },
    whoami: { desc: "print current user", run: function () { plain(state.user); } },
    ls: {
      desc: "list directory",
      run: function (argv) {
        const flags = argv.filter(a => a.startsWith("-")).join("");
        const target = argv.find(a => !a.startsWith("-")) || ".";
        const node = getNode(target);
        if (!node) return plain("ls: cannot access '" + target + "': No such file or directory", "err");
        if (node.type === "file") {
          plain(flags.includes("l") ? lsLine(target.split("/").pop(), node) : target);
          return;
        }
        const names = Object.keys(node.children).sort();
        if (flags.includes("l")) {
          plain("total " + names.length);
          names.forEach(n => plain(lsLine(n, node.children[n])));
        } else if (names.length) {
          plain(names.map(n => node.children[n].type === "dir" ? n + "/" : n).join("  "));
        }
      }
    },
    cd: {
      desc: "change directory",
      run: function (argv) {
        const target = argv[0] || "/home/" + state.user;
        const node = getNode(target);
        if (!node) return plain("cd: no such directory: " + target, "err");
        if (node.type !== "dir") return plain("cd: not a directory: " + target, "err");
        state.cwd = normalize(target);
        refreshPrompt();
      }
    },
    cat: {
      desc: "print file contents",
      run: function (argv) {
        if (!argv.length) return plain("usage: cat <file>", "err");
        for (const a of argv) {
          const node = getNode(a);
          if (!node) { plain("cat: " + a + ": No such file or directory", "err"); continue; }
          if (node.type === "dir") { plain("cat: " + a + ": Is a directory", "err"); continue; }
          node.content.split("\n").forEach(l => plain(l, "file"));
        }
      }
    },
    head: { desc: "first lines of a file", run: function (argv) { headTail(argv, true); } },
    tail: { desc: "last lines of a file", run: function (argv) { headTail(argv, false); } },
    grep: {
      desc: "search a file",
      run: function (argv) {
        const flags = argv.filter(a => a.startsWith("-") && a.length <= 3);
        const rest = argv.filter(a => !flags.includes(a));
        if (rest.length < 2) return plain("usage: grep [-i] [-n] [-c] <pattern> <file>", "err");
        const [pattern, file] = [rest[0], rest[1]];
        const node = getNode(file);
        if (!node || node.type !== "file") return plain("grep: " + file + ": No such file", "err");
        const fl = flags.join("");
        let re;
        try { re = new RegExp(pattern, fl.includes("i") ? "i" : ""); }
        catch (e) { re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), fl.includes("i") ? "i" : ""); }
        const hits = [];
        node.content.split("\n").forEach((l, i) => { if (re.test(l)) hits.push((fl.includes("n") ? (i + 1) + ":" : "") + l); });
        if (fl.includes("c")) return plain(String(hits.length));
        if (!hits.length) return plain("(no matches)", "dim2");
        hits.forEach(h => plain(h, "match"));
      }
    },
    chmod: {
      desc: "change file permissions",
      run: function (argv) {
        if (argv.length < 2) return plain("usage: chmod <octal|symbolic> <file>", "err");
        const modeArg = argv[0];
        for (const f of argv.slice(1)) {
          const node = getNode(f);
          if (!node) { plain("chmod: cannot access '" + f + "': No such file or directory", "err"); continue; }
          const newMode = applyChmod(node.mode, modeArg);
          if (newMode === null) { plain("chmod: invalid mode: '" + modeArg + "'", "err"); continue; }
          node.mode = newMode;
          plain("mode of '" + f.split("/").pop() + "' changed to " + newMode.toString(8).padStart(3, "0") + " (" + modeString(node).slice(1) + ")", "ok");
        }
      }
    },
    sha256sum: {
      desc: "print file hashes",
      run: function (argv) {
        if (!argv.length) return plain("usage: sha256sum <file...>", "err");
        for (const f of argv) {
          const node = getNode(f);
          if (!node || node.type !== "file") { plain("sha256sum: " + f + ": No such file", "err"); continue; }
          plain((node.sha || pseudoHash(node.content)) + "  " + f.split("/").pop(), "file");
        }
      }
    },
    firewall: {
      desc: "manage firewall rules",
      run: function (argv) {
        const sub = argv[0];
        if (sub === "list" || !sub) {
          plain("CHAIN INPUT (policy: deny)", "dim2");
          if (!state.firewall.length) plain("  (no rules)", "dim2");
          state.firewall.forEach((r, i) => {
            plain("  " + (i + 1) + "  " + r.action.toUpperCase().padEnd(6) + " " +
              (r.proto || "ALL").padEnd(4) + " port " + String(r.port || "ALL").padEnd(5) +
              " source " + (r.source || r.ip), r.action === "deny" ? "err" : "ok");
          });
          return;
        }
        if ((sub === "deny" || sub === "allow") && argv[1]) {
          if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(argv[1]))
            return plain("firewall: '" + argv[1] + "' is not a valid IPv4 address", "err");
          state.firewall.unshift({ action: sub, proto: "ALL", port: "ALL", ip: argv[1], source: argv[1] });
          plain("rule added: " + sub.toUpperCase() + " ALL traffic from " + argv[1], "ok");
          return;
        }
        plain("usage: firewall list | firewall deny <ip> | firewall allow <ip>", "err");
      }
    },
    wifi: {
      desc: "wireless networks",
      run: function (argv) {
        const w = state.env.wifi;
        if (!w) return plain("wifi: no wireless adapter on this host (wired connection)", "dim2");
        const sub = argv[0] || "status";
        if (sub === "scan") {
          plain(w.saved ? "out of range · last scan: Grindhouse Café, this morning" : "scanning ......... " + w.networks.length + " networks found", "dim2");
          plain("  #  SSID                    BSSID               CH  SIGNAL  SECURITY", "dim2");
          w.networks.forEach((n, i) => plain("  " + (i + 1) + "  " + fmt(n.ssid).padEnd(23) + " " +
            n.bssid.padEnd(19) + " " + String(n.ch).padStart(2) + "  " + (n.signal + "%").padStart(5) + "   " + n.sec));
          return;
        }
        if (sub === "status") {
          return plain(w.connected ? "connected: " + fmt(w.connected) : "not connected", w.connected ? "ok" : "warn");
        }
        if (sub === "connect") return plain("wifi: pick a network from the decision prompt", "dim2");
        plain("usage: wifi scan | wifi status", "err");
      }
    },
    argo: {
      desc: "NCDF AI security analyst",
      run: function (argv) {
        const sub = argv[0];
        if (!sub) return lines(["ARGO — NCDF AI security analyst", "  argo alerts    show alerts assigned to you"], "dim2");
        if (sub === "alerts") {
          const a = state.env.argo;
          if (!a || !a.length) return plain("ARGO: no alerts assigned to you right now.", "dim2");
          block(a, "argo", "ARGO · AI SECURITY ANALYST");
          return;
        }
        plain("argo: unknown subcommand '" + sub + "'. Try: argo alerts", "err");
      }
    },
    mfa: {
      desc: "multi-factor authentication",
      run: function (argv) {
        if (!state.env.portal) return plain("mfa: not signed in to the NCDF portal on this host", "err");
        const sub = argv[0] || "status";
        if (sub === "status") {
          return plain("multi-factor authentication: " + (state.env.mfa ? "ENABLED (authenticator app)" : "DISABLED"), state.env.mfa ? "ok" : "warn");
        }
        if (sub === "enable") {
          if (state.env.mfa) return plain("mfa: already enabled", "dim2");
          state.env.mfa = true;
          lines([
            "generating enrollment secret ............. OK",
            "linking authenticator app on your phone ... OK",
            "verifying first one-time code ............ 482 913  OK"
          ], "dim2");
          plain("MFA ENABLED — sign-ins now need your password AND a one-time code from your phone.", "ok");
          return;
        }
        plain("usage: mfa status | mfa enable", "err");
      }
    },
    mail: {
      desc: "read mail",
      run: function (argv) {
        if (!state.mail.length) return plain("mail: inbox is empty", "dim2");
        if (!argv.length) {
          plain("NCDF SECURE MAIL — " + state.mail.length + " messages", "dim2");
          state.mail.forEach((m, i) => {
            const flag = state.reported.includes(i + 1) ? " [REPORTED]" : "";
            plain(" " + (i + 1) + "  " + m.from.padEnd(30) + " " + m.subject + flag);
          });
          plain("read a message: mail <number>", "dim2");
          return;
        }
        const n = parseInt(argv[0], 10);
        if (!n || n < 1 || n > state.mail.length) return plain("mail: no message " + argv[0], "err");
        const m = state.mail[n - 1];
        block(["From:    " + m.from, "Subject: " + m.subject, ""].concat(m.body), "mailview", "MESSAGE " + n);
      }
    },
    report: {
      desc: "report a message as malicious",
      run: function (argv) {
        const n = parseInt(argv[0], 10);
        if (!n || !state.mail[n - 1]) return plain("usage: report <message number>", "err");
        if (state.mail[n - 1].malicious) {
          if (!state.reported.includes(n)) state.reported.push(n);
          plain("Message " + n + " reported to NCDF Security Operations. Analysis in progress...", "ok");
        } else {
          plain("SOC: Message " + n + " reviewed — no threat found. Careful: false reports waste analyst time.", "warn");
        }
      }
    },
    man: {
      desc: "field manual",
      run: function (argv) {
        if (!argv.length) {
          plain("NCDF FIELD MANUAL — available topics:", "dim2");
          Object.keys(MANUAL).forEach(k => plain("  man " + k.padEnd(22) + " Unit " + MANUAL[k].unit + " · " + MANUAL[k].title));
          return;
        }
        const entry = MANUAL[argv[0].toLowerCase()];
        if (!entry) return plain("man: no manual entry for '" + argv[0] + "'. Type `man` to list topics.", "err");
        block([""].concat(entry.body), "manview", "FIELD MANUAL · " + entry.title);
      }
    },
    score: { desc: "show progress", run: showScore },
    chapters: { desc: "list chapters and training", run: listMissions },
    missions: { hidden: true, run: listMissions },
    start: {
      desc: "start the next chapter (or: start <number>)",
      run: function (argv) {
        if (state.missionActive) return plain("A chapter is already in progress. Type `brief` to review it.", "warn");
        let i;
        if (argv[0]) {
          i = parseInt(argv[0], 10) - 1;
          const m = MISSIONS[i];
          if (!m) return plain("start: no chapter " + argv[0] + ". Type `chapters` to see the list.", "err");
          if (state.completed.includes(m.id)) return plain("start: " + m.codename + " is already complete. (`reset` replays the whole game.)", "dim2");
          if (!available(i)) return plain("start: " + m.codename + " is locked. " + (m.locked ? "Finish the act before it, or use a teacher code: unlock <code>" : "Finish the Prologue and the training before it first."), "warn");
        } else {
          i = nextAvailable();
          if (i < 0) return plain("Everything available is complete. `reset` to replay.", "dim2");
        }
        startMission(i);
      }
    },
    unlock: {
      desc: "unlock a story act with a code from your teacher",
      run: function (argv) {
        const code = argv.join("");
        if (!code) return plain("usage: unlock <code>   (codes look like XXXX-XXXX-XXXX-XXXX-XXXX)", "err");
        const locked = MISSIONS.filter(m => m.locked);
        if (!locked.length) return plain("unlock: there are no locked chapters right now.", "dim2");
        const prevMode = state.mode;
        state.mode = "busy";
        refreshPrompt();
        plain("verifying unlock code ...", "dim2");
        tryUnlock(code).then(function (r) {
          state.mode = prevMode;
          if (r.got) {
            plain("ACCESS GRANTED — " + r.message, "ok");
            plain("type `start " + (MISSIONS.indexOf(r.got) + 1) + "` to play it", "dim2");
          } else plain("ACCESS DENIED — " + r.message, "err");
          refreshPrompt();
          updateSidebar();
        });
      }
    },
    menu: { desc: "back to the main menu", run: function () { menu.open(); } },
    map: { desc: "open the Port Calder map", run: function () { openMap(); } },
    brief: {
      desc: "review current objectives",
      run: function () {
        if (!state.missionActive) return plain("Nothing in progress. Type `start`.", "warn");
        const m = cur();
        block(m.briefing, isChapter(m) ? "intel" : "hq", m.codename);
        showObjective();
      }
    },
    hint: {
      desc: "get a hint for the current objective",
      run: function () {
        if (!state.missionActive) return plain("Nothing in progress. Type `start`.", "warn");
        const step = curStep();
        if (step && step.type === "choice") return plain("No hints for story decisions. Choose what you would really do.", "dim2");
        const hints = (step && step.hints) || [];
        if (!hints.length) return plain("No hints here.", "dim2");
        const idx = Math.min(state.hintIdx, hints.length - 1);
        // the first hint and repeats are free, and a hint never costs you your rank
        if (state.hintIdx > 0 && state.hintIdx < hints.length && state.xp - 5 >= RANKS[rankIdx()][1]) { state.xp -= 5; plain("(-5 XP)", "dim2"); }
        plain("HINT " + (idx + 1) + "/" + hints.length + ": " + fmt(hints[idx]), "hintline");
        state.hintIdx++;
        updateSidebar(); save();
      }
    },
    reset: {
      desc: "wipe all progress",
      run: function () {
        localStorage.removeItem(SAVE_KEY);
        plain("Progress wiped. Reloading...", "warn");
        setTimeout(() => location.reload(), 700);
      }
    },
    devskip: {
      hidden: true,
      run: function () {
        if (!state.missionActive) return plain("devskip: nothing in progress", "err");
        plain("[dev] skipping step", "dim2");
        const step = curStep();
        if (step && step.type === "choice") return pickChoice(0);
        state.mode = "shell";
        state.pending = null;
        nextStep();
      }
    }
  };

  function listMissions() {
    plain("CHAPTERS & TRAINING", "dim2");
    MISSIONS.forEach((m, i) => {
      let status = "LOCKED";
      if (state.completed.includes(m.id)) status = "COMPLETE";
      else if (i === state.missionIdx && state.missionActive) status = "IN PROGRESS";
      else if (available(i)) status = "AVAILABLE";
      const cls = status === "COMPLETE" ? "ok" : status === "LOCKED" ? "dim2" : "accent";
      const kind = isChapter(m) ? "STORY " : "TRAIN ";
      plain(" " + (i + 1) + "  " + kind + m.codename.padEnd(26) + " " + m.tagline.padEnd(48) + " " + status, cls);
    });
    if (MISSIONS.some(m => m.locked)) plain("Locked acts open when you finish the act before them, or with a teacher code: unlock <code>", "dim2");
    if (!state.missionActive && nextAvailable() >= 0) plain("begin the next one: start   ·   pick one: start <number>", "dim2");
  }

  function lsLine(name, node) {
    return modeString(node) + " 1 " + (node.owner || "root").padEnd(9) + (node.group || "root").padEnd(9) +
      String(node.size !== undefined ? node.size : 4096).padStart(6) + " " + (node.mtime || "Jul 12 08:00") + " " +
      name + (node.type === "dir" ? "/" : "");
  }

  function headTail(argv, isHead) {
    let n = 10, file = null;
    for (let i = 0; i < argv.length; i++) {
      if (argv[i] === "-n" && argv[i + 1]) { n = parseInt(argv[++i], 10) || 10; }
      else if (!argv[i].startsWith("-")) file = argv[i];
    }
    if (!file) return plain("usage: " + (isHead ? "head" : "tail") + " [-n N] <file>", "err");
    const node = getNode(file);
    if (!node || node.type !== "file") return plain((isHead ? "head" : "tail") + ": " + file + ": No such file", "err");
    const all = node.content.split("\n");
    (isHead ? all.slice(0, n) : all.slice(-n)).forEach(l => plain(l, "file"));
  }

  function applyChmod(current, arg) {
    if (/^[0-7]{3,4}$/.test(arg)) return parseInt(arg.slice(-3), 8);
    let mode = current;
    for (const clause of arg.split(",")) {
      const m = clause.match(/^([ugoa]*)([+\-=])([rwx]*)$/);
      if (!m) return null;
      const who = m[1] || "a", op = m[2], perms = m[3];
      let bits = 0;
      if (perms.includes("r")) bits |= 4;
      if (perms.includes("w")) bits |= 2;
      if (perms.includes("x")) bits |= 1;
      for (const c of (who === "a" ? "ugo" : who)) {
        const shift = c === "u" ? 6 : c === "g" ? 3 : 0;
        if (op === "+") mode |= (bits << shift);
        else if (op === "-") mode &= ~(bits << shift);
        else mode = (mode & ~(7 << shift)) | (bits << shift);
      }
    }
    return mode;
  }

  function pseudoHash(text) {
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < text.length; i++) {
      h1 = (h1 ^ text.charCodeAt(i)) >>> 0; h1 = (h1 * 16777619) >>> 0;
      h2 = (h2 + text.charCodeAt(i) * (i + 7)) >>> 0;
    }
    const hex = (n) => n.toString(16).padStart(8, "0");
    return hex(h1) + hex(h2) + hex((h1 ^ h2) >>> 0) + hex((h1 + h2) >>> 0) + hex(h1).slice(0, 8);
  }

  // ---------------- scoring ----------------
  function accuracy() {
    return state.scoredTotal ? state.scoredFirstTry / state.scoredTotal : null;
  }
  function predictedScore() {
    const a = accuracy();
    if (a === null) return "—";
    if (a >= 0.9) return "5";
    if (a >= 0.75) return "4";
    if (a >= 0.6) return "3";
    if (a >= 0.45) return "2";
    return "1";
  }
  function rankIdx() {
    let i = 0;
    while (i + 1 < RANKS.length && state.xp >= RANKS[i + 1][1]) i++;
    return i;
  }
  function rank() { return RANKS[rankIdx()][0]; }
  function addXp(n) {
    const before = rankIdx();
    state.xp += n;
    plain("+" + n + " XP", "xpline");
    if (rankIdx() > before) plain("NEW RANK: " + rank(), "xpline");
  }
  function showScore() {
    const a = accuracy();
    const units = [1, 2, 3, 4, 5].map(u => {
      const s = state.unitStats[u];
      return "  Unit " + u + ":  " + (s && s.t ? Math.round(s.f / s.t * 100) + "%  (" + s.f + "/" + s.t + ")" : "—");
    });
    block([
      "Codename:         " + (state.agent || "—"),
      "Rank:             " + rank(),
      "XP:               " + state.xp,
      "Completed:        " + state.completed.length + " / " + MISSIONS.length,
      "First-try acc.:   " + (a === null ? "no scored items yet" : Math.round(a * 100) + "%  (" + state.scoredFirstTry + "/" + state.scoredTotal + ")"),
      "Projected AP:     " + predictedScore() + (a === null ? "" : "  (5 needs ≥90% first-try accuracy)"),
      "",
      "Readiness by unit (first-try accuracy):"
    ].concat(units), "scoreview", "FELLOW DOSSIER");
  }

  // ---------------- encrypted story acts ----------------
  // acts/manifest.js lists the acts; each acts/<id>.enc.js holds one act
  // encrypted with AES-256-GCM under a key derived (PBKDF2-SHA256) from
  // its unlock code. See tools/build-acts.mjs.
  const MANIFEST = window.ACT_MANIFEST || { acts: [], start: null };
  (function addLockedActs() {
    let at = MISSIONS.filter(isChapter).length;
    MANIFEST.acts.forEach(a => {
      MISSIONS.splice(at++, 0, { id: a.id, kind: "chapter", locked: true, codename: a.codename,
        tagline: a.tagline, unit: a.unit, file: a.file, steps: [] });
    });
  })();

  function manifestStart() {
    try { return MANIFEST.start ? JSON.parse(atob(MANIFEST.start)) : null; } catch (e) { return null; }
  }
  function normCode(c) { return String(c).toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function fromB64(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
  function loadScript(src) {
    return new Promise((res, rej) => {
      const el = document.createElement("script");
      el.src = src;
      el.onload = res;
      el.onerror = () => rej(new Error("load " + src));
      document.head.appendChild(el);
    });
  }
  async function decryptAct(act, code) {
    if (!window.crypto || !crypto.subtle) throw new Error("nocrypto");
    window.ENC_ACTS = window.ENC_ACTS || {};
    if (!window.ENC_ACTS[act.id]) await loadScript(act.file);
    const e = window.ENC_ACTS[act.id];
    if (!e) return null;
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(normCode(code)), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: fromB64(e.salt), iterations: e.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(e.iv) }, key, fromB64(e.ct));
      return JSON.parse(new TextDecoder().decode(pt));
    } catch (err) {
      return null;                       // wrong code: GCM authentication fails
    }
  }
  // returns the unlocked chapter, or null if the code is wrong
  async function unlockAct(id, code) {
    const i = MISSIONS.findIndex(m => m.id === id);
    if (i < 0) return null;
    if (!MISSIONS[i].locked) return MISSIONS[i];
    const payload = await decryptAct(MISSIONS[i], code);
    if (!payload) return null;
    let ch = null;
    new Function("registerChapter", payload.src)(c => { ch = c; });
    if (!ch || ch.id !== id) throw new Error("act " + id + " did not register itself");
    ch.kind = "chapter";
    ch.next = payload.next;
    MISSIONS[i] = ch;
    state.keys[id] = normCode(code);
    save();
    return ch;
  }
  // try a teacher code on every locked act: { got, message }
  async function tryUnlock(code) {
    let problem = null;
    for (const m of MISSIONS.filter(x => x.locked)) {
      try {
        const got = await unlockAct(m.id, code);
        if (got) return { got: got, message: got.codename + " unlocked." };
      } catch (e) { problem = e; }
    }
    return { got: null, message:
      problem && problem.message === "nocrypto" ? "This page can't decrypt. Open the game from https://, localhost, or the index.html file itself."
      : problem && /^load/.test(problem.message) ? "Couldn't load the encrypted chapter files (acts/). Is the folder complete?"
      : "That code doesn't match any locked chapter." };
  }
  async function restoreUnlocks() {
    for (const id of Object.keys(state.keys)) {
      try { await unlockAct(id, state.keys[id]); } catch (e) { /* stays locked */ }
    }
  }

  // ---------------- chapter / mission engine ----------------
  function cur() { return MISSIONS[state.missionIdx]; }
  function curStep() { const m = cur(); return m && state.stepIdx >= 0 ? m.steps[state.stepIdx] : null; }
  function isChapter(m) { return !!m && m.kind === "chapter"; }
  function stepActive(s) { return !s.when || !!s.when(state); }

  // Prologue: always. Story acts: once decrypted. Training sims: after
  // the Prologue, in order.
  function available(i) {
    const m = MISSIONS[i];
    if (!m || m.locked) return false;
    if (i === 0 || isChapter(m)) return true;
    if (!state.completed.includes(MISSIONS[0].id)) return false;
    const training = MISSIONS.filter(x => !isChapter(x));
    const t = training.indexOf(m);
    return t === 0 || state.completed.includes(training[t - 1].id);
  }
  function nextAvailable() {
    for (let i = 0; i < MISSIONS.length; i++) {
      if (available(i) && !state.completed.includes(MISSIONS[i].id)) return i;
    }
    return -1;
  }

  // a student who jumps in with a teacher code gets sensible defaults
  // for choices made in acts they skipped
  function applyDefaults(m, idx) {
    const d = m.defaults;
    if (!d) return;
    for (const k in (d.flags || {})) if (state.flags[k] === undefined) state.flags[k] = d.flags[k];
    const prev = MISSIONS[idx - 1];
    if (prev && !state.completed.includes(prev.id)) {
      for (const k in (d.story || {})) state.story[k] = d.story[k];
    }
  }

  function setupEnv(m) {
    state.mail = []; state.reported = []; state.firewall = []; state.env = {};
    if (m.setup) m.setup(state);
    else { state.cwd = "/home/" + state.user; state.fs = defaultFs(); }
  }

  function startMission(idx) {
    const m = MISSIONS[idx];
    hideStage();
    state.missionIdx = idx;
    state.stepIdx = -1;
    state.missionActive = true;
    applyDefaults(m, idx);
    if (m.storm !== undefined) state.map.storm = m.storm;
    setupEnv(m);
    refreshPrompt();
    line("", "");
    if (isChapter(m)) titleCard(m);
    else block(m.briefing, m.kind === "briefing" ? "intel" : "hq", m.codename + "  ·  " + m.tagline);
    nextStep();
  }

  // rebuild the environment and jump back to the saved checkpoint
  function resumeMission() {
    const m = cur();
    const target = Math.max(0, state.checkpoint);
    setupEnv(m);
    for (let i = 0; i < target && i < m.steps.length; i++) {
      const s = m.steps[i];
      if (stepActive(s) && s.enter) s.enter(state);
    }
    state.stepIdx = target - 1;
    plain("Resuming " + m.codename + " ...", "dim2");
    nextStep();
  }

  function titleCard(m) {
    const wrap = makeBlock("titlecard");
    (m.titleCard || [m.codename]).forEach((t, i) => {
      const d = document.createElement("div");
      d.className = "line " + (i === 0 ? "tc-small" : "tc-big");
      d.textContent = t;
      wrap.appendChild(d);
    });
    const sub = document.createElement("div");
    sub.className = "line tc-sub";
    sub.textContent = m.tagline;
    wrap.appendChild(sub);
    scrollDown();
  }

  function nextStep() {
    const m = cur();
    do { state.stepIdx++; } while (state.stepIdx < m.steps.length && !stepActive(m.steps[state.stepIdx]));
    state.attempts = 0;
    state.hintIdx = 0;
    if (state.stepIdx >= m.steps.length) return finishMission();
    const step = m.steps[state.stepIdx];
    step._traveled = false;
    const fromPlace = state.map.here, fromHost = state.host;
    if (step.enter) step.enter(state);
    mapStep(step);
    state.checkpoint = state.stepIdx;
    save();
    const go = () => { presentStep(step); refreshPrompt(); updateSidebar(); };
    // moving to a new place plays the travel card; a new machine logs in
    if (isChapter(m) && step.place && fromPlace && fromPlace !== step.place && PLACE_INFO[fromPlace] && PLACE_INFO[step.place]) {
      updateSidebar();
      travel(fromPlace, step, fromHost, go);
      return;
    }
    if (fromHost && state.host !== fromHost) plain("logging in to " + state.host + " ........ OK", "ok login-line");
    go();
  }

  // ---------------- travel between places ----------------
  // connection closes, a location card fades in while the map traces the route,
  // the new machine logs in, then the scene starts. Enter skips it.
  let travelCount = 0;   // keeps each card's road ids unique
  function travel(fromId, step, fromHost, done) {
    const a = PLACE_INFO[fromId], b = PLACE_INFO[step.place];
    step._traveled = true;
    hideStage();
    state.mode = "busy";
    refreshPrompt();
    plain("connection to " + fromHost + " closed", "dim2");
    const time = (/(\d\d:\d\d)\s*$/.exec(step.label || "") || [])[1];
    const day = cur().day;
    const card = makeBlock("travel");
    let svg = "";
    if (GEO) {
      // the real map, zoomed to the trip, with no "you are here" pulse
      const here = state.map.here;
      state.map.here = null;
      svg = mapSvg(true);
      state.map.here = here;
      // wide enough for the place names beside the dots
      const w = Math.max(100, Math.abs(a.x - b.x) + 76), h = w / 1.5;
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      travelCount++;
      svg = svg.replace(/road-(\d+)/g, "trip" + travelCount + "-$1").replace(/viewBox="[^"]*"/, 'viewBox="' + [cx - w / 2, cy - h / 2, w, h].map(n => n.toFixed(1)).join(" ") + '"')
        .replace('class="map-svg full"', 'class="map-svg full zoomed"')
        .replace("</svg>", '<path class="t-route" d="M' + a.x + " " + a.y + "L" + b.x + " " + a.y + "L" + b.x + " " + b.y +
          '"/><circle class="t-dot" r="1.7" cx="' + a.x + '" cy="' + a.y + '"/></svg>');
    }
    card.innerHTML = (svg ? '<div class="t-map" aria-hidden="true">' + svg + "</div>" : "") +
      '<div class="t-text"><div class="t-when">' + esc([day, time].filter(Boolean).join(" · ").toUpperCase()) + "</div>" +
      '<div class="t-where">' + esc(b.name.toUpperCase()) + "</div>" +
      '<div class="t-addr">' + esc(b.where.toUpperCase()) + "</div></div>";
    scrollDown();
    const route = card.querySelector(".t-route"), dot = card.querySelector(".t-dot");
    const len = route ? route.getTotalLength() : 0;
    if (route) { route.style.strokeDasharray = len; route.style.strokeDashoffset = len; }
    const timers = [];
    let raf = 0, ended = false;
    function draw(u) {
      if (!route) return;
      const e = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      route.style.strokeDashoffset = len * (1 - e);
      const pt = route.getPointAtLength(len * e);
      dot.setAttribute("cx", pt.x); dot.setAttribute("cy", pt.y);
    }
    function arrive() {
      if (state.host !== fromHost) plain("logging in to " + state.host + " ........ OK", "ok login-line");
    }
    function finish() {
      if (ended) return;
      ended = true;
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      card.classList.add("shown");
      draw(1);
      if (!card._arrived) arrive();
      state.typing = null;
      state.mode = "shell";
      done();
    }
    // Enter while busy sets skip on state.typing
    state.typing = { set skip(v) { if (v) finish(); }, get skip() { return ended; } };
    if (settings.typing === "instant" || matchMedia("(prefers-reduced-motion: reduce)").matches) return finish();
    timers.push(setTimeout(() => {
      card.classList.add("shown");
      const t0 = performance.now();
      (function f(t) {
        const u = Math.min(1, (t - t0) / 1200);
        draw(u);
        if (u < 1 && !ended) raf = requestAnimationFrame(f);
      })(t0);
    }, 300));
    timers.push(setTimeout(() => { card._arrived = true; arrive(); }, 1700));
    timers.push(setTimeout(finish, 2200));
  }

  function upcoming() {
    const m = cur();
    let i = state.stepIdx + 1;
    while (i < m.steps.length && !stepActive(m.steps[i])) i++;
    return m.steps[i];
  }
  function nextIsStaged() { const n = upcoming(); return !!n && n.type !== "task" && hasPortraits(n.cast); }

  // after a step resolves: pause before story text, otherwise flow on
  function advance() {
    const m = cur();
    const next = upcoming();
    if (isChapter(m) && (!next || next.type === "scene")) waitContinue(nextStep);
    else { state.mode = "shell"; nextStep(); }
  }

  function presentStep(step) {
    if (!((step.type === "scene" || step.type === "choice" || isTalk(step)) && hasPortraits(step.cast) && step.style !== "transmission")) hideStage();
    if (step.type === "scene") return presentScene(step);
    if (step.type === "choice") return presentChoice(step);
    if (isTalk(step)) return presentTalk(step);
    showObjective();
    if (step.type === "mcq") presentMcq(step);
    else if (step.type === "answer") presentAnswer(step);
    else state.mode = "shell";
  }

  function presentScene(step) {
    const text = resolve(step.text);
    if (step.style === "transmission") {
      state.mode = "busy";
      refreshPrompt();
      (step.preface || []).forEach(l => plain(fmt(l), "err"));
      const wrap = makeBlock("transmission", step.label);
      typeLines(wrap, text.map(fmt), () => waitContinue(nextStep));
      return;
    }
    if (hasPortraits(step.cast)) {
      playLines(text, { cast: step.cast, label: step._traveled ? null : step.label, icon: step.icon, cls: step.style, place: step._traveled ? null : step.place }, nextStep);
      return;
    }
    const wrap = prose(text, step._traveled ? null : step.label, step.style, step.icon);
    if (step.place && !step._traveled) mapTag(wrap);
    waitContinue(nextStep);
  }

  // quiet: the dialogue box shows its own "Enter" cue, so add no feed line
  function waitContinue(cb, quiet) {
    state.mode = "continue";
    state.pending = cb;
    if (!quiet) {
      const c = line('<span class="continue-link" role="button" tabindex="0">CONTINUE ' + icon("Right01") + '</span> <span class="p-dim">press Enter</span>', "continue-line");
      c.querySelector(".continue-link").addEventListener("click", () => { if (state.pending === cb) doContinue(); });
    }
    refreshPrompt();
  }
  function doContinue() {
    const cb = state.pending;
    state.pending = null;
    state.mode = "shell";
    document.querySelectorAll(".continue-line").forEach(e => e.remove());
    if (cb) cb();
  }

  function stepTag(label) {
    const m = cur();
    return isChapter(m) ? label : label + " · " + (state.stepIdx + 1) + "/" + m.steps.length;
  }

  function showObjective() {
    const m = cur();
    const step = curStep();
    if (!step) return;
    if (step.type === "task") {
      const tag = isChapter(m) ? "OBJECTIVE" : "OBJECTIVE " + (state.stepIdx + 1) + "/" + m.steps.length;
      line('<span class="obj-tag">' + icon("Flag") + tag + '</span>' + esc(fmt(step.objective)), "objective");
    }
  }

  function presentChoice(step) {
    state.mode = "choice";
    // with a cast, the choice appears in the dialogue box; it moves to the feed once picked
    const onStage = hasPortraits(step.cast);
    if (onStage) {
      setCast(step.cast);
      setSpeaker(null);
      dlgEl.innerHTML = "";
      dlgEl.className = "dialogue panel show choosing";
      sinkEl = dlgEl;
    }
    const wrap = makeBlock("choice", step.label || "DECISION", step.icon);
    if (onStage) sinkEl = null;
    step._block = wrap;
    resolve(step.prompt).forEach(t => wrap.appendChild(proseLine(t)));
    step._els = [];
    step.options.forEach((opt, i) => {
      const o = document.createElement("div");
      o.className = "choice-opt";
      o.setAttribute("role", "button");
      o.setAttribute("aria-label", "Choice " + (i + 1) + ": " + fmt(opt.text));
      o.innerHTML = '<span class="opt-letter">' + (i + 1) + "</span> " + esc(fmt(opt.text));
      o.addEventListener("click", () => {
        if (state.mode === "choice" && curStep() === step) pickChoice(i);
      });
      wrap.appendChild(o);
      step._els.push(o);
    });
    const tip = document.createElement("div");
    tip.className = "line dim2";
    tip.textContent = "click a choice or type its number";
    wrap.appendChild(tip);
    if (onStage) placeStage();
    scrollDown();
  }

  // a staged choice's block goes back into the feed (picked, or a command was typed)
  function unstageChoice(step) {
    if (step && step._block && step._block.parentNode === dlgEl) {
      outputEl.appendChild(step._block);
      dlgEl.innerHTML = "";
      dlgEl.className = "dialogue";
    }
  }

  function pickChoice(i) {
    const step = curStep();
    const opt = step.options[i];
    const onStage = step._block && step._block.parentNode === dlgEl;
    unstageChoice(step);
    if (onStage) step._block.querySelector(".line.dim2")?.remove();
    echoCommand(String(i + 1));
    (step._els || []).forEach((e, j) => e.classList.add(j === i ? "chosen" : "faded"));
    if (opt.effects) for (const k in opt.effects) state.story[k] = (state.story[k] || 0) + opt.effects[k];
    if (opt.flags) Object.assign(state.flags, opt.flags);
    const resp = resolve(opt.response);
    state.checkpoint = state.stepIdx + 1;
    save();
    updateSidebar();
    if (onStage && staged() && resp && resp.length) {
      playLines(resp, { cast: step.cast, cls: "aftermath", note: opt.note }, () => { state.mode = "shell"; nextStep(); });
      return;
    }
    if (resp && resp.length) prose(resp, null, "aftermath");
    if (opt.note) line(icon("Exclamation") + "<span>" + esc(fmt(opt.note)) + "</span>", "note");
    advance();
  }

  function presentMcq(step) {
    state.mode = "mcq";
    const wrap = makeBlock("mcq", stepTag(step.label || "KNOWLEDGE CHECK"));
    resolve(step.question).split("\n").forEach(q => {
      const d = document.createElement("div");
      d.className = "line q";
      d.textContent = fmt(q);
      wrap.appendChild(d);
    });
    const letters = ["A", "B", "C", "D"];
    step._optionEls = [];
    step.options.forEach((opt, i) => {
      const o = document.createElement("div");
      o.className = "mcq-opt";
      o.setAttribute("role", "button");
      o.setAttribute("aria-label", "Option " + letters[i] + ": " + fmt(opt));
      o.innerHTML = '<span class="opt-letter">' + letters[i] + "</span> " + esc(fmt(opt));
      o.addEventListener("click", () => {
        if (state.mode === "mcq" && curStep() === step) answerMcq(i);
      });
      wrap.appendChild(o);
      step._optionEls.push(o);
    });
    const tip = document.createElement("div");
    tip.className = "line dim2";
    tip.textContent = "click an option or type A-D (hint available: `hint`)";
    wrap.appendChild(tip);
    scrollDown();
  }

  // a scored question asked in conversation
  function isTalk(step) { return !!step && step.type === "mcq" && !!step.replies && hasPortraits(step.cast); }

  // also called after a wrong reply: the same block comes back with that reply marked
  function presentTalk(step) {
    state.mode = "mcq";
    setCast(step.cast);
    dlgEl.innerHTML = "";
    dlgEl.className = "dialogue panel show choosing";
    let wrap = step._block;
    if (state.attempts === 0 || !wrap) {
      sinkEl = dlgEl;
      wrap = step._block = makeBlock("mcq talk", step.label);
      sinkEl = null;
      resolve(step.question).split("\n").forEach(q => wrap.appendChild(proseLine(q)));
      step._optionEls = step.options.map((opt, i) => {
        const o = document.createElement("div");
        o.className = "mcq-opt";
        o.setAttribute("role", "button");
        o.setAttribute("aria-label", "Reply " + "ABCD"[i] + ": " + fmt(opt));
        o.innerHTML = '<span class="opt-letter">' + "ABCD"[i] + "</span> " + esc(fmt(opt));
        o.addEventListener("click", () => {
          if (state.mode === "mcq" && curStep() === step && step._block === wrap) answerTalk(i);
        });
        wrap.appendChild(o);
        return o;
      });
      const tip = document.createElement("div");
      tip.className = "line dim2";
      tip.textContent = "click a reply or type A-D (`hint` and other commands still work)";
      wrap.appendChild(tip);
    } else dlgEl.appendChild(wrap);
    const asker = parseTagged(resolve(step.question));
    setSpeaker(asker.who, asker.mood);
    placeStage();
    refreshPrompt();
  }

  function answerTalk(idx) {
    const step = curStep();
    const right = idx === step.answer;
    state.attempts++;
    unstageChoice(step);
    outputEl.appendChild(step._block);
    echoCommand("ABCD"[idx]);
    step._optionEls[idx].classList.add(right ? "correct" : "wrong");
    if (right) {
      step._block.querySelector(".line.dim2")?.remove();
      scoreStep(step);
      block(step.explain, "explain ok-b", "FIELD NOTE" + (state.attempts === 1 ? " — FIRST TRY" : ""));
    }
    playLines(resolve(step.replies[idx]), { cast: step.cast, cls: "aftermath" }, () => {
      if (right) { state.mode = "shell"; nextStep(); }
      else presentTalk(step);
    });
  }

  function answerMcq(idx) {
    const step = curStep();
    if (isTalk(step)) return answerTalk(idx);
    state.attempts++;
    const letters = ["A", "B", "C", "D"];
    echoCommand(letters[idx]);
    if (idx === step.answer) {
      if (step._optionEls) step._optionEls[idx].classList.add("correct");
      scoreStep(step);
      block(step.explain, "explain ok-b", "CORRECT" + (state.attempts === 1 ? " — FIRST TRY" : ""));
      state.mode = "shell";
      advance();
    } else {
      if (step._optionEls) step._optionEls[idx].classList.add("wrong");
      plain("Not quite — " + letters[idx] + " is incorrect. Think it through and try again (`hint` if needed).", "err");
    }
  }

  function presentAnswer(step) {
    state.mode = "answer";
    block([resolve(step.prompt)], "askview", stepTag(step.label || "FIELD QUERY"));
    plain("type your answer at the prompt (shell commands like cat/grep still work)", "dim2");
  }

  function tryAnswer(text) {
    const step = curStep();
    state.attempts++;
    if (step.validate(text, state)) {
      scoreStep(step);
      block(step.explain, "explain ok-b", "CONFIRMED: " + fmt(step.accepted) + (state.attempts === 1 && !step.unscored ? "  — FIRST TRY" : ""));
      state.mode = "shell";
      advance();
      return true;
    }
    plain(step.retry || "That doesn't match the evidence. Re-examine it and try again (`hint` if needed).", "err");
    return false;
  }

  function scoreStep(step) {
    if (!step.unscored) {
      const u = step.unit || cur().unit;
      const us = state.unitStats[u] || (state.unitStats[u] = { t: 0, f: 0 });
      state.scoredTotal++; us.t++;
      if (state.attempts === 1) { state.scoredFirstTry++; us.f++; }
    }
    const earned = Math.max(5, (step.xp || 0) - (state.attempts - 1) * 5);
    addXp(earned);
    state.checkpoint = state.stepIdx + 1;
    save();
    updateSidebar();
  }

  function completeStep() {
    const m = cur();
    const step = curStep();
    addXp(step.xp || 0);
    line('<span class="ok">✓</span> ' + esc(fmt(step.objective)), "done-line");
    state.checkpoint = state.stepIdx + 1;
    save();
    if (step.onComplete) {
      const oc = resolve(step.onComplete);
      if (isChapter(m) && hasPortraits(step.cast)) {
        playLines(oc, { cast: step.cast, cls: "aftermath" }, () => { state.mode = "shell"; nextStep(); });
        return;
      }
      if (isChapter(m)) prose(oc, null, "aftermath");
      else block(oc, "hq", "HQ");
    }
    advance();
  }

  function finishMission() {
    const m = cur();
    hideStage();
    state.missionActive = false;
    state.mode = "busy";
    if (!state.completed.includes(m.id)) state.completed.push(m.id);
    state.checkpoint = -1;
    save();
    block(resolve(m.debrief), "debrief", isChapter(m) ? "CHAPTER DEBRIEF" : "MISSION DEBRIEF");
    showScore();
    if (m.afterword) {
      const aw = resolve(m.afterword);
      if (aw && aw.length) block(aw, "hq", "NCDF PORT CALDER");
    }
    // finishing an act hands over the next act's key
    const link = m.id === MISSIONS[0].id ? manifestStart() : m.next;
    const target = link && MISSIONS.find(x => x.id === link.id);
    const unlocking = target && target.locked
      ? unlockAct(link.id, link.key).catch(() => null)
      : Promise.resolve(null);
    unlocking.then(function (opened) {
      state.mode = "shell";
      if (opened) {
        plain("", "");
        plain("▓▓ DECRYPTED: " + opened.codename + " ▓▓", "accent");
      }
      const n = nextAvailable();
      if (n >= 0) {
        const next = MISSIONS[n];
        plain("", "");
        plain("NEXT: " + next.codename + "  (" + next.tagline + ")", "accent");
        plain("type `start` when ready · `chapters` lists everything", "dim2");
      } else {
        block([
          "EVERYTHING AVAILABLE IS COMPLETE",
          "",
          "More of the story is in development.",
          "",
          "Review your dossier with `score`, revisit any topic with `man`,",
          "or wipe progress with `reset` to play again."
        ], "debrief", "NCDF PORT CALDER");
      }
      updateSidebar();
      refreshPrompt();
    });
  }

  // task checking after each shell command
  function checkTask(cmd, argv) {
    if (!state.missionActive) return;
    const step = curStep();
    if (!step || step.type !== "task" || state.mode !== "shell") return;
    const paths = argv.filter(a => !a.startsWith("-")).map(a => normalize(a));
    const ctx = {
      cmd: cmd, argv: argv, paths: paths, state: state,
      mode: (p) => { const n = getNode(p); return n ? n.mode : null; }
    };
    let ok = false;
    try { ok = !!step.check(ctx); } catch (e) { ok = false; }
    if (ok) completeStep();
  }

  // ---------------- sidebar ----------------
  function trustWord(v) {
    if (v >= 3) return "Trusting";
    if (v >= 1) return "Warm";
    if (v <= -2) return "Wary";
    if (v <= -1) return "Cool";
    return "Neutral";
  }
  function updateSidebar() {
    updateMap();
    document.getElementById("sb-agent").textContent = state.agent || "—";
    document.getElementById("sb-rank").textContent = rank();
    document.getElementById("sb-xp").textContent = state.xp + " XP";
    const a = accuracy();
    document.getElementById("sb-acc").textContent = a === null ? "—" : Math.round(a * 100) + "%";

    // the bar fills toward the next rank
    const r = rankIdx(), from = RANKS[r][1], next = RANKS[r + 1];
    document.getElementById("sb-xpbar").style.width = (next ? Math.round((state.xp - from) / (next[1] - from) * 100) : 100) + "%";
    document.getElementById("sb-next").textContent = next ? next[0].toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) + ", " + next[1] + " XP" : "Top rank";

    // standing
    const st = state.story, f = state.flags;
    document.getElementById("sb-vale").textContent = f.metVale ? trustWord(st.vale) : "—";
    document.getElementById("sb-dana").textContent = f.metDana ? trustWord(st.dana) : "—";
    document.getElementById("sb-integrity").textContent = st.integrity < 0 ? "Questioned" : st.integrity > 0 ? "Solid" : "Untested";
    document.getElementById("sb-city").textContent = st.impact >= 4 ? "Critical" : st.impact >= 2 ? "Strained" : st.impact >= 1 ? "Exposed" : "Stable";

    const mcard = document.getElementById("sb-mission");
    const olist = document.getElementById("sb-objectives");
    olist.innerHTML = "";
    if (state.missionActive) {
      const m = cur();
      document.getElementById("sb-mname").textContent = m.codename;
      document.getElementById("sb-mtag").textContent = m.tagline;
      m.steps.forEach((s, i) => {
        if (!s.objective || !stepActive(s)) return;
        // chapters hide what's coming so the story isn't spoiled
        if (isChapter(m) && i > state.stepIdx) return;
        const li = document.createElement("li");
        li.textContent = fmt(s.objective);
        li.className = i < state.stepIdx ? "obj-done" : i === state.stepIdx ? "obj-now" : "obj-later";
        olist.appendChild(li);
      });
      olist.scrollTop = olist.scrollHeight;
      mcard.classList.remove("idle");
    } else {
      const done = nextAvailable() < 0;
      document.getElementById("sb-mname").textContent = done ? "ALL AVAILABLE CONTENT COMPLETE" : "STANDING BY";
      document.getElementById("sb-mtag").textContent = done ? "review with `man` · replay with `reset`" : state.agent ? "type `start` to begin" : "choose a codename to begin";
      mcard.classList.add("idle");
    }
  }

  // ---------------- input handling ----------------
  function firstWord(text) { return text.split(/\s+/)[0]; }
  function isCommand(text) {
    const c = COMMANDS[firstWord(text)];
    return !!c && !["start", "reset"].includes(firstWord(text));
  }

  function submit() {
    const raw = inputEl.value;
    inputEl.value = "";
    const text = raw.trim();

    if (state.mode === "busy") { if (state.typing) state.typing.skip = true; return; }

    if (state.mode === "name") {
      if (!text) return;
      state.agent = text.toUpperCase().replace(/\s+/g, "-").slice(0, 20);
      state.mode = "shell";
      save();
      afterLogin(false);
      return;
    }

    // the map opens over anything without changing what the game is waiting for
    if (/^map$/i.test(text)) { openMap(); return; }
    if (/^menu$/i.test(text)) { menu.open(); return; }

    if (state.mode === "continue") {
      // a command skips the rest of a staged conversation (it stays in the feed)
      if (text && isCommand(text) && player) player.flush();
      // before a staged conversation, a command just runs: otherwise the
      // characters would walk on over its output
      else if (text && isCommand(text) && state.pending === nextStep && nextIsStaged()) {
        document.querySelectorAll(".continue-line").forEach(e => e.remove());
        echoCommand(text);
        runShell(text);
        if (state.mode === "continue" && state.pending === nextStep) waitContinue(nextStep);
        return;
      }
      doContinue();
      if (text && isCommand(text) && (state.mode === "mcq" || state.mode === "choice")) {
        unstageChoice(curStep());
        hideStage();
      }
      // a command typed at the continue prompt still runs (and can
      // complete the objective that just appeared)
      if (text && isCommand(text)) {
        echoCommand(text);
        runShell(text);
      }
      return;
    }

    if (state.mode === "choice") {
      if (!text) return;
      const step = curStep();
      const n = parseInt(text, 10);
      if (n >= 1 && n <= step.options.length && String(n) === text) return pickChoice(n - 1);
      // anything else hands the screen back to the terminal
      unstageChoice(step);
      hideStage();
      echoCommand(text);
      if (isCommand(text)) { runShell(text); return; }
      plain("Type a number from 1 to " + step.options.length + " (or click a choice).", "warn");
      return;
    }

    if (state.mode === "mcq") {
      if (!text) return;
      const letter = text.toUpperCase();
      if (["A", "B", "C", "D"].includes(letter)) return answerMcq("ABCD".indexOf(letter));
      const n = parseInt(text, 10);
      if (n >= 1 && n <= 4 && String(n) === text) return answerMcq(n - 1);
      // anything else hands the screen back to the terminal
      unstageChoice(curStep());
      hideStage();
      echoCommand(text);
      if (isCommand(text)) { runShell(text); return; }
      plain("Answer with A, B, C, or D (or click an option). `hint` for help.", "warn");
      return;
    }

    if (state.mode === "answer") {
      if (!text) return;
      echoCommand(text);
      if (isCommand(text)) { runShell(text); return; }
      tryAnswer(text);
      return;
    }

    // shell mode
    echoCommand(text);
    if (!text) return;
    runShell(text);
  }

  function runShell(text) {
    state.history.push(text);
    state.histIdx = state.history.length;
    const parts = text.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
    const cmd = (parts[0] || "").replace(/"/g, "");
    const argv = parts.slice(1).map(p => p.replace(/^"|"$/g, ""));
    const c = COMMANDS[cmd];
    if (!c) {
      plain(cmd + ": command not found. Type `help` for available commands.", "err");
      return;
    }
    c.run(argv, {});
    checkTask(cmd, argv);
  }

  // tab completion
  function complete() {
    const val = inputEl.value;
    const parts = val.split(/\s+/);
    const last = parts[parts.length - 1];
    if (parts.length === 1) {
      const cands = Object.keys(COMMANDS).filter(c => !COMMANDS[c].hidden && c.startsWith(last));
      if (cands.length === 1) inputEl.value = cands[0] + " ";
      else if (cands.length > 1) plain(cands.join("  "), "dim2");
      return;
    }
    const slash = last.lastIndexOf("/");
    const dirPart = slash >= 0 ? last.slice(0, slash + 1) : "";
    const stem = slash >= 0 ? last.slice(slash + 1) : last;
    const dirNode = getNode(dirPart || ".");
    if (!dirNode || dirNode.type !== "dir") return;
    const cands = Object.keys(dirNode.children).filter(n => n.startsWith(stem));
    if (cands.length === 1) {
      parts[parts.length - 1] = dirPart + cands[0] + (dirNode.children[cands[0]].type === "dir" ? "/" : "");
      inputEl.value = parts.join(" ");
    } else if (cands.length > 1) {
      plain(cands.join("  "), "dim2");
    }
  }

  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); submit(); }
    else if (e.key === "Tab") { e.preventDefault(); complete(); }
    else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (state.histIdx > 0) { state.histIdx--; inputEl.value = state.history[state.histIdx] || ""; }
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (state.histIdx < state.history.length) { state.histIdx++; inputEl.value = state.history[state.histIdx] || ""; }
    } else if (e.key === "l" && e.ctrlKey) {
      e.preventDefault(); outputEl.innerHTML = "";
    }
  });
  document.getElementById("terminal-wrap").addEventListener("click", () => {
    if (window.getSelection().toString()) return;
    inputEl.focus();
  });

  // ---------------- boot ----------------
  let inSession = false;    // false until the player leaves the menu the first time
  let resumed = false;      // there is a saved game
  let firstPick;            // chapter a new player chose from the menu before picking a codename

  // startAt: chapter to start once the saved game is back (from the Chapters list)
  function begin(startAt) {
    inSession = true;
    firstPick = startAt;
    // quick boot sequence, then it clears away for the title screen
    const seq = document.createElement("div");
    seq.className = "boot-seq";
    outputEl.appendChild(seq);
    sinkEl = seq;
    const bootLines = [
      "NCDF SecureShell v3.2.1 — National Cybersecurity Defense Force",
      "establishing encrypted channel ........ OK",
      "verifying terminal integrity .......... OK",
      "loading case files .................... OK"
    ];
    let i = 0;
    (function tick() {
      if (i < bootLines.length) {
        plain(bootLines[i++], "dim2");
        setTimeout(tick, 120);
        return;
      }
      sinkEl = null;
      setTimeout(() => {
        seq.classList.add("fade");
        setTimeout(() => { seq.remove(); showTitle(resumed); }, 420);
      }, 380);
    })();
  }

  function fitTitleScreen() {
    const el = document.querySelector(".title-screen.centered");
    if (el) el.style.minHeight = Math.max(0, (termEl.clientHeight - 24) / (settings.text === "large" ? 1.2 : 1)) + "px";
  }
  window.addEventListener("resize", fitTitleScreen);

  function showTitle(resumed) {
    const screen = document.createElement("div");
    screen.className = "title-screen" + (resumed ? "" : " centered");
    outputEl.appendChild(screen);
    sinkEl = screen;
    banner();
    if (resumed) {
      plain("Welcome back, " + state.agent + ".", "cta");
      sinkEl = null;
      restoreUnlocks().then(() => {
        const idx = MISSIONS.findIndex(m => m.id === state.savedMissionId);
        if (idx >= 0 && !MISSIONS[idx].locked) { state.missionIdx = idx; state.missionActive = true; }
        state.savedMissionId = null;
        afterLogin(true);
        inputEl.focus();
      });
    } else {
      prose([
        "Port Calder, a coastal city of 400,000, late in hurricane season.",
        "",
        "You've been selected for the *NCDF Fellows Program*, a fast track into the National Cybersecurity Defense Force for exceptional young recruits. Your first day starts tomorrow morning.",
        "",
        "Read each scene and press Enter to continue. Some choices follow you for the rest of the game. At the terminal you type real commands: `help` lists them, and `hint` gives you a nudge."
      ], "NCDF FELLOWS PROGRAM");
      plain("Choose a codename for your Fellows file. Type it in the box below and press Enter.", "cta");
      sinkEl = null;
      fitTitleScreen();
      state.mode = "name";
      refreshPrompt();
    }
    updateSidebar();
    inputEl.focus();
  }

  function banner() {
    const hero = document.createElement("div");
    hero.className = "title-hero";
    hero.innerHTML = '<div class="line th-big">CTRL-C, CTRL-V</div>' +
      '<div class="line th-sub">AN INTERACTIVE-FICTION WEB GAME FOR AP CYBERSECURITY STUDENTS</div>';
    sink().appendChild(hero);
  }

  // What to open right after login: the chapter picked from the menu, or the
  // Prologue for a new player. With a teacher code in play, let them choose,
  // because a chapter has to be finished before another can start.
  function openingChapter() {
    if (firstPick !== undefined && available(firstPick)) return firstPick;
    return state.completed.length || Object.keys(state.keys).length ? -1 : 0;
  }

  function afterLogin(resumed) {
    const opening = openingChapter();
    state.user = accountName(state);
    state.host = state.user + "-laptop";
    state.cwd = "/home/" + state.user;
    state.fs = defaultFs();
    state.mode = "shell";
    document.querySelectorAll(".title-screen.centered").forEach(el => { el.classList.remove("centered"); el.style.minHeight = ""; });
    if (!resumed) {
      // a clean screen, so the chapter opens on its title card
      if (opening >= 0) outputEl.innerHTML = "";
      else plain("Codename registered: " + state.agent + ". Type `start` to begin PROLOGUE — AWAKE, or `chapters` to pick another.", "dim2");
    } else if (state.missionActive) {
      refreshPrompt();
      updateSidebar();
      resumeMission();
      return;
    } else if (opening < 0) {
      plain("Progress: " + state.completed.length + "/" + MISSIONS.length + " complete · " + state.xp + " XP. Type `start` to continue or `chapters` to review.", "dim2");
    }
    refreshPrompt();
    updateSidebar();
    if (opening >= 0) {
      startMission(opening);
      if (!resumed) termEl.scrollTop = 0;
    }
  }

  // ---------------- main menu ----------------
  const NEW_GAME = "ctrlc-ctrlv-new";
  // story acts still being written (hidden once the real act is in MISSIONS)
  const COMING = [["Act I: Inside Job", 2], ["Act II: Dead Water", 3], ["Act III: Breach", 4], ["Act IV: Ghost in the Machine", 5]];

  // "PROLOGUE — AWAKE" -> "Prologue: Awake"
  function niceTitle(m) {
    return m.codename.replace(" — ", ": ").replace(/[A-Z]+/g, w => /^[IVX]+$/.test(w) ? w : w[0] + w.slice(1).toLowerCase());
  }
  function activeMission() {
    return state.missionActive ? cur() : inSession ? null : MISSIONS.find(m => m.id === state.savedMissionId) || null;
  }
  function chapterRows() {
    const active = activeMission();
    const row = (m) => {
      const i = MISSIONS.indexOf(m);
      const r = { title: niceTitle(m), note: (isActRow(m) ? "Unit " : "Training, Unit ") + m.unit, index: i };
      if (m === active) { r.action = "Continue"; r.playing = true; }
      else if (state.completed.includes(m.id)) r.status = "Complete";
      else if (!available(i)) r.status = "Locked";
      else if (active) r.status = "Finish your current chapter first";
      else { r.action = "Play"; if (!state.agent) r.playing = true; }
      return r;
    };
    const acts = MISSIONS.filter(isActRow).map(row);
    COMING.forEach(([title, unit]) => {
      const act = title.split(":")[0].toUpperCase() + " ";
      if (!MISSIONS.some(m => (m.codename + " ").startsWith(act))) acts.push({ title: title, note: "Unit " + unit, status: "In development" });
    });
    return acts.concat(MISSIONS.filter(m => !isActRow(m)).map(row));
  }
  function isActRow(m) { return isChapter(m) || !!m.locked; }

  const menu = window.createMenu({
    settings: settings,
    saveSettings() {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      applySettings();
      placeStage();
    },
    info() {
      const active = activeMission(), n = nextAvailable();
      return {
        agent: state.agent, inSession: inSession,
        playing: active && niceTitle(active), next: n >= 0 ? niceTitle(MISSIONS[n]) : null,
        chapters: chapterRows(), hasLocked: MISSIONS.some(m => m.locked)
      };
    },
    resume() { if (inSession) { placeStage(); inputEl.focus(); } else begin(); },
    newGame() {
      if (!state.agent) { if (inSession) inputEl.focus(); else begin(); return; }
      // a reload is the surest way to a clean state
      localStorage.removeItem(SAVE_KEY);
      sessionStorage.setItem(NEW_GAME, "1");
      location.reload();
    },
    play(i) { if (!inSession) begin(i); else { if (!state.missionActive && state.mode === "shell") startMission(i); inputEl.focus(); } },
    async unlock(code) {
      const r = await tryUnlock(code);
      updateSidebar();
      return { ok: !!r.got, message: r.message };
    }
  });
  document.getElementById("menu-btn").addEventListener("click", () => menu.open());

  resumed = load();
  updateSidebar();
  const skipMenu = sessionStorage.getItem(NEW_GAME);
  sessionStorage.removeItem(NEW_GAME);
  // unlocked acts must be back before the menu lists them
  restoreUnlocks().then(() => { if (skipMenu && !resumed) begin(); else menu.open(); });
})();

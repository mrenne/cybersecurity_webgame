// ============================================================
// CTRL-C, CTRL-V — game engine
// Simulated Linux terminal + interactive-fiction layer
// (scenes, choices, tracked relationships) + AP-style scoring.
// ============================================================
(function () {
  "use strict";

  const outputEl = document.getElementById("output");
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
    env: {},                // per-chapter environment (wifi, argus alerts, mfa ...)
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
    pending: null,          // continuation while waiting for Enter
    typing: null            // typewriter control
  };

  const RANKS = ["FELLOW", "JUNIOR ANALYST", "ANALYST", "FIELD ANALYST", "AGENT", "SPECIALIST"];

  // ---------------- persistence ----------------
  function save() {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      agent: state.agent, xp: state.xp, scoredTotal: state.scoredTotal,
      scoredFirstTry: state.scoredFirstTry, unitStats: state.unitStats,
      completed: state.completed, keys: state.keys,
      story: state.story, flags: state.flags,
      missionActive: state.missionActive,
      missionId: state.missionActive && cur() ? cur().id : null,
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
        missionActive: false,
        savedMissionId: d.missionActive ? d.missionId : null,
        checkpoint: d.checkpoint === undefined ? -1 : d.checkpoint
      });
      return true;
    } catch (e) { return false; }
  }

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
    outputEl.appendChild(div);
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
    intel: "Books", debrief: "Flag", scoreview: "IDcard", argus: "EyeWatching",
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
    outputEl.appendChild(wrap);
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
  function proseLine(t) {
    const d = document.createElement("div");
    if (t === "") { d.className = "line gap"; d.innerHTML = "&nbsp;"; return d; }
    let cls = "prose", s = fmt(t);
    if (s.startsWith(">> ")) { cls = "msg"; s = s.slice(3); }
    d.className = "line " + cls;
    d.innerHTML = esc(s).replace(/\*([^*]+)\*/g, "<em>$1</em>");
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
    const ctl = { skip: false };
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
          "  COMMS        mail [n] · report <n> · argus alerts",
          "  REFERENCE    man <topic> · man (list topics)",
          "  GAME         brief · chapters · start · score · hint · clear · reset",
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
          plain("scanning ......... " + w.networks.length + " networks found", "dim2");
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
    argus: {
      desc: "NCDF AI security analyst",
      run: function (argv) {
        const sub = argv[0];
        if (!sub) return lines(["ARGUS — NCDF AI security analyst", "  argus alerts    show alerts assigned to you"], "dim2");
        if (sub === "alerts") {
          const a = state.env.argus;
          if (!a || !a.length) return plain("ARGUS: no alerts assigned to you right now.", "dim2");
          block(a, "argus", "ARGUS · AI SECURITY ANALYST");
          return;
        }
        plain("argus: unknown subcommand '" + sub + "'. Try: argus alerts", "err");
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
        (async function () {
          let got = null, problem = null;
          for (const m of locked) {
            try { got = await unlockAct(m.id, code); }
            catch (e) { problem = e; got = null; }
            if (got) break;
          }
          state.mode = prevMode;
          if (got) {
            plain("ACCESS GRANTED — " + got.codename + " unlocked.", "ok");
            plain("type `start " + (MISSIONS.indexOf(got) + 1) + "` to play it", "dim2");
          } else if (problem && problem.message === "nocrypto") {
            plain("unlock: this page can't decrypt. Open the game from https://, localhost, or the index.html file itself.", "err");
          } else if (problem && /^load/.test(problem.message)) {
            plain("unlock: couldn't load the encrypted chapter files (acts/). Is the folder complete?", "err");
          } else {
            plain("ACCESS DENIED — that code doesn't match any locked chapter.", "err");
          }
          refreshPrompt();
          updateSidebar();
        })();
      }
    },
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
        if (state.hintIdx > 0 && state.xp >= 5) { state.xp -= 5; plain("(-5 XP)", "dim2"); }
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
  function rank() {
    return RANKS[Math.min(state.completed.length, RANKS.length - 1)] || RANKS[0];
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
    state.missionIdx = idx;
    state.stepIdx = -1;
    state.missionActive = true;
    applyDefaults(m, idx);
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
    if (step.enter) step.enter(state);
    state.checkpoint = state.stepIdx;
    save();
    presentStep(step);
    refreshPrompt();
    updateSidebar();
  }

  // after a step resolves: pause before story text, otherwise flow on
  function advance() {
    const m = cur();
    let i = state.stepIdx + 1;
    while (i < m.steps.length && !stepActive(m.steps[i])) i++;
    const next = m.steps[i];
    if (isChapter(m) && (!next || next.type === "scene")) waitContinue(nextStep);
    else { state.mode = "shell"; nextStep(); }
  }

  function presentStep(step) {
    if (step.type === "scene") return presentScene(step);
    if (step.type === "choice") return presentChoice(step);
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
    prose(text, step.label, step.style, step.icon);
    waitContinue(nextStep);
  }

  function waitContinue(cb) {
    state.mode = "continue";
    state.pending = cb;
    const c = line('<span class="continue-link" role="button" tabindex="0">CONTINUE ' + icon("Right01") + '</span> <span class="p-dim">press Enter</span>', "continue-line");
    c.querySelector(".continue-link").addEventListener("click", () => { if (state.pending === cb) doContinue(); });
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
    const wrap = makeBlock("choice", step.label || "DECISION", step.icon);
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
    scrollDown();
  }

  function pickChoice(i) {
    const step = curStep();
    const opt = step.options[i];
    echoCommand(String(i + 1));
    (step._els || []).forEach((e, j) => e.classList.add(j === i ? "chosen" : "faded"));
    if (opt.effects) for (const k in opt.effects) state.story[k] = (state.story[k] || 0) + opt.effects[k];
    if (opt.flags) Object.assign(state.flags, opt.flags);
    const resp = resolve(opt.response);
    if (resp && resp.length) prose(resp, null, "aftermath");
    if (opt.note) line(icon("Exclamation") + "<span>" + esc(fmt(opt.note)) + "</span>", "note");
    state.checkpoint = state.stepIdx + 1;
    save();
    updateSidebar();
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

  function answerMcq(idx) {
    const step = curStep();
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
    state.xp += earned;
    plain("+" + earned + " XP", "xpline");
    state.checkpoint = state.stepIdx + 1;
    save();
    updateSidebar();
  }

  function completeStep() {
    const m = cur();
    const step = curStep();
    state.xp += step.xp || 0;
    plain("+" + (step.xp || 0) + " XP", "xpline");
    line('<span class="ok">✓</span> ' + esc(fmt(step.objective)), "done-line");
    if (step.onComplete) {
      const oc = resolve(step.onComplete);
      if (isChapter(m)) prose(oc, null, "aftermath");
      else block(oc, "hq", "HQ");
    }
    state.checkpoint = state.stepIdx + 1;
    save();
    advance();
  }

  function finishMission() {
    const m = cur();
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
    document.getElementById("sb-agent").textContent = state.agent || "—";
    document.getElementById("sb-rank").textContent = rank();
    document.getElementById("sb-xp").textContent = state.xp + " XP";
    const a = accuracy();
    document.getElementById("sb-acc").textContent = a === null ? "—" : Math.round(a * 100) + "%";
    document.getElementById("sb-ap").textContent = predictedScore();

    const totalXp = MISSIONS.reduce((s, m) => s + m.steps.reduce((t, st) => t + (st.xp || 0), 0), 0);
    document.getElementById("sb-xpbar").style.width = Math.min(100, Math.round(state.xp / totalXp * 100)) + "%";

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
      document.getElementById("sb-mtag").textContent = done ? "review with `man` · replay with `reset`" : "type `start` to begin";
      mcard.classList.add("idle");
    }

    const covered = new Set(state.completed.map(id => (MISSIONS.find(m => m.id === id) || {}).unit));
    document.querySelectorAll("#sb-units .unit-chip").forEach(chip => {
      chip.classList.toggle("covered", covered.has(parseInt(chip.dataset.unit, 10)));
    });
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

    if (state.mode === "continue") {
      doContinue();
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
  function boot() {
    const resumed = load();
    const bootLines = [
      ["NCDF SecureShell v3.2.1 — National Cybersecurity Defense Force", "dim2"],
      ["establishing encrypted channel ........ OK", "dim2"],
      ["verifying terminal integrity .......... OK", "dim2"],
      ["loading case files .................... OK", "dim2"],
      ["", ""]
    ];
    let i = 0;
    (function tick() {
      if (i < bootLines.length) {
        plain(bootLines[i][0], bootLines[i][1]);
        i++;
        setTimeout(tick, 120);
        return;
      }
      banner();
      if (resumed) {
        plain("Welcome back, " + state.agent + ".", "ok");
        restoreUnlocks().then(() => {
          const idx = MISSIONS.findIndex(m => m.id === state.savedMissionId);
          if (idx >= 0 && !MISSIONS[idx].locked) { state.missionIdx = idx; state.missionActive = true; }
          afterLogin(true);
          inputEl.focus();
        });
      } else {
        prose([
          "Port Calder, a coastal city of 400,000, late in hurricane season.",
          "",
          "You've been selected for the *NCDF Fellows Program*, a fast track into the National Cybersecurity Defense Force for exceptional young recruits. Your first day starts tomorrow morning.",
          "",
          "Everything you do here is practice for the AP Cybersecurity exam. Every puzzle and question maps to the course."
        ], "NCDF FELLOWS PROGRAM");
        plain("Choose a codename for your Fellows file:", "accent");
        state.mode = "name";
        refreshPrompt();
      }
      updateSidebar();
      inputEl.focus();
    })();
  }

  function banner() {
    const hero = document.createElement("div");
    hero.className = "title-hero";
    hero.innerHTML = '<div class="line th-big">CTRL-C, CTRL-V</div>' +
      '<div class="line th-sub">AN NCDF STORY · AP CYBERSECURITY</div>';
    outputEl.appendChild(hero);
    plain("", "");
  }

  function afterLogin(resumed) {
    state.user = accountName(state);
    state.host = state.user + "-laptop";
    state.cwd = "/home/" + state.user;
    state.fs = defaultFs();
    state.mode = "shell";
    if (!resumed) {
      block([
        "Codename registered: " + state.agent,
        "",
        "How this works:",
        "  * Story scenes: read, then press Enter to continue.",
        "  * Decisions: pick a numbered choice. Some choices follow you",
        "    for the rest of the game.",
        "  * Terminal work: type real commands. `help` lists them, `hint`",
        "    nudges you, and `man` opens the field manual.",
        "  * Knowledge checks are AP-style multiple choice. First-try",
        "    accuracy feeds your projected AP score (top right).",
        "",
        "Type `start` to begin PROLOGUE — FIRST SHIFT."
      ], "hq", "NCDF FELLOWS PROGRAM");
    } else if (state.missionActive) {
      refreshPrompt();
      updateSidebar();
      resumeMission();
      return;
    } else {
      plain("Progress: " + state.completed.length + "/" + MISSIONS.length + " complete · " + state.xp + " XP. Type `start` to continue or `chapters` to review.", "dim2");
    }
    refreshPrompt();
    updateSidebar();
  }

  boot();
})();

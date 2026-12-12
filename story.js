// ============================================================
// CTRL-C, CTRL-V — story chapters
// Loaded after missions.js; chapters go in front of the
// training simulations.
//
// PROLOGUE — Awake  (AP Unit 1: Introduction to Security)
//   1.1 social engineering · 1.2 suspicious logins · 1.3 public
//   Wi-Fi · 1.4 AI-powered attacks · 1.5 AI in cyber defense
//
// Step types: scene | choice | task | mcq | answer
//   when(state)  -> skip the step unless true
//   enter(state) -> set up the environment (must only change state;
//                   it is replayed when a saved game resumes)
// Text placeholders: {CODENAME}, {user}
// ============================================================

const WIFI_NETWORKS = [
  { ssid: "Grindhouse_Guest",   bssid: "3c:84:6a:1f:22:07", ch: 6,  signal: 58, sec: "WPA2-PSK" },
  { ssid: "Grindhouse_Guest",   bssid: "02:00:5e:c0:ff:ee", ch: 6,  signal: 96, sec: "OPEN" },
  { ssid: "Grindhouse_Staff",   bssid: "3c:84:6a:1f:22:08", ch: 11, signal: 61, sec: "WPA2-Enterprise" },
  { ssid: "CalderTransit_Free", bssid: "a0:63:91:4e:10:33", ch: 1,  signal: 23, sec: "OPEN" },
  { ssid: "{CODENAME}-phone",   bssid: "6e:1d:22:90:4b:5a", ch: 36, signal: 99, sec: "WPA3-SAE" }
];

// The overnight password attack on the player's portal account.
// ARGO's summary and the raw log are built from the same data so
// they always agree.
const ATTACK_IP = "203.0.113.47";   // documentation range (RFC 5737), never a real host
const ATTACK_GAPS = [3, 2, 3, 3, 2, 3, 2, 3, 3, 2, 3, 3, 2, 3, 2, 3, 3, 2, 3, 3, 2, 3, 3];

function clock(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = sec % 60;
  return [h, m, s].map(n => String(n).padStart(2, "0")).join(":");
}

function attackTimes() {
  let t = 3 * 3600 + 14 * 60 + 2;            // 03:14:02
  const out = [t];
  ATTACK_GAPS.forEach(g => { t += g; out.push(t); });
  return out;
}

function signinLog(u, flags) {
  const times = attackTimes();
  const last = times[times.length - 1];
  const L = [
    "# NCDF PORTAL - sign-in events - Port Calder field office",
    "Fri 16:02:11 SUCCESS user=" + u + " src=10.20.30.88 device=\"NCDF-WS14 (managed)\" note=account-created",
    "Fri 17:45:30 SUCCESS user=dchen src=10.20.30.40 device=\"NCDF-WS09 (managed)\"",
    "Sat 10:12:03 SUCCESS user=ivale src=10.20.30.2 device=\"NCDF-WS01 (managed)\""
  ];
  times.forEach(t => L.push("Mon " + clock(t) + " FAILED  user=" + u + " src=" + ATTACK_IP + " device=\"unknown (python-requests/2.31)\""));
  L.push("Mon " + clock(last + 1) + " LOCKED  user=" + u + " reason=\"too many failed attempts\" duration=15m");
  L.push("Mon 03:31:44 FAILED  user=jpark src=" + ATTACK_IP + " device=\"unknown (python-requests/2.31)\"");
  L.push("Mon 03:31:47 FAILED  user=mokafor src=" + ATTACK_IP + " device=\"unknown (python-requests/2.31)\"");
  L.push("Mon 06:40:17 SUCCESS user=treyes src=10.20.30.12 device=\"NCDF-ADM02 (managed)\"");
  L.push("Mon 07:01:52 SUCCESS user=dchen src=10.20.30.40 device=\"NCDF-WS09 (managed)\"");
  // the morning sign-in comes from wherever the player got online
  const laptopSrc = flags && flags.vpn ? "10.20.250.17" : "198.51.100.24";
  L.push("Mon 07:21:36 SUCCESS user=" + u + " src=" + laptopSrc + " device=\"" + u.toUpperCase() + "-LAPTOP (registered)\"");
  L.push("Mon 08:22:05 SUCCESS user=" + u + " src=10.20.30.88 device=\"NCDF-WS14 (managed)\"");
  return L;
}

function argoAlerts(u) {
  const times = attackTimes();
  const secs = times[times.length - 1] - times[0];
  return [
    "Overnight triage, Port Calder field office",
    "  events analyzed ......... 2,481,906",
    "  classified benign ....... 2,481,871",
    "  needs human review ...... 35",
    "",
    "HIGH    Possible online password attack on Fellow account '" + u + "'",
    "        " + times.length + " failed sign-ins in " + secs + " s from " + ATTACK_IP,
    "        starting 03:14 (unusual hour), unknown device; account auto-locked",
    "        confidence 0.94 · source: /var/log/portal/signin.log",
    "",
    "MEDIUM  Phishing campaign against new staff (ncdf-gov.support)",
    "        41 copies quarantined after analyst report",
    "",
    "LOW     Badge reader B-2 (basement server annex): firmware update available",
    "",
    "ARGO recommends. A human analyst confirms. Verify before acting."
  ];
}

function laptopFs(u) {
  return D({
    "home": D({
      [u]: D({
        "receipt.txt": F([
          "GRINDHOUSE CAFE - 14 Wharf St - Port Calder",
          "MON 07:09   TABLE 6",
          "1  LARGE DARK ROAST            3.75",
          "1  EVERYTHING BAGEL            2.95",
          "   TOTAL                       6.70",
          "-----------------------------------",
          "FREE WI-FI FOR CUSTOMERS",
          "  network:   Grindhouse_Guest",
          "  security:  WPA2 (password required)",
          "  password:  darkroast-1987",
          "Thanks for grinding with us!"
        ], 0o644, u, u, "Mon 07:09"),
        "first-day.txt": F([
          "NCDF FELLOWS PROGRAM - FIRST DAY",
          "Report to:   NCDF Port Calder Field Office, 200 Harbor Ave",
          "Supervisor:  Director Imogen Vale",
          "Mentor:      Dana Chen, Senior Analyst",
          "Bring:       photo ID"
        ], 0o644, u, u, "Fri 16:30")
      }, u, u)
    })
  });
}

function workstationFs(u, flags) {
  return D({
    "home": D({
      [u]: D({
        "welcome.txt": F([
          "NCDF PORT CALDER - DESK 14",
          "Mail:     mail",
          "ARGO:     argo alerts",
          "Account:  mfa status",
          "Manual:   man"
        ], 0o644, u, u, "Mon 08:00")
      }, u, u)
    }),
    "var": D({
      "log": D({
        "portal": D({
          "signin.log": F(signinLog(u, flags), 0o640, "root", "soc", "Mon 08:22")
        }, "root", "soc")
      })
    })
  });
}

const PROLOGUE_MAIL = [
  {
    from: "ivale@ncdf.gov",
    subject: "Welcome to the Port Calder Field Office",
    body: [
      "Fellow {CODENAME},",
      "",
      "Welcome. Two rules from your first minute:",
      "  1. NCDF IT will NEVER ask for your password by email, text,",
      "     or phone.",
      "  2. Official NCDF mail comes only from the ncdf.gov domain.",
      "",
      "Dana Chen is your mentor this week. Listen to her.",
      "",
      "- I. Vale, Director, NCDF Port Calder"
    ]
  },
  {
    from: "it-support@ncdf-gov.support",
    subject: "[URGENT] Verify your new NCDF account within 1 HOUR",
    malicious: true,
    body: [
      "SECURITY NOTICE - IMMEDIATE ACTION REQUIRED",
      "",
      "Dear new staff member,",
      "",
      "As part of onboarding, every new account must be verified within",
      "1 HOUR of first sign-in. Accounts that are not verified will be",
      "SUSPENDED, and your supervisor will be notified of your",
      "non-compliance.",
      "",
      "Verify now:  http://ncdf-gov.support/verify-account",
      "",
      "Enter your username and current password to keep your access.",
      "",
      "NCDF IT Support Desk"
    ]
  },
  {
    from: "dchen@ncdf.gov",
    subject: "lunch + one tip",
    body: [
      "Welcome!! Lunch is on me today. Grindhouse, 12:30.",
      "",
      "Also: IT wants everyone to change their temporary password on",
      "day one. Pick a good one. (I know, I know. I've used the same",
      "password since college. Don't tell Vale.)",
      "",
      "- Dana"
    ]
  },
  {
    from: "argo@ncdf.gov",
    subject: "Inbox triage: 1 message flagged",
    body: [
      "ARGO AUTOMATED TRIAGE",
      "",
      "I analyzed the 4 messages delivered to your inbox.",
      "  flagged as likely phishing: 1   (confidence 0.97)",
      "",
      "NCDF policy: an analyst must confirm before I quarantine a message.",
      "Review your inbox and report anything malicious with `report <n>`.",
      "",
      "- ARGO"
    ]
  }
];

function goToOffice(state) {
  const u = accountName(state);
  state.host = "ncdf-ws14";
  state.cwd = "/home/" + u;
  state.fs = workstationFs(u, state.flags);
  state.mail = JSON.parse(JSON.stringify(PROLOGUE_MAIL));
  state.env.wifi = null;
  state.env.portal = true;
}

// ---------------- Port Calder map ----------------
// x, y in map units (320 x 240, see assets/map/map-data.js). A step with
// `place` moves you there and puts it on your map; `reveal` adds places you
// learn about without going there.
const PLACES = {
  cafe:   { name: "Grindhouse Café", where: "14 Wharf St", x: 96, y: 152 },
  office: { name: "NCDF Field Office", where: "200 Harbor Ave", x: 120, y: 138 },
  home:   { name: "Your apartment", where: "Elm St", x: 60, y: 165 },
  plant:  { name: "Water Treatment Plant", where: "East Shore", x: 265, y: 136 }
};
const MAP_LABELS = [
  { text: "CALDER BAY", x: 196, y: 166, water: true },
  { text: "PORT CALDER", x: 92, y: 187 },
  { text: "EAST SHORE", x: 292, y: 178 },
  { text: "NORTH POINT", x: 226, y: 30 }
];

const PROLOGUE = {
  id: "p0",
  kind: "chapter",
  codename: "PROLOGUE — AWAKE",
  titleCard: ["PROLOGUE", "AWAKE"],
  unit: 1,
  tagline: "Unit 1 · Introduction to Security",
  storm: 6,                 // Hurricane Imelda: days until landfall
  day: "Monday",            // shown on the travel card
  briefing: [
    "Port Calder. Monday. Your first day in the NCDF Fellows Program.",
    "Hurricane Imelda is six days out.",
    "",
    "Story scenes: press Enter to continue. Decisions: type a number.",
    "Terminal work: `help` lists commands, `hint` nudges you."
  ],
  setup: function (state) {
    const u = accountName(state);
    state.user = u;
    state.host = u + "-laptop";
    state.cwd = "/home/" + u;
    state.fs = laptopFs(u);
    state.env.wifi = { networks: WIFI_NETWORKS, connected: null };
  },
  steps: [

    // ---------------- Scene 1: the café ----------------
    {
      id: "p-cafe", icon: "CoffeeMug", type: "scene", place: "cafe",
      label: "GRINDHOUSE CAFÉ · WHARF STREET · MONDAY 07:12",
      text: [
        "Rain streaks the front window of the Grindhouse Café. You have a dark roast, a bagel you're too nervous to eat, and an hour and forty-eight minutes until your first day in the NCDF Fellows Program.",
        "",
        "On the TV above the counter, a news anchor talks over a black screen with two white characters in the middle: ^C",
        "\"...the group calling itself Ctrl-C has released what it says are internal emails from the Port Calder water department, accusing the city of ignoring safety warnings at the treatment plant...\"",
        "",
        "A weather crawl slides along the bottom of the screen: HURRICANE IMELDA STRENGTHENS — LANDFALL NEAR PORT CALDER POSSIBLE BY SUNDAY.",
        "",
        "Your phone buzzes.",
        ">> NCDF PORT CALDER: Fellow {CODENAME}, report at 0800, not 0900. Check your orders on the secure portal before you arrive.",
        "",
        "You open your laptop. It needs a network."
      ]
    },
    {
      id: "p-scan", type: "task", xp: 10,
      objective: "Scan for Wi-Fi networks (`wifi scan`)",
      check: (ctx) => ctx.cmd === "wifi" && ctx.argv[0] === "scan",
      hints: ["Type: wifi scan"],
      onComplete: [
        "Five networks. Two of them are called Grindhouse_Guest.",
        "The café emailed you a receipt when you paid, with the Wi-Fi details at the bottom. You saved it somewhere on this laptop."
      ]
    },
    {
      id: "p-ls", type: "task", xp: 10,
      objective: "List the files on your laptop (`ls`)",
      check: (ctx) => ctx.cmd === "ls" && !!ctx.mode(ctx.paths[0] || "."),
      hints: ["Type: ls   (short for \"list\")"],
      onComplete: ["`ls` shows you what's in a folder. Yours has the receipt in it. To read a file, use `cat` and the file's name."]
    },
    {
      id: "p-receipt", type: "task", xp: 10,
      objective: "Read the receipt (`cat receipt.txt`)",
      check: (ctx) => ["cat", "head", "tail", "grep"].includes(ctx.cmd) && ctx.paths.some(p => /\/receipt\.txt$/.test(p) && ctx.mode(p)),
      hints: ["Type: cat receipt.txt"],
      onComplete: ["Now you know what the café's own network looks like. Time to get online."]
    },
    {
      id: "p-wifi", icon: "WifiFilled", type: "choice",
      objective: "Get online",
      prompt: ["Which network do you join?"],
      options: [
        {
          text: "Grindhouse_Guest — 96% signal, OPEN. Fastest, and no password.",
          effects: { impact: 1 },
          flags: { evilTwin: true },
          response: [
            "Your laptop connects instantly. Before you can open anything, a page pops up:",
            ">> WELCOME TO GRINDHOUSE! Sign in with your WORK account to continue.   Employer: [______]   Username: [______]   Password: [______]",
            "",
            "You stop. A coffee shop has no reason to know where you work, let alone your password.",
            "You disconnect and join the café's real network with the password on your receipt. But for ninety seconds, your laptop announced its name to whoever was running that access point.",
            "",
            ">> NCDF PORTAL · ORDERS: Report to Director Vale, 4th floor, 0800. Do not be late."
          ],
          note: "Someone out there now knows your laptop's name."
        },
        {
          text: "Grindhouse_Guest — 58% signal, WPA2. The password is on your receipt.",
          flags: { cafeWifi: true },
          response: [
            "You type the password from your receipt and connect. The NCDF portal loads over HTTPS, padlock in place.",
            "Everyone in the café shares this network with you, but the portal's encryption keeps what you send private.",
            "",
            ">> NCDF PORTAL · ORDERS: Report to Director Vale, 4th floor, 0800. Do not be late."
          ]
        },
        {
          text: "Neither. Turn on your phone's hotspot and connect through the NCDF VPN.",
          effects: { vale: 1 },
          flags: { vpn: true },
          response: [
            "You switch on your phone's hotspot and start the NCDF VPN client. A small shield icon appears. Every packet now travels encrypted to NCDF's servers before it goes anywhere else.",
            "It's slower. It's also yours.",
            "",
            ">> NCDF PORTAL · ORDERS: Report to Director Vale, 4th floor, 0800. Do not be late."
          ]
        }
      ]
    },

    // ---------------- Scene 2: Director Vale ----------------
    {
      id: "p-vale", icon: "IDcard", type: "scene", place: "office",
      cast: { left: "vale" },
      label: "NCDF PORT CALDER FIELD OFFICE · 200 HARBOR AVE · 07:56",
      enter: function (state) {
        state.flags.metVale = true;
        if (state.env.wifi) state.env.wifi.saved = true;   // out of range now: `wifi scan` shows the café list
      },
      text: function (state) {
        const f = state.flags;
        const opener = f.vpn ? [
          "@vale \"You came in over your own hotspot and the agency VPN this morning. Good. Most new hires use the café Wi-Fi and hope for the best.\""
        ] : f.evilTwin ? [
          "@vale:stern \"Our sensors logged your laptop on a rogue access point at the Grindhouse at 07:14. Someone set up a fake network on the street where half my staff buy coffee. You walked into it, and you walked back out.\"",
          "@vale A pause. \"Next time, don't walk in.\""
        ] : [
          "@vale \"You signed in from the Grindhouse guest network. Fine. Somebody had a fake one running right next to it this morning. I hope you noticed.\""
        ];
        return [
          "The field office is a gray, seven-story federal building with concrete planters out front and a lobby that smells like carpet cleaner. A guard checks your ID twice and hands you a temporary badge.",
          "",
          "Director Imogen Vale's office is on the fourth floor. She doesn't get up.",
          "@vale \"{CODENAME}. Sit.\" She reads something on her screen, then looks at you over the top of it."
        ].concat(opener).concat([
          "@vale:neutral She turns her screen around. It's a list of every Wi-Fi network on Wharf Street this morning, and two of them have the same name."
        ]);
      }
    },
    {
      id: "p-twin", type: "mcq", xp: 20,
      cast: { left: "vale" },
      objective: "Tell Vale how to spot the fake network",
      question: "@vale \"Two networks called Grindhouse_Guest. The one at 96 percent was the fake. Prove it.\"",
      options: [
        "\"Its signal was much stronger than the other one's.\"",
        "\"It was using channel 6, and real networks don't.\"",
        "\"Two real networks can never have the same name.\"",
        "\"It had no password, and its BSSID didn't fit the café's.\""
      ],
      answer: 3,
      replies: [
        ["@vale \"Strong means close. The café's own equipment is close too.\" She doesn't look away. \"You had a receipt with the real network's details on it. Use it.\""],
        ["@vale \"They were both on channel 6. Read the list again.\" She waits. \"Find something that's different.\""],
        ["@vale \"This building has thirty access points, and they all use one name. That's normal.\" She taps the two lines. \"The names match. What doesn't?\""],
        ["@vale \"Correct. The café's network asks for a password. That one took anybody. And the hardware address belongs to somebody else.\"",
         "@vale:stern \"Anyone can copy a name, Fellow. Remember that. It isn't only true of Wi-Fi.\""]
      ],
      explain: [
        "LO 1.3.B — In an evil twin attack, an adversary sets up an access",
        "point with the same or a similar SSID as a real network. Victims who",
        "join it send their traffic through the adversary.",
        "",
        "The receipt says the real network uses WPA2 with a password, and the",
        "café's access points share the hardware prefix 3c:84:6a. The impostor",
        "is OPEN and has an unrelated BSSID. A strong signal only means the",
        "device is nearby.",
        "",
        "LO 1.3.C — Make sure the network you join exactly matches the one you",
        "intend to join. HTTPS traffic stays encrypted even on an evil twin,",
        "but a fake sign-in page can still steal anything you type into it.",
        "See `man wifi`."
      ],
      hints: [
        "Your laptop saved this morning's list. Run `wifi scan`, then `cat receipt.txt`, and compare them.",
        "Compare the SECURITY column and the first half of each BSSID."
      ]
    },
    {
      id: "p-code", type: "scene",
      cast: { left: "vale" },
      text: [
        "@vale:stern \"Orientation was supposed to be a week of training videos. It isn't anymore. Ctrl-C has been in the news for a month, there's a hurricane coming, and I'm short-staffed. You'll learn on live cases.\"",
        "She leans forward.",
        "@vale:neutral \"One more thing. If I ever ask you to do something that doesn't feel right, I'll say this first:\"",
        "",
        "@vale >> \"The gulls are flying inland.\"",
        "",
        "@vale \"If I don't say it, it isn't me.\""
      ]
    },
    {
      id: "p-vale-choice", type: "choice",
      cast: { left: "vale" },
      objective: "Respond to Director Vale",
      prompt: ["Vale waits for your reaction."],
      options: [
        {
          text: "\"Why would anyone pretend to be you?\"",
          response: [
            "@vale \"Because it works.\" She taps her screen. \"There are hours of me on the evening news. A few seconds of audio is enough for an AI tool to clone a voice. A phone call that sounds exactly like me could be someone else's words in my voice.\"",
            "@vale \"A phrase that only two people know can't be cloned from a news clip.\""
          ]
        },
        {
          text: "\"I'll put it in my notes so I don't forget.\"",
          effects: { vale: -1 },
          response: [
            "@vale:stern \"No.\" Her voice is flat. \"Things that are written down get found. A shared secret only works if it lives in two heads and nowhere else.\""
          ],
          note: "Director Vale noticed."
        },
        {
          text: "\"Understood.\"",
          effects: { vale: 1 },
          response: [
            "@vale:neutral She holds your eyes a moment longer, then nods once. \"Good.\""
          ],
          note: "Director Vale noticed."
        }
      ]
    },
    {
      id: "p-phrase", type: "answer", xp: 5, unscored: true,
      objective: "Repeat the code phrase",
      label: "DIRECTOR VALE",
      prompt: "\"Say it back to me.\"",
      validate: (t) => /gulls?\b.*\binland/i.test(t),
      accepted: "The gulls are flying inland.",
      retry: "Vale's expression doesn't change. \"Again.\" (Scroll up if you need to.)",
      explain: [
        "Vale: \"Good. Now it lives in two heads. Dana Chen will get you set up.\"",
        "",
        "LO 1.4.B — A secret word or phrase known only to two people can verify",
        "identity in high-stakes situations, even against an AI voice clone.",
        "See `man ai`."
      ],
      hints: ["Scroll up. Vale said it a moment ago."]
    },

    // ---------------- Scene 3: Dana, Theo, ARGO ----------------
    {
      id: "p-dana", icon: "Computer", type: "scene",
      cast: { right: "dana" },
      label: "FOURTH FLOOR · ANALYST BULLPEN · 08:20",
      enter: function (state) { state.flags.metDana = true; goToOffice(state); },
      text: [
        "@dana Dana Chen meets you outside Vale's door with two coffees and a grin. \"You survived. She likes you, by the way. That's what liking you looks like.\"",
        "",
        "She walks you through the bullpen: twelve desks, three wall screens, and a whiteboard that still says HURRICANE PREP — WHO HAS THE GENERATOR KEY??",
        "@dana Near the elevators, a quiet man in a cardigan is fixing a badge reader with a tiny screwdriver. \"That's Theo Reyes,\" Dana says. \"He keeps the badge system running. Theo, this is our new Fellow.\"",
        "@theo Theo looks up and smiles. \"Welcome. If your badge ever gives you trouble, come find me.\"",
        "",
        "@dana The biggest wall screen shows a slowly turning sphere of light surrounded by scrolling alerts. \"And that,\" Dana says, \"is ARGO. Our AI analyst. It reads every log in the building, all day, every day. It's fast, and it's usually right.\" She shrugs. \"Usually.\"",
        "",
        "@dana She drops you at desk 14. \"ARGO already flagged something in your inbox. Welcome to the NCDF. Check your mail.\""
      ]
    },
    {
      id: "p-mail", type: "task", xp: 10,
      objective: "List your inbox (`mail`)",
      check: (ctx) => ctx.cmd === "mail" && ctx.argv.length === 0,
      hints: ["Type: mail"],
      onComplete: [
        "Four messages. ARGO flagged one of them, but by policy a person has to confirm before anything gets quarantined.",
        "Start with the one marked URGENT."
      ]
    },
    {
      id: "p-read", type: "task", xp: 10,
      objective: "Read the urgent message (`mail 2`)",
      check: (ctx) => ctx.cmd === "mail" && ctx.argv[0] === "2",
      hints: ["Type: mail 2"],
      onComplete: ["Before you decide anything, compare it with Director Vale's welcome message."]
    },
    {
      id: "p-compare", type: "task", xp: 10,
      objective: "Compare it with Vale's welcome (`mail 1`)",
      check: (ctx) => ctx.cmd === "mail" && ctx.argv[0] === "1",
      hints: ["Type: mail 1"],
      onComplete: ["A chair squeaks behind you. Dana has rolled over from the next desk to see how you're doing."]
    },
    {
      id: "p-shoulder", type: "scene",
      cast: { right: "dana" },
      text: [
        "@dana \"Ooh, you got the good one.\" Dana leans in to read your screen. \"One hour or you're suspended. On your first day! I'd be sweating.\"",
        "@dana \"ARGO says it's phishing. But I can't put 'the computer told me' in a report, so talk me through it.\""
      ]
    },
    {
      id: "p-ind", type: "mcq", xp: 20,
      cast: { right: "dana" },
      objective: "Tell Dana what gives it away",
      question: "@dana \"If you could show Vale only one thing, what's the strongest sign that it's phishing?\"",
      options: [
        "\"It came in before the workday even started.\"",
        "\"The sender's domain isn't ncdf.gov, and the link wants my password.\"",
        "\"It says 'new staff member' instead of my name.\"",
        "\"The subject line is shouting at me in capital letters.\""
      ],
      answer: 1,
      replies: [
        ["@dana \"So did Vale's. I'm pretty sure she writes email in her sleep.\" She taps the screen. \"Look at who sent it, and what it's asking you for.\""],
        ["@dana \"There it is. That address looks official if you're in a hurry, and it has nothing to do with us.\"",
         "@dana \"And Vale told you IT never asks for a password. So it's the wrong sender asking for the one thing we'd never ask for.\""],
        ["@dana \"That's a clue, sure. But HR calls me 'valued team member,' and HR is real. Sadly.\" She tilts her head. \"What can't a real NCDF email get wrong?\""],
        ["@dana \"You haven't seen the emails about the office fridge.\" She grins. \"Loud isn't proof. Put it next to Vale's message. What doesn't match?\""]
      ],
      explain: [
        "LO 1.1.A — A lookalike sender domain plus a link that asks for your",
        "credentials is the classic phishing signature. A generic greeting and",
        "capital letters are supporting clues, not proof. See `man phishing`."
      ],
      hints: ["Re-read `mail 1`. What did Vale say about official domains and passwords?"]
    },
    {
      id: "p-tactics", type: "mcq", xp: 20,
      cast: { right: "dana" },
      objective: "Name the two tactics for Dana's report",
      question: "@dana \"Now the sneaky part. 'Verify within 1 HOUR.' 'SUSPENDED.' 'Your supervisor will be notified.' The report form wants the two tactics they're using on you.\"",
      options: [
        "\"Consensus and scarcity.\"",
        "\"Familiarity and pretexting.\"",
        "\"Urgency and intimidation.\"",
        "\"Authority and consensus.\""
      ],
      answer: 2,
      replies: [
        ["@dana \"Consensus would be 'everyone else on your team already did this.' Scarcity would be 'only three spots left.'\" She shakes her head. \"This one's got a clock and a threat.\""],
        ["@dana \"Familiarity is when they act like your buddy. Does this sound like your buddy?\" She points at the word SUSPENDED. \"What's that word supposed to make you feel?\""],
        ["@dana \"Yep. The clock is so you don't stop to think. The threat is so you're too scared to ask anybody.\"",
         "@dana:worried \"That's the mean part. The whole thing falls apart if you turn around and ask the person behind you. So always ask the person behind you.\""],
        ["@dana \"Half credit. They are pretending to be IT. But consensus means 'everyone's doing it,' and nobody else is in this message.\" She holds up two fingers. \"One is about time. One is about fear.\""]
      ],
      explain: [
        "LO 1.1.B — URGENCY gives you a deadline (\"1 HOUR\") so you act before",
        "you think. INTIMIDATION threatens consequences (\"SUSPENDED\",",
        "\"supervisor will be notified\") so fear does the rest.",
        "See `man social-engineering`."
      ],
      hints: ["One tactic is about time pressure. The other is about threats."]
    },
    {
      id: "p-llm", type: "mcq", xp: 20,
      cast: { right: "dana" },
      objective: "Explain the perfect spelling",
      question: "@dana:worried Dana scrolls back to the top and frowns. \"No typos, though. These used to be full of them. Why doesn't clean writing make it any safer?\"",
      options: [
        "\"AI can write a perfect email for anyone, in any language.\"",
        "\"Every email program has spell-check now.\"",
        "\"Real organizations always make a few mistakes.\"",
        "\"Phishing is always written by native speakers.\""
      ],
      answer: 0,
      replies: [
        ["@dana:worried \"Right. When I started, I could spot these from across the room. 'Dear Costumer, your acount is in danger.'\" She sighs. \"Now they write better than I do.\"",
         "@dana:grin \"So forget the grammar. Who sent it, where does the link go, what does it want. That's the job.\""],
        ["@dana \"We had spell-check when I started, and they were still terrible. Spell-check can't fix a sentence that sounds wrong.\" She waits. \"What can write the whole thing for you now?\""],
        ["@dana \"Ha! We do. But then a typo would prove an email is real, and I don't want to live in that world.\" She nods at the message. \"Who, or what, could have written this?\""],
        ["@dana \"They come from all over the world, and it used to show.\" She nods at the message. \"What changed?\""]
      ],
      explain: [
        "LO 1.4.A — Clumsy wording used to be a reliable phishing clue. Large",
        "language models now write fluent, natural-sounding messages in any",
        "language. Judge the sender, the link, and the request, not the",
        "grammar. See `man ai`."
      ],
      hints: ["What has changed about who, or what, can write a convincing email?"]
    },
    {
      id: "p-domain", type: "answer", xp: 15,
      objective: "Extract the malicious domain",
      label: "DANA CHEN",
      prompt: "\"Last thing. The SOC needs that domain for the blocklist. Read me the DOMAIN the link goes to, just the domain.\"",
      validate: (t) => /ncdf-gov\.support/i.test(t),
      accepted: "ncdf-gov.support",
      explain: [
        "http://ncdf-gov.support/verify-account is a credential-harvesting page.",
        "Adversaries register lookalike domains (ncdf-gov.support vs. the real",
        "ncdf.gov) and count on victims not reading carefully. LO 1.1.C: anyone",
        "who typed their password there handed over their account."
      ],
      hints: ["Open the message again with `mail 2` and look at the URL after 'Verify now:'. Type just the domain."]
    },
    {
      id: "p-report", type: "task", xp: 10,
      cast: { right: "dana" },
      objective: "Report the phishing message (`report 2`)",
      check: (ctx) => ctx.cmd === "report" && ctx.argv[0] === "2",
      hints: ["Type: report 2"],
      onComplete: [
        ">> SOC: Report confirmed. ARGO quarantined 41 copies of the same message across the building.",
        "@dana:worried Dana reads the SOC note and frowns. \"Every copy went to someone whose name was in last week's Fellows announcement. Somebody did their homework on the new hires.\""
      ]
    },
    {
      id: "p-argo-pii", icon: "EyeWatching", type: "choice",
      cast: { right: "dana" },
      objective: "Answer ARGO",
      label: "ARGO",
      prompt: [
        "A chat window opens in the corner of your screen.",
        ">> ARGO: Welcome, Fellow {CODENAME}. Your HR onboarding packet has 14 forms. Paste your Social Security number, date of birth, home address, and bank routing details here and I'll complete all of them for you.",
        "",
        "Fourteen forms. Dana is on the phone."
      ],
      options: [
        {
          text: "Paste it all in. ARGO is an NCDF system, and it'll save an hour.",
          effects: { integrity: -1 },
          flags: { piiToAi: true },
          response: [
            "You paste in everything. ARGO fills out all fourteen forms in eleven seconds.",
            "@dana:worried Dana hangs up, glances at your screen, and winces. \"Oh no. Don't put personal stuff in ARGO. It keeps conversations to retrain itself. Anything you type in there, someone could get back out someday with the right prompt.\" She sighs. \"I'll file a ticket to purge it.\"",
            "@dana:worried Then she frowns at the chat window. \"Huh. Since when does ARGO do HR forms?\""
          ],
          note: "Your Integrity has been questioned."
        },
        {
          text: "Close the chat and fill out the forms yourself in the HR portal.",
          effects: { integrity: 1 },
          response: [
            "@dana:grin It takes forty minutes and another coffee. When Dana gets off the phone, she sees what you're doing and nods. \"Good instinct. ARGO feeds conversations back into its training. You don't want your Social Security number living inside an AI model.\"",
            "@dana:worried Then she frowns at the chat window. \"Huh. Since when does ARGO do HR forms?\""
          ]
        },
        {
          text: "Ask ARGO which forms are required and what each one needs, then type your personal details only into the HR portal.",
          effects: { integrity: 1 },
          response: [
            "ARGO gives you a tidy checklist. You type the actual numbers yourself, into the HR portal.",
            "@dana:grin Dana, off the phone, approves. \"That's how you use it. Let it help with the work, and keep your personal data out of the chat. It feeds conversations back into its training.\"",
            "@dana:worried Then she frowns at the chat window. \"Huh. Since when does ARGO do HR forms?\""
          ]
        }
      ]
    },

    // ---------------- Lunch with Dana ----------------
    {
      id: "p-lunch", icon: "CoffeeMug", type: "scene", place: "cafe",
      cast: { right: "dana" },
      label: "GRINDHOUSE CAFÉ · WHARF STREET · 12:34",
      text: [
        "Same café, same rain. Dana picks the table by the window and orders for both of you without looking at the menu.",
        "@dana \"Vale sent people over here at nine to find your fake Wi-Fi. Nothing. Just an empty table and a really good tip.\" She shrugs. \"At least they're polite.\"",
        "She pats her jacket, then her bag, then her jacket again, and finally pulls her badge out from under the napkins.",
        "@dana \"Don't look at me like that. I've only lost two this year. Theo prints me a new one and pretends he isn't judging me.\"",
        "The TV over the counter is still showing the black screen with the white ^C. Dana watches it for a while. Her sandwich sits there.",
        "@dana:worried \"My dad worked at that plant. Thirty-one years, mostly nights. Every spring he wrote up the same bad pumps, and every spring somebody put it in a drawer.\"",
        "@dana:worried \"So those emails Ctrl-C leaked? I read all of them. His name's in there, four times. And for about a second, I was glad somebody finally listened to him.\"",
        "@dana:grin She picks up the sandwich. \"He still lives across the bay. I told him there's a hurricane coming. He told me he's got a bucket.\""
      ]
    },
    {
      id: "p-lunch-choice", type: "choice",
      cast: { right: "dana" },
      label: "LUNCH",
      objective: "Have lunch with Dana",
      prompt: ["Dana steals one of your fries and waits for you to say something."],
      options: [
        {
          text: "\"Your dad sounds like he was right.\"",
          effects: { dana: 1 },
          flags: { lunch: "dad" },
          response: [
            "@dana \"He was. He's unbearable about it.\" She smiles at the window, toward the bay you can't see through the rain.",
            "@dana:worried \"But the same leak had the meter readers' home addresses in it. People who never did anything except read meters. You don't get to call that helping.\"",
            "@dana:grin \"Anyway. Thanks. Most people just ask if the water's safe.\""
          ],
          note: "Dana will remember that."
        },
        {
          text: "\"Have you really used the same password since college?\"",
          flags: { lunch: "password" },
          response: [
            "@dana Dana nearly chokes on a fry. \"I put that in an email, didn't I? To a new hire. At a cybersecurity agency.\"",
            "@dana:worried \"I know, I know. One shopping site gets hacked and somebody's got the key to my whole life. I'd tell anyone else to change it today.\"",
            "@dana:grin \"I'll do it this week. After the hurricane. Eat your lunch.\""
          ]
        },
        {
          text: "\"Does Vale know you were glad about the leak?\"",
          effects: { dana: -1 },
          flags: { lunch: "vale" },
          response: [
            "@dana:worried Dana stops chewing. \"I said for a second.\"",
            "The rain fills in the quiet.",
            "@dana:worried \"No. She doesn't. And it's a fair question, I guess. It's the job.\" She waves for the check. \"Just feels different from this side of the table.\""
          ],
          note: "Dana will remember that."
        }
      ]
    },

    // ---------------- Scene 4: the attack on your account ----------------
    {
      id: "p-afternoon", icon: "Notification", type: "scene", place: "office",
      cast: { right: "dana" },
      label: "DESK 14 · 14:05",
      enter: function (state) { state.env.argo = argoAlerts(accountName(state)); },
      text: [
        "You've been back at your desk for half an hour when Dana's chair rolls up again. She isn't smiling this time.",
        "@dana:worried \"So. ARGO flagged something about you last night. It's been sitting in my review queue since this morning, under thirty-four other things. Not something you did. Something that happened to you.\" She points at your terminal. \"Check your alerts. Then check its work. Always check its work.\""
      ]
    },
    {
      id: "p-alerts", type: "task", xp: 10,
      objective: "Check your ARGO alerts (`argo alerts`)",
      check: (ctx) => ctx.cmd === "argo" && ctx.argv[0] === "alerts",
      hints: ["Type: argo alerts"],
      onComplete: [
        "According to ARGO, someone tried to break into your account last night.",
        "Before you believe it, verify it against the raw log ARGO cites: /var/log/portal/signin.log"
      ]
    },
    {
      id: "p-log", type: "task", xp: 10,
      objective: "Verify the alert in /var/log/portal/signin.log",
      check: (ctx) => ["cat", "grep", "head", "tail"].includes(ctx.cmd) &&
                      ctx.paths.some(p => p === "/var/log/portal/signin.log"),
      hints: [
        "Type: cat /var/log/portal/signin.log",
        "To see only your account's events: grep {user} /var/log/portal/signin.log"
      ],
      onComplete: ["The raw log backs up what ARGO reported. Now pull the evidence out of it."]
    },
    {
      id: "p-ip", type: "answer", xp: 15,
      objective: "Identify the attacker's IP address",
      label: "DANA CHEN",
      prompt: "\"Okay, detective. Which IP address did the attack on your account come from?\"",
      validate: (t) => new RegExp(ATTACK_IP.replace(/\./g, "\\.") + "(?!\\d)").test(t),
      accepted: ATTACK_IP,
      explain: [
        "Every FAILED line for your account comes from " + ATTACK_IP + ", and the",
        "same address went on to try jpark and mokafor, two other new Fellows.",
        "Your real sign-ins came from NCDF workstations (10.20.30.x) and your",
        "registered laptop."
      ],
      hints: ["Look at the src= field on the FAILED lines for your account: grep FAILED /var/log/portal/signin.log"]
    },
    {
      id: "p-chair", type: "scene",
      cast: { right: "dana" },
      text: [
        "@dana:worried Dana copies the address onto a sticky note and stares at it. \"Three new Fellows, one address. First the email, and now this.\"",
        "@dana \"Vale's going to ask how we know. So let's practice. I'll be Vale.\" She sits up very straight and stops smiling. It's a pretty good Vale."
      ]
    },
    {
      id: "p-signs", type: "mcq", xp: 20,
      cast: { right: "dana" },
      objective: "Show Dana the signs of an attack",
      question: "@dana:worried \"People forget new passwords all the time, Fellow. What in that log says this was an attack?\"",
      options: [
        "\"The successful sign-in from desk 14 at 08:22.\"",
        "\"The sign-ins from managed computers on 10.20.30.x.\"",
        "\"The account was created on a Friday afternoon.\"",
        "\"All those failures in about a minute, at 3 a.m., from an unknown device.\""
      ],
      answer: 3,
      replies: [
        ["@dana Dana drops the Vale voice. \"That one's you. I was there. You spilled coffee on the keyboard.\" She points higher up. \"Look at the ones that didn't get in.\""],
        ["@dana \"Those are ours. Managed computers, office network. That's what normal looks like.\" She scrolls up. \"So what doesn't look like that?\""],
        ["@dana \"That's just HR trying to get to the weekend.\" She scrolls down to Monday. \"What happened while you were asleep?\""],
        ["@dana \"Two dozen tries in about a minute. Nobody types that fast, and nobody forgets their password that hard.\"",
         "@dana \"And look at the device. Python-requests. That's a script. There wasn't even a person at the keyboard.\""]
      ],
      explain: [
        "LO 1.2.A — Signs of an online password attack include many failed",
        "attempts over a short time, attempts at unusual times, and attempts",
        "from unknown devices. The 15-minute lockout is what stopped this one.",
        "See `man password-attacks`."
      ],
      hints: ["Look at how many FAILED lines there are, what time they started, and the device field."]
    },
    {
      id: "p-verify", type: "mcq", xp: 20,
      cast: { right: "dana" },
      objective: "Explain why you checked ARGO's work",
      question: "@dana:worried Back to the Vale voice. \"ARGO told you all of this in one screen, and ARGO was right. Why did I pay you to read the log?\"",
      options: [
        "\"Because ARGO can only see yesterday's events.\"",
        "\"Because raw logs are always better, so we don't really need ARGO.\"",
        "\"Because ARGO is fast but can be wrong, so a person checks it against the source.\"",
        "\"Because it's against the law for an AI to read log files.\""
      ],
      answer: 2,
      replies: [
        ["@dana \"It's reading today's right now. It's probably reading this.\" She waves at the big screen. \"Seeing things isn't its problem. What is?\""],
        ["@dana \"Two and a half million events last night. You want to read those? I'll get you a snack.\" She shakes her head. \"We need it. So why not just believe it?\""],
        ["@dana \"That's it. It got two and a half million events down to thirty-five. I couldn't do that in a year.\"",
         "@dana:worried \"But it sounds exactly as sure when it's wrong. And somebody could be trying to make it wrong. So we look.\""],
        ["@dana \"If that were true, we'd all be in jail, and ARGO would be running the place.\" She glances at the big screen. \"What could go wrong if we acted on everything it said?\""]
      ],
      explain: [
        "LO 1.5.B — AI tools can sort millions of events far faster than people.",
        "LO 1.5.A / 1.4.B — But AI output can be wrong, and adversaries can try",
        "to manipulate it, so a knowledgeable person checks it against reliable,",
        "non-AI sources before anyone acts. See `man ai`."
      ],
      hints: ["Both things are true: ARGO is useful, and ARGO can be wrong."]
    },
    {
      id: "p-pass", type: "mcq", xp: 20,
      cast: { right: "dana" },
      objective: "Choose a strong password",
      question: "@dana \"Okay, I'm me again. The lockout saved you this time, so change your password. And remember, the Fellows announcement had your hometown and graduation year in it. What are you going with?\"",
      options: [
        "\"A long, random one from a password manager, just for this account.\"",
        "\"PortCalder2026! It's got a capital, a number and a symbol.\"",
        "\"Fellow#1. Short and easy to remember.\"",
        "\"The one from my personal email. It's really strong.\""
      ],
      answer: 0,
      replies: [
        (state) => [
          "@dana \"Perfect. Long, random, and it doesn't open anything else. You don't even have to know it.\"",
          state.flags.lunch === "password"
            ? "@dana She catches your look. \"I said this *week*.\""
            : "@dana:worried She looks at her own keyboard for a second. \"I really should do that too.\""
        ],
        ["@dana:worried \"Hometown, year, exclamation point. That's the first thing I'd guess, and I like you.\" She taps the announcement on her phone. \"They've read this too. Try something nobody could look up.\""],
        ["@dana \"Short and easy to remember is also short and easy to guess. That script would have it before you finished your coffee.\" She waits. \"Go longer. Much longer.\""],
        (state) => [
          state.flags.lunch === "password"
            ? "@dana:worried \"You gave me a hard time about exactly that, two hours ago, over fries.\" She folds her arms. \"What happens when your email gets hacked?\""
            : "@dana:worried \"Don't be me.\" She winces. \"It doesn't matter how strong it is. If one place gets hacked, they'll try it everywhere else.\""
        ]
      ],
      explain: [
        "LO 1.2.C — Strong passwords are long, random, and UNIQUE. A password",
        "manager can generate and store them for you.",
        "LO 1.2.B — \"PortCalder2026!\" follows the most common pattern (a word,",
        "a year, a symbol) and uses public details. Adversaries build guessing",
        "dictionaries from exactly that. Reusing a password means one breach",
        "anywhere unlocks this account too."
      ],
      hints: ["Long, random, and used nowhere else."]
    },
    {
      id: "p-mfa", type: "task", xp: 15,
      cast: { right: "dana" },
      objective: "Turn on multi-factor authentication (`mfa enable`)",
      check: (ctx) => ctx.cmd === "mfa" && ctx.argv[0] === "enable",
      hints: ["Check it first with `mfa status`, then type: mfa enable"],
      onComplete: [
        "@dana:grin Dana watches the confirmation appear. \"Now a stolen password isn't enough. They'd need your phone too.\"",
        "@dana \"One more rule, and it's the one people break,\" she says. \"Never read one of those codes to anyone. Not IT, not me, not Vale. Nobody legitimate will ever ask.\""
      ]
    },

    // ---------------- Scene 5: Kestrel ----------------
    {
      id: "p-night", icon: "Night", type: "scene", place: "home",
      label: "YOUR APARTMENT · ELM STREET · 23:48",
      enter: function (state) {
        const u = accountName(state);
        state.host = u + "-laptop";
        state.cwd = "/home/" + u;
        state.fs = laptopFs(u);
        state.mail = [];
        state.env = { wifi: { networks: [], connected: "home network" } };
      },
      text: [
        "The rain hasn't stopped all day. The forecast says it won't stop all week.",
        "",
        "You're on the couch with your laptop, reading the field manual because you can't sleep. Your terminal sits open at an empty prompt.",
        "",
        "The cursor stops blinking."
      ]
    },
    {
      id: "p-kestrel", type: "scene", style: "transmission",
      label: "tty7 · INBOUND",
      preface: ["[!] tty7: inbound session · origin: unknown · encrypted: yes · identity: none"],
      text: [
        "hello, {CODENAME}.",
        "",
        "you don't know me. call me kestrel.",
        "",
        "i'm inside ctrl-c. i joined because i believed what they said",
        "about exposing the city's lies. i didn't sign up for what",
        "they're planning now.",
        "",
        "they're coming for the water.",
        "",
        "i can help you stop them. but they read NCDF mail,",
        "so don't tell anyone. not yet."
      ]
    },
    {
      id: "p-kestrel-choice", icon: "Message", type: "choice",
      objective: "Decide what to do about Kestrel",
      prompt: ["The message sits there. The cursor starts blinking again, waiting."],
      options: [
        {
          text: "Reply: \"Who are you? How do you know my name?\"",
          effects: { kestrel: 2 },
          flags: { kestrelReplied: true },
          response: [
            ">> kestrel: someone who wants the same thing you do.",
            ">> kestrel: i know your name because they know it. they've been watching the new fellows.",
            ">> kestrel: i'll be in touch. remember. no one.",
            "",
            "The session closes. Your terminal history shows nothing at all."
          ]
        },
        {
          text: "Forward the message to Director Vale over secure mail.",
          effects: { vale: 2, kestrel: -1, evidence: 1 },
          flags: { kestrelReported: true },
          response: [
            "You copy the message, attach the session details, and send it to Vale's secure address. Her reply arrives four minutes later. Apparently she doesn't sleep either.",
            ">> VALE: Received. Do not engage. We'll talk at 0700.",
            "",
            "A moment later, one more line appears in your terminal.",
            ">> kestrel: you told her. that's all right. i'd have done the same. i'll be in touch."
          ],
          note: "Director Vale noticed."
        },
        {
          text: "Ignore it and close the laptop.",
          flags: { kestrelIgnored: true },
          response: [
            "You close the laptop and lie awake listening to the rain.",
            "",
            "A little after midnight, the closed laptop chimes. When you open it, there's one new line.",
            ">> kestrel: i'll be in touch."
          ]
        }
      ]
    },
    {
      id: "p-end", icon: "WeatherThunderstorm", type: "scene", reveal: ["plant"],
      enter: function (state) { state.map.storm = 5; },   // past midnight: Tuesday
      label: "PORT CALDER · 00:30",
      text: [
        "Across the bay, the Port Calder Water Treatment Plant hums through the night on controllers older than you are.",
        "",
        "Hurricane Imelda: five days out."
      ]
    },

    // ---------------- Optional debrief drill ----------------
    {
      id: "p-drill", type: "choice",
      objective: "Debrief drill",
      label: "END OF PROLOGUE",
      prompt: [
        "Run the Prologue debrief drill? Six AP-style questions on Unit 1 topics the story touched only briefly. Recommended."
      ],
      options: [
        { text: "Run the drill", flags: { drillP: true } },
        { text: "Skip it", response: ["Drill skipped."] }
      ]
    },
    {
      id: "p-d1", type: "mcq", xp: 20, label: "DEBRIEF DRILL 1/6",
      when: (s) => s.flags.drillP,
      question: "At a crowded festival, nobody near the main stage can connect to the event Wi-Fi. Investigators find a device broadcasting a powerful signal in the same frequency range as the access points. What kind of attack is this?",
      options: ["Evil twin", "War driving", "Phishing", "Jamming"],
      answer: 3,
      explain: [
        "LO 1.3.B — Jamming floods an area with a strong signal in the same",
        "frequency range as the wireless network, so legitimate traffic can't",
        "get through. It's a denial of service (DoS) attack. See `man wifi`."
      ],
      hints: ["Nobody can connect at all. Nothing is being impersonated."]
    },
    {
      id: "p-d2", type: "mcq", xp: 20, label: "DEBRIEF DRILL 2/6",
      when: (s) => s.flags.drillP,
      question: "A car slowly circles an office park for an hour. Inside, a laptop with a large antenna logs the names and security types of every wireless network it can detect from the road. What is the adversary doing?",
      options: ["War driving", "Jamming", "Credential stuffing", "Running an evil twin"],
      answer: 0,
      explain: [
        "LO 1.3.B — War driving means moving around a target to detect wireless",
        "beacons, learn what kind of networks are in use, and find where the",
        "signal leaks outside the building."
      ],
      hints: ["The adversary is only listening and mapping, while moving."]
    },
    {
      id: "p-d3", type: "mcq", xp: 20, label: "DEBRIEF DRILL 3/6",
      when: (s) => s.flags.drillP,
      question: "An adversary buys a ready-made ransomware kit online and uses it against servers that haven't been patched for a well-known vulnerability. How would this adversary MOST likely be classified?",
      options: [
        "High-skilled, because ransomware is an advanced threat",
        "High-skilled, because they found a zero-day vulnerability",
        "Low-skilled, because they rely on tools made by others",
        "It can't be classified without knowing the adversary's motivation"
      ],
      answer: 2,
      explain: [
        "LO 1.3.A — Low-skilled adversaries use malicious tools created by",
        "others, often bought online, that exploit known vulnerabilities.",
        "High-skilled adversaries build or adapt their own tools and can find",
        "undocumented zero-day vulnerabilities. Skill level and motivation are",
        "separate ways to classify an adversary."
      ],
      hints: ["Who built the tool, and was the vulnerability already known?"]
    },
    {
      id: "p-d4", type: "mcq", xp: 20, label: "DEBRIEF DRILL 4/6",
      when: (s) => s.flags.drillP,
      question: "A traveler connects to hotel Wi-Fi and turns on a VPN before checking email. Who can still view the traveler's network traffic?",
      options: [
        "The hotel's network operator",
        "The VPN provider",
        "Other guests on the same Wi-Fi network",
        "No one at all"
      ],
      answer: 1,
      explain: [
        "LO 1.3.C — A VPN encrypts all traffic between your device and the VPN",
        "operator's system, so the hotel and other guests can't read it. But",
        "the VPN provider can. You're choosing who to trust, not removing trust."
      ],
      hints: ["The traffic is encrypted to somebody. Who decrypts it?"]
    },
    {
      id: "p-d5", type: "mcq", xp: 20, label: "DEBRIEF DRILL 5/6",
      when: (s) => s.flags.drillP,
      question: "A parent gets a phone call in their teenager's exact voice: \"I'm in trouble. Send money now, and don't tell anyone.\" Which action would BEST verify who is calling?",
      options: [
        "Ask the caller what the weather is like where they are",
        "Trust the call, because the voice matches perfectly",
        "Listen carefully for background noise",
        "Ask for the secret phrase the family agreed on in advance"
      ],
      answer: 3,
      explain: [
        "LO 1.4.A — AI tools can clone a voice from existing recordings, so a",
        "familiar voice proves nothing. LO 1.4.B — a shared secret known only",
        "to the two parties verifies identity in high-stakes moments. Just like",
        "the phrase Director Vale gave you."
      ],
      hints: ["What did Vale give you this morning, and why?"]
    },
    {
      id: "p-d6", type: "mcq", xp: 20, label: "DEBRIEF DRILL 6/6",
      when: (s) => s.flags.drillP,
      question: "A caller claiming to be from your bank says, \"We just texted you a six-digit code to confirm your identity. Please read it back to me.\" What could happen if you do?",
      options: [
        "The adversary could use it to sign in to your account as you",
        "Nothing. The code only works for the bank's own staff",
        "The code would permanently lock your account",
        "The bank would receive a duplicate copy of the code"
      ],
      answer: 0,
      explain: [
        "LO 1.1.C — Victims who hand over a one-time password (OTP) or login",
        "code give the adversary exactly what they need to sign in as the",
        "victim, even with MFA turned on. That's why Dana's rule is absolute:",
        "never read a code to anyone."
      ],
      hints: ["Why does the caller want a code that was sent to YOUR phone?"]
    }
  ],

  debrief: function (state) {
    const f = state.flags;
    const wifi = f.vpn ? "phone hotspot + NCDF VPN"
      : f.evilTwin ? "joined the evil twin, then backed out"
      : "the café's real WPA2 network";
    const lunch = f.lunch === "dad" ? "stood up for Dana's dad"
      : f.lunch === "password" ? "asked Dana about her old password"
      : f.lunch === "vale" ? "asked whether Vale knows how Dana feels"
      : "kept quiet";
    const kestrel = f.kestrelReported ? "reported to Director Vale"
      : f.kestrelReplied ? "replied, and told no one"
      : "ignored";
    return [
      "PROLOGUE — AWAKE · COMPLETE",
      "",
      "You practiced AP Unit 1: social engineering and phishing (1.1),",
      "signs of a password attack and stronger authentication (1.2), public",
      "Wi-Fi and evil twins (1.3), AI-powered attacks and shared secrets",
      "(1.4), and AI-assisted defense (1.5).",
      "",
      "YOUR CHOICES",
      "  Wi-Fi:    " + wifi,
      "  ARGO:     " + (f.piiToAi ? "gave it your personal data" : "kept your personal data out of the chat"),
      "  Lunch:    " + lunch,
      "  Kestrel:  " + kestrel,
      "",
      "These choices follow you into Act I."
    ];
  },
  // shown only until Act I ships (finishing the Prologue unlocks it)
  afterword: function () {
    if (window.ACT_MANIFEST && window.ACT_MANIFEST.acts.length) return [];
    return [
      "ACT I — INSIDE JOB is in development.",
      "",
      "Until it's ready, the NCDF training simulations are open. They cover",
      "Units 2 through 5 with hands-on terminal operations and exam-style",
      "knowledge checks. Type `start` to begin the first one."
    ];
  }
};

MISSIONS.unshift(PROLOGUE);

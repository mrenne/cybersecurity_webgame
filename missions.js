// ============================================================
// CTRL-C, CTRL-V — field manual + training simulations
// Aligned to the AP Cybersecurity Course and Exam Description
// (Effective Fall 2026). LO/EK references in comments.
// Story chapters live in story.js.
// ============================================================

// ---------- Field manual (man pages) ----------
const MANUAL = {
  "phishing": {
    title: "PHISHING & SOCIAL ENGINEERING INDICATORS",
    unit: 1,
    body: [
      "Social engineering attacks use psychological tactics to manipulate",
      "users into revealing sensitive information (elicitation), downloading",
      "a malicious file, or clicking a malicious link. (EK 1.1.A.1)",
      "",
      "Common indicators of a phishing message:",
      "  * Sender address or domain that does not match the real organization",
      "  * Links whose true destination differs from the displayed text",
      "  * Pressure to act quickly (urgency) or threats (intimidation)",
      "  * Requests for credentials or sensitive data",
      "  * Generic greetings, unexpected attachments, spelling errors",
      "",
      "When you spot one: do NOT click. Report it to your security team."
    ]
  },
  "wifi": {
    title: "PUBLIC WI-FI & WIRELESS ATTACKS",
    unit: 1,
    body: [
      "Wireless attacks you must recognize (LO 1.3.B):",
      "",
      "  EVIL TWIN   - an adversary's access point with the same or a",
      "                similar SSID as a real network. Victims who join it",
      "                send their traffic through the adversary. Encrypted",
      "                traffic (HTTPS) still can't be read.",
      "  JAMMING     - flooding the area with a strong signal on the same",
      "                frequency so nobody can connect (denial of service)",
      "  WAR DRIVING - driving or walking around a target to detect",
      "                wireless beacons and map where signals leak outside",
      "",
      "Protect yourself on public networks (LO 1.3.C):",
      "  * Check that the network name EXACTLY matches the one you intend",
      "    to join (security type should match too)",
      "  * Think about how sensitive your data is before using open Wi-Fi",
      "  * A VPN encrypts all your traffic to the VPN operator. The Wi-Fi",
      "    provider can't see it, but the VPN provider CAN."
    ]
  },
  "ai": {
    title: "AI-POWERED ATTACKS & AI-ASSISTED DEFENSE",
    unit: 1,
    body: [
      "How adversaries use AI (LO 1.4.A):",
      "  * Voice and video cloning from existing samples to impersonate people",
      "  * LLM-written phishing that reads like a native speaker wrote it",
      "  * Crafted prompts that pull sensitive data out of LLMs",
      "  * Poisoning: planting false information that ends up in training data",
      "  * AI-powered reconnaissance of social media and public websites",
      "  * AI coding tools to write or modify malware",
      "",
      "Protect against it (LO 1.4.B):",
      "  * Shared secret words or phrases to verify identity",
      "  * Multifactor authentication",
      "  * Never put personal or sensitive data into AI chatbots",
      "  * Verify AI output against reputable, non-AI sources",
      "",
      "How defenders use AI (LO 1.5):",
      "  * Sorting millions of events to surface likely-malicious ones",
      "  * Reviewing configurations and code, suggesting detection rules",
      "  * Alerting humans or taking corrective action automatically",
      "  Recommendations must be checked by a knowledgeable human first."
    ]
  },
  "social-engineering": {
    title: "SOCIAL ENGINEERING TACTICS",
    unit: 2,
    body: [
      "Adversaries use psychological tactics to manipulate targets (EK 2.1.A):",
      "",
      "  PRETEXTING   - inventing a believable reason to contact a target",
      "  AUTHORITY    - impersonating someone with power over the target",
      "  INTIMIDATION - threatening negative consequences for non-compliance",
      "  CONSENSUS    - claiming 'everyone else is doing it'",
      "  SCARCITY     - creating a sense of limited availability",
      "  FAMILIARITY  - pretending to be or know someone the target trusts",
      "  URGENCY      - imposing a deadline that forces quick action",
      "",
      "Urgency and intimidation work because fear and time pressure stop",
      "targets from pausing to consider whether a request is safe. (EK 1.1.B)"
    ]
  },
  "adversaries": {
    title: "TYPES OF ADVERSARIES",
    unit: 2,
    body: [
      "The AP exam expects you to identify adversary types (EK 2.1.B):",
      "",
      "  SCRIPT KIDDIES - low-skilled; use tools built by others without",
      "                   understanding them; motivated by greed/recognition",
      "  HACKTIVISTS    - motivated by social, political, or personal causes",
      "  INSIDERS       - have legitimate credentials and access; motivated",
      "                   by greed or revenge; may be recruited by outsiders",
      "  CYBERTERRORISTS- politically motivated; seek to disrupt communities",
      "                   or nations (power grids, water treatment, etc.)"
    ]
  },
  "controls": {
    title: "SECURITY CONTROLS & DEFENSE IN DEPTH",
    unit: 2,
    body: [
      "Security controls mitigate risk. The AP course classifies them by",
      "FUNCTION in three ways (EK 2.1.F.3):",
      "",
      "  PREVENTATIVE - stops an adversary from attacking (locks, encryption)",
      "  DETECTIVE    - identifies attacks when they occur",
      "                 (IDS, cameras, SIEM systems)",
      "  CORRECTIVE   - fixes problems and restores normal operation",
      "                 (patching, repairing a broken card reader, IPS)",
      "",
      "Controls are also grouped by CATEGORY: physical, technical, and",
      "managerial (policies, access reviews, incident response plans).",
      "",
      "DEFENSE IN DEPTH layers multiple controls so that if one control",
      "fails, other layers still protect the asset. (LO 2.1.G)"
    ]
  },
  "password-attacks": {
    title: "PASSWORD ATTACKS",
    unit: 4,
    body: [
      "Password attacks exploit weak authentication (LO 4.2.B):",
      "",
      "  BRUTE FORCE - systematically trying every possible combination",
      "  DICTIONARY  - trying lists of common words/leaked passwords",
      "  SPRAYING    - trying a few common passwords across MANY accounts",
      "  ONLINE      - attempts made against a live login portal",
      "  OFFLINE     - attacker steals the hash database and cracks it",
      "                on their own hardware, avoiding lockout limits",
      "",
      "Log signs (IoCs): many failed logins in rapid succession, logins for",
      "invalid/nonexistent users, a burst of failures followed by a success",
      "from the same source IP.",
      "",
      "Mitigations: strong unique passwords, multi-factor authentication,",
      "account lockout policies, monitoring authentication logs."
    ]
  },
  "hashing": {
    title: "HASHING",
    unit: 5,
    body: [
      "A hash function converts any input into a fixed-length output",
      "(a hash, digest, or checksum). Hashes are ONE-WAY: you cannot",
      "recover the input from the output. (LO 4.2.A)",
      "",
      "Two uses you must know for the exam:",
      "  1. PASSWORD STORAGE - systems store password hashes, not passwords.",
      "     At login, the entered password is hashed and compared.",
      "  2. FILE INTEGRITY - if a file changes by even one byte, its hash",
      "     changes completely. Comparing a file's current hash against a",
      "     known-good hash reveals tampering. (LO 5.6.D)",
      "",
      "A COLLISION is when two different inputs produce the same hash from",
      "the same function — a weakness in that hash function."
    ]
  },
  "permissions": {
    title: "LINUX FILE PERMISSIONS",
    unit: 5,
    body: [
      "A permission string has 10 characters:  -rwxrwxrwx",
      "  char 1     : file type (- file, d directory)",
      "  chars 2-4  : OWNER permissions (r read, w write, x execute)",
      "  chars 5-7  : GROUP permissions",
      "  chars 8-10 : OTHERS (everyone else)",
      "",
      "Octal values:  r = 4   w = 2   x = 1   (add them per class)",
      "",
      "  Example: -rw-r-----  =  640",
      "    owner: rw- (4+2=6)   group: r-- (4)   others: --- (0)",
      "",
      "Weak permissions (e.g. 777, world-writable files) let adversaries",
      "read, alter, or destroy data. (EK 5.1.A.3)  See also: man chmod"
    ]
  },
  "chmod": {
    title: "chmod — CHANGE FILE PERMISSIONS",
    unit: 5,
    body: [
      "Octal form:     chmod 640 file      (owner=6, group=4, others=0)",
      "Symbolic form:  chmod u+x file      (add execute for owner)",
      "                chmod go-w file     (remove write for group+others)",
      "                chmod u=rw,g=r,o= file",
      "",
      "Classes: u owner | g group | o others | a all",
      "Ops:     + add   | - remove | = set exactly",
      "",
      "The AP free-response question may ask you to WRITE a chmod command",
      "that produces a given permission string. Practice both forms."
    ]
  },
  "firewall": {
    title: "FIREWALLS & ACCESS CONTROL LISTS",
    unit: 3,
    body: [
      "A firewall filters traffic using an access control list (ACL) —",
      "an ordered list of rules. Rules are evaluated TOP TO BOTTOM and the",
      "first matching rule wins, so rule ORDER matters. (LO 3.4.B)",
      "",
      "A typical rule specifies: allow/deny, direction, protocol, port,",
      "and source. Most ACLs end with an implicit 'deny all'.",
      "",
      "On this workstation:",
      "  firewall list          show current rules",
      "  firewall deny <ip>     block all traffic from an IP",
      "  firewall allow <ip>    allow traffic from an IP"
    ]
  },
  "detection": {
    title: "DETECTION SYSTEMS (IDS / IPS / SIEM)",
    unit: 3,
    body: [
      "  NIDS - Network Intrusion DETECTION System: monitors traffic and",
      "         ALERTS on suspicious activity. Does not block.",
      "  NIPS - Network Intrusion PREVENTION System: detects AND blocks",
      "         malicious traffic automatically.",
      "  SIEM - Security Information & Event Management: aggregates and",
      "         correlates logs/alerts from many systems in one place.",
      "  DLP  - Data Loss Prevention: detects/blocks sensitive data leaving",
      "         the organization.",
      "",
      "An INDICATOR OF COMPROMISE (IoC) is evidence in logs or on systems",
      "that an attack has occurred or is underway."
    ]
  },
  "access-control": {
    title: "ACCESS CONTROL MODELS",
    unit: 5,
    body: [
      "Know these four models for the exam (LO 5.2.C):",
      "",
      "  DAC   - Discretionary: the data OWNER decides who gets access",
      "          (standard Linux file permissions are DAC)",
      "  MAC   - Mandatory: access based on security labels/clearances",
      "          set by the system, not the owner (military-style)",
      "  RBAC  - Role-Based: permissions assigned to job ROLES; users",
      "          inherit permissions from their role",
      "  RuBAC - Rule-Based: access granted by CONDITIONS/rules, e.g.",
      "          only during business hours, only from the corporate network"
    ]
  },
  "authentication": {
    title: "AUTHENTICATION & MFA",
    unit: 4,
    body: [
      "Authentication verifies identity using factors (LO 4.2.C):",
      "",
      "  SOMETHING YOU KNOW  - password, PIN",
      "  SOMETHING YOU HAVE  - authentication token, smart card, phone app",
      "  SOMETHING YOU ARE   - biometrics (fingerprint, retina scan)",
      "",
      "Multi-factor authentication (MFA) requires factors from two or more",
      "DIFFERENT categories, so a stolen password alone is not enough.",
      "Account lockout policies limit online password guessing by locking",
      "an account after repeated failed attempts."
    ]
  }
};

// ---------- Helper: the player's Linux account name ----------
function accountName(state) {
  return (state.agent || "fellow").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 16) || "fellow";
}

// ---------- Helper: build a file node ----------
function F(content, mode, owner, group, mtime, sha) {
  const text = Array.isArray(content) ? content.join("\n") : content;
  return { type: "file", content: text, mode: mode, owner: owner || "recruit",
           group: group || "recruit", size: text.length, mtime: mtime || "Jul 12 08:00", sha: sha || null };
}
function D(children, owner, group) {
  return { type: "dir", children: children, mode: 0o755, owner: owner || "root", group: group || "root", mtime: "Jul 12 08:00" };
}

// ---------- Mission 2 auth log ----------
const AUTH_LOG = [
  "Jul 11 22:14:52 ncdf-fs02 sshd[1799]: Accepted password for dchen from 10.20.30.40 port 51522 ssh2",
  "Jul 11 22:14:52 ncdf-fs02 sshd[1799]: pam_unix(sshd:session): session opened for user dchen",
  "Jul 11 22:17:01 ncdf-fs02 CRON[1811]: pam_unix(cron:session): session opened for user root by (uid=0)",
  "Jul 11 22:17:01 ncdf-fs02 CRON[1811]: pam_unix(cron:session): session closed for user root",
  "Jul 11 22:31:18 ncdf-fs02 sshd[1834]: Connection closed by authenticating user dchen 10.20.30.40 port 51601 [preauth]",
  "Jul 11 22:47:56 ncdf-fs02 sshd[1902]: Failed password for invalid user admin from 203.0.113.66 port 40222 ssh2",
  "Jul 11 22:47:57 ncdf-fs02 sshd[1904]: Failed password for invalid user root1 from 203.0.113.66 port 40224 ssh2",
  "Jul 11 22:47:58 ncdf-fs02 sshd[1906]: Failed password for invalid user oracle from 203.0.113.66 port 40226 ssh2",
  "Jul 11 22:47:59 ncdf-fs02 sshd[1908]: Failed password for invalid user test from 203.0.113.66 port 40228 ssh2",
  "Jul 11 22:48:00 ncdf-fs02 sshd[1910]: Failed password for invalid user ftpuser from 203.0.113.66 port 40230 ssh2",
  "Jul 11 22:48:01 ncdf-fs02 sshd[1912]: Failed password for invalid user backup from 203.0.113.66 port 40232 ssh2",
  "Jul 11 22:48:02 ncdf-fs02 sshd[1914]: Failed password for invalid user guest from 203.0.113.66 port 40234 ssh2",
  "Jul 11 22:48:03 ncdf-fs02 sshd[1916]: Failed password for invalid user deploy from 203.0.113.66 port 40236 ssh2",
  "Jul 11 22:48:04 ncdf-fs02 sshd[1918]: Failed password for svc-backup from 203.0.113.66 port 40238 ssh2",
  "Jul 11 22:48:05 ncdf-fs02 sshd[1920]: Failed password for svc-backup from 203.0.113.66 port 40240 ssh2",
  "Jul 11 22:48:07 ncdf-fs02 sshd[1922]: Failed password for svc-backup from 203.0.113.66 port 40242 ssh2",
  "Jul 11 22:48:09 ncdf-fs02 sshd[1926]: Accepted password for svc-backup from 203.0.113.66 port 40244 ssh2",
  "Jul 11 22:48:09 ncdf-fs02 sshd[1926]: pam_unix(sshd:session): session opened for user svc-backup",
  "Jul 11 22:52:31 ncdf-fs02 sudo: svc-backup : TTY=pts/1 ; PWD=/home/svc-backup ; USER=root ; COMMAND=/usr/bin/tar -czf /tmp/export.tgz /srv/records",
  "Jul 11 23:02:11 ncdf-fs02 sshd[2010]: Connection closed by 203.0.113.66 port 40244",
  "Jul 11 23:17:01 ncdf-fs02 CRON[2041]: pam_unix(cron:session): session opened for user root by (uid=0)",
  "Jul 11 23:17:01 ncdf-fs02 CRON[2041]: pam_unix(cron:session): session closed for user root",
  "Jul 12 06:58:40 ncdf-fs02 sshd[2200]: Accepted password for dchen from 10.20.30.40 port 51877 ssh2",
  "Jul 12 06:58:40 ncdf-fs02 sshd[2200]: pam_unix(sshd:session): session opened for user dchen"
];

// ============================================================
// MISSIONS
// kind: "chapter" (story, see story.js), "mission" (terminal ops),
//       or "briefing" (MCQ intel check)
// step types: scene | choice | task | mcq | answer
// ============================================================
const MISSIONS = [

  // ---------------- BRIEFING ALPHA ----------------
  {
    id: "b1",
    kind: "briefing",
    codename: "INTEL BRIEFING ALPHA",
    unit: 2,
    tagline: "Unit 2 · Adversaries, Controls & Defense in Depth",
    briefing: [
      "INTEL BRIEFING — KNOWLEDGE CHECK",
      "",
      "Between operations, HQ runs exam-style intel checks. These mirror the",
      "AP multiple-choice section (70% of your exam score). Answer carefully:",
      "`score` shows how often you're right on the first try."
    ],
    steps: [
      {
        id: "b1s1", type: "mcq", xp: 20,
        objective: "Classify an adversary",
        question: "A group compromises a logging company's website and replaces the homepage with messages protesting deforestation. Which type of adversary is this?",
        options: ["Script kiddie", "Hacktivist", "Insider", "Cyberterrorist"],
        answer: 1,
        explain: [
          "EK 2.1.B.2 — Hacktivists are motivated by social, political, or personal",
          "causes and believe their goals justify illegal methods. Script kiddies",
          "seek recognition, insiders abuse legitimate access, and cyberterrorists",
          "target whole communities or infrastructure."
        ],
        hints: ["The motivation is a cause, not money or fame. `man adversaries`"]
      },
      {
        id: "b1s2", type: "mcq", xp: 20,
        objective: "Identify a control's function",
        question: "An intruder damages the card reader on a server room door, so the door no longer locks. A technician repairs the reader the next morning. How is the repair classified by function?",
        options: ["Preventative", "Detective", "Corrective", "Managerial"],
        answer: 2,
        explain: [
          "LO 2.1.F — Corrective controls fix problems and restore systems to",
          "normal operation; the course lists repairing a broken card reader as",
          "an example. The working lock is preventative, but the repair itself",
          "is corrective. Managerial is a category, not a function.",
          "See `man controls`."
        ],
        hints: ["The repair happens after the damage. What is it doing: stopping, spotting, or fixing?"]
      },
      {
        id: "b1s3", type: "mcq", xp: 20,
        objective: "Explain defense in depth",
        question: "An NCDF facility uses badge readers, interior cameras, encrypted drives, AND locked server racks. What is the PRIMARY reason for layering controls this way?",
        options: [
          "It eliminates all risk to the facility",
          "It is cheaper than buying one strong control",
          "If any single control fails or is bypassed, other layers still protect the asset",
          "It allows the facility to remove its security staff"
        ],
        answer: 2,
        explain: [
          "LO 2.1.G — Defense in depth assumes any one control CAN fail. Layered",
          "controls mean a bypassed badge reader still leaves cameras, locks, and",
          "encryption between the adversary and the asset. No strategy eliminates",
          "all risk — it reduces risk to an acceptable level."
        ],
        hints: ["Think about what happens when one control is defeated."]
      }
    ],
    debrief: [
      "INTEL BRIEFING ALPHA — COMPLETE",
      "Adversary types, control functions, and defense in depth are core",
      "Unit 2 exam material. Review any misses with `man adversaries` and",
      "`man controls`."
    ]
  },

  // ---------------- MISSION 2 ----------------
  {
    id: "m2",
    kind: "mission",
    codename: "OPERATION LOCKED DOOR",
    unit: 4,
    tagline: "Unit 4 · Authentication Attacks & Log Analysis",
    briefing: [
      "INCOMING TRANSMISSION — NCDF HEADQUARTERS",
      "",
      "Priority alert. Our file server ncdf-fs02 flagged unusual overnight",
      "activity, and this morning 200 GB of records left the network. You",
      "have been patched into the server over a secure channel.",
      "",
      "Your tasks:",
      "  1. Analyze the authentication log in /var/log",
      "  2. Identify the adversary and how they got in",
      "  3. Cut off their access",
      "",
      "Useful commands: ls, cd, cat, tail, grep, firewall.",
      "Example: grep \"Failed\" /var/log/auth.log"
    ],
    setup: function (state) {
      state.user = "recruit";
      state.host = "ncdf-fs02";
      state.cwd = "/home/recruit";
      state.firewall = [
        { action: "allow", proto: "TCP", port: "22", source: "10.20.30.0/24" },
        { action: "allow", proto: "TCP", port: "443", source: "ALL" }
      ];
      state.fs = D({
        "home": D({ "recruit": D({
          "case-notes.txt": F([
            "CASE 2214 — ncdf-fs02 anomaly",
            "SOC alert: spike in failed SSH logins ~22:47 last night,",
            "followed by a large outbound transfer at 22:52.",
            "Auth log: /var/log/auth.log"
          ], 0o644, "recruit", "recruit", "Jul 12 08:10")
        }, "recruit", "recruit") }),
        "var": D({
          "log": D({
            "auth.log": F(AUTH_LOG, 0o640, "root", "adm", "Jul 12 06:58"),
            "syslog": F([
              "Jul 11 22:00:01 ncdf-fs02 systemd[1]: Starting Daily apt upgrade...",
              "Jul 11 22:00:04 ncdf-fs02 systemd[1]: Finished Daily apt upgrade.",
              "Jul 11 22:52:33 ncdf-fs02 kernel: eth0: unusually high outbound traffic (203.0.113.66)",
              "Jul 12 00:00:01 ncdf-fs02 systemd[1]: Rotating logs..."
            ], 0o640, "root", "adm", "Jul 12 00:00")
          }, "root", "adm")
        })
      });
    },
    steps: [
      {
        id: "m2s1", type: "task", xp: 10,
        objective: "Inspect /var/log/auth.log (cat, tail, or grep)",
        check: (ctx) => ["cat", "tail", "head", "grep", "less", "more"].includes(ctx.cmd) &&
                        ctx.paths.some(p => p === "/var/log/auth.log"),
        hints: [
          "The log is at /var/log/auth.log — try: cat /var/log/auth.log",
          "To see only failures: grep Failed /var/log/auth.log"
        ],
        onComplete: [
          "HQ: See it? A rapid burst of failed logins for a series of usernames,",
          "then three failures for svc-backup... then an 'Accepted password'.",
          "That success is the breach."
        ]
      },
      {
        id: "m2s2", type: "answer", xp: 15,
        objective: "Identify the adversary's IP address",
        prompt: "Which IP address did the password attack come from?",
        validate: (t) => /203\.0\.113\.66/.test(t),
        accepted: "203.0.113.66",
        explain: [
          "Correct. Every failed login in the burst — and the eventual successful",
          "one — came from 203.0.113.66. The legitimate analyst dchen logs in from",
          "10.20.30.40. Isolating the hostile source IP is the first IoC to extract",
          "from an auth log."
        ],
        hints: ["Look at the 'from <IP>' field on the Failed password lines. Ignore dchen's normal logins."]
      },
      {
        id: "m2s3", type: "mcq", xp: 20,
        objective: "Classify the attack",
        question: "The log shows one-second-apart login failures for admin, root1, oracle, test, ftpuser, backup, guest, and deploy from a single IP. What kind of attack is this?",
        options: [
          "An on-path (man-in-the-middle) attack intercepting traffic",
          "An online password attack using guessed usernames and passwords",
          "DNS poisoning redirecting users to a fake login page",
          "MAC flooding forcing the switch into broadcast mode"
        ],
        answer: 1,
        explain: [
          "LO 4.2.B — Rapid, scripted login attempts against a live SSH portal are",
          "an ONLINE password attack (here, dictionary-style guessing of common",
          "usernames). On-path, DNS poisoning, and MAC flooding are network",
          "attacks — they don't appear as failed logins in an auth log.",
          "See `man password-attacks`."
        ],
        hints: ["The adversary is interacting directly with the login service, guess after guess."]
      },
      {
        id: "m2s4", type: "answer", xp: 15,
        objective: "Identify the compromised account",
        prompt: "Which account did the adversary successfully log in to?",
        validate: (t) => /svc[-_ ]?backup/i.test(t),
        accepted: "svc-backup",
        explain: [
          "Correct — after three failed tries, 'Accepted password for svc-backup",
          "from 203.0.113.66' marks the compromise. Note the next line: the",
          "adversary used sudo to tar /srv/records into /tmp/export.tgz. That's",
          "your 200 GB exfiltration."
        ],
        hints: ["Find the 'Accepted password' line that comes from the hostile IP — not dchen's."]
      },
      {
        id: "m2s5", type: "task", xp: 10,
        objective: "Block the adversary: firewall deny 203.0.113.66",
        check: (ctx) => ctx.cmd === "firewall" && ctx.argv[0] === "deny" && ctx.argv[1] === "203.0.113.66",
        hints: ["Add a deny rule: firewall deny 203.0.113.66"],
        onComplete: [
          "HQ: Rule active — hostile IP dropped at the perimeter. We've also",
          "disabled svc-backup and forced credential resets. Two follow-up",
          "questions before we close the case."
        ]
      },
      {
        id: "m2s6", type: "mcq", xp: 20,
        objective: "Pick the control that limits online guessing",
        question: "Which control would MOST directly have stopped this online password attack before the adversary found valid credentials?",
        options: [
          "An account lockout policy that locks accounts after repeated failed attempts",
          "Full-disk encryption on the server's drives",
          "A warning banner displayed at login",
          "Storing passwords with a stronger hash function"
        ],
        answer: 0,
        explain: [
          "LO 4.2.D — Lockout policies cap the number of guesses an online attacker",
          "gets, breaking the attack. Disk encryption protects data at rest, a",
          "banner only warns, and stronger hashing helps against OFFLINE",
          "attacks — none of them stop live guessing."
        ],
        hints: ["The attack was guess-after-guess against a live portal. What cuts off the guesses?"]
      },
      {
        id: "m2s7", type: "mcq", xp: 20,
        objective: "Explain why systems store password hashes",
        question: "ncdf-fs02 stores user passwords as hashes rather than plaintext. Why does this protect users if the password database is stolen?",
        options: [
          "Hashes are encrypted and can only be decrypted with the admin key",
          "Hashes are one-way functions, so the original passwords cannot be directly recovered from them",
          "Hashes compress passwords so the database is too small to steal",
          "Hashes expire automatically after 24 hours"
        ],
        answer: 1,
        explain: [
          "LO 4.2.A — A hash cannot be reversed to reveal the input. At login the",
          "system hashes what you type and compares hashes. Hashing is NOT",
          "encryption — there is no key and no decryption. Stolen hashes force the",
          "adversary into slow offline cracking instead of instant access.",
          "See `man hashing`."
        ],
        hints: ["Key property: one-way. Hashing is not the same as encryption."]
      }
    ],
    debrief: [
      "OPERATION LOCKED DOOR — COMPLETE",
      "",
      "You read a raw auth log, extracted the indicators of compromise",
      "(hostile IP, compromised account), classified the attack, and cut off",
      "access with a firewall rule.",
      "",
      "The AP free-response question gives you log files exactly like this",
      "one and asks you to cite specific entries as evidence. Practice",
      "quoting line-level details."
    ]
  },

  // ---------------- BRIEFING BRAVO ----------------
  {
    id: "b2",
    kind: "briefing",
    codename: "INTEL BRIEFING BRAVO",
    unit: 3,
    tagline: "Unit 3 · Firewalls & Detection Systems",
    briefing: [
      "INTEL BRIEFING — KNOWLEDGE CHECK",
      "",
      "Two more exam-style questions, drawn from Unit 3: firewall ACLs and",
      "automated detection. Firewall rule-ordering questions appear on the",
      "real exam — read the rules top to bottom."
    ],
    steps: [
      {
        id: "b2s1", type: "mcq", xp: 20,
        objective: "Reason about ACL rule order",
        question: "A firewall evaluates rules top-down; the first match wins:\n  1  DENY   TCP 443  source 192.168.0.0-192.168.255.255\n  2  ALLOW  TCP 443  source ALL\n  3  DENY   ALL ALL  source ALL\nA technician at 192.168.45.37 cannot reach the server on port 443. Which change fixes their access while still ending with a deny-all?",
        options: [
          "Delete rule 3",
          "Swap rule 1 and rule 2",
          "Change rule 1 to DENY port 80",
          "Move rule 3 to the top"
        ],
        answer: 1,
        explain: [
          "LO 3.4.B — The technician's traffic matches rule 1 (DENY) before it can",
          "reach rule 2 (ALLOW). Swapping them lets the ALLOW match first while",
          "rule 3 still catches everything else. Rule ORDER, not just rule content,",
          "determines firewall behavior. See `man firewall`."
        ],
        hints: ["Trace the technician's packet from rule 1 downward. Which rule matches first?"]
      },
      {
        id: "b2s2", type: "mcq", xp: 20,
        objective: "Distinguish detection systems",
        question: "A hospital deploys a tool that analyzes network traffic for malicious activity and raises an alert when it finds any — but deliberately takes no action to block traffic, because administrators want to decide the response. Which system is this?",
        options: [
          "Network intrusion prevention system (NIPS)",
          "Data loss prevention (DLP) system",
          "Network intrusion detection system (NIDS)",
          "Host-based firewall"
        ],
        answer: 2,
        explain: [
          "LO 3.5.A — Detects and ALERTS but does not block = intrusion DETECTION",
          "system. A NIPS would block automatically; DLP watches for sensitive data",
          "leaving; a firewall filters by rule rather than analyzing for threats.",
          "See `man detection`."
        ],
        hints: ["Alerting without blocking is the giveaway. Detection vs prevention."]
      }
    ],
    debrief: [
      "INTEL BRIEFING BRAVO — COMPLETE",
      "ACL tracing and IDS/IPS distinctions are frequent multiple-choice",
      "targets. `man firewall` and `man detection` cover both."
    ]
  },

  // ---------------- MISSION 3 ----------------
  {
    id: "m3",
    kind: "mission",
    codename: "OPERATION VAULT",
    unit: 5,
    tagline: "Unit 5 · File Permissions, Access Control & Integrity",
    briefing: [
      "INCOMING TRANSMISSION — NCDF HEADQUARTERS",
      "",
      "Last night's intruder reached the data vault on ncdf-vault before the",
      "firewall rule landed. We need you to do two things:",
      "",
      "  1. HARDEN: the vault's file permissions are dangerously loose.",
      "     Lock them down with chmod.",
      "  2. VERIFY: confirm no vault file was tampered with by checking",
      "     file hashes against the signed manifest.",
      "",
      "The vault directory is /srv/vault. Start by looking at what's there.",
      "References: man permissions, man chmod, man hashing"
    ],
    setup: function (state) {
      state.user = "recruit";
      state.host = "ncdf-vault";
      state.cwd = "/srv/vault";
      state.fs = D({
        "home": D({ "recruit": D({}, "recruit", "recruit") }),
        "srv": D({
          "vault": D({
            "personnel.db": F(
              "[binary database — NCDF personnel records]",
              0o666, "root", "vaultops", "Jul 10 17:22",
              "9f3c2ab814d0e6c14f7a2205c8ee91b3a6d47f02"),
            "master.key": F(
              "-----BEGIN PRIVATE KEY----- [redacted] -----END PRIVATE KEY-----",
              0o777, "root", "root", "Jul 08 09:02",
              "71d0ee5b9c3f8a26e4b1d97c05a3f6e28c419ab7"),
            "roster.csv": F([
              "agent_id,codename,clearance",
              "0117,NIGHTJAR,5",
              "0224,LANTERN,4",
              "0666,VANTABLACK,5",
              "0391,COPPERLINE,3"
            ], 0o644, "root", "vaultops", "Jul 12 03:12",
              "e77d41f80b2a95c6d138e04a7bc62d95f018c344"),
            "manifest.sha256": F([
              "# NCDF signed integrity manifest — generated Jul 08",
              "9f3c2ab814d0e6c14f7a2205c8ee91b3a6d47f02  personnel.db",
              "71d0ee5b9c3f8a26e4b1d97c05a3f6e28c419ab7  master.key",
              "4b8a9137cd25e6f01a83b9d47e02c5f6a1d98e23  roster.csv"
            ], 0o444, "root", "root", "Jul 08 09:05",
              "b201cc47d3e895f16a04b7c2d95e13f68a27d410"),
            "README": F([
              "NCDF DATA VAULT — HANDLING RULES",
              "personnel.db : owner root rw, group vaultops read, others NONE (640)",
              "master.key   : owner root rw ONLY, no group/other access   (600)",
              "Integrity    : verify files against manifest.sha256 after any incident",
              "               (sha256sum <file>)"
            ], 0o444, "root", "root", "Jul 08 09:05",
              "d4a2f7e19c05b8361f24a6d0e97c3b58f16204ac")
          }, "root", "vaultops")
        })
      });
    },
    steps: [
      {
        id: "m3s1", type: "task", xp: 10,
        objective: "List the vault with permissions (`ls -l`)",
        check: (ctx) => ctx.cmd === "ls" && ctx.argv.includes("-l"),
        hints: ["Long listing shows permissions: ls -l"],
        onComplete: [
          "HQ: Look at those permission strings. personnel.db is world-writable",
          "(-rw-rw-rw-) and master.key is wide open to everyone (-rwxrwxrwx).",
          "The README states what they SHOULD be. First, prove you can read a",
          "permission string."
        ]
      },
      {
        id: "m3s2", type: "mcq", xp: 20,
        objective: "Interpret a permission string",
        question: "A file shows  -rw-r-----  root vaultops. What access does this grant?",
        options: [
          "Owner: read/write - Group: read - Others: none",
          "Owner: read/write/execute - Group: read - Others: read",
          "Owner: read - Group: read/write - Others: none",
          "Everyone on the system can read and write the file"
        ],
        answer: 0,
        explain: [
          "LO 5.2.D — Read the string in three blocks after the file-type dash:",
          "rw- (owner root: read+write), r-- (group vaultops: read), --- (others:",
          "nothing). In octal that's 640. See `man permissions`."
        ],
        hints: ["Split it: [-][rw-][r--][---] = type, owner, group, others."]
      },
      {
        id: "m3s3", type: "task", xp: 15,
        objective: "Set personnel.db to -rw-r----- (640)",
        check: (ctx) => ctx.mode("/srv/vault/personnel.db") === 0o640,
        hints: [
          "Per the README: owner rw, group read, others none. Octal: 6/4/0.",
          "Command: chmod 640 personnel.db  (symbolic works too: chmod u=rw,g=r,o= personnel.db)"
        ],
        onComplete: [
          "personnel.db locked to 640 — only root can modify it, only vaultops",
          "can read it, and everyone else is shut out."
        ]
      },
      {
        id: "m3s4", type: "task", xp: 15,
        objective: "Set master.key to -rw------- (600)",
        check: (ctx) => ctx.mode("/srv/vault/master.key") === 0o600,
        hints: [
          "A private key should be readable/writable by its owner ONLY.",
          "Command: chmod 600 master.key"
        ],
        onComplete: [
          "master.key locked to 600. A private key with loose permissions is a",
          "skeleton key for the whole vault — this was the scariest finding.",
          "Now verify integrity: read manifest.sha256, then hash the files."
        ]
      },
      {
        id: "m3s5", type: "task", xp: 10,
        objective: "Check file integrity (cat manifest.sha256, then sha256sum <files>)",
        check: (ctx) => ctx.cmd === "sha256sum" && ctx.paths.some(p => p.startsWith("/srv/vault/")),
        hints: [
          "First see the known-good hashes: cat manifest.sha256",
          "Then hash the files: sha256sum personnel.db master.key roster.csv"
        ],
        onComplete: [
          "HQ: Compare each output hash against the manifest line for the same",
          "file. Two match. One does not."
        ]
      },
      {
        id: "m3s6", type: "answer", xp: 15,
        objective: "Identify the tampered file",
        prompt: "Which file's current hash does NOT match the signed manifest?",
        validate: (t) => /roster\.csv/i.test(t),
        accepted: "roster.csv",
        explain: [
          "Correct — roster.csv now hashes to e77d41f8... but the manifest records",
          "4b8a9137.... The intruder added a fake agent ('VANTABLACK', id 0666,",
          "clearance 5) at 03:12. LO 5.6.D: a changed hash proves a changed file,",
          "even when the file looks plausible."
        ],
        hints: ["Match each sha256sum output against its manifest line. Also check the file timestamps from ls -l — one was modified at 03:12."]
      },
      {
        id: "m3s7", type: "mcq", xp: 20,
        objective: "Choose an access control model",
        question: "NCDF wants vault access granted only under specific CONDITIONS: during operational hours and only from terminals inside the secure facility network. Which access control model implements this?",
        options: ["DAC", "MAC", "RBAC", "RuBAC"],
        answer: 3,
        explain: [
          "LO 5.2.C — Rule-Based Access Control (RuBAC) grants access based on",
          "conditions like time of day or network location. DAC lets owners decide,",
          "MAC uses clearance labels, RBAC assigns permissions to job roles. This",
          "exact distinction appears in the official AP sample questions.",
          "See `man access-control`."
        ],
        hints: ["Access depends on conditions (when/where), not on who owns the data or what role you hold."]
      },
      {
        id: "m3s8", type: "mcq", xp: 20,
        objective: "Explain the integrity property of hashes",
        question: "The intruder changed only ONE ROW of roster.csv, yet the file's entire hash changed completely. Which property of hash functions does this demonstrate, and why does it matter for security?",
        options: [
          "Collision resistance — two files can never share a hash",
          "Any change to the input, however small, produces a completely different hash — making tampering detectable",
          "Hashes are reversible, so the original row can be recovered from the old hash",
          "Longer files always produce longer hashes"
        ],
        answer: 1,
        explain: [
          "LO 5.6.D / EK on hashing — a hash is a fingerprint of the exact input:",
          "change one byte and the output changes unpredictably. That's what makes",
          "hash comparison a reliable tamper alarm. Hashes are one-way (never",
          "reversible) and always fixed-length regardless of input size."
        ],
        hints: ["One tiny edit → totally different fingerprint. What does that let defenders detect?"]
      }
    ],
    debrief: [
      "OPERATION VAULT — COMPLETE",
      "",
      "You read permission strings, wrote real chmod commands, verified file",
      "integrity with hashes, and matched a requirement to an access control",
      "model.",
      "",
      "Part C of the AP free-response question asks you to explain permission",
      "settings and WRITE chmod commands — you have now done both under",
      "field conditions."
    ]
  }
];

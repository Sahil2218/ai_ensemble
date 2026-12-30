/* AI Ensembles — 3D Anime Office (star layout)
   Plain static site, no build step. Three.js r128 (non-module) from CDN.
   Five department compartments sit on the five points of a star around a
   central CINEMA (rows of red seats facing a big screen). Every agent has
   their OWN workstation — own desk, own computer, own terminal — and agents
   talk to each other over the message bus: chat feed in the side panel +
   glowing packets that fly between terminals in the 3D scene. One ticket at
   a time, each stage worked by the full 3-agent team of that department:
   Product -> Engineering -> QA -> Review -> DevOps, then back to their
   cinema seats. Click an agent to open their terminal; Terminal view shows
   all 15 terminals Mission Control style. */
(function () {
  'use strict';

  /* ---------------- DOM ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var container = $('scene-container');
  var btnNew = $('btn-new-ticket');
  var btnReset = $('btn-reset');
  var form = $('ticket-form');
  var titleInput = $('ticket-title');
  var typeSelect = $('ticket-type');
  var queueList = $('queue-list');
  var agentList = $('agent-list');
  var chatList = $('chat-list');
  var chatCount = $('chat-count');
  var ticketCount = $('ticket-count');
  var currentTitle = $('current-title');
  var currentStatus = $('current-status');
  var progressFill = $('progress-fill');
  var progressLabel = $('progress-label');
  var stageLabel = $('stage-label');
  var officePill = $('office-state-pill');
  var webglError = $('webgl-error');
  var btnTerminalView = $('btn-terminal-view');
  var btnBackOffice = $('btn-back-office');
  var terminalView = $('terminal-view');
  var terminalGraph = $('terminal-graph');
  var terminalGrid = $('terminal-grid');
  var terminalLines = $('terminal-lines');
  var scenePanel = document.querySelector('.scene-panel');
  var overlay = $('terminal-overlay');
  var overlayBackdrop = $('terminal-backdrop');
  var terminalClose = $('terminal-close');
  var terminalTitle = $('terminal-title');
  var terminalPrompt = $('terminal-prompt');
  var terminalTask = $('terminal-task');
  var terminalLog = $('terminal-log');
  var terminalChatList = $('terminal-chat');
  var countWorking = $('count-working');
  var countWatching = $('count-watching');
  var countDrafts = $('count-drafts');

  function showWebGLError() {
    webglError.hidden = false;
    container.style.height = '220px';
  }

  if (typeof THREE === 'undefined') { showWebGLError(); return; }

  /* ---------------- Data ---------------- */
  // Star layout: five compartments on a circle (72 degrees apart), radius 10.5.
  // Each compartment faces the central lounge; rotY is computed from its position.
  var STAR_R = 10.5;
  var DEPTS = {
    Product:     { color: 0x3b82f6, css: '#3b82f6', pos: [0, -STAR_R] },
    Engineering: { color: 0x22c55e, css: '#22c55e', pos: [9.98, -3.24] },
    QA:          { color: 0xf97316, css: '#f97316', pos: [6.17, 8.5] },
    Review:      { color: 0xa855f7, css: '#a855f7', pos: [-6.17, 8.5] },
    DevOps:      { color: 0xef4444, css: '#ef4444', pos: [-9.98, -3.24] }
  };
  var DEPT_ORDER = ['Product', 'Engineering', 'QA', 'Review', 'DevOps'];
  // Local x of the three workstations inside a compartment.
  var WS_X = [-1.9, 0, 1.9];

  // 3 agents per department — 15 in total. One ticket, one 3-agent team per stage.
  var AGENT_DEFS = [
    { dept: 'Product',     name: 'Mira',  hair: 0x2b1a12 },
    { dept: 'Product',     name: 'Yuna',  hair: 0x111111 },
    { dept: 'Product',     name: 'Theo',  hair: 0x8a5a2b },
    { dept: 'Engineering', name: 'Kenji', hair: 0x3a2a1a },
    { dept: 'Engineering', name: 'Arjun', hair: 0xb5651d },
    { dept: 'Engineering', name: 'Zara',  hair: 0x222222 },
    { dept: 'QA',          name: 'Aiko',  hair: 0x111111 },
    { dept: 'QA',          name: 'Priya', hair: 0x6b3fa0 },
    { dept: 'QA',          name: 'Leo',   hair: 0x1f4d2e },
    { dept: 'Review',      name: 'Ren',   hair: 0x1a1a1a },
    { dept: 'Review',      name: 'Meera', hair: 0x4a2c14 },
    { dept: 'Review',      name: 'Anaya', hair: 0x7a1f1f },
    { dept: 'DevOps',      name: 'Sora',  hair: 0x222222 },
    { dept: 'DevOps',      name: 'Kabir', hair: 0xc0c0c0 },
    { dept: 'DevOps',      name: 'Nina',  hair: 0x3a3a3a }
  ];

  var STAGES = [
    { dept: 'Product',     status: 'In Product' },
    { dept: 'Engineering', status: 'In Development' },
    { dept: 'QA',          status: 'In QA' },
    { dept: 'Review',      status: 'In Review' },
    { dept: 'DevOps',      status: 'Deploying' }
  ];
  var WORK_MS = 4200; // time the 3-agent team spends "working" at their terminals

  // Scripted inter-terminal messages, sent while a stage is being worked.
  // {ticket} is replaced with the current ticket id.
  var CHAT_LINES = {
    Product: [
      { from: 'Mira',  to: 'Kenji', text: 'Spec is ready — {ticket} is broken into stories with acceptance criteria 📋' },
      { from: 'Yuna',  to: 'Kenji', text: '3 stories, 8 points. Edge cases are noted in the criteria.' },
      { from: 'Theo',  to: 'Mira',  text: 'Scope check passed — no creep. Handing over to Engineering.' }
    ],
    Engineering: [
      { from: 'Kenji', to: 'Mira',  text: 'Branch ensemble/{ticket} is up — starting implementation.' },
      { from: 'Zara',  to: 'Aiko',  text: 'PR draft open — I’ll ping you once CI is green.' },
      { from: 'Arjun', to: 'Kenji', text: 'Unit tests written alongside — coverage at 87% so far.' }
    ],
    QA: [
      { from: 'Aiko',  to: 'Ren',   text: 'Every acceptance criterion is green ✅ — ready for review.' },
      { from: 'Priya', to: 'Arjun', text: 'One edge case found — filed as a bug task, can you take a look?' },
      { from: 'Leo',   to: 'Aiko',  text: 'Browser checks passed on the staging build.' }
    ],
    Review: [
      { from: 'Ren',   to: 'Sora',  text: 'Approved — lint clean, no secrets. Good to merge on your go-ahead.' },
      { from: 'Meera', to: 'Kenji', text: 'Two naming nits — fixed in the PR, no re-review needed.' },
      { from: 'Anaya', to: 'Ren',   text: 'Security scan is clean — no vulnerable dependencies.' }
    ],
    DevOps: [
      { from: 'Sora',  to: 'Kabir', text: 'Staging is healthy — promoting to production.' },
      { from: 'Kabir', to: 'Mira',  text: '{ticket} is live 🚀 — release notes linked in Jira.' },
      { from: 'Nina',  to: 'Sora',  text: 'Monitors are green — zero errors in the first 5 minutes.' }
    ]
  };
  // Handoff sent when a stage finishes: current team lead -> next team lead.
  var HANDOFFS = {
    Product:     'Stories are ready — {ticket} is yours now.',
    Engineering: 'PR is open — over to QA.',
    QA:          'Tests pass — ready for your review.',
    Review:      'Approved — ship it.',
    DevOps:      '{ticket} is live in production 🎉'
  };

  var DEMO_TICKETS = [
    { id: 'AE-101', title: 'AI Ensembles Platform',      type: 'Epic',    status: 'Queued' },
    { id: 'AE-102', title: 'Jira auto-triage',            type: 'Feature', status: 'Queued' },
    { id: 'AE-103', title: 'Sync ticket status to board', type: 'Story',   status: 'Queued' },
    { id: 'AE-104', title: 'Write unit tests for triage', type: 'Task',    status: 'Queued' }
  ];

  var queue = DEMO_TICKETS.map(function (t) { return Object.assign({}, t); });
  var customCount = 0;
  var currentTicket = null;
  var currentStageIdx = 0;
  var busy = false;
  var workPhase = false;
  var workStart = 0;
  var stageAgents = []; // the 3-agent team working the current stage
  var chatTimers = [];
  var chatTotal = 0;
  var packets = []; // glowing message packets flying between terminals

  /* ---------------- Three.js setup ---------------- */
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch (e) {
    showWebGLError();
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  var scene = new THREE.Scene();
  scene.background = new THREE.Color(0x11131c);
  scene.fog = new THREE.Fog(0x11131c, 36, 70);

  var camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 200);

  // Simple custom orbit: drag to rotate, wheel to zoom (no OrbitControls in r128 non-module).
  var orbit = { theta: 0.55, phi: 1.02, radius: 21, target: new THREE.Vector3(0, 1, 0) };
  function applyCamera() {
    var sp = Math.sin(orbit.phi), cp = Math.cos(orbit.phi);
    camera.position.set(
      orbit.target.x + orbit.radius * sp * Math.sin(orbit.theta),
      orbit.target.y + orbit.radius * cp,
      orbit.target.z + orbit.radius * sp * Math.cos(orbit.theta)
    );
    camera.lookAt(orbit.target);
  }
  applyCamera();

  var dragging = false, lastX = 0, lastY = 0;
  renderer.domElement.addEventListener('mousedown', function (e) { dragging = true; lastX = e.clientX; lastY = e.clientY; });
  window.addEventListener('mouseup', function () { dragging = false; });
  window.addEventListener('mousemove', function (e) {
    if (!dragging) return;
    orbit.theta -= (e.clientX - lastX) * 0.005;
    orbit.phi = Math.max(0.3, Math.min(1.45, orbit.phi - (e.clientY - lastY) * 0.005));
    lastX = e.clientX; lastY = e.clientY;
    applyCamera();
  });
  renderer.domElement.addEventListener('wheel', function (e) {
    e.preventDefault();
    orbit.radius = Math.max(10, Math.min(34, orbit.radius * (1 + e.deltaY * 0.001)));
    applyCamera();
  }, { passive: false });
  // Touch: one-finger drag rotates.
  renderer.domElement.addEventListener('touchstart', function (e) { dragging = true; lastX = e.touches[0].clientX; lastY = e.touches[0].clientY; }, { passive: true });
  renderer.domElement.addEventListener('touchend', function () { dragging = false; }, { passive: true });
  renderer.domElement.addEventListener('touchmove', function (e) {
    if (!dragging) return;
    orbit.theta -= (e.touches[0].clientX - lastX) * 0.006;
    orbit.phi = Math.max(0.3, Math.min(1.45, orbit.phi - (e.touches[0].clientY - lastY) * 0.006));
    lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
    applyCamera();
  }, { passive: true });

  window.addEventListener('resize', function () {
    var w = container.clientWidth, h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  /* ---------------- Lights ---------------- */
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  var sun = new THREE.DirectionalLight(0xfff2e0, 0.9);
  sun.position.set(8, 14, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 18; sun.shadow.camera.bottom = -18;
  scene.add(sun);

  /* ---------------- Canvas texture helpers ---------------- */
  function canvasTexture(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function floorLabelTexture(name, cssColor) {
    return canvasTexture(512, 160, function (ctx, w, h) {
      ctx.fillStyle = cssColor;
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(6, 14, w - 12, h - 28, 26); } else { ctx.rect(6, 14, w - 12, h - 28); }
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 64px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name.toUpperCase(), w / 2, h / 2 + 2);
    });
  }

  function nameTagTexture(name, dept, cssColor) {
    return canvasTexture(320, 72, function (ctx, w, h) {
      ctx.fillStyle = 'rgba(8, 10, 18, 0.78)';
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(4, 6, w - 8, h - 12, 18); } else { ctx.rect(4, 6, w - 8, h - 12); }
      ctx.fill();
      ctx.fillStyle = cssColor;
      ctx.beginPath(); ctx.arc(34, h / 2, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 30px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(name + ' — ' + dept, 54, h / 2 + 1);
    });
  }

  // Each agent's own terminal screen: dark terminal with their prompt.
  function terminalTexture(agentName) {
    var user = agentName.toLowerCase();
    return canvasTexture(256, 176, function (ctx, w, h) {
      ctx.fillStyle = '#0b120b'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#1d2b1d'; ctx.fillRect(0, 0, w, 26);
      ctx.fillStyle = '#7ee2a8';
      ctx.font = 'bold 15px monospace';
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('● ' + user + ' — zsh', 10, 14);
      ctx.fillStyle = '#4ade80';
      ctx.font = '13px monospace';
      ctx.fillText(user + '@ensembles:~$ ./run.sh', 10, 48);
      ctx.fillText('✓ build ok · 42 tests passed', 10, 72);
      ctx.fillText(user + '@ensembles:~$ tail -f app.log', 10, 96);
      ctx.fillStyle = '#9aa3b8';
      ctx.fillText('… listening on :3000 ✓', 10, 120);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(user + '@ensembles:~$ █', 10, 148);
    });
  }

  // Speech bubble shown above an agent when they stand up for a ticket.
  function bubbleTexture() {
    return canvasTexture(512, 160, function (ctx, w, h) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      if (ctx.roundRect) { ctx.roundRect(8, 8, w - 16, h - 48, 26); } else { ctx.rect(8, 8, w - 16, h - 48); }
      ctx.fill();
      // Bubble tail pointing down at the agent.
      ctx.beginPath();
      ctx.moveTo(w / 2 - 18, h - 40);
      ctx.lineTo(w / 2 + 18, h - 40);
      ctx.lineTo(w / 2, h - 8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 44px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('At my desk, Sir', w / 2, h / 2 - 16);
    });
  }

  function wallTitleTexture() {
    return canvasTexture(1024, 128, function (ctx, w, h) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 84px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('AI  ENSEMBLES', w / 2, h / 2);
      ctx.fillStyle = '#6c8cff';
      ctx.fillRect(60, h - 22, w - 120, 6);
    });
  }

  /* ---------------- Room: round floor, star ring, central rug ---------------- */
  var floor = new THREE.Mesh(
    new THREE.CircleGeometry(15.5, 64),
    new THREE.MeshLambertMaterial({ color: 0x2a2f42 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Faint ring marking the star circle the compartments sit on.
  var ring = new THREE.Mesh(
    new THREE.RingGeometry(STAR_R - 0.08, STAR_R + 0.08, 96),
    new THREE.MeshBasicMaterial({ color: 0x6c8cff, transparent: true, opacity: 0.3, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.015, 0);
  scene.add(ring);

  // Deep-red round carpet under the cinema seating.
  var rug = new THREE.Mesh(
    new THREE.CircleGeometry(4.4, 48),
    new THREE.MeshLambertMaterial({ color: 0x402020 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.02, 1.8);
  rug.receiveShadow = true;
  scene.add(rug);

  function addBox(w, h, d, color, x, y, z, opts) {
    var m = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: color })
    );
    m.position.set(x, y, z);
    if (opts) {
      if (opts.cast) m.castShadow = true;
      if (opts.receive) m.receiveShadow = true;
      if (opts.ry) m.rotation.y = opts.ry;
    }
    scene.add(m);
    return m;
  }

  /* ---------------- Cinema: big screen + rows of red seats ---------------- */
  // The big screen shows a simple animated scene (sunset sky, drifting
  // clouds, rolling hills) — redrawn a few times a second, kept light.
  var cinemaScreen = (function () {
    var c = document.createElement('canvas');
    c.width = 1024; c.height = 512;
    var tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return { canvas: c, ctx: c.getContext('2d'), tex: tex };
  })();

  function drawScreenScene(t) {
    var ctx = cinemaScreen.ctx, w = 1024, h = 512;
    // Sunset sky.
    var grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#1b2a52');
    grad.addColorStop(0.6, '#e8734a');
    grad.addColorStop(1, '#f7c873');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Sun drifting across the sky.
    var sx = 512 + Math.sin(t * 0.12) * 260;
    var sy = 190 + Math.cos(t * 0.09) * 40;
    var sg = ctx.createRadialGradient(sx, sy, 10, sx, sy, 130);
    sg.addColorStop(0, 'rgba(255, 240, 180, 1)');
    sg.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sx, sy, 130, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath(); ctx.arc(sx, sy, 52, 0, Math.PI * 2); ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (var i = 0; i < 3; i++) {
      var cx = ((t * 22 * (i + 1) + i * 380) % 1150) - 80;
      var cy = 80 + i * 55;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 70, 22, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 45, cy + 8, 50, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rolling hills.
    ctx.fillStyle = '#2c4a3a';
    ctx.beginPath(); ctx.moveTo(0, 420);
    for (var x = 0; x <= w; x += 64) ctx.lineTo(x, 420 - Math.sin(x * 0.008 + 1) * 40);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    ctx.fillStyle = '#1d3327';
    ctx.beginPath(); ctx.moveTo(0, 470);
    for (var x2 = 0; x2 <= w; x2 += 64) ctx.lineTo(x2, 470 - Math.sin(x2 * 0.01 + 3) * 26);
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.fill();
    // Title card.
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('AI ENSEMBLES', w / 2, 300);
    ctx.font = '600 30px Arial, sans-serif';
    ctx.fillText('now showing  •  a film about teamwork', w / 2, 350);
    cinemaScreen.tex.needsUpdate = true;
  }
  drawScreenScene(0);

  var screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 3.6),
    new THREE.MeshBasicMaterial({ map: cinemaScreen.tex })
  );
  screenMesh.position.set(0, 2.1, -4.2);
  scene.add(screenMesh);
  // Screen frame + low stage in front of it.
  addBox(7.6, 4.0, 0.12, 0x0a0a0f, 0, 2.1, -4.28);
  screenMesh.position.z = -4.2; // frame sits behind the screen plane
  addBox(8.2, 0.25, 1.2, 0x14141c, 0, 0.12, -3.9); // stage

  // Wall title above the screen.
  var titlePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 1.1),
    new THREE.MeshBasicMaterial({ map: wallTitleTexture(), transparent: true })
  );
  titlePlane.position.set(0, 4.35, -4.3);
  scene.add(titlePlane);

  // Cinema seating: 3 rows x 5 red seats, all facing the screen (-z).
  // 15 seats in all — one for each agent.
  var seatSpots = [];
  [0.6, 2.0, 3.4].forEach(function (rz) {
    [-3.6, -1.8, 0, 1.8, 3.6].forEach(function (rx) {
      var seat = new THREE.Group();
      var base = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.5, 1.1),
        new THREE.MeshLambertMaterial({ color: 0x991b1b })
      );
      base.position.set(0, 0.25, 0);
      base.castShadow = true; base.receiveShadow = true;
      seat.add(base);
      var cushion = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.16, 1.0),
        new THREE.MeshLambertMaterial({ color: 0xb91c1c })
      );
      cushion.position.set(0, 0.56, 0);
      cushion.castShadow = true;
      seat.add(cushion);
      var backrest = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 1.1, 0.28),
        new THREE.MeshLambertMaterial({ color: 0x7f1d1d })
      );
      backrest.position.set(0, 1.0, 0.55);
      backrest.castShadow = true;
      seat.add(backrest);
      seat.position.set(rx, 0, rz);
      scene.add(seat);
      seatSpots.push(new THREE.Vector3(rx, 0.62, rz - 0.1));
    });
  });

  /* ---------------- Department compartments (star points) ---------------- */
  // Each compartment: low partitions, a rug, and THREE own workstations —
  // each agent gets their own desk, own computer (monitor + keyboard) and
  // own terminal screen. Divider panels give each workstation its own cubicle.
  var zones = {}; // dept -> { group, chairWorlds[3], terminalWorlds[3], deskFacingRotY }

  DEPT_ORDER.forEach(function (dept) {
    var cfg = DEPTS[dept];
    var g = new THREE.Group();
    var names = AGENT_DEFS.filter(function (d) { return d.dept === dept; })
                           .map(function (d) { return d.name; });

    // Rug
    var compRug = new THREE.Mesh(
      new THREE.PlaneGeometry(7.0, 4.8),
      new THREE.MeshLambertMaterial({ color: cfg.color, transparent: true, opacity: 0.22 })
    );
    compRug.rotation.x = -Math.PI / 2;
    compRug.position.set(0, 0.02, 1.0);
    compRug.receiveShadow = true;
    g.add(compRug);

    // Partitions: back wall + two side walls, with a dept-colour top rail.
    var partMat = new THREE.MeshLambertMaterial({ color: 0x232838 });
    var railMat = new THREE.MeshBasicMaterial({ color: cfg.color });
    function partBox(w, h, d, x, y, z, mat) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat || partMat);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
      g.add(m); return m;
    }
    partBox(6.6, 1.8, 0.12, 0, 0.9, -1.15);              // back wall
    partBox(0.12, 1.8, 4.3, -3.3, 0.9, 1.0);             // side walls
    partBox(0.12, 1.8, 4.3, 3.3, 0.9, 1.0);
    partBox(6.6, 0.09, 0.16, 0, 1.84, -1.15, railMat);   // colour rails
    partBox(0.16, 0.09, 4.3, -3.3, 1.84, 1.0, railMat);
    partBox(0.16, 0.09, 4.3, 3.3, 1.84, 1.0, railMat);

    // Three own workstations, side by side.
    WS_X.forEach(function (wx, wi) {
      // Own desk: top + legs
      var top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 1.3), new THREE.MeshLambertMaterial({ color: 0x3d4358 }));
      top.position.set(wx, 0.95, 0); top.castShadow = true; top.receiveShadow = true; g.add(top);
      [[-0.7, -0.5], [0.7, -0.5], [-0.7, 0.5], [0.7, 0.5]].forEach(function (p) {
        var leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), new THREE.MeshLambertMaterial({ color: 0x222636 }));
        leg.position.set(wx + p[0], 0.45, p[1]); g.add(leg);
      });

      // Own computer: monitor (screen faces the chair, +z local)
      var screen = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.6, 0.07),
        new THREE.MeshLambertMaterial({ color: 0x0d1017 })
      );
      screen.position.set(wx - 0.28, 1.55, -0.5); screen.castShadow = true; g.add(screen);
      var glow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.85, 0.5),
        new THREE.MeshBasicMaterial({ color: cfg.color })
      );
      glow.position.set(wx - 0.28, 1.55, -0.46); g.add(glow);
      var stand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.1), new THREE.MeshLambertMaterial({ color: 0x222636 }));
      stand.position.set(wx - 0.28, 1.22, -0.5); g.add(stand);

      // Own terminal: small screen with the agent's own prompt, beside the monitor.
      var term = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.46),
        new THREE.MeshBasicMaterial({ map: terminalTexture(names[wi]) })
      );
      term.position.set(wx + 0.58, 1.24, -0.42);
      term.rotation.x = -0.12;
      g.add(term);

      // Own keyboard
      var kb = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.05, 0.4), new THREE.MeshLambertMaterial({ color: 0x14161f }));
      kb.position.set(wx, 1.05, 0.08); g.add(kb);

      // Own chair (local z +1.3, facing the desk)
      var seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 0.95), new THREE.MeshLambertMaterial({ color: 0x2c3145 }));
      seat.position.set(wx, 0.55, 1.3); seat.castShadow = true; g.add(seat);
      var back = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.9, 0.12), new THREE.MeshLambertMaterial({ color: 0x2c3145 }));
      back.position.set(wx, 1.0, 1.75); back.castShadow = true; g.add(back);
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), new THREE.MeshLambertMaterial({ color: 0x1a1d29 }));
      post.position.set(wx, 0.28, 1.3); g.add(post);
    });

    // Divider panels between workstations — each agent's own cubicle.
    [-0.95, 0.95].forEach(function (dx) {
      var div = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.35, 1.6), new THREE.MeshLambertMaterial({ color: 0x2c3145 }));
      div.position.set(dx, 0.95, 0.25); div.castShadow = true; g.add(div);
    });

    // Floor label with the department name
    var label = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 1.12),
      new THREE.MeshBasicMaterial({ map: floorLabelTexture(dept, cfg.css), transparent: true })
    );
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, 0.035, 3.3);
    g.add(label);

    // Face the compartment toward the central lounge: local +z points at the centre.
    var rotY = Math.atan2(-cfg.pos[0], -cfg.pos[1]);
    g.position.set(cfg.pos[0], 0, cfg.pos[1]);
    g.rotation.y = rotY;
    scene.add(g);

    zones[dept] = { group: g, deskFacingRotY: rotY + Math.PI, chairWorlds: null, terminalWorlds: null };
  });

  scene.updateMatrixWorld(true);
  DEPT_ORDER.forEach(function (dept) {
    zones[dept].chairWorlds = WS_X.map(function (cx) {
      return zones[dept].group.localToWorld(new THREE.Vector3(cx, 0, 1.3));
    });
    zones[dept].terminalWorlds = WS_X.map(function (cx) {
      return zones[dept].group.localToWorld(new THREE.Vector3(cx, 1.5, -0.45));
    });
  });

  /* ---------------- Agents (anime-style humanoids) ---------------- */
  var agents = [];
  var agentsByDept = {};
  var agentsByName = {};
  DEPT_ORDER.forEach(function (d) { agentsByDept[d] = []; });

  function makeAgent(def, homePos, homeRotY) {
    var cfg = DEPTS[def.dept];
    var group = new THREE.Group();

    var skin = new THREE.MeshLambertMaterial({ color: 0xffd9b3 });
    var cloth = new THREE.MeshLambertMaterial({ color: cfg.color });
    var dark = new THREE.MeshLambertMaterial({ color: 0x1a1d29 });
    var hairMat = new THREE.MeshLambertMaterial({ color: def.hair });

    // Legs (hidden while seated)
    var legGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.5, 8);
    var legL = new THREE.Mesh(legGeo, dark); legL.position.set(-0.13, 0.25, 0);
    var legR = new THREE.Mesh(legGeo, dark); legR.position.set(0.13, 0.25, 0);
    group.add(legL); group.add(legR);

    // Body (cylinder)
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 0.8, 16), cloth);
    body.position.set(0, 0.85, 0); body.castShadow = true;
    group.add(body);

    // Arms on shoulder pivots (for typing / walking swing)
    function makeArm(side) {
      var pivot = new THREE.Group();
      pivot.position.set(0.32 * side, 1.18, 0);
      var geo = new THREE.CylinderGeometry(0.07, 0.06, 0.55, 8);
      geo.translate(0, -0.275, 0);
      var arm = new THREE.Mesh(geo, cloth);
      arm.castShadow = true;
      pivot.add(arm);
      group.add(pivot);
      return pivot;
    }
    var armL = makeArm(-1), armR = makeArm(1);

    // Head (sphere) + hair (flattened larger sphere, offset back) + fringe
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), skin);
    head.position.set(0, 1.5, 0); head.castShadow = true;
    group.add(head);
    var hair = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), hairMat);
    hair.scale.set(1.05, 0.8, 1.05);
    hair.position.set(0, 1.62, -0.06);
    group.add(hair);
    var fringe = new THREE.Mesh(new THREE.SphereGeometry(0.31, 20, 16), hairMat);
    fringe.scale.set(1.0, 0.55, 1.0);
    fringe.position.set(0, 1.66, 0.08);
    group.add(fringe);

    // Eyes: two small dark spheres on the face (+z side)
    var eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
    var eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    var eyeL = new THREE.Mesh(eyeGeo, eyeMat); eyeL.position.set(-0.11, 1.52, 0.27);
    var eyeR = new THREE.Mesh(eyeGeo, eyeMat); eyeR.position.set(0.11, 1.52, 0.27);
    group.add(eyeL); group.add(eyeR);

    // Speech bubble sprite ("At my desk, Sir") — hidden until the agent
    // stands up for a ticket.
    var bubble = new THREE.Sprite(new THREE.SpriteMaterial({
      map: bubbleTexture(),
      transparent: true, depthWrite: false
    }));
    bubble.scale.set(2.4, 0.72, 1);
    bubble.position.set(0, 2.55, 0);
    bubble.visible = false;
    group.add(bubble);

    // Floating name tag sprite
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: nameTagTexture(def.name, def.dept, cfg.css),
      transparent: true, depthWrite: false
    }));
    sprite.scale.set(1.7, 0.38, 1);
    sprite.position.set(0, 2.1, 0);
    group.add(sprite);

    group.position.copy(homePos);
    group.rotation.y = homeRotY;
    scene.add(group);

    var agent = {
      name: def.name, dept: def.dept, color: cfg.css,
      group: group, body: body, armL: armL, armR: armR,
      legL: legL, legR: legR, bubble: bubble,
      homePos: homePos.clone(), homeRotY: homeRotY,
      homeY: homePos.y,
      state: 'idle',           // idle | walking | working
      doing: 'Watching the film 🎬',
      onTicket: false,         // true while this agent is on a ticket
      log: [],                 // live terminal log lines
      messages: [],            // recent messages sent to / received from other agents
      paneLog: null,           // Mission Control pane log element (if built)
      paneEl: null,            // Mission Control pane element (if built)
      move: null,              // { pts, i, onDone }
      phase: Math.random() * Math.PI * 2,
      seatY: 0.1,              // y while seated at a desk
      terminalPos: null        // world pos of this agent's own terminal
    };
    group.userData.agent = agent;
    agents.push(agent);
    agentsByDept[def.dept].push(agent);
    agentsByName[def.name] = agent;
    return agent;
  }

  // Cinema seats (3 rows x 5), all facing the big screen.
  AGENT_DEFS.forEach(function (def, i) {
    makeAgent(def, seatSpots[i].clone(), Math.PI);
  });
  // Each agent's own terminal position (for message packets).
  agents.forEach(function (a) {
    var idx = agentsByDept[a.dept].indexOf(a);
    a.terminalPos = zones[a.dept].terminalWorlds[idx].clone();
  });
  // Seed each terminal with an idle line.
  agents.forEach(function (a) {
    addLog(a, 'settled into cinema seat — watching the film 🍿');
  });

  function lerpAngle(a, b, t) {
    var d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * t;
  }

  // Side-by-side walk lanes: the three agents of a team take offset lanes
  // (left, centre, right) so teams don't walk through each other.
  function laneVia(from, to, agent) {
    var mid = from.clone().lerp(to, 0.5);
    var idx = agentsByDept[agent.dept].indexOf(agent);
    var lane = (idx - 1) * 0.9; // -0.9, 0, +0.9
    mid.x = Math.max(-13, Math.min(13, mid.x + lane));
    mid.z = Math.max(-13, Math.min(13, mid.z));
    return mid;
  }

  function agentWalkTo(agent, target, onDone) {
    agent.state = 'walking';
    agent.onTicket = true;
    agent.doing = 'Walking to ' + agent.dept + ' desk 🚶';
    agent.legL.visible = true; agent.legR.visible = true;
    agent.group.position.y = 0;
    agent.bubble.visible = true; // "At my desk, Sir"
    addLog(agent, 'standing up — "At my desk, Sir" — heading to ' + agent.dept + ' desk');
    agent.move = {
      pts: [laneVia(agent.group.position, target, agent), target.clone()],
      i: 0,
      speed: 3.2,
      onDone: onDone
    };
    renderAgents();
  }

  function agentWalkHome(agent, onDone) {
    agent.state = 'walking';
    agent.onTicket = false;
    agent.doing = 'Heading back to my seat 🎬';
    agent.legL.visible = true; agent.legR.visible = true;
    agent.group.position.y = 0;
    addLog(agent, 'stage done — heading back to my cinema seat 🎬');
    agent.move = {
      pts: [laneVia(agent.group.position, agent.homePos, agent), agent.homePos.clone()],
      i: 0,
      speed: 3.2,
      onDone: function () {
        agent.group.position.copy(agent.homePos);
        agent.group.position.y = agent.homeY;
        agent.group.rotation.y = agent.homeRotY;
        agent.legL.visible = false; agent.legR.visible = false;
        agent.state = 'idle';
        agent.doing = 'Watching the film 🎬';
        renderAgents();
        if (onDone) onDone();
      }
    };
    renderAgents();
  }

  function agentSitAtDesk(agent) {
    agent.state = 'working';
    agent.group.position.y = agent.seatY;
    agent.group.rotation.y = zones[agent.dept].deskFacingRotY;
    agent.legL.visible = false; agent.legR.visible = false;
    agent.armL.rotation.x = -1.1;
    agent.armR.rotation.x = -1.1;
    addLog(agent, 'at my desk — terminal open, getting to work');
    // The speech bubble lingers a moment, then goes away.
    setTimeout(function () {
      if (agent.state === 'working') agent.bubble.visible = false;
    }, 1600);
    renderAgents();
  }

  /* ---------------- Agent chat (message bus) ---------------- */
  function chatTime() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function clearChatTimers() {
    chatTimers.forEach(function (id) { clearTimeout(id); });
    chatTimers = [];
  }

  function clearPackets() {
    packets.forEach(function (pk) { scene.remove(pk.mesh); });
    packets = [];
  }

  function resetChat() {
    clearChatTimers();
    clearPackets();
    chatTotal = 0;
    chatCount.textContent = '0';
    chatList.innerHTML = '';
    var li = document.createElement('li');
    li.className = 'chat-empty';
    li.id = 'chat-empty';
    li.textContent = 'No messages yet — start a ticket and watch the agents talk.';
    chatList.appendChild(li);
  }

  // A glowing packet flies from the sender's terminal to the receiver's.
  function spawnPacket(fromAgent, toAgent) {
    if (!fromAgent || !toAgent || !fromAgent.terminalPos || !toAgent.terminalPos) return;
    var mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 10, 10),
      new THREE.MeshBasicMaterial({ color: DEPTS[fromAgent.dept].color })
    );
    mesh.position.copy(fromAgent.terminalPos);
    scene.add(mesh);
    var dist = fromAgent.terminalPos.distanceTo(toAgent.terminalPos);
    packets.push({
      mesh: mesh,
      from: fromAgent.terminalPos.clone(),
      to: toAgent.terminalPos.clone(),
      t: 0,
      dur: Math.max(0.5, Math.min(1.6, dist / 9))
    });
  }

  // Send a message on the bus: chat feed row + packet between terminals.
  // fromName may be 'Orchestrator' (no terminal) and toName may be 'everyone'.
  function sendChat(fromName, toName, text) {
    var fromAgent = agentsByName[fromName] || null;
    var toAgent = agentsByName[toName] || null;
    if (fromAgent && toAgent) spawnPacket(fromAgent, toAgent);

    // Keep the message on both agents' own terminals.
    var msg = { from: fromName, to: toName, text: text, time: chatTime() };
    [fromAgent, toAgent].forEach(function (a) {
      if (!a) return;
      a.messages.push(msg);
      if (a.messages.length > 8) a.messages.shift();
    });
    if (fromAgent) addLog(fromAgent, '→ ' + toName + ': ' + text);

    var empty = document.getElementById('chat-empty');
    if (empty) empty.remove();

    var li = document.createElement('li');
    li.className = 'chat-row';
    var dotColor = fromAgent ? fromAgent.color : '#6c8cff';
    var initial = fromName === 'Orchestrator' ? '◆' : fromName.charAt(0);
    li.innerHTML =
      '<span class="chat-avatar" style="background:' + dotColor + '">' + initial + '</span>' +
      '<span class="chat-body"><span class="chat-head"></span><span class="chat-text"></span></span>' +
      '<span class="chat-time"></span>';
    li.querySelector('.chat-head').textContent = fromName + ' → ' + toName;
    li.querySelector('.chat-text').textContent = text;
    li.querySelector('.chat-time').textContent = chatTime();
    chatList.appendChild(li);
    while (chatList.children.length > 14) chatList.removeChild(chatList.firstChild);
    chatList.scrollTop = chatList.scrollHeight;
    chatTotal += 1;
    chatCount.textContent = String(chatTotal);
  }

  function scheduleStageChat(stage, ticket) {
    var lines = CHAT_LINES[stage.dept] || [];
    lines.forEach(function (line, k) {
      chatTimers.push(setTimeout(function () {
        sendChat(line.from, line.to, line.text.split('{ticket}').join(ticket.id));
      }, WORK_MS * (0.25 + 0.25 * k)));
    });
  }

  /* ---------------- Per-agent terminal logs + live counters ---------------- */
  // What each agent is doing at each stage of the ticket flow, for their
  // own terminal log. {ticket} is replaced with the current ticket id.
  var WORK_LINES = {
    Product: [
      'reading ticket {ticket} — drafting the spec',
      'breaking {ticket} into stories with acceptance criteria',
      'writing acceptance criteria — edge cases noted',
      'spec ready — handing over to Engineering'
    ],
    Engineering: [
      'git checkout -b ensemble/{ticket}',
      'implementing — writing unit tests alongside',
      'running unit tests… coverage at 87%',
      'PR draft open — waiting for CI to go green'
    ],
    QA: [
      'running acceptance tests for {ticket}',
      'checking edge cases on the staging build',
      'browser checks passed on staging',
      'every acceptance criterion is green ✅'
    ],
    Review: [
      'reviewing the PR — lint is clean',
      'security scan — no vulnerable dependencies',
      'two naming nits — fixed in the PR',
      'approved ✅ — good to merge'
    ],
    DevOps: [
      'staging is healthy — promoting to production',
      'deploying {ticket}…',
      'watching monitors — zero errors so far',
      'release is live 🚀 — notifying the team'
    ]
  };
  var IDLE_LINES = [
    'watching the film 🍿 — waiting for the next ticket',
    'idle — terminal on standby',
    'enjoying the film — popcorn break 🍿',
    'watching the film — ready when called',
    'idle — checking the queue, nothing yet'
  ];

  // Append a line to one agent's terminal log (and refresh any open view).
  function addLog(agent, text) {
    if (!agent) return;
    agent.log.push('[' + chatTime() + '] ' + text);
    if (agent.log.length > 40) agent.log.shift();
    updateTerminalPane(agent);
    if (openTerminalAgent === agent) renderTerminalOverlay(agent);
  }

  // Log what the working team is doing while a stage runs.
  function scheduleStageLogs(stage, ticket, team) {
    var lines = WORK_LINES[stage.dept] || [];
    lines.forEach(function (line, k) {
      chatTimers.push(setTimeout(function () {
        var agent = team[k % team.length];
        addLog(agent, line.split('{ticket}').join(ticket.id));
      }, WORK_MS * (0.15 + 0.25 * k)));
    });
  }

  // Idle agents show idle / watching lines every few seconds.
  setInterval(function () {
    if (busy) return;
    var idle = agents.filter(function (a) { return a.state === 'idle'; });
    if (!idle.length) return;
    var a = idle[Math.floor(Math.random() * idle.length)];
    addLog(a, IDLE_LINES[Math.floor(Math.random() * IDLE_LINES.length)]);
  }, 6000);

  // Live counters: working = agents on a ticket, watching = idle agents in
  // cinema seats, drafts = queued tickets waiting to start.
  function updateCounters() {
    var working = 0, watching = 0, drafts = 0;
    agents.forEach(function (a) {
      if (a.onTicket) working += 1;
      else if (a.state === 'idle') watching += 1;
    });
    queue.forEach(function (t) { if (t.status === 'Queued') drafts += 1; });
    countWorking.textContent = String(working);
    countWatching.textContent = String(watching);
    countDrafts.textContent = String(drafts);
  }

  /* ---------------- Ticket flow (one ticket at a time, 3-agent teams) ---------------- */
  function setBusy(b) {
    busy = b;
    btnNew.disabled = b;
  }

  function setProgress(frac) {
    var pct = Math.max(0, Math.min(100, Math.round(frac * 100)));
    progressFill.style.width = pct + '%';
    progressLabel.textContent = pct + '%';
  }

  function teamNames(team) {
    return team.map(function (a) { return a.name; }).join(' + ');
  }

  function startTicket(ticket) {
    if (busy) return;
    ticket.status = 'In Progress';
    currentTicket = ticket;
    currentStageIdx = 0;
    setBusy(true);
    currentTitle.textContent = ticket.id + ' — ' + ticket.title + '  (' + ticket.type + ')';
    sendChat('Orchestrator', agentsByDept.Product[0].name,
      'New ticket ' + ticket.id + ' — ' + ticket.title + '. Product team, it’s yours.');
    renderQueue();
    runStage();
  }

  function runStage() {
    if (!currentTicket) return;
    if (currentStageIdx >= STAGES.length) { finishTicket(); return; }
    var stage = STAGES[currentStageIdx];
    var team = agentsByDept[stage.dept].slice(); // 3-agent team per task
    stageAgents = team;
    stageLabel.textContent = stage.dept;
    stageLabel.classList.add('active');
    currentStatus.textContent = 'Status: ' + stage.status + ' — team: ' + teamNames(team);
    officePill.textContent = '🔨 In ' + stage.dept + ' — ' + currentTicket.title;
    var arrived = 0;
    var ticket = currentTicket;
    team.forEach(function (agent, i) {
      agent.doing = 'Walking to my terminal in ' + stage.dept + ' 🚶';
      agentWalkTo(agent, zones[stage.dept].chairWorlds[i], function () {
        agentSitAtDesk(agent);
        var mates = team.filter(function (a) { return a !== agent; }).map(function (a) { return a.name; }).join(' + ');
        agent.doing = 'Working on "' + ticket.title + '" with ' + mates + ' ⌨️';
        renderAgents();
        arrived += 1;
        if (arrived === team.length) {
          workPhase = true;
          workStart = performance.now();
          scheduleStageChat(stage, ticket);
          scheduleStageLogs(stage, ticket, team);
        }
      });
    });
    renderAgents();
  }

  function finishTicket() {
    currentTicket.status = 'Done';
    currentTicket = null;
    stageAgents = [];
    workPhase = false;
    setBusy(false);
    setProgress(0);
    stageLabel.textContent = 'Cinema time';
    stageLabel.classList.remove('active');
    currentTitle.textContent = 'No ticket in progress — agents are watching the film.';
    currentStatus.textContent = 'Status: Idle';
    officePill.textContent = '🎬 Idle — agents watching the film';
    renderQueue();
  }

  btnNew.addEventListener('click', function () {
    if (busy) return;
    var next = null;
    for (var i = 0; i < queue.length; i++) {
      if (queue[i].status === 'Queued') { next = queue[i]; break; }
    }
    if (!next) {
      currentStatus.textContent = 'Status: Queue is empty — add a ticket below.';
      return;
    }
    startTicket(next);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var title = titleInput.value.trim();
    if (!title) return;
    customCount += 1;
    queue.push({
      id: 'AE-' + (200 + customCount),
      title: title,
      type: typeSelect.value,
      status: 'Queued'
    });
    titleInput.value = '';
    renderQueue();
  });

  btnReset.addEventListener('click', function () {
    currentTicket = null;
    stageAgents = [];
    workPhase = false;
    setBusy(false);
    setProgress(0);
    stageLabel.textContent = 'Cinema time';
    stageLabel.classList.remove('active');
    currentTitle.textContent = 'No ticket in progress — agents are watching the film.';
    currentStatus.textContent = 'Status: Idle';
    officePill.textContent = '🎬 Idle — agents watching the film';
    queue = DEMO_TICKETS.map(function (t) { return Object.assign({}, t); });
    customCount = 0;
    resetChat();
    closeTerminal();
    terminalView.hidden = true;
    scenePanel.hidden = false;
    agents.forEach(function (a) {
      a.move = null;
      a.state = 'idle';
      a.onTicket = false;
      a.bubble.visible = false;
      a.doing = 'Watching the film 🎬';
      a.log = [];
      a.messages = [];
      addLog(a, 'settled into cinema seat — watching the film 🍿');
      a.group.position.copy(a.homePos);
      a.group.position.y = a.homeY;
      a.group.rotation.y = a.homeRotY;
      a.legL.visible = false; a.legR.visible = false;
      a.armL.rotation.x = 0; a.armR.rotation.x = 0;
    });
    renderQueue();
    renderAgents();
  });

  /* ---------------- Side panel rendering ---------------- */
  function renderQueue() {
    queueList.innerHTML = '';
    var queued = 0;
    queue.forEach(function (t) {
      if (t.status === 'Queued') queued += 1;
      var li = document.createElement('li');
      li.className = 'ticket-card' + (t.status === 'In Progress' ? ' active' : '') + (t.status === 'Done' ? ' done' : '');
      var badgeClass = 'badge-' + t.type.toLowerCase();
      li.innerHTML =
        '<div class="ticket-top">' +
          '<span class="ticket-id">' + t.id + '</span>' +
          '<span class="ticket-title"></span>' +
          '<span class="badge ' + badgeClass + '">' + t.type + '</span>' +
        '</div>' +
        '<div class="ticket-status">Status: <span class="status-pill' +
          (t.status === 'In Progress' ? ' in-progress' : t.status === 'Done' ? ' done' : '') +
          '">' + t.status + '</span></div>';
      li.querySelector('.ticket-title').textContent = t.title;
      if (t.status === 'Queued') {
        li.title = 'Click to start this ticket';
        li.addEventListener('click', function () { startTicket(t); });
      }
      queueList.appendChild(li);
    });
    if (queue.length === 0) {
      var empty = document.createElement('li');
      empty.className = 'empty-note';
      empty.textContent = 'Queue is empty — add a ticket below.';
      queueList.appendChild(empty);
    }
    ticketCount.textContent = String(queued);
    updateCounters();
  }

  function renderAgents() {
    agentList.innerHTML = '';
    agents.forEach(function (a) {
      var li = document.createElement('li');
      li.className = 'agent-row';
      li.title = 'Click to see ' + a.name + '’s terminal';
      li.style.cursor = 'pointer';
      li.addEventListener('click', function () { openTerminal(a); });
      li.innerHTML =
        '<span class="agent-avatar" style="background:' + a.color + '">' + a.name.charAt(0) + '</span>' +
        '<span class="agent-info"><span class="agent-name"></span><br><span class="agent-dept"></span></span>' +
        '<span class="agent-doing"></span>';
      li.querySelector('.agent-name').textContent = a.name;
      li.querySelector('.agent-dept').textContent = a.dept;
      li.querySelector('.agent-doing').textContent = a.doing;
      agentList.appendChild(li);
    });
    updateCounters();
  }

  /* ---------------- Agent terminal overlay (click an agent) ---------------- */
  var openTerminalAgent = null;

  function renderTerminalOverlay(agent) {
    terminalTitle.textContent = agent.name + ' — ' + agent.dept;
    terminalPrompt.textContent = agent.name.toLowerCase() + '@' + agent.dept.toLowerCase() + ':~$';
    terminalTask.textContent =
      (currentTicket && agent.onTicket ? currentTicket.id + ' — ' + currentTicket.title + ' · ' : '') +
      agent.doing;
    terminalLog.textContent = agent.log.length ? agent.log.join('\n') : 'No log lines yet.';
    terminalLog.scrollTop = terminalLog.scrollHeight;
    terminalChatList.innerHTML = '';
    if (!agent.messages.length) {
      var empty = document.createElement('li');
      empty.className = 'terminal-chat-empty';
      empty.textContent = 'No messages yet — start a ticket and watch the agents talk.';
      terminalChatList.appendChild(empty);
    } else {
      agent.messages.slice().reverse().forEach(function (m) {
        var li = document.createElement('li');
        var head = document.createElement('strong');
        head.textContent = m.from + ' → ' + m.to;
        var body = document.createElement('span');
        body.textContent = ' ' + m.text;
        var time = document.createElement('span');
        time.className = 'tc-time';
        time.textContent = m.time;
        li.appendChild(head);
        li.appendChild(body);
        li.appendChild(time);
        terminalChatList.appendChild(li);
      });
    }
  }

  function openTerminal(agent) {
    openTerminalAgent = agent;
    renderTerminalOverlay(agent);
    overlay.hidden = false;
  }

  function closeTerminal() {
    openTerminalAgent = null;
    overlay.hidden = true;
  }

  terminalClose.addEventListener('click', closeTerminal);
  overlayBackdrop.addEventListener('click', closeTerminal);
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !overlay.hidden) closeTerminal();
  });

  // Click an agent in the 3D scene to open their terminal. A drag (camera
  // rotate) is not a click: only a press-and-release in almost the same spot
  // counts. Clicking empty space closes an open terminal.
  var raycaster = new THREE.Raycaster();
  var mouseDownPos = null;
  renderer.domElement.addEventListener('mousedown', function (e) {
    mouseDownPos = [e.clientX, e.clientY];
  });
  renderer.domElement.addEventListener('mouseup', function (e) {
    if (!mouseDownPos) return;
    var dx = e.clientX - mouseDownPos[0], dy = e.clientY - mouseDownPos[1];
    mouseDownPos = null;
    if (dx * dx + dy * dy > 25) return; // it was a drag, not a click
    var rect = renderer.domElement.getBoundingClientRect();
    var mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(mouse, camera);
    var hits = raycaster.intersectObjects(agents.map(function (a) { return a.group; }), true);
    if (hits.length) {
      var obj = hits[0].object, agent = null;
      while (obj) {
        if (obj.userData && obj.userData.agent) { agent = obj.userData.agent; break; }
        obj = obj.parent;
      }
      if (agent) { openTerminal(agent); return; }
    }
    if (!overlay.hidden) closeTerminal();
  });

  /* ---------------- Mission Control terminal view (reel 2 style) ---------------- */
  function updateTerminalPane(agent) {
    if (!agent.paneLog) return;
    agent.paneLog.textContent = agent.log.length ? agent.log.slice(-6).join('\n') : '— idle —';
    agent.paneLog.scrollTop = agent.paneLog.scrollHeight;
  }

  function updateAllPanes() {
    agents.forEach(updateTerminalPane);
  }

  function buildTerminalView() {
    terminalGrid.innerHTML = '';
    agents.forEach(function (a) {
      var pane = document.createElement('div');
      pane.className = 'terminal-pane';
      pane.innerHTML =
        '<div class="terminal-pane-head"><span class="terminal-pane-dot" style="background:' + a.color + '"></span>' +
        '<span class="terminal-pane-name"></span><span class="terminal-pane-role"></span></div>' +
        '<pre class="terminal-pane-log"></pre>';
      pane.querySelector('.terminal-pane-name').textContent = a.name;
      pane.querySelector('.terminal-pane-role').textContent = a.dept;
      pane.addEventListener('click', function () { openTerminal(a); });
      terminalGrid.appendChild(pane);
      a.paneLog = pane.querySelector('.terminal-pane-log');
      a.paneEl = pane;
    });
    updateAllPanes();
    requestAnimationFrame(drawTerminalLines);
  }

  // Lines showing coordination: within each department the three terminals
  // are linked in a chain, and the five department leads are linked across.
  function drawTerminalLines() {
    if (terminalView.hidden) return;
    var gr = terminalGraph.getBoundingClientRect();
    terminalLines.setAttribute('width', gr.width);
    terminalLines.setAttribute('height', gr.height);
    var html = '';
    function center(el) {
      var r = el.getBoundingClientRect();
      return { x: r.left - gr.left + r.width / 2, y: r.top - gr.top + r.height / 2 };
    }
    function line(a, b, color) {
      html += '<line x1="' + a.x.toFixed(1) + '" y1="' + a.y.toFixed(1) +
        '" x2="' + b.x.toFixed(1) + '" y2="' + b.y.toFixed(1) +
        '" stroke="' + color + '" stroke-width="1.5" opacity="0.55"/>';
    }
    DEPT_ORDER.forEach(function (dept) {
      var team = agentsByDept[dept];
      line(center(team[0].paneEl), center(team[1].paneEl), team[0].color);
      line(center(team[1].paneEl), center(team[2].paneEl), team[0].color);
    });
    for (var i = 0; i < DEPT_ORDER.length - 1; i++) {
      line(
        center(agentsByDept[DEPT_ORDER[i]][0].paneEl),
        center(agentsByDept[DEPT_ORDER[i + 1]][0].paneEl),
        '#6c8cff'
      );
    }
    terminalLines.innerHTML = html;
  }

  btnTerminalView.addEventListener('click', function () {
    buildTerminalView();
    terminalView.hidden = false;
    scenePanel.hidden = true;
    closeTerminal();
    drawTerminalLines();
  });

  btnBackOffice.addEventListener('click', function () {
    terminalView.hidden = true;
    scenePanel.hidden = false;
  });

  window.addEventListener('resize', drawTerminalLines);

  /* ---------------- Animation loop ---------------- */
  var clock = new THREE.Clock();
  var lastScreenDraw = 0;

  function animate() {
    requestAnimationFrame(animate);
    var dt = Math.min(clock.getDelta(), 0.05);
    var t = clock.elapsedTime;

    // Redraw the cinema screen scene a few times a second (kept light).
    if (t - lastScreenDraw > 0.15) {
      lastScreenDraw = t;
      drawScreenScene(t);
    }

    agents.forEach(function (a) {
      if (a.state === 'idle') {
        // Gentle seat bob while watching the film.
        a.group.position.y = a.homeY + Math.sin(t * 1.6 + a.phase) * 0.03;
        a.armL.rotation.x = 0;
        a.armR.rotation.x = 0;
      } else if (a.state === 'walking' && a.move) {
        var target = a.move.pts[a.move.i];
        var dx = target.x - a.group.position.x;
        var dz = target.z - a.group.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        var step = a.move.speed * dt;
        if (dist <= Math.max(step, 0.05)) {
          a.group.position.x = target.x;
          a.group.position.z = target.z;
          a.move.i += 1;
          if (a.move.i >= a.move.pts.length) {
            var done = a.move.onDone;
            a.move = null;
            a.armL.rotation.x = 0; a.armR.rotation.x = 0;
            if (done) done();
          }
        } else {
          var nx = dx / dist, nz = dz / dist;
          a.group.position.x += nx * step;
          a.group.position.z += nz * step;
          a.group.position.y = Math.abs(Math.sin(t * 11 + a.phase)) * 0.06;
          a.group.rotation.y = lerpAngle(a.group.rotation.y, Math.atan2(nx, nz), 0.2);
          a.armL.rotation.x = Math.sin(t * 11 + a.phase) * 0.55;
          a.armR.rotation.x = -Math.sin(t * 11 + a.phase) * 0.55;
        }
      } else if (a.state === 'working') {
        // Typing: arms bob, body bobs slightly at the desk.
        a.armL.rotation.x = -1.05 + Math.sin(t * 13 + a.phase) * 0.18;
        a.armR.rotation.x = -1.05 + Math.cos(t * 13 + a.phase) * 0.18;
        a.group.position.y = a.seatY + Math.sin(t * 6 + a.phase) * 0.02;
      }
    });

    // Message packets flying between terminals.
    for (var pi = packets.length - 1; pi >= 0; pi--) {
      var pk = packets[pi];
      pk.t += dt / pk.dur;
      if (pk.t >= 1) {
        scene.remove(pk.mesh);
        packets.splice(pi, 1);
      } else {
        var px = pk.from.x + (pk.to.x - pk.from.x) * pk.t;
        var pz = pk.from.z + (pk.to.z - pk.from.z) * pk.t;
        var py = pk.from.y + (pk.to.y - pk.from.y) * pk.t + Math.sin(pk.t * Math.PI) * 1.4;
        pk.mesh.position.set(px, py, pz);
        var s = 1 + Math.sin(pk.t * Math.PI) * 0.6;
        pk.mesh.scale.set(s, s, s);
      }
    }

    // Work progress for the current stage (whole 3-agent team works together).
    if (workPhase && currentTicket && stageAgents.length) {
      var p = (performance.now() - workStart) / WORK_MS;
      if (p >= 1) {
        workPhase = false;
        setProgress((currentStageIdx + 1) / STAGES.length);
        var doneTeam = stageAgents.slice();
        var doneStage = STAGES[currentStageIdx];
        var ticket = currentTicket;
        stageAgents = [];
        currentStageIdx += 1;
        // Handoff message to the next department's team lead (or "done").
        var nextStage = STAGES[currentStageIdx];
        if (nextStage) {
          sendChat(doneTeam[0].name, agentsByDept[nextStage.dept][0].name,
            HANDOFFS[doneStage.dept].split('{ticket}').join(ticket.id));
        } else {
          sendChat(doneTeam[0].name, 'everyone',
            HANDOFFS[doneStage.dept].split('{ticket}').join(ticket.id));
        }
        var homeCount = 0;
        doneTeam.forEach(function (a) {
          agentWalkHome(a, function () {
            homeCount += 1;
            if (homeCount === doneTeam.length) runStage();
          });
        });
      } else {
        setProgress((currentStageIdx + p) / STAGES.length);
      }
    }

    renderer.render(scene, camera);
  }

  resetChat();
  renderQueue();
  renderAgents();
  animate();
})();

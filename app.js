/**
 * ZenTask AI — student planner
 * Screens: Focus (home), Tasks, Brief, Chat, Task Detail
 * Design: Stitch Lumina Academic / NeoStudy
 * AI: live via /api/chat (server-side keys). UI labels as Gemini.
 */
(() => {
  const STORAGE = "zentask_ai_tasks_v2";
  const CHAT_STORAGE = "zentask_ai_chat_v1";
  const STUDENT = "Student";

  const SYSTEM = `You are ZenTask AI, a calm academic coach for students.
Help with tasks, study plans, breakdowns, and focus. Be concise and practical.
When asked to produce tasks as JSON, return ONLY valid JSON arrays.`;

  /** @typedef {{id:string,title:string,notes:string,category:string,priority:string,dueDate:?string,isCompleted:boolean,createdAt:string,updatedAt:string,parentId:?string,isAiGenerated:boolean,estMinutes:number}} Task */

  /** @type {Task[]} */
  let tasks = [];
  /** @type {{role:'user'|'model',text:string}[]} */
  let chat = [];
  let view = "focus";
  let filter = "all";
  let selectedId = null;
  let busy = false;
  let briefing = "";
  let briefingAt = null;
  let apiStatus = { hasKey: false, keysConfigured: 0, model: "" };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const uid = () => crypto.randomUUID();

  function load() {
    try {
      tasks = JSON.parse(localStorage.getItem(STORAGE) || "[]");
      if (!Array.isArray(tasks)) tasks = [];
    } catch {
      tasks = [];
    }
    try {
      chat = JSON.parse(localStorage.getItem(CHAT_STORAGE) || "[]");
      if (!Array.isArray(chat)) chat = [];
    } catch {
      chat = [];
    }
  }

  function saveTasks() {
    localStorage.setItem(STORAGE, JSON.stringify(tasks));
  }

  function saveChat() {
    localStorage.setItem(CHAT_STORAGE, JSON.stringify(chat));
  }

  function openTasks() {
    return tasks.filter((t) => !t.isCompleted && !t.parentId);
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return "Good Morning";
    if (h < 17) return "Good Afternoon";
    return "Good Evening";
  }

  function label(s) {
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
  }

  function escapeHtml(s) {
    return String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function dueLabel(d) {
    if (!d) return "No due date";
    const today = new Date();
    const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const dd = new Date(d + "T00:00:00");
    const diff = Math.round((dd - t0) / 86400000);
    if (diff === 0) return "Due Today";
    if (diff === 1) return "Tomorrow";
    if (diff < 0) return `${Math.abs(diff)}d overdue`;
    return `Due in ${diff} days`;
  }

  function cognitiveLoad() {
    const open = openTasks();
    const weight = { urgent: 28, high: 20, medium: 12, low: 6 };
    let score = open.reduce((s, t) => s + (weight[t.priority] || 10), 0);
    score = Math.min(100, Math.max(8, score));
    let zone = "Light";
    if (score >= 40) zone = "Optimal Zone";
    if (score >= 75) zone = "Heavy";
    return { score, zone };
  }

  function progressPct() {
    const roots = tasks.filter((t) => !t.parentId);
    if (!roots.length) return 0;
    const done = roots.filter((t) => t.isCompleted).length;
    return Math.round((done / roots.length) * 100);
  }

  function setBusy(v) {
    busy = v;
    document.body.classList.toggle("is-busy", v);
    $$("[data-busy-disable]").forEach((el) => {
      el.disabled = v;
    });
  }

  async function refreshStatus() {
    try {
      const r = await fetch("/api/status");
      apiStatus = await r.json();
    } catch {
      apiStatus = { hasKey: false, keysConfigured: 0, model: "" };
    }
    const badge = $("#apiBadge");
    if (badge) {
      badge.textContent = apiStatus.hasKey
        ? `${apiStatus.keysConfigured} key(s) · Gemini`
        : "No API key";
      badge.classList.toggle("ok", !!apiStatus.hasKey);
    }
  }

  async function gemini(userText, system = SYSTEM) {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: system },
          { role: "user", content: userText },
        ],
        temperature: 0.45,
        max_tokens: 2048,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error?.message ||
          (typeof data?.error === "string" ? data.error : null) ||
          data?.message ||
          "Gemini request failed"
      );
    }
    const text =
      data?.choices?.[0]?.message?.content ||
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ||
      "";
    if (!String(text).trim()) throw new Error("Gemini returned an empty response.");
    return String(text).trim();
  }

  function stripJson(raw) {
    let t = raw.trim();
    if (t.startsWith("```")) {
      t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    }
    const start = t.indexOf("[");
    const end = t.lastIndexOf("]");
    if (start !== -1 && end > start) t = t.slice(start, end + 1);
    return t;
  }

  function parseProposed(raw) {
    const list = JSON.parse(stripJson(raw));
    if (!Array.isArray(list)) throw new Error("Unexpected JSON shape from AI.");
    const cats = ["homework", "exam", "project", "reading", "personal", "research", "writing", "admin"];
    const pris = ["low", "medium", "high", "urgent"];
    return list
      .map((item) => {
        let dueDate = null;
        if (typeof item.due_in_days === "number") {
          const d = new Date();
          d.setDate(d.getDate() + item.due_in_days);
          dueDate = d.toISOString().slice(0, 10);
        }
        const cat = String(item.category || "homework").toLowerCase();
        return {
          title: String(item.title || "").trim(),
          notes: String(item.notes || "").trim(),
          category: cats.includes(cat) ? cat : "homework",
          priority: pris.includes(String(item.priority || "").toLowerCase())
            ? String(item.priority).toLowerCase()
            : "medium",
          dueDate,
          estMinutes: Number(item.est_minutes) || 45,
        };
      })
      .filter((x) => x.title);
  }

  function addTasks(proposed, parentId = null) {
    const now = new Date().toISOString();
    const created = [];
    for (const p of proposed) {
      const t = {
        id: uid(),
        title: p.title,
        notes: p.notes || "",
        category: p.category || "homework",
        priority: p.priority || "medium",
        dueDate: p.dueDate || null,
        isCompleted: false,
        createdAt: now,
        updatedAt: now,
        parentId,
        isAiGenerated: true,
        estMinutes: p.estMinutes || 45,
      };
      tasks.push(t);
      created.push(t);
    }
    saveTasks();
    return created;
  }

  function createTask(fields) {
    const now = new Date().toISOString();
    const t = {
      id: uid(),
      title: fields.title.trim(),
      notes: (fields.notes || "").trim(),
      category: fields.category || "homework",
      priority: fields.priority || "medium",
      dueDate: fields.dueDate || null,
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
      parentId: fields.parentId || null,
      isAiGenerated: !!fields.isAiGenerated,
      estMinutes: fields.estMinutes || 45,
    };
    tasks.push(t);
    saveTasks();
    return t;
  }

  function updateTask(id, patch) {
    const i = tasks.findIndex((t) => t.id === id);
    if (i < 0) return;
    tasks[i] = { ...tasks[i], ...patch, updatedAt: new Date().toISOString() };
    saveTasks();
  }

  function deleteTask(id) {
    tasks = tasks.filter((t) => t.id !== id && t.parentId !== id);
    saveTasks();
    if (selectedId === id) {
      selectedId = null;
      view = "tasks";
    }
  }

  function subtasksOf(id) {
    return tasks.filter((t) => t.parentId === id);
  }

  function priorityTask() {
    const open = openTasks();
    const rank = { urgent: 4, high: 3, medium: 2, low: 1 };
    return [...open].sort((a, b) => {
      const pr = (rank[b.priority] || 0) - (rank[a.priority] || 0);
      if (pr) return pr;
      return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
    })[0];
  }

  function filteredTasks() {
    let list = tasks.filter((t) => !t.parentId);
    if (filter === "open") list = list.filter((t) => !t.isCompleted);
    if (filter === "done") list = list.filter((t) => t.isCompleted);
    if (["homework", "exam", "project", "reading", "personal", "research", "writing", "admin"].includes(filter)) {
      list = list.filter((t) => t.category === filter);
    }
    return list;
  }

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2400);
  }

  /* ---------- Render ---------- */

  function render() {
    $("#app").innerHTML = `
      ${renderHeader()}
      <main class="main-canvas">
        ${view === "focus" ? renderFocus() : ""}
        ${view === "tasks" ? renderTasks() : ""}
        ${view === "brief" ? renderBrief() : ""}
        ${view === "chat" ? renderChat() : ""}
        ${view === "detail" ? renderDetail() : ""}
      </main>
      ${view !== "detail" ? renderBottomNav() : ""}
      ${renderDialogs()}
    `;
    bind();
  }

  function navActive(name) {
    return view === name ? "nav-item active" : "nav-item";
  }

  function renderHeader() {
    if (view === "detail") {
      return `
      <header class="topbar">
        <button type="button" class="brand back-btn" data-action="back-tasks">
          <span class="material-symbols-outlined filled">arrow_back</span>
          <span class="title-md hide-sm">Back to Tasks</span>
        </button>
        <div class="brand-center">ZenTask AI</div>
        <div class="avatar" title="Settings" data-action="open-settings">SP</div>
      </header>`;
    }
    return `
    <header class="topbar">
      <div class="brand" data-action="nav" data-view="focus">
        <span class="material-symbols-outlined filled">bubble_chart</span>
        <h1>ZenTask AI</h1>
      </div>
      <nav class="desktop-nav">
        <a href="#" class="${view === "focus" ? "on" : ""}" data-action="nav" data-view="focus">Focus</a>
        <a href="#" class="${view === "tasks" ? "on" : ""}" data-action="nav" data-view="tasks">Tasks</a>
        <a href="#" class="${view === "brief" ? "on" : ""}" data-action="nav" data-view="brief">Brief</a>
        <a href="#" class="${view === "chat" ? "on" : ""}" data-action="nav" data-view="chat">Chat</a>
      </nav>
      <div class="top-right">
        <span id="apiBadge" class="api-badge ${apiStatus.hasKey ? "ok" : ""}">${
          apiStatus.hasKey
            ? `${apiStatus.keysConfigured} key(s) · Gemini`
            : "No API key"
        }</span>
        <div class="avatar" data-action="open-settings" title="Settings">SP</div>
      </div>
    </header>`;
  }

  function renderBottomNav() {
    return `
    <nav class="bottom-nav">
      <button type="button" class="${navActive("focus")}" data-action="nav" data-view="focus">
        <span class="material-symbols-outlined">target</span><span>Focus</span>
      </button>
      <button type="button" class="${navActive("tasks")}" data-action="nav" data-view="tasks">
        <span class="material-symbols-outlined ${view === "tasks" ? "filled" : ""}">list_alt</span><span>Tasks</span>
      </button>
      <button type="button" class="${navActive("brief")}" data-action="nav" data-view="brief">
        <span class="material-symbols-outlined">auto_awesome</span><span>Brief</span>
      </button>
      <button type="button" class="${navActive("chat")}" data-action="nav" data-view="chat">
        <span class="material-symbols-outlined ${view === "chat" ? "filled" : ""}">forum</span><span>Chat</span>
      </button>
    </nav>`;
  }

  function renderFocus() {
    const load = cognitiveLoad();
    const open = openTasks();
    const academic = open.filter((t) =>
      ["homework", "exam", "project", "reading", "research", "writing"].includes(t.category)
    );
    const logistics = open.filter((t) =>
      ["personal", "admin"].includes(t.category)
    );
    const other = open.filter(
      (t) => !academic.includes(t) && !logistics.includes(t)
    );
    const top = priorityTask();

    return `
    <div class="grid-12">
      <div class="col-8 stack">
        <div class="welcome">
          <h2 class="headline">${greeting()}, ${STUDENT}.</h2>
          <p class="muted">${open.length} open task${open.length === 1 ? "" : "s"} · cognitive load ${load.zone.toLowerCase()}</p>
        </div>

        <section class="glass card briefing relative">
          <div class="ai-pulse-ring"></div>
          <div class="row between z">
            <div class="row gap-sm primary">
              <span class="material-symbols-outlined filled">auto_awesome</span>
              <h3 class="title-md">AI Daily Briefing</h3>
            </div>
            <span class="chip soft">${briefingAt ? "Live Gemini" : "Tap refresh"}</span>
          </div>
          <p class="body-lg z" id="briefingText">${escapeHtml(
            briefing ||
              (top
                ? `Ready when you are. I recommend starting with “${top.title}” next.`
                : "Capture a few tasks, then refresh the briefing for a live Gemini plan.")
          )}</p>
          <div class="row gap z wrap">
            <button type="button" class="btn primary" data-action="refresh-brief" data-busy-disable>Refresh with Gemini</button>
            <button type="button" class="btn glass-btn" data-action="nav" data-view="tasks">Review Schedule</button>
            ${
              top
                ? `<button type="button" class="btn glass-btn" data-action="open-detail" data-id="${top.id}">Start Deep Work</button>`
                : ""
            }
          </div>
        </section>

        <div class="bento-2">
          <section class="glass card">
            <div class="row between mb">
              <h4 class="title-md">Academic Core</h4>
              <span class="material-symbols-outlined muted-icon">school</span>
            </div>
            <div class="stack-sm">
              ${
                academic.length
                  ? academic
                      .slice(0, 4)
                      .map((t) => miniTaskRow(t))
                      .join("")
                  : `<p class="muted">No academic tasks yet.</p>`
              }
              ${other
                .slice(0, 2)
                .map((t) => miniTaskRow(t))
                .join("")}
            </div>
          </section>
          <section class="glass card">
            <div class="row between mb">
              <h4 class="title-md">Logistics</h4>
              <span class="material-symbols-outlined muted-icon">inventory_2</span>
            </div>
            <div class="stack-sm">
              ${
                logistics.length
                  ? logistics
                      .slice(0, 4)
                      .map((t) => miniTaskRow(t))
                      .join("")
                  : `<p class="muted">Personal / admin tasks land here.</p>`
              }
            </div>
          </section>
        </div>
      </div>

      <div class="col-4 stack">
        <section class="glass card">
          <div class="neumorphic-input row gap-sm">
            <span class="material-symbols-outlined muted-icon">add</span>
            <input id="quickAdd" type="text" placeholder="Capture a thought..." />
            <button type="button" class="icon-round" data-action="quick-add" title="Add">
              <span class="material-symbols-outlined filled">arrow_upward</span>
            </button>
          </div>
          <p class="hint">Press Enter or ↑ — stored in localStorage</p>
        </section>
        <section class="glass card">
          <h4 class="title-md mb">Cognitive Load</h4>
          <div class="row end gap-sm">
            <span class="display primary">${load.score}%</span>
            <span class="label-sm muted pb">${load.zone}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${load.score}%"></div>
          </div>
        </section>
        <section class="glass card ambient">
          <p class="label-sm muted">Persistence</p>
          <p class="title-md">${tasks.length} total · ${open.length} open</p>
          <p class="muted small">Reload the page — tasks stay (Goal 2).</p>
        </section>
      </div>
    </div>`;
  }

  function miniTaskRow(t) {
    return `
    <div class="mini-task" data-action="open-detail" data-id="${t.id}">
      <button type="button" class="check ${t.isCompleted ? "on" : ""}" data-action="toggle" data-id="${t.id}" aria-label="Toggle"></button>
      <div>
        <p class="task-title">${escapeHtml(t.title)}</p>
        <p class="meta">${escapeHtml(dueLabel(t.dueDate))} · ${escapeHtml(label(t.category))}</p>
      </div>
    </div>`;
  }

  function renderTasks() {
    const list = filteredTasks();
    const top = priorityTask();
    const pct = progressPct();
    const r = 40;
    const c = 2 * Math.PI * r;
    const offset = c - (pct / 100) * c;

    return `
    <div class="page-inner stack-lg">
      <section class="row between wrap gap relative">
        <div class="ai-pulse-glow"></div>
        <div>
          <h2 class="headline">Morning Overview</h2>
          <p class="muted">AI prioritizes deep-work from your live task list.</p>
        </div>
        <button type="button" class="btn primary pill" data-action="open-new">
          <span class="material-symbols-outlined">add</span> New Task
        </button>
      </section>

      <section class="chips-row" role="tablist" aria-label="Task filters">
        ${chip("all", "All Tasks")}
        ${chip("homework", "Homework", "homework")}
        ${chip("exam", "Exam", "exam")}
        ${chip("project", "Project", "project")}
        ${chip("reading", "Reading", "reading")}
        ${chip("open", "Open")}
        ${chip("done", "Done")}
      </section>

      <section class="grid-12 tasks-grid">
        ${
          top
            ? `
        <article class="glass card col-8 priority-card" data-action="open-detail" data-id="${top.id}">
          <div class="row between mb">
            <span class="chip primary-soft"><span class="material-symbols-outlined sm">auto_awesome</span> AI Priority</span>
            <button type="button" class="icon-btn" data-action="toggle" data-id="${top.id}"><span class="material-symbols-outlined">more_horiz</span></button>
          </div>
          <h3 class="title-md mb-sm">${escapeHtml(top.title)}</h3>
          <p class="muted clamp-2">${escapeHtml(top.notes || "No notes yet.")}</p>
          <div class="row between mt-auto">
            <div class="row gap-md muted small">
              <span class="row gap-xs"><span class="material-symbols-outlined sm">schedule</span>${top.estMinutes || 45} min</span>
              <span class="row gap-xs"><span class="material-symbols-outlined sm">bolt</span>${escapeHtml(label(top.priority))}</span>
            </div>
            <button type="button" class="play-btn" data-action="open-detail" data-id="${top.id}">
              <span class="material-symbols-outlined filled">play_arrow</span>
            </button>
          </div>
        </article>`
            : `<article class="glass card col-8"><p class="muted">Add a task to see AI priority.</p></article>`
        }

        <aside class="glass card col-4 center-col">
          <div class="row between w-full mb">
            <h3 class="label-sm muted">Daily Flow</h3>
            <span class="material-symbols-outlined muted-icon">insights</span>
          </div>
          <div class="ring">
            <svg viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="${r}" fill="none" stroke="#e4e1ed" stroke-width="8"/>
              <circle cx="50" cy="50" r="${r}" fill="none" stroke="#4648d4" stroke-width="8"
                stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${offset}"
                transform="rotate(-90 50 50)"/>
            </svg>
            <span class="ring-label">${pct}%</span>
          </div>
          <p class="muted center small">${openTasks().length} open · ${tasks.filter((t) => t.isCompleted).length} done</p>
        </aside>

        ${list
          .map(
            (t) => `
        <article class="glass card col-4 task-card ${t.isCompleted ? "done" : ""}">
          <div class="row between mb">
            <span class="dot ${t.category}"></span>
            <button type="button" class="icon-btn ${t.isCompleted ? "primary" : ""}" data-action="toggle" data-id="${t.id}">
              <span class="material-symbols-outlined ${t.isCompleted ? "filled" : ""}">check_circle</span>
            </button>
          </div>
          <h4 class="task-card-title ${t.isCompleted ? "strike" : ""}" data-action="open-detail" data-id="${t.id}">${escapeHtml(t.title)}</h4>
          <p class="muted small clamp-2">${escapeHtml(t.notes || label(t.category))}</p>
          <div class="row between mt-auto muted small">
            <span>${escapeHtml(dueLabel(t.dueDate))}</span>
            ${t.isAiGenerated ? `<span class="chip ai">AI</span>` : ""}
          </div>
        </article>`
          )
          .join("")}
      </section>
    </div>`;
  }

  function chip(id, text, colorKey = "") {
    const active = filter === id ? "active" : "inactive";
    const swatch = colorKey
      ? `<span class="chip-swatch chip-swatch--${colorKey}" aria-hidden="true"></span>`
      : "";
    return `<button type="button" class="chip-filter ${active}" data-action="filter" data-filter="${id}">${swatch}<span class="chip-label">${text}</span></button>`;
  }

  function renderBrief() {
    return `
    <div class="page-inner narrow stack">
      <section class="glass card briefing relative">
        <div class="ai-pulse-ring"></div>
        <div class="row between z">
          <div class="row gap-sm primary">
            <span class="material-symbols-outlined filled">auto_awesome</span>
            <h2 class="title-md">Study Brief</h2>
          </div>
          <button type="button" class="btn primary" data-action="refresh-brief" data-busy-disable>Generate</button>
        </div>
        <div class="body-lg z pre" id="briefPanel">${escapeHtml(
          briefing || "Generate a live study brief from your open tasks via Gemini."
        )}</div>
      </section>
      <section class="glass card">
        <h3 class="title-md mb">Natural-language capture</h3>
        <p class="muted small mb">Describe your week — Gemini creates real tasks (saved locally).</p>
        <textarea id="nlInput" class="field" rows="4" placeholder="Calc midterm Friday, history essay Monday, read bio ch.6 tonight…"></textarea>
        <button type="button" class="btn primary mt" data-action="nl-tasks" data-busy-disable>Create tasks with Gemini</button>
      </section>
    </div>`;
  }

  function renderChat() {
    const messages =
      chat.length === 0
        ? [
            {
              role: "model",
              text: "Hello. How can I assist you with your focus session today?",
            },
          ]
        : chat;

    return `
    <div class="chat-layout">
      <div class="chat-scroll" id="chatScroll">
        <div class="date-chip">Today</div>
        ${messages
          .map((m) =>
            m.role === "user"
              ? `<div class="msg user"><div class="bubble neo">${escapeHtml(m.text)}</div></div>`
              : `<div class="msg ai">
                  <div class="ai-avatar"><span class="material-symbols-outlined filled">bubble_chart</span></div>
                  <div class="bubble glass">${escapeHtml(m.text)}</div>
                </div>`
          )
          .join("")}
        ${
          busy
            ? `<div class="msg ai is-typing">
                <div class="ai-avatar"><span class="material-symbols-outlined filled">bubble_chart</span></div>
                <div class="bubble glass typing"><span></span><span></span><span></span></div>
              </div>`
            : ""
        }
      </div>
      <div class="chat-input glass">
        <button type="button" class="icon-btn" data-action="open-new" title="New task"><span class="material-symbols-outlined">add_circle</span></button>
        <input id="chatInput" type="text" placeholder="Type your message..." />
        <button type="button" class="send-btn" data-action="send-chat" data-busy-disable>
          <span class="material-symbols-outlined filled">send</span>
        </button>
      </div>
    </div>`;
  }

  function renderDetail() {
    const t = tasks.find((x) => x.id === selectedId);
    if (!t) {
      return `<div class="page-inner"><p class="muted">Task not found.</p></div>`;
    }
    const subs = subtasksOf(t.id);
    const doneSubs = subs.filter((s) => s.isCompleted).length;
    const pct = subs.length ? Math.round((doneSubs / subs.length) * 100) : t.isCompleted ? 100 : 15;

    return `
    <div class="page-inner stack-lg detail">
      <section>
        <div class="row gap wrap mb">
          <span class="chip primary-soft">${escapeHtml(label(t.category))}</span>
          <span class="chip soft">${escapeHtml(dueLabel(t.dueDate))}</span>
          ${t.isAiGenerated ? `<span class="chip ai">AI</span>` : ""}
        </div>
        <h1 class="display-sm">${escapeHtml(t.title)}</h1>
        <p class="body-lg muted">${escapeHtml(t.notes || "No description yet.")}</p>
      </section>

      <section class="meta-grid">
        <div class="neo-cell">
          <span class="material-symbols-outlined filled primary">schedule</span>
          <span class="label-sm muted">Est. Time</span>
          <span class="title-md">${t.estMinutes || 45} min</span>
        </div>
        <div class="neo-cell">
          <span class="material-symbols-outlined filled primary">local_library</span>
          <span class="label-sm muted">Priority</span>
          <span class="title-md">${escapeHtml(label(t.priority))}</span>
        </div>
        <div class="neo-cell">
          <span class="material-symbols-outlined filled primary">bar_chart</span>
          <span class="label-sm muted">Progress</span>
          <span class="title-md">${pct}%</span>
        </div>
        <div class="neo-cell">
          <span class="material-symbols-outlined filled primary">category</span>
          <span class="label-sm muted">Status</span>
          <span class="title-md">${t.isCompleted ? "Done" : "Open"}</span>
        </div>
      </section>

      <section class="glass card relative breakdown">
        <div class="ai-pulse-bg"></div>
        <div class="row between wrap gap mb border-b">
          <div class="row gap-sm">
            <div class="ai-avatar"><span class="material-symbols-outlined filled">auto_awesome</span></div>
            <h2 class="title-md">AI Strategic Breakdown</h2>
          </div>
          <div class="row gap-sm">
            <button type="button" class="btn primary pill" data-action="breakdown" data-id="${t.id}" data-busy-disable>Regenerate Strategy</button>
            <button type="button" class="btn glass-btn pill" data-action="tips" data-id="${t.id}" data-busy-disable>Study tips</button>
          </div>
        </div>
        <div class="stack" id="subList">
          ${
            subs.length
              ? subs
                  .map(
                    (s) => `
            <div class="sub-row ${s.isCompleted ? "done" : ""}">
              <button type="button" class="sub-check ${s.isCompleted ? "on" : ""}" data-action="toggle" data-id="${s.id}">
                <span class="material-symbols-outlined filled">${s.isCompleted ? "check" : "play_arrow"}</span>
              </button>
              <div class="flex-1">
                <h3 class="${s.isCompleted ? "strike muted" : ""}">${escapeHtml(s.title)}</h3>
                <p class="muted small">${escapeHtml(s.notes || "")}</p>
              </div>
              <span class="label-sm muted">${s.estMinutes || 30}m</span>
            </div>`
                  )
                  .join("")
              : `<p class="muted">No subtasks yet. Tap “Regenerate Strategy” for a live Gemini breakdown.</p>`
          }
        </div>
      </section>

      <div class="row gap wrap">
        <button type="button" class="btn glass-btn" data-action="edit-task" data-id="${t.id}">Edit</button>
        <button type="button" class="btn glass-btn" data-action="toggle" data-id="${t.id}">${t.isCompleted ? "Mark open" : "Mark done"}</button>
        <button type="button" class="btn danger-ghost" data-action="delete" data-id="${t.id}">Delete</button>
      </div>
    </div>`;
  }

  function renderDialogs() {
    return `
    <dialog id="dlgTask" class="dlg">
      <form method="dialog" id="taskForm" class="dlg-body">
        <h2 id="taskDlgTitle">New task</h2>
        <input type="hidden" id="taskId" />
        <label>Title</label>
        <input id="taskTitle" class="field" required placeholder="Draft thesis intro" />
        <label>Notes</label>
        <textarea id="taskNotes" class="field" rows="3"></textarea>
        <div class="row-2">
          <div>
            <label>Category</label>
            <select id="taskCategory" class="field">
              <option value="homework">Homework</option>
              <option value="exam">Exam</option>
              <option value="project">Project</option>
              <option value="reading">Reading</option>
              <option value="research">Research</option>
              <option value="writing">Writing</option>
              <option value="personal">Personal</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div>
            <label>Priority</label>
            <select id="taskPriority" class="field">
              <option value="low">Low</option>
              <option value="medium" selected>Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
        </div>
        <label>Due date</label>
        <input type="date" id="taskDue" class="field" />
        <div class="dlg-actions">
          <button type="button" class="btn glass-btn" data-action="close-task">Cancel</button>
          <button type="submit" class="btn primary">Save</button>
        </div>
      </form>
    </dialog>

    <dialog id="dlgSettings" class="dlg">
      <div class="dlg-body">
        <h2>Settings &amp; API keys</h2>
        <p class="muted small">Gemini API is configured on the server via <code>.env</code> (not exposed in the browser). Restart the server after changing keys.</p>
        <pre class="code-block"># Server .env (do not put keys in the browser)
GEMINI_API_KEY=...
# (wired server-side)</pre>
        <p class="muted small">Status: <strong id="settingsStatus">${
          apiStatus.hasKey
            ? `${apiStatus.keysConfigured} key(s) loaded · Gemini ready`
            : "No API key — add key in server .env and restart"
        }</strong></p>
        <p class="muted small">Tasks in localStorage: ${tasks.length}</p>
        <div class="dlg-actions">
          <button type="button" class="btn glass-btn" data-action="clear-done">Clear completed</button>
          <button type="button" class="btn primary" data-action="close-settings">Close</button>
        </div>
      </div>
    </dialog>

    <dialog id="dlgText" class="dlg">
      <div class="dlg-body">
        <h2 id="textTitle">Result</h2>
        <div class="pre" id="textBody"></div>
        <div class="dlg-actions">
          <button type="button" class="btn primary" data-action="close-text">Done</button>
        </div>
      </div>
    </dialog>`;
  }

  /* ---------- Events ---------- */

  function bind() {
    $$("[data-action]").forEach((el) => {
      el.addEventListener("click", onAction);
    });

    const qa = $("#quickAdd");
    if (qa) {
      qa.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          doQuickAdd();
        }
      });
    }

    const chatInput = $("#chatInput");
    if (chatInput) {
      chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          sendChat();
        }
      });
      setTimeout(() => {
        const sc = $("#chatScroll");
        if (sc) sc.scrollTop = sc.scrollHeight;
      }, 0);
    }

    const form = $("#taskForm");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const id = $("#taskId").value;
        const payload = {
          title: $("#taskTitle").value,
          notes: $("#taskNotes").value,
          category: $("#taskCategory").value,
          priority: $("#taskPriority").value,
          dueDate: $("#taskDue").value || null,
        };
        if (!payload.title.trim()) return;
        if (id) updateTask(id, payload);
        else createTask(payload);
        $("#dlgTask").close();
        render();
        toast(id ? "Task updated" : "Task created");
      });
    }
  }

  async function onAction(e) {
    const el = e.currentTarget;
    const action = el.dataset.action;
    const id = el.dataset.id;
    e.stopPropagation();

    if (action === "nav") {
      view = el.dataset.view;
      selectedId = null;
      render();
      return;
    }
    if (action === "back-tasks") {
      view = "tasks";
      selectedId = null;
      render();
      return;
    }
    if (action === "filter") {
      filter = el.dataset.filter;
      render();
      return;
    }
    if (action === "open-detail") {
      selectedId = id;
      view = "detail";
      render();
      return;
    }
    if (action === "toggle") {
      e.preventDefault();
      const t = tasks.find((x) => x.id === id);
      if (!t) return;
      updateTask(id, { isCompleted: !t.isCompleted });
      render();
      return;
    }
    if (action === "delete") {
      if (confirm("Delete this task and its subtasks?")) {
        deleteTask(id);
        render();
      }
      return;
    }
    if (action === "open-new") {
      openTaskDlg();
      return;
    }
    if (action === "edit-task") {
      openTaskDlg(tasks.find((x) => x.id === id));
      return;
    }
    if (action === "close-task") {
      $("#dlgTask")?.close();
      return;
    }
    if (action === "open-settings") {
      await refreshStatus();
      $("#dlgSettings")?.showModal();
      const st = $("#settingsStatus");
      if (st) {
        st.textContent = apiStatus.hasKey
          ? `${apiStatus.keysConfigured} key(s) loaded · Gemini ready`
          : "No API key — add key in server .env and restart";
      }
      return;
    }
    if (action === "close-settings") {
      $("#dlgSettings")?.close();
      return;
    }
    if (action === "close-text") {
      $("#dlgText")?.close();
      return;
    }
    if (action === "clear-done") {
      tasks = tasks.filter((t) => !t.isCompleted);
      saveTasks();
      render();
      toast("Cleared completed");
      return;
    }
    if (action === "quick-add") {
      doQuickAdd();
      return;
    }
    if (action === "refresh-brief") {
      await doBrief();
      return;
    }
    if (action === "nl-tasks") {
      await doNlTasks();
      return;
    }
    if (action === "breakdown") {
      await doBreakdown(id);
      return;
    }
    if (action === "tips") {
      await doTips(id);
      return;
    }
    if (action === "send-chat") {
      await sendChat();
    }
  }

  function openTaskDlg(task) {
    $("#taskDlgTitle").textContent = task ? "Edit task" : "New task";
    $("#taskId").value = task?.id || "";
    $("#taskTitle").value = task?.title || "";
    $("#taskNotes").value = task?.notes || "";
    $("#taskCategory").value = task?.category || "homework";
    $("#taskPriority").value = task?.priority || "medium";
    $("#taskDue").value = task?.dueDate || "";
    $("#dlgTask").showModal();
  }

  function doQuickAdd() {
    const input = $("#quickAdd");
    const title = (input?.value || "").trim();
    if (!title) return;
    createTask({ title });
    render();
    toast("Task captured");
  }

  async function doBrief() {
    try {
      setBusy(true);
      const open = openTasks();
      const lines = open
        .slice(0, 20)
        .map(
          (t) =>
            `- [${t.priority}] ${t.category}: ${t.title}${t.dueDate ? ` (due ${t.dueDate})` : ""}`
        )
        .join("\n");
      briefing = await gemini(
        open.length
          ? `Write a short daily briefing (under 140 words) for a student. Recommend what to do first and why. Tasks:\n${lines}`
          : `Write a short encouraging daily study briefing for a student with an empty task list. Suggest how to plan the day.`
      );
      briefingAt = new Date().toISOString();
      render();
      toast("Briefing updated via Gemini");
    } catch (err) {
      alert(err.message || String(err));
      setBusy(false);
    }
  }

  async function doNlTasks() {
    const text = ($("#nlInput")?.value || "").trim();
    if (!text) return;
    try {
      setBusy(true);
      const raw = await gemini(`Convert the student's message into a JSON array of tasks.
Return ONLY valid JSON (no markdown).
Each item: {"title":string,"notes":string,"category":"homework"|"exam"|"project"|"reading"|"personal"|"research"|"writing"|"admin","priority":"low"|"medium"|"high"|"urgent","due_in_days":number|null,"est_minutes":number}
Message:
"""${text}"""`);
      const proposed = parseProposed(raw);
      if (!proposed.length) throw new Error("No tasks returned.");
      addTasks(proposed);
      if ($("#nlInput")) $("#nlInput").value = "";
      view = "tasks";
      render();
      toast(`Gemini added ${proposed.length} task(s)`);
    } catch (err) {
      alert(err.message || String(err));
      setBusy(false);
    }
  }

  async function doBreakdown(id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    try {
      setBusy(true);
      const raw = await gemini(`Break this student task into 3-6 concrete subtasks.
Return ONLY a JSON array:
{"title":string,"notes":string,"category":string,"priority":string,"due_in_days":number|null,"est_minutes":number}
Parent: ${t.title}
Notes: ${t.notes}
Category: ${t.category}
Priority: ${t.priority}
Due: ${t.dueDate || "not set"}`);
      const proposed = parseProposed(raw);
      // remove old AI subtasks for clean regenerate
      tasks = tasks.filter((x) => !(x.parentId === id && x.isAiGenerated));
      addTasks(proposed, id);
      render();
      toast(`Added ${proposed.length} subtasks`);
    } catch (err) {
      alert(err.message || String(err));
      setBusy(false);
    }
  }

  async function doTips(id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    try {
      setBusy(true);
      const tips = await gemini(
        `Give 4-6 practical study tips for this task. Under 180 words.\nTask: ${t.title}\nNotes: ${t.notes}\nCategory: ${t.category}`
      );
      setBusy(false);
      $("#textTitle").textContent = `Study tips · ${t.title}`;
      $("#textBody").textContent = tips;
      $("#dlgText").showModal();
    } catch (err) {
      alert(err.message || String(err));
      setBusy(false);
    }
  }

  async function sendChat() {
    const input = $("#chatInput");
    const text = (input?.value || "").trim();
    if (!text || busy) return;
    chat.push({ role: "user", text });
    saveChat();
    input.value = "";
    render();
    try {
      setBusy(true);
      render();
      const open = openTasks()
        .slice(0, 12)
        .map((t) => `- ${t.title} [${t.priority}]`)
        .join("\n");
      const reply = await gemini(
        `Student open tasks:\n${open || "(none)"}\n\nStudent message:\n${text}`
      );
      chat.push({ role: "model", text: reply });
      saveChat();
      setBusy(false);
      render();
    } catch (err) {
      chat.push({ role: "model", text: `Error: ${err.message || err}` });
      saveChat();
      setBusy(false);
      render();
    }
  }

  /* boot */
  load();
  refreshStatus().finally(() => {
    render();
  });
})();

import { strFromU8, unzipSync } from "./vendor/fflate.js";

const STORAGE_KEY = "qingjian.reader.real-data.v1";
const MAX_BOOK_CHARS = 900000;

const navItems = [
  { id: "shelf", icon: "▦", label: "书架" },
  { id: "discover", icon: "✦", label: "动态" },
  { id: "store", icon: "＋", label: "导入" },
  { id: "rank", icon: "↟", label: "统计" },
  { id: "notes", icon: "⌁", label: "笔记" },
  { id: "profile", icon: "◌", label: "我的" }
];

const colors = [
  "linear-gradient(145deg,#1b7868,#163f3a)",
  "linear-gradient(145deg,#c49a43,#75572c)",
  "linear-gradient(145deg,#d66b57,#8a352c)",
  "linear-gradient(145deg,#3a7cc9,#1c426c)",
  "linear-gradient(145deg,#80936b,#42513a)",
  "linear-gradient(145deg,#3f4450,#171a21)",
  "linear-gradient(145deg,#3f9f9a,#23636b)",
  "linear-gradient(145deg,#d5a25a,#946033)"
];

let activeView = "shelf";
let readerFont = 20;
let activeBookId = null;
let searchValue = "";
let readerHistoryId = 0;
let appState = loadState();

const navList = document.querySelector("#navList");
const contentPane = document.querySelector("#contentPane");
const rightRail = document.querySelector("#rightRail");
const searchInput = document.querySelector("#searchInput");
const readerOverlay = document.querySelector("#readerOverlay");
const readerSlider = document.querySelector("#readerSlider");
const readerPercent = document.querySelector("#readerPercent");
const readerBody = document.querySelector("#readerBody");
const fileInput = document.querySelector("#bookFileInput");

function defaultState() {
  return {
    books: [],
    notes: [],
    readingEvents: [],
    currentBookId: null,
    theme: "light"
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...defaultState(), ...JSON.parse(raw) } : defaultState();
  } catch {
    return defaultState();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function basename(name) {
  return name.replace(/\.[^.]+$/, "").replaceAll("_", " ").trim();
}

function formatDate(ts) {
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(ts));
}

function todayKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function visibleBooks() {
  const q = searchValue.trim().toLowerCase();
  if (!q) return [...appState.books].sort((a, b) => (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt));
  return appState.books.filter(book => {
    const notes = appState.notes.filter(note => note.bookId === book.id).map(note => note.text).join(" ");
    return `${book.title} ${book.author} ${book.fileName} ${notes}`.toLowerCase().includes(q);
  });
}

function currentBook() {
  return appState.books.find(book => book.id === (activeBookId || appState.currentBookId)) || appState.books[0] || null;
}

function readingMinutesToday() {
  const key = todayKey();
  return appState.readingEvents
    .filter(event => todayKey(event.at) === key)
    .reduce((sum, event) => sum + event.minutes, 0);
}

function totalReadingMinutes() {
  return appState.readingEvents.reduce((sum, event) => sum + event.minutes, 0);
}

function updateDailyCard() {
  const minutes = readingMinutesToday();
  document.querySelector("#todayMinutes").textContent = `${minutes} 分钟`;
  document.querySelector("#dailyProgress").style.width = `${Math.min(100, Math.round((minutes / 60) * 100))}%`;
  document.querySelector("#dailyHint").textContent = minutes ? "今天的阅读已自动保存" : "导入一本书开始记录";
}

function renderNav() {
  const counts = {
    shelf: appState.books.length || "",
    discover: appState.readingEvents.length || "",
    store: "本地",
    rank: totalReadingMinutes() ? `${totalReadingMinutes()}m` : "",
    notes: appState.notes.length || "",
    profile: ""
  };

  navList.innerHTML = navItems.map(item => `
    <button class="nav-item ${item.id === activeView ? "active" : ""}" data-view="${item.id}" title="${item.label}">
      <i>${item.icon}</i><span>${item.label}</span><b class="nav-count">${counts[item.id]}</b>
    </button>
  `).join("");
}

function emptyState(title, text, action = true) {
  return `
    <section class="empty-state">
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(text)}</p>
      ${action ? `<button class="text-button" data-import>导入 TXT / Markdown / HTML</button>` : ""}
    </section>
  `;
}

function bookCard(book) {
  return `
    <article class="book-card" data-book-id="${book.id}">
      <div class="cover" style="--cover:${book.color}"><strong>${escapeHtml(book.title)}</strong></div>
      <h3>${escapeHtml(book.title)}</h3>
      <small>${escapeHtml(book.author)} · ${escapeHtml(book.kind.toUpperCase())}</small>
      <div class="progress-line" style="--p:${book.progress || 0}%"><i></i></div>
      <p>已读 ${book.progress || 0}% · ${book.minutes || 0} 分钟</p>
    </article>
  `;
}

function shelfView(list = visibleBooks()) {
  const book = currentBook();
  if (!appState.books.length) {
    contentPane.innerHTML = emptyState("你的真实书架还空着", "导入本地 TXT、Markdown 或 HTML 文件后，书籍内容、阅读进度和笔记都会保存在这台设备。");
    return;
  }

  contentPane.innerHTML = `
    <div class="hero-band">
      <section class="now-reading">
        <h1>${escapeHtml(book ? `继续读《${book.title}》` : "继续阅读")}</h1>
        <p>${book ? `进度 ${book.progress || 0}%，最近打开于 ${formatDate(book.lastOpenedAt || book.createdAt)}。所有数据来自你的本地导入文件。` : "选择一本书开始阅读。"}</p>
        <div class="reading-actions">
          <button class="text-button" data-open-reader="${book?.id || ""}">开始阅读</button>
          <button class="ghost-button" data-import>导入新书</button>
          <button class="ghost-button" data-view-jump="notes">查看笔记</button>
        </div>
        <div class="book-tower" aria-hidden="true">
          ${appState.books.slice(0, 4).map((item, index) => `<i class="spine" style="--h:${150 + index * 24}px;--c:${["#18b57a", "#3a7cc9", "#d66b57", "#c49a43"][index]}"></i>`).join("")}
        </div>
      </section>
      <section class="quote-panel">
        <span class="meta-line">本地数据</span>
        <blockquote>${appState.notes[0] ? escapeHtml(appState.notes[0].text) : "还没有笔记。阅读时点击划线按钮即可记录当前进度。"}</blockquote>
        <button class="ghost-button" data-export>导出数据</button>
      </section>
    </div>
    <div class="section-head">
      <div><h2>我的书架</h2><span>${list.length} / ${appState.books.length} 本，按最近阅读排序</span></div>
      <button class="ghost-button" data-sort-progress>按进度排序</button>
    </div>
    <div class="book-grid">${list.map(bookCard).join("")}</div>
  `;
}

function discoverView() {
  if (!appState.readingEvents.length) {
    contentPane.innerHTML = emptyState("还没有真实阅读动态", "打开一本书并调整进度后，这里会生成只属于你的本地阅读动态。", false);
    return;
  }

  contentPane.innerHTML = `
    <div class="section-head"><div><h2>阅读动态</h2><span>从你的真实阅读事件生成</span></div></div>
    <div class="feed-list">${appState.readingEvents.slice().reverse().slice(0, 30).map(event => {
      const book = appState.books.find(item => item.id === event.bookId);
      return `
        <article class="feed-item">
          <div class="avatar">我</div>
          <div><strong>${escapeHtml(book?.title || "已删除书籍")}</strong><p>阅读 ${event.minutes} 分钟，进度到 ${event.progress}%。</p><small class="meta-line">${formatDate(event.at)}</small></div>
        </article>
      `;
    }).join("")}</div>
  `;
}

function storeView() {
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>导入本地书籍</h2><span>不再使用假数据，所有内容来自你的文件</span></div></div>
    <section class="import-panel">
      <h3>支持格式</h3>
      <p>TXT、Markdown、HTML 会直接解析正文并保存到本地。EPUB 当前会保存文件记录和元数据，正文解析会在下一版接入完整 EPUB 解包器。</p>
      <div class="reading-actions">
        <button class="text-button" data-import>选择文件</button>
        <button class="ghost-button" data-export>导出备份 JSON</button>
        <label class="ghost-button import-backup-label">导入备份 JSON<input id="backupInput" type="file" accept="application/json,.json" hidden /></label>
      </div>
    </section>
    <div class="section-head"><div><h2>已导入文件</h2><span>${appState.books.length} 本</span></div></div>
    <div class="book-grid">${appState.books.map(bookCard).join("") || emptyState("暂无书籍", "先选择一个本地文件。", false)}</div>
  `;
}

function rankView() {
  const ranked = [...appState.books].sort((a, b) => (b.minutes || 0) - (a.minutes || 0));
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>真实统计</h2><span>基于本机保存的阅读记录</span></div></div>
    <div class="stat-strip">
      <div class="stat"><span class="meta-line">本地书籍</span><strong>${appState.books.length}</strong></div>
      <div class="stat"><span class="meta-line">总阅读</span><strong>${totalReadingMinutes()}m</strong></div>
      <div class="stat"><span class="meta-line">今日阅读</span><strong>${readingMinutesToday()}m</strong></div>
      <div class="stat"><span class="meta-line">笔记</span><strong>${appState.notes.length}</strong></div>
    </div>
    <div class="rank-list">${ranked.map((book, index) => `
      <article class="rank-row">
        <strong>${String(index + 1).padStart(2, "0")}</strong>
        <div><b>${escapeHtml(book.title)}</b><p class="meta-line">${book.minutes || 0} 分钟 · 已读 ${book.progress || 0}% · ${escapeHtml(book.fileName)}</p></div>
        <button class="ghost-button" data-open-reader="${book.id}">阅读</button>
      </article>
    `).join("") || emptyState("暂无统计", "导入并阅读后自动生成。", false)}</div>
  `;
}

function notesView() {
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>笔记与划线</h2><span>${appState.notes.length} 条真实笔记</span></div><button class="ghost-button" data-export-notes>导出 Markdown</button></div>
    <div class="note-list">${appState.notes.slice().reverse().map(note => {
      const book = appState.books.find(item => item.id === note.bookId);
      return `
        <article class="note-card">
          <strong>${escapeHtml(book?.title || "已删除书籍")}</strong><p>${escapeHtml(note.text)}</p><small class="meta-line">${formatDate(note.createdAt)} · 进度 ${note.progress}%</small>
        </article>
      `;
    }).join("") || emptyState("还没有笔记", "阅读时点击 ⌁，会把当前进度附近的内容保存为笔记。", false)}</div>
  `;
}

function profileView() {
  const storageKb = Math.round(new Blob([JSON.stringify(appState)]).size / 1024);
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>本地账户</h2><span>没有云同步，数据只保存在此设备浏览器存储中</span></div></div>
    <div class="stat-strip">
      <div class="stat"><span class="meta-line">书籍</span><strong>${appState.books.length}</strong></div>
      <div class="stat"><span class="meta-line">阅读事件</span><strong>${appState.readingEvents.length}</strong></div>
      <div class="stat"><span class="meta-line">笔记</span><strong>${appState.notes.length}</strong></div>
      <div class="stat"><span class="meta-line">存储</span><strong>${storageKb}k</strong></div>
    </div>
    <div class="note-list">
      <article class="note-card"><strong>真实数据说明</strong><p>书籍、进度、笔记、统计均来自你导入的本地文件和实际阅读行为。</p></article>
      <article class="note-card"><strong>备份建议</strong><p>更换浏览器、清理缓存或重装 App 前，请先导出 JSON 备份。</p></article>
      <article class="note-card"><strong>隐私</strong><p>当前版本不上传任何书籍内容，也不连接服务器。</p></article>
    </div>
  `;
}

function renderRail() {
  const book = currentBook();
  rightRail.innerHTML = `
    <section class="rail-card">
      <h3>当前书籍</h3>
      ${book ? `<p class="meta-line">${escapeHtml(book.title)}<br>已读 ${book.progress || 0}% · ${book.minutes || 0} 分钟</p><button class="ghost-button" data-open-reader="${book.id}">继续读</button>` : `<p class="meta-line">还没有导入书籍。</p><button class="ghost-button" data-import>导入</button>`}
    </section>
    <section class="rail-card">
      <h3>最近导入</h3>
      ${appState.books.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 4).map(item => `
        <div class="friend-row">
          <div class="avatar">${escapeHtml(item.title.slice(0, 1))}</div>
          <div><strong>${escapeHtml(item.title)}</strong><div class="meta-line">${formatDate(item.createdAt)}</div></div>
          <span>›</span>
        </div>
      `).join("") || `<p class="meta-line">暂无导入记录。</p>`}
    </section>
    <section class="rail-card">
      <h3>数据操作</h3>
      <button class="ghost-button" data-export>导出备份</button>
    </section>
  `;
}

function renderContent() {
  renderNav();
  renderRail();
  updateDailyCard();
  const map = { shelf: shelfView, discover: discoverView, store: storeView, rank: rankView, notes: notesView, profile: profileView };
  map[activeView]();
}

function normalizeText(fileName, text, kind) {
  if (kind === "html" || /\.html?$/i.test(fileName)) {
    const parsed = new DOMParser().parseFromString(text, "text/html");
    return parsed.body?.innerText || text;
  }
  return text.replace(/\r\n/g, "\n").trim();
}

function makeBookRecord(file, details) {
  return {
    id: uid("book"),
    title: details.title || basename(file.name),
    author: details.author || "本地导入",
    fileName: file.name,
    size: file.size,
    kind: details.kind,
    content: details.content.slice(0, MAX_BOOK_CHARS),
    createdAt: Date.now(),
    lastOpenedAt: Date.now(),
    progress: 0,
    position: 0,
    minutes: 0,
    color: colors[appState.books.length % colors.length]
  };
}

function zipPath(path) {
  const segments = path.replaceAll("\\", "/").replace(/^\/+/, "").split("/");
  const stack = [];
  for (const segment of segments) {
    if (!segment || segment === ".") continue;
    if (segment === "..") stack.pop();
    else stack.push(segment);
  }
  return stack.join("/");
}

function resolveZipPath(baseDir, href) {
  const plainHref = href.split("#")[0];
  try {
    return zipPath(`${baseDir}/${decodeURIComponent(plainHref)}`);
  } catch {
    return zipPath(`${baseDir}/${plainHref}`);
  }
}

function zipEntry(entries, path) {
  const wanted = zipPath(path);
  return entries[wanted] || entries[Object.keys(entries).find(name => name.toLowerCase() === wanted.toLowerCase())];
}

function xmlText(document, localName) {
  const node = Array.from(document.getElementsByTagName("*")).find(item => item.localName === localName);
  return node?.textContent?.trim() || "";
}

function htmlToPlainText(html) {
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("script, style, nav, svg").forEach(node => node.remove());
  return (document.body?.innerText || document.documentElement?.textContent || "")
    .split(/\n+/)
    .map(line => line.trim())
    .filter(Boolean)
    .join("\n\n");
}

async function parseEpubFile(file) {
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
  const container = zipEntry(entries, "META-INF/container.xml");
  if (!container) throw new Error("EPUB 缺少 META-INF/container.xml。");

  const containerXml = new DOMParser().parseFromString(strFromU8(container), "application/xml");
  const opfPath = containerXml.querySelector("rootfile")?.getAttribute("full-path");
  if (!opfPath) throw new Error("EPUB 没有声明 OPF 目录。");

  const opfEntry = zipEntry(entries, opfPath);
  if (!opfEntry) throw new Error("EPUB 的 OPF 文件不存在。");

  const opfXml = new DOMParser().parseFromString(strFromU8(opfEntry), "application/xml");
  const opfDir = zipPath(opfPath).split("/").slice(0, -1).join("/");
  const manifest = new Map();
  Array.from(opfXml.getElementsByTagName("*"))
    .filter(node => node.localName === "item")
    .forEach(item => {
      const id = item.getAttribute("id");
      const href = item.getAttribute("href");
      if (id && href) {
        manifest.set(id, {
          href,
          mediaType: item.getAttribute("media-type") || ""
        });
      }
    });

  const chapterIds = Array.from(opfXml.getElementsByTagName("*"))
    .filter(node => node.localName === "itemref")
    .map(item => item.getAttribute("idref"))
    .filter(Boolean);

  const chapters = chapterIds.map(id => manifest.get(id)).filter(Boolean);
  const readableChapters = chapters.filter(item =>
    /html|xhtml|xml/i.test(item.mediaType) || /\.(xhtml|html?|xml)$/i.test(item.href)
  );

  const content = readableChapters.map(chapter => {
    const entry = zipEntry(entries, resolveZipPath(opfDir, chapter.href));
    return entry ? htmlToPlainText(strFromU8(entry)) : "";
  }).filter(Boolean).join("\n\n");

  if (!content.trim()) throw new Error("EPUB 未找到可读取的正文，可能是 DRM 加密书或目录异常。");

  return makeBookRecord(file, {
    kind: "epub",
    title: xmlText(opfXml, "title") || basename(file.name),
    author: xmlText(opfXml, "creator") || "本地导入",
    content
  });
}

async function makeBookFromFile(file) {
  const extension = file.name.split(".").pop()?.toLowerCase() || "txt";
  const kind = ["md", "markdown"].includes(extension) ? "md" : ["html", "htm"].includes(extension) ? "html" : extension === "epub" ? "epub" : "txt";
  if (kind === "epub") return parseEpubFile(file);

  const text = await readFileAsText(file);
  return makeBookRecord(file, {
    kind,
    title: basename(file.name),
    author: "本地导入",
    content: normalizeText(file.name, text, kind)
  });
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file, "utf-8");
  });
}

async function importBooks(files) {
  const imported = [];
  const failed = [];
  for (const file of files) {
    try {
      imported.push(await makeBookFromFile(file));
    } catch (error) {
      failed.push(`${file.name}：${error.message || "无法解析"}`);
    }
  }

  if (failed.length) {
    alert(`以下文件没有导入成功：\n\n${failed.join("\n")}`);
  }
  if (!imported.length) return;

  appState.books.unshift(...imported);
  appState.currentBookId = imported[0]?.id || appState.currentBookId;
  try {
    saveState();
  } catch (error) {
    alert("本地存储空间不足。请导入更小的文本，或先导出备份后清理浏览器存储。");
    appState.books = appState.books.filter(book => !imported.some(item => item.id === book.id));
  }
  renderContent();
}

function contentPreview(book) {
  const text = book.content || "";
  const start = Math.floor((text.length * (book.position || 0)) / 100);
  const windowText = text.slice(start, start + 16000) || text.slice(0, 16000);
  return windowText
    .split(/\n{2,}/)
    .map(paragraph => paragraph.trim())
    .filter(Boolean)
    .slice(0, 80)
    .map(paragraph => `<p>${escapeHtml(paragraph)}</p>`)
    .join("") || "<p>这本书没有可显示的正文。</p>";
}

function openReader(bookId = appState.currentBookId) {
  const book = appState.books.find(item => item.id === bookId) || currentBook();
  if (!book) {
    activeView = "store";
    renderContent();
    return;
  }
  activeBookId = book.id;
  appState.currentBookId = book.id;
  book.lastOpenedAt = Date.now();
  saveState();

  document.querySelector("#readerBookTitle").textContent = book.title;
  document.querySelector("#readerChapter").textContent = `${book.fileName} · 本地文件`;
  readerBody.innerHTML = contentPreview(book);
  readerSlider.value = book.position || 0;
  readerPercent.textContent = `已读 ${book.position || 0}%`;
  document.querySelector("#readerTime").textContent = `${book.minutes || 0} 分钟已记录`;
  const wasOpen = readerOverlay.classList.contains("open");
  readerOverlay.classList.add("open");
  readerOverlay.setAttribute("aria-hidden", "false");
  if (!wasOpen) {
    readerHistoryId += 1;
    history.pushState({ ...(history.state || {}), qingjianReader: readerHistoryId }, "", window.location.href);
  }
  renderContent();
}

function closeReader(options = {}) {
  const wasOpen = readerOverlay.classList.contains("open");
  readerOverlay.classList.remove("open");
  readerOverlay.setAttribute("aria-hidden", "true");
  if (wasOpen && !options.fromHistory && history.state?.qingjianReader) {
    history.back();
  }
}

function updateProgress(value) {
  const book = appState.books.find(item => item.id === activeBookId);
  if (!book) return;
  const next = Number(value);
  const diff = Math.max(1, Math.round(Math.abs(next - (book.position || 0)) / 4));
  book.position = next;
  book.progress = next;
  book.minutes = (book.minutes || 0) + diff;
  book.lastOpenedAt = Date.now();
  appState.readingEvents.push({ id: uid("event"), bookId: book.id, at: Date.now(), minutes: diff, progress: next });
  appState.readingEvents = appState.readingEvents.slice(-300);
  saveState();
  readerPercent.textContent = `已读 ${next}%`;
  document.querySelector("#readerTime").textContent = `${book.minutes} 分钟已记录`;
  renderContent();
}

function addNote() {
  const book = appState.books.find(item => item.id === activeBookId);
  if (!book) return;
  const selected = getSelection()?.toString().trim();
  const text = selected || (readerBody.querySelector("p")?.innerText || "").slice(0, 140);
  if (!text) return;
  appState.notes.push({ id: uid("note"), bookId: book.id, text, progress: book.progress || 0, createdAt: Date.now() });
  saveState();
  renderContent();
}

function exportData() {
  const blob = new Blob([JSON.stringify(appState, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `qingjian-reader-backup-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportNotes() {
  const markdown = appState.notes.map(note => {
    const book = appState.books.find(item => item.id === note.bookId);
    return `## ${book?.title || "已删除书籍"}\n\n> ${note.text}\n\n- 进度：${note.progress}%\n- 时间：${new Date(note.createdAt).toLocaleString("zh-CN")}\n`;
  }).join("\n");
  const blob = new Blob([markdown || "# 青简阅读笔记\n\n暂无笔记。\n"], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "qingjian-notes.md";
  a.click();
  URL.revokeObjectURL(url);
}

async function importBackup(file) {
  const text = await readFileAsText(file);
  const data = JSON.parse(text);
  appState = { ...defaultState(), ...data };
  saveState();
  renderContent();
}

navList.addEventListener("click", event => {
  const button = event.target.closest("[data-view]");
  if (!button) return;
  activeView = button.dataset.view;
  renderContent();
});

document.addEventListener("click", event => {
  const open = event.target.closest("[data-open-reader], #openReaderBtn, [data-book-id]");
  const jump = event.target.closest("[data-view-jump]");
  if (event.target.closest("[data-import]") || event.target.closest("#importBtn")) fileInput.click();
  if (event.target.closest("[data-export]")) exportData();
  if (event.target.closest("[data-export-notes]")) exportNotes();
  if (event.target.closest("[data-sort-progress]")) shelfView([...visibleBooks()].sort((a, b) => (b.progress || 0) - (a.progress || 0)));
  if (jump) {
    activeView = jump.dataset.viewJump;
    renderContent();
  }
  if (open) {
    const id = open.dataset.openReader || open.dataset.bookId || appState.currentBookId;
    openReader(id);
  }
});

fileInput.addEventListener("change", event => {
  const files = Array.from(event.target.files || []);
  if (files.length) importBooks(files);
  event.target.value = "";
});

document.addEventListener("change", event => {
  if (event.target?.id === "backupInput" && event.target.files?.[0]) {
    importBackup(event.target.files[0]).catch(() => alert("备份文件无法读取。"));
    event.target.value = "";
  }
});

searchInput.addEventListener("input", event => {
  searchValue = event.target.value;
  activeView = "shelf";
  renderContent();
});

document.querySelector("#themeToggle").addEventListener("click", () => {
  document.documentElement.classList.toggle("dark");
  appState.theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
  saveState();
});

document.querySelector("#closeReader").addEventListener("click", closeReader);
document.querySelector("#fontMinus").addEventListener("click", () => {
  readerFont = Math.max(16, readerFont - 1);
  document.documentElement.style.setProperty("--reader-size", `${readerFont}px`);
});
document.querySelector("#fontPlus").addEventListener("click", () => {
  readerFont = Math.min(28, readerFont + 1);
  document.documentElement.style.setProperty("--reader-size", `${readerFont}px`);
});
document.querySelector("#markBtn").addEventListener("click", addNote);
readerSlider.addEventListener("change", event => updateProgress(event.target.value));
readerSlider.addEventListener("input", event => {
  readerPercent.textContent = `已读 ${event.target.value}%`;
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeReader();
});

window.addEventListener("popstate", () => {
  if (readerOverlay.classList.contains("open")) {
    closeReader({ fromHistory: true });
  }
});

if (appState.theme === "dark") {
  document.documentElement.classList.add("dark");
}

renderContent();

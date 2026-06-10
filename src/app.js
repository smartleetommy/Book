import { strFromU8, unzipSync } from "./vendor/fflate.js";
import {
  pageCharacterLimit as calculatePageCharacterLimit,
  pageIndexForPosition,
  pagePosition,
  paginateText,
  parsePageRange
} from "./reader-pages.js";

const STORAGE_KEY = "qingjian.reader.real-data.v1";
const MAX_BOOK_CHARS = 900000;

const navItems = [
  { id: "shelf", icon: "⌂", label: "书架" },
  { id: "discover", icon: "◌", label: "动态" },
  { id: "store", icon: "＋", label: "导入" },
  { id: "rank", icon: "≋", label: "统计" },
  { id: "notes", icon: "✎", label: "笔记" },
  { id: "profile", icon: "◎", label: "我的" }
];

const colors = [
  "linear-gradient(145deg,#335c67,#18333a)",
  "linear-gradient(145deg,#b7793c,#6e4428)",
  "linear-gradient(145deg,#a45a52,#60302f)",
  "linear-gradient(145deg,#557590,#273c52)",
  "linear-gradient(145deg,#69795d,#354332)",
  "linear-gradient(145deg,#4a4e5d,#1d2028)",
  "linear-gradient(145deg,#2f7d75,#1e4d51)",
  "linear-gradient(145deg,#c09454,#7a5630)"
];

const readerThemeLabels = { paper: "纸白", warm: "暖纸", green: "青瓷", night: "夜读" };
const pageModeLabels = { scroll: "滚动", page: "分页" };

let activeView = "shelf";
let activeBookId = null;
let searchValue = "";
let readerHistoryId = 0;
let appState = loadState();

const navList = document.querySelector("#navList");
const contentPane = document.querySelector("#contentPane");
const rightRail = document.querySelector("#rightRail");
const searchInput = document.querySelector("#searchInput");
const readerOverlay = document.querySelector("#readerOverlay");
const readerPage = document.querySelector("#readerPage");
const readerSlider = document.querySelector("#readerSlider");
const readerPercent = document.querySelector("#readerPercent");
const readerBody = document.querySelector("#readerBody");
const readerSettings = document.querySelector("#readerSettings");
const fileInput = document.querySelector("#bookFileInput");

function defaultState() {
  return {
    books: [],
    notes: [],
    readingEvents: [],
    currentBookId: null,
    theme: "light",
    readerTheme: "paper",
    readerFont: 20,
    pageMode: "scroll"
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
  const sorted = [...appState.books].sort((a, b) => (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt));
  if (!q) return sorted;
  return sorted.filter(book => {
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
      ${action ? `<button class="text-button" data-import>导入 TXT / Markdown / HTML / EPUB</button>` : ""}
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
    contentPane.innerHTML = emptyState("书架还空着", "导入本地 TXT、Markdown、HTML 或 EPUB 后，正文、进度和笔记都会保存在这台设备。");
    return;
  }

  contentPane.innerHTML = `
    <div class="hero-band">
      <section class="now-reading">
        <span class="meta-line">继续阅读</span>
        <h1>${escapeHtml(book ? book.title : "选一本书，安静开始")}</h1>
        <p>${book ? `已读 ${book.progress || 0}%，上次打开 ${formatDate(book.lastOpenedAt || book.createdAt)}。` : "选择一本书开始阅读。"}</p>
        <div class="reading-actions">
          <button class="text-button" data-open-reader="${book?.id || ""}">开始阅读</button>
          <button class="ghost-button" data-import>导入新书</button>
          <button class="ghost-button" data-view-jump="notes">查看笔记</button>
        </div>
        <div class="book-tower" aria-hidden="true">
          ${appState.books.slice(0, 4).map((item, index) => `<i class="spine" style="--h:${150 + index * 24}px;--c:${["#335c67", "#b7793c", "#a45a52", "#69795d"][index]}"></i>`).join("")}
        </div>
      </section>
      <section class="quote-panel">
        <span class="meta-line">最近笔记</span>
        <blockquote>${appState.notes[0] ? escapeHtml(appState.notes[0].text) : "还没有笔记。阅读时点 ✎，就会记录当前位置附近的文字。"}</blockquote>
        <button class="ghost-button" data-export>导出备份</button>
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
    contentPane.innerHTML = emptyState("还没有阅读动态", "打开一本书并调整进度后，这里会生成只属于你的本地阅读记录。", false);
    return;
  }

  contentPane.innerHTML = `
    <div class="section-head"><div><h2>阅读动态</h2><span>由你的真实阅读事件生成</span></div></div>
    <div class="feed-list">${appState.readingEvents.slice().reverse().slice(0, 30).map(event => {
      const book = appState.books.find(item => item.id === event.bookId);
      return `
        <article class="feed-item">
          <div class="avatar">阅</div>
          <div><strong>${escapeHtml(book?.title || "已删除书籍")}</strong><p>阅读 ${event.minutes} 分钟，进度到 ${event.progress}%。</p><small class="meta-line">${formatDate(event.at)}</small></div>
        </article>
      `;
    }).join("")}</div>
  `;
}

function storeView() {
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>导入本地书籍</h2><span>所有内容来自你的文件</span></div></div>
    <section class="import-panel">
      <h3>支持格式</h3>
      <p>TXT、Markdown、HTML 和 EPUB 会解析正文并保存到本地。更换设备或重装 App 前，建议先导出 JSON 备份。</p>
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
    <div class="section-head"><div><h2>阅读统计</h2><span>基于本机保存的阅读记录</span></div></div>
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
    }).join("") || emptyState("还没有笔记", "阅读时点 ✎，会把当前选中文字或段落保存为笔记。", false)}</div>
  `;
}

function profileView() {
  const storageKb = Math.round(new Blob([JSON.stringify(appState)]).size / 1024);
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>本地账户</h2><span>没有云同步，数据只保存在这台设备</span></div></div>
    <div class="stat-strip">
      <div class="stat"><span class="meta-line">书籍</span><strong>${appState.books.length}</strong></div>
      <div class="stat"><span class="meta-line">阅读事件</span><strong>${appState.readingEvents.length}</strong></div>
      <div class="stat"><span class="meta-line">笔记</span><strong>${appState.notes.length}</strong></div>
      <div class="stat"><span class="meta-line">存储</span><strong>${storageKb}k</strong></div>
    </div>
    <div class="note-list">
      <article class="note-card"><strong>真实数据</strong><p>书籍、进度、笔记、统计均来自你导入的本地文件和实际阅读行为。</p></article>
      <article class="note-card"><strong>备份建议</strong><p>清理缓存、更换设备或重装 App 前，请先导出 JSON 备份。</p></article>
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
      <h3>阅读设置</h3>
      <p class="meta-line">页面底色：${readerThemeLabels[appState.readerTheme]}<br>翻页方式：${pageModeLabels[appState.pageMode]}</p>
      <button class="ghost-button" data-open-reader="${book?.id || ""}">进入阅读器</button>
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

  const readableChapters = chapterIds.map(id => manifest.get(id)).filter(Boolean).filter(item =>
    /html|xhtml|xml/i.test(item.mediaType) || /\.(xhtml|html?|xml)$/i.test(item.href)
  );

  const content = readableChapters.map(chapter => {
    const entry = zipEntry(entries, resolveZipPath(opfDir, chapter.href));
    return entry ? htmlToPlainText(strFromU8(entry)) : "";
  }).filter(Boolean).join("\n\n");

  if (!content.trim()) throw new Error("EPUB 未找到可读取正文，可能是 DRM 加密书或目录异常。");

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
  } catch {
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
    .slice(0, 90)
    .map(paragraph => `<p>${escapeHtml(paragraph)}</p>`)
    .join("") || "<p>这本书没有可显示的正文。</p>";
}

function pageCharacterLimit() {
  return calculatePageCharacterLimit({
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    readerFont: appState.readerFont
  });
}

function paginateBook(book) {
  return paginateText(book.content, pageCharacterLimit());
}

function renderReaderContent(book) {
  if (appState.pageMode !== "page") {
    readerBody.innerHTML = contentPreview(book);
    readerPercent.textContent = `已读 ${Math.round(book.position || 0)}%`;
    return;
  }

  const pages = paginateBook(book);
  const pageIndex = pageIndexForPosition(book.position, pages.length);
  readerBody.innerHTML = pages[pageIndex].map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("");
  readerPercent.textContent = `${pageIndex + 1} / ${pages.length} 页`;
  document.querySelector("#readerPrev").disabled = pageIndex === 0;
  document.querySelector("#readerNext").disabled = pageIndex === pages.length - 1;
}

function applyReaderSettings() {
  document.documentElement.style.setProperty("--reader-size", `${appState.readerFont}px`);
  readerPage.dataset.theme = appState.readerTheme;
  readerPage.dataset.mode = appState.pageMode;
  document.querySelector("#fontValue").textContent = appState.readerFont;
  document.querySelectorAll("[data-reader-theme]").forEach(button => {
    button.classList.toggle("active", button.dataset.readerTheme === appState.readerTheme);
  });
  document.querySelectorAll("[data-page-mode]").forEach(button => {
    button.classList.toggle("active", button.dataset.pageMode === appState.pageMode);
  });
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
  document.querySelector("#readerChapter").textContent = `${book.fileName} · 本地文件 · ${pageModeLabels[appState.pageMode]}`;
  renderReaderContent(book);
  readerSlider.value = book.position || 0;
  document.querySelector("#readerTime").textContent = `${book.minutes || 0} 分钟`;
  applyReaderSettings();
  readerSettings.classList.remove("open");
  readerSettings.setAttribute("aria-hidden", "true");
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
  renderReaderContent(book);
  document.querySelector("#readerTime").textContent = `${book.minutes} 分钟`;
  renderContent();
}

function turnReaderPage(direction) {
  const book = appState.books.find(item => item.id === activeBookId);
  if (!book || appState.pageMode !== "page") return;
  const pages = paginateBook(book);
  const current = pageIndexForPosition(book.position, pages.length);
  const next = Math.max(0, Math.min(pages.length - 1, current + direction));
  if (next === current) return;

  book.position = pagePosition(next, pages.length);
  book.progress = Math.round(book.position);
  book.lastOpenedAt = Date.now();
  readerSlider.value = book.position;
  saveState();
  renderReaderContent(book);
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

function exportPrintPages() {
  const book = appState.books.find(item => item.id === activeBookId);
  if (!book) return;
  const pages = paginateBook(book);
  const currentPage = pageIndexForPosition(book.position, pages.length) + 1;
  const suggestedEnd = Math.min(pages.length, currentPage + 2);
  const range = prompt(`输入要打印的页码范围，共 ${pages.length} 页。`, `${currentPage}-${suggestedEnd}`);
  if (range === null) return;

  const { from, to } = parsePageRange(range, currentPage, pages.length);
  const printPages = pages.slice(from - 1, to).map((paragraphs, index) => `
    <section class="print-page">
      <div class="page-header"><span>${escapeHtml(book.title)}</span><span>${from + index} / ${pages.length}</span></div>
      ${paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join("")}
    </section>
  `).join("");

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("无法打开打印窗口，请允许弹窗后再试。");
    return;
  }
  printWindow.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(book.title)} 打印页</title><style>
    @page{margin:18mm 16mm}body{font-family:"Noto Serif SC","Songti SC",serif;color:#202522;background:#fff;line-height:1.9;font-size:13pt;margin:0}.print-page{break-after:page;min-height:240mm;position:relative}.print-page:last-child{break-after:auto}.page-header{display:flex;justify-content:space-between;gap:8mm;color:#66716d;font-size:9pt;margin-bottom:8mm}p{break-inside:avoid;margin:0 0 1em}
  </style></head><body>${printPages}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 250);
}

async function importBackup(file) {
  const text = await readFileAsText(file);
  const data = JSON.parse(text);
  appState = { ...defaultState(), ...data };
  saveState();
  applyReaderSettings();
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
  appState.readerFont = Math.max(16, appState.readerFont - 1);
  applyReaderSettings();
  const book = appState.books.find(item => item.id === activeBookId);
  if (book) renderReaderContent(book);
  saveState();
});
document.querySelector("#fontPlus").addEventListener("click", () => {
  appState.readerFont = Math.min(28, appState.readerFont + 1);
  applyReaderSettings();
  const book = appState.books.find(item => item.id === activeBookId);
  if (book) renderReaderContent(book);
  saveState();
});
document.querySelector("#readerSettingsBtn").addEventListener("click", () => {
  const open = readerSettings.classList.toggle("open");
  readerSettings.setAttribute("aria-hidden", String(!open));
});
document.querySelectorAll("[data-reader-theme]").forEach(button => {
  button.addEventListener("click", () => {
    appState.readerTheme = button.dataset.readerTheme;
    applyReaderSettings();
    saveState();
    renderContent();
  });
});
document.querySelectorAll("[data-page-mode]").forEach(button => {
  button.addEventListener("click", () => {
    appState.pageMode = button.dataset.pageMode;
    document.querySelector("#readerChapter").textContent = `${currentBook()?.fileName || "本地文件"} · 本地文件 · ${pageModeLabels[appState.pageMode]}`;
    applyReaderSettings();
    const book = appState.books.find(item => item.id === activeBookId);
    if (book) renderReaderContent(book);
    saveState();
    renderContent();
  });
});
document.querySelector("#readerPrev").addEventListener("click", () => turnReaderPage(-1));
document.querySelector("#readerNext").addEventListener("click", () => turnReaderPage(1));
document.querySelector("#printBtn").addEventListener("click", exportPrintPages);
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

applyReaderSettings();
renderContent();

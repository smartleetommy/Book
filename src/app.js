const navItems = [
  { id: "shelf", icon: "▦", label: "书架", count: "26" },
  { id: "discover", icon: "✦", label: "发现", count: "热" },
  { id: "store", icon: "▤", label: "书城", count: "新" },
  { id: "rank", icon: "↟", label: "排行", count: "" },
  { id: "notes", icon: "⌁", label: "笔记", count: "91" },
  { id: "profile", icon: "◌", label: "我的", count: "" }
];

const books = [
  { title: "明朝那些事儿", author: "当年明月", progress: 37, tag: "历史", minutes: 48, color: "linear-gradient(145deg,#1b7868,#163f3a)" },
  { title: "置身事内", author: "兰小欢", progress: 64, tag: "经济", minutes: 92, color: "linear-gradient(145deg,#c49a43,#75572c)" },
  { title: "长安的荔枝", author: "马伯庸", progress: 81, tag: "小说", minutes: 116, color: "linear-gradient(145deg,#d66b57,#8a352c)" },
  { title: "可能性的艺术", author: "刘瑜", progress: 22, tag: "社科", minutes: 35, color: "linear-gradient(145deg,#3a7cc9,#1c426c)" },
  { title: "秋园", author: "杨本芬", progress: 55, tag: "文学", minutes: 61, color: "linear-gradient(145deg,#80936b,#42513a)" },
  { title: "纳瓦尔宝典", author: "埃里克·乔根森", progress: 13, tag: "成长", minutes: 18, color: "linear-gradient(145deg,#3f4450,#171a21)" },
  { title: "海边的房间", author: "黄丽群", progress: 44, tag: "短篇", minutes: 53, color: "linear-gradient(145deg,#3f9f9a,#23636b)" },
  { title: "东京八平米", author: "吉井忍", progress: 7, tag: "生活", minutes: 12, color: "linear-gradient(145deg,#d5a25a,#946033)" }
];

const feeds = [
  { user: "林", action: "划线了《置身事内》", text: "理解一个系统，比评价一个系统更难，也更有用。" },
  { user: "周", action: "读完《秋园》", text: "朴素的叙述像一盏低低的灯，照见漫长生活里的韧性。" },
  { user: "叶", action: "发布想法", text: "真正好的阅读产品应该让人忘记按钮，只记得书。" }
];

const ranks = [
  ["长安的荔枝", "飙升 128%"],
  ["置身事内", "本周 11 万人在读"],
  ["明朝那些事儿", "历史榜第 1"],
  ["秋园", "高分 9.1"]
];

const notes = [
  { book: "可能性的艺术", text: "把复杂议题拆成可讨论的层级，是公共生活的基本功。", date: "今天 09:42" },
  { book: "明朝那些事儿", text: "历史从不只是胜负表，它也记录每个人如何忍受时代的重量。", date: "昨天 23:18" },
  { book: "纳瓦尔宝典", text: "专长、杠杆和判断力形成复利之前，先要形成耐心。", date: "周三" }
];

let activeView = "shelf";
let readerFont = 20;

const navList = document.querySelector("#navList");
const contentPane = document.querySelector("#contentPane");
const rightRail = document.querySelector("#rightRail");
const searchInput = document.querySelector("#searchInput");
const readerOverlay = document.querySelector("#readerOverlay");
const readerSlider = document.querySelector("#readerSlider");
const readerPercent = document.querySelector("#readerPercent");
const readerBody = document.querySelector("#readerBody");

function renderNav() {
  navList.innerHTML = navItems.map(item => `
    <button class="nav-item ${item.id === activeView ? "active" : ""}" data-view="${item.id}" title="${item.label}">
      <i>${item.icon}</i><span>${item.label}</span><b class="nav-count">${item.count}</b>
    </button>
  `).join("");
}

function bookCard(book) {
  return `
    <article class="book-card" data-book="${book.title}">
      <div class="cover" style="--cover:${book.color}"><strong>${book.title}</strong></div>
      <h3>${book.title}</h3>
      <small>${book.author} · ${book.tag}</small>
      <div class="progress-line" style="--p:${book.progress}%"><i></i></div>
      <p>已读 ${book.progress}% · 今日 ${book.minutes} 分钟</p>
    </article>
  `;
}

function shelfView(list = books) {
  contentPane.innerHTML = `
    <div class="hero-band">
      <section class="now-reading">
        <h1>把书架整理成每天都想打开的样子</h1>
        <p>继续读《明朝那些事儿》，保留微信读书式的轻盈留白、进度感、好友动态和笔记沉淀，让阅读自然发生。</p>
        <div class="reading-actions">
          <button class="text-button" data-open-reader>开始阅读</button>
          <button class="ghost-button" data-view-jump="notes">查看划线</button>
          <button class="ghost-button" data-view-jump="discover">朋友在读</button>
        </div>
        <div class="book-tower" aria-hidden="true">
          <i class="spine" style="--h:180px;--c:#18b57a"></i>
          <i class="spine" style="--h:230px;--c:#3a7cc9"></i>
          <i class="spine" style="--h:150px;--c:#d66b57"></i>
          <i class="spine" style="--h:205px;--c:#c49a43"></i>
        </div>
      </section>
      <section class="quote-panel">
        <span class="meta-line">每日一句 · 来自你的书友圈</span>
        <blockquote>读书不是把生活暂停，而是给生活多开一扇窗。</blockquote>
        <button class="ghost-button" data-view-jump="discover">进入想法广场</button>
      </section>
    </div>
    <div class="section-head">
      <div><h2>我的书架</h2><span>${list.length} 本书，按最近阅读排序</span></div>
      <button class="ghost-button" data-sort-progress>按进度排序</button>
    </div>
    <div class="book-grid">${list.map(bookCard).join("")}</div>
  `;
}

function discoverView() {
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>发现</h2><span>好友动态、热门想法、讲书推荐</span></div></div>
    <div class="tabs">
      <button class="tab active">关注</button><button class="tab">热门想法</button><button class="tab">听书</button><button class="tab">书单</button>
    </div>
    <div class="feed-list">${feeds.map(item => `
      <article class="feed-item">
        <div class="avatar">${item.user}</div>
        <div><strong>${item.action}</strong><p>${item.text}</p><small class="meta-line">赞同 · 评论 · 收藏</small></div>
      </article>
    `).join("")}</div>
    <div class="section-head"><div><h2>为你推荐</h2><span>根据最近阅读生成</span></div></div>
    <div class="book-grid">${books.slice(2, 6).map(bookCard).join("")}</div>
  `;
}

function storeView() {
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>书城</h2><span>精选出版、会员免费、限时特价</span></div></div>
    <div class="tabs">
      <button class="tab active">精选</button><button class="tab">新书</button><button class="tab">小说</button><button class="tab">商业</button><button class="tab">人文</button>
    </div>
    <div class="stat-strip">
      <div class="stat"><span class="meta-line">会员书库</span><strong>42k</strong></div>
      <div class="stat"><span class="meta-line">今日上新</span><strong>86</strong></div>
      <div class="stat"><span class="meta-line">免费好书</span><strong>312</strong></div>
      <div class="stat"><span class="meta-line">可听书籍</span><strong>9k</strong></div>
    </div>
    <div class="book-grid">${books.concat(books.slice(0, 4)).map(bookCard).join("")}</div>
  `;
}

function rankView() {
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>排行榜</h2><span>综合阅读热度、完读率与口碑</span></div></div>
    <div class="tabs">
      <button class="tab active">总榜</button><button class="tab">新书</button><button class="tab">小说</button><button class="tab">神作潜力榜</button>
    </div>
    <div class="rank-list">${books.map((book, index) => `
      <article class="rank-row">
        <strong>${String(index + 1).padStart(2, "0")}</strong>
        <div><b>${book.title}</b><p class="meta-line">${book.author} · ${book.tag} · ${book.progress}% 完读趋势</p></div>
        <button class="ghost-button" data-book="${book.title}">阅读</button>
      </article>
    `).join("")}</div>
  `;
}

function notesView() {
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>笔记与划线</h2><span>按书籍、标签和时间自动归档</span></div><button class="ghost-button">导出 Markdown</button></div>
    <div class="tabs">
      <button class="tab active">全部</button><button class="tab">划线</button><button class="tab">想法</button><button class="tab">书评</button>
    </div>
    <div class="note-list">${notes.map(note => `
      <article class="note-card">
        <strong>${note.book}</strong><p>${note.text}</p><small class="meta-line">${note.date} · 公开给朋友</small>
      </article>
    `).join("")}</div>
  `;
}

function profileView() {
  contentPane.innerHTML = `
    <div class="section-head"><div><h2>我的阅读账户</h2><span>阅读资产、成就、会员与隐私设置</span></div></div>
    <div class="stat-strip">
      <div class="stat"><span class="meta-line">今年阅读</span><strong>73h</strong></div>
      <div class="stat"><span class="meta-line">读完书籍</span><strong>18</strong></div>
      <div class="stat"><span class="meta-line">笔记划线</span><strong>591</strong></div>
      <div class="stat"><span class="meta-line">书友</span><strong>126</strong></div>
    </div>
    <div class="note-list">
      <article class="note-card"><strong>隐私设置</strong><p>阅读时长、书架、想法可分别设置为公开、好友可见或仅自己可见。</p></article>
      <article class="note-card"><strong>阅读成就</strong><p>本月已完成「晨读 7 天」「历史探索」「高亮收藏家」三枚徽章。</p></article>
      <article class="note-card"><strong>会员中心</strong><p>可查看无限卡、书币、赠书、兑换码和家庭共享状态。</p></article>
    </div>
  `;
}

function renderRail() {
  rightRail.innerHTML = `
    <section class="rail-card">
      <h3>一起读</h3>
      ${feeds.map(item => `
        <div class="friend-row">
          <div class="avatar">${item.user}</div>
          <div><strong>${item.action}</strong><div class="meta-line">刚刚更新</div></div>
          <span>›</span>
        </div>
      `).join("")}
    </section>
    <section class="rail-card">
      <h3>热读榜</h3>
      ${ranks.map((rank, index) => `
        <div class="rank-row">
          <strong>${index + 1}</strong>
          <div><b>${rank[0]}</b><div class="meta-line">${rank[1]}</div></div>
          <span>↗</span>
        </div>
      `).join("")}
    </section>
    <section class="rail-card">
      <h3>听书进度</h3>
      <p class="meta-line">《东京八平米》剩余 24 分钟，已同步到手机端。</p>
      <button class="ghost-button">继续听</button>
    </section>
  `;
}

function renderContent() {
  renderNav();
  renderRail();
  const map = { shelf: shelfView, discover: discoverView, store: storeView, rank: rankView, notes: notesView, profile: profileView };
  map[activeView]();
}

function openReader(title = "明朝那些事儿") {
  document.querySelector("#readerBookTitle").textContent = title;
  readerOverlay.classList.add("open");
  readerOverlay.setAttribute("aria-hidden", "false");
}

function closeReader() {
  readerOverlay.classList.remove("open");
  readerOverlay.setAttribute("aria-hidden", "true");
}

navList.addEventListener("click", event => {
  const button = event.target.closest("[data-view]");
  if (!button) return;
  activeView = button.dataset.view;
  renderContent();
});

document.addEventListener("click", event => {
  const jump = event.target.closest("[data-view-jump]");
  const open = event.target.closest("[data-open-reader], #openReaderBtn, [data-book]");
  if (jump) {
    activeView = jump.dataset.viewJump;
    renderContent();
  }
  if (open) {
    openReader(open.dataset.book || "明朝那些事儿");
  }
  if (event.target.closest("[data-sort-progress]")) {
    shelfView([...books].sort((a, b) => b.progress - a.progress));
  }
});

searchInput.addEventListener("input", event => {
  const value = event.target.value.trim().toLowerCase();
  activeView = "shelf";
  const filtered = books.filter(book => `${book.title}${book.author}${book.tag}`.toLowerCase().includes(value));
  renderNav();
  renderRail();
  shelfView(value ? filtered : books);
});

document.querySelector("#themeToggle").addEventListener("click", () => {
  document.documentElement.classList.toggle("dark");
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
document.querySelector("#markBtn").addEventListener("click", () => {
  const first = readerBody.querySelector("p");
  first.innerHTML = "<mark>夜色像一张缓慢铺开的纸</mark>，风从城墙边吹过来，把白天留下的喧嚣一点一点抹平。";
});
readerSlider.addEventListener("input", event => {
  readerPercent.textContent = `已读 ${event.target.value}%`;
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeReader();
});

renderContent();

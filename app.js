// 其余五派各是两幅 AI 创作示意 + 一幅团队参考图；山东杨家埠是团队提供的 50 幅真实年画（见 yangjiabu-works.js）。
const schools = [
  { id: 'yangliuqing', name: '天津杨柳青', region: '天津', titles: ['连年有余', '荷塘双鲤'], keywords: ['娃娃 抱鱼', '鲤鱼 莲花'], focus: '28%' },
  { id: 'taohuawu', name: '苏州桃花坞', region: '江苏 · 苏州', titles: ['春园执扇', '水巷灯市'], keywords: ['仕女 园林', '灯笼 水乡'], focus: '34%' },
  { id: 'yangjiabu', name: '山东杨家埠', region: '山东 · 潍坊', titles: ['金鸡报春', '福虎迎岁'], keywords: ['公鸡 牡丹', '布老虎'], focus: '26%' },
  { id: 'zhuxianzhen', name: '河南朱仙镇', region: '河南 · 开封', titles: ['双将守门', '瑞麟踏云'], keywords: ['门神 武将', '麒麟'], focus: '35%' },
  { id: 'gaomi', name: '高密扑灰年画', region: '山东 · 高密', titles: ['戏里英雄', '巧剪窗花'], keywords: ['戏曲 张飞', '剪纸'], focus: '35%' },
  { id: 'wuqiang', name: '河北武强', region: '河北 · 衡水', titles: ['五谷丰登', '童子放鸢'], keywords: ['庄稼画 丰收', '风筝 娃娃'], focus: '45%' }
];

/* 杨家埠真实年画：标题、简介与图片来自团队「训练内容图」，由 yangjiabu-works.js 在 app.js 之前载入。
   数据缺失时退回原来的示意素材，页面不会白屏。每幅的 `intro` 是简介，`keywords` 含简介全文，搜索因此能按画面内容找图。 */
const yangjiabuWorks = Array.isArray(window.YANGJIABU_WORKS) ? window.YANGJIABU_WORKS : [];
for (const school of schools) {
  school.file = school.id + '.png';
  if (school.id === 'yangjiabu' && yangjiabuWorks.length) {
    school.materials = yangjiabuWorks.map(work => ({
      id: work.id, title: work.title, src: work.src, thumb: work.thumb || work.src,
      intro: work.intro, keywords: `${work.title} ${work.intro}`, credit: '团队供图'
    }));
    /* 流派封面取《天河配（之一）》的整幅画面（assets/yangjiabu/cover.webp），不是把方图硬裁成横条 */
    school.cover = { src: 'assets/yangjiabu/cover.webp', title: '天河配（之一）' };
    continue;
  }
  school.materials = school.titles.map((title, index) => {
    const id = index === 0 ? 'a' : 'b';
    return { id, title, src: `assets/${school.id}-${id}.jpg`, keywords: school.keywords[index], credit: 'AI 创作示意' };
  });
  school.materials.push({ id: 'original', title: '流派图样局部', src: 'assets/' + school.file, credit: '团队参考图' });
  school.cover = school.materials[0];
}

/* 图库详情页每页 8 幅（4 列 × 2 行，一屏看全）；页码写入地址栏 ?page=N，刷新/分享都停留在同一页 */
const PRINTS_PER_PAGE = 8;
const printPageCount = school => Math.max(1, Math.ceil(school.materials.length / PRINTS_PER_PAGE));
const clampPrintPage = (school, value) => Math.min(Math.max(1, Math.floor(Number(value)) || 1), printPageCount(school));
const escapeHTML = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const modes = [
  { id: 'chat', label: '对话创作', icon: 'chat', hint: '一步一步选，也可以直接说——选择题、自由说话都行' },
  { id: 'pro', label: '专业创作', icon: 'nodes', hint: '自由画布：拖拽节点、直接连线，点「AI 一键整理」自动归类' },
  { id: 'dual', label: '双生画布', icon: 'split', hint: '左边聊天、右边画布，同一份工程实时联动' }
];
window.HuaNianData = { schools, modes };
const app = document.getElementById('app');
const viewer = document.getElementById('viewer');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* ── 本机偏好：外观风格 / 对话字号 / 动态效果（只保存在这台设备的 localStorage） ── */
const STYLE_OPTIONS = [
  { id: 'gold', name: '玄墨鎏金', note: '黑底 · 琥珀金 · 朱砂', marks: ['#0b0908', '#f4a85c', '#d25525'] },
  { id: 'daylight', name: '宣纸晨光', note: '白底 · 朱砂橙 · 金棕', marks: ['#fbf5e9', '#b8481c', '#8a5a20'] },
  { id: 'vermilion', name: '绛纱朱红', note: '黑底 · 朱砂红 · 淡金', marks: ['#100606', '#ee9468', '#c93a22'] },
  { id: 'jade', name: '松烟青玉', note: '黑底 · 松绿玉 · 米金', marks: ['#070d0c', '#a3c7a8', '#3d8a70'] }
];
const PREFS_KEY = 'huanian.prefs';
function loadPrefs() {
  const base = { style: 'gold', largeText: false, motion: 'full' };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    if (STYLE_OPTIONS.some(option => option.id === saved.style)) base.style = saved.style;
    base.largeText = saved.largeText === true;
    if (saved.motion === 'reduced') base.motion = 'reduced';
  } catch { /* 离线预览或不支持存储时使用默认偏好 */ }
  return base;
}
const prefs = loadPrefs();
const prefsDialog = document.getElementById('prefs');
function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* 仅本次会话生效 */ }
}
function draftCount() {
  let count = 0;
  try {
    for (let n = 0; n < sessionStorage.length; n++) {
      const key = sessionStorage.key(n);
      if (key && (key.startsWith('huanian.workflow.') || key.startsWith('huanian.review.'))) count++;
    }
  } catch { /* ignore */ }
  return count;
}
function syncPrefsUI() {
  document.querySelectorAll('[data-style-option]').forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.styleOption === prefs.style ? 'true' : 'false');
  });
  document.querySelectorAll('[data-pref]').forEach(button => {
    const on = button.dataset.pref === 'largeText'
      ? (button.dataset.value === '1') === prefs.largeText
      : button.dataset.pref === 'motion' && button.dataset.value === prefs.motion;
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const count = document.querySelector('[data-draft-count]');
  if (count) count.textContent = String(draftCount());
}
const HOME_ART = {
  src: 'assets/home-reunion.jpg',
  panorama: 'assets/reunion-hall-restored.png',
  title: '阖家团圆',
  alt: '喜庆年画中，全家老少围坐在年夜饭桌旁，红灯笼、花窗和吉祥纹样装点着屋内。',
  width: 1335,
  height: 429,
  panoramaWidth: 1585,
  panoramaHeight: 992
};
function applyPrefs(restartMotion) {
  const root = document.documentElement;
  root.dataset.style = prefs.style;
  root.dataset.motion = prefs.motion;
  if (window.Workshop && typeof window.Workshop.applyPrefs === 'function') window.Workshop.applyPrefs();
  if (prefs.motion === 'reduced') FestivalMotion.stop();
  else if (restartMotion && routeInfo && routeInfo.page === 'home') {
    const scene = app.querySelector('.scene');
    if (scene) FestivalMotion.start(scene, prefs.style);
  }
  syncPrefsUI();
}
window.HuaNianPrefs = {
  get() { return { ...prefs }; },
  set(patch) {
    const previousMotion = prefs.motion;
    const previousStyle = prefs.style;
    if (patch.style && STYLE_OPTIONS.some(option => option.id === patch.style)) prefs.style = patch.style;
    if ('largeText' in patch) prefs.largeText = patch.largeText === true;
    if (patch.motion === 'full' || patch.motion === 'reduced') prefs.motion = patch.motion;
    savePrefs();
    applyPrefs(prefs.motion === 'full' && (previousMotion === 'reduced' || previousStyle !== prefs.style));
  }
};
const icon = name => `<svg class="icon" aria-hidden="true" viewBox="0 0 ${name === 'flower' ? '32 32' : '24 24'}"><use href="#i-${name}"/></svg>`;
const findSchool = id => schools.find(school => school.id === id);
const materialKey = (school, material) => school.id + '/' + material.id;
const workUrl = (mode, school, material) => '#work/' + mode + (school ? '/' + materialKey(school, material || school.materials[0]) : '/none');
const getMode = id => modes.find(mode => mode.id === id) || modes[0];
const allPrints = schools.flatMap(school => school.materials.map(material => ({ school, material })));
const byKey = key => allPrints.find(item => materialKey(item.school, item.material) === key);

/* ───────────────── 参考图多选（图库详情页 → 工作台 pick）─────────────────
   sessionStorage「huanian.refs.pick」保存 JSON 数组 [{schoolId, materialId}]，最多 4 张，顺序即参考顺序，第一张是主参考。
   工作台（workshop.js）在进入时读取并消费它；从历史工程「继续创作」打开时不会读取。 */
const REF_PICK_KEY = 'huanian.refs.pick';
const REF_PICK_MAX = 4;
function loadPick() {
  try {
    const raw = JSON.parse(sessionStorage.getItem(REF_PICK_KEY) || 'null');
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (const it of raw) {
      if (!it || typeof it !== 'object') continue;
      const key = String(it.schoolId || '') + '/' + String(it.materialId || '');
      const item = byKey(key);
      if (!item || out.some(x => x.key === key)) continue;
      if (out.length >= REF_PICK_MAX) break;
      out.push({ key, schoolId: item.school.id, materialId: item.material.id, school: item.school, material: item.material });
    }
    return out;
  } catch { return []; }
}
function savePick(list) {
  try {
    sessionStorage.setItem(REF_PICK_KEY, JSON.stringify(list.map(it => ({ schoolId: it.schoolId, materialId: it.materialId }))));
  } catch { /* 无痕 / 存储不可用：本次选择仅保留在内存中 */ }
}
function pickInfo() {
  const list = loadPick();
  return { list, count: list.length, schoolCount: new Set(list.map(it => it.schoolId)).size };
}
function clearPick() {
  try { sessionStorage.removeItem(REF_PICK_KEY); } catch { /* noop */ }
}
function togglePick(key) {
  const list = loadPick();
  const idx = list.findIndex(it => it.key === key);
  const item = byKey(key);
  if (!item && idx < 0) return { ok: false };
  if (idx >= 0) {
    const [removed] = list.splice(idx, 1);
    savePick(list);
    return { ok: true, removed: true, title: removed.material.title, list, index: -1 };
  }
  if (list.length >= REF_PICK_MAX) return { ok: false, full: true, list };
  list.push({ key, schoolId: item.school.id, materialId: item.material.id, school: item.school, material: item.material });
  savePick(list);
  return { ok: true, removed: false, title: item.material.title, list, index: list.length - 1 };
}
function removePick(key) {
  const list = loadPick();
  const idx = list.findIndex(it => it.key === key);
  if (idx < 0) return null;
  const [removed] = list.splice(idx, 1);
  savePick(list);
  return { title: removed.material.title, count: list.length };
}
/* 图库页轻提示（toast）；选满 4 张仍点新卡时也能给出可见、可读屏的反馈 */
function refsToast(message) {
  let el = document.getElementById('refsToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'refsToast';
    el.className = 'refs-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.hidden = false;
  clearTimeout(refsToast.timer);
  refsToast.timer = setTimeout(() => { el.hidden = true; }, 3200);
}

let homeMode = modes[0];
let homeText = '';
let routeInfo;
let activeTransition;
let mountedOnce = false;
let mountSerial = 0;
let navigationSerial = 0;

function loadList(name) {
  try {
    const list = JSON.parse(localStorage.getItem('huanian.' + name));
    if (Array.isArray(list)) return list.filter(byKey);
  } catch { /* Offline previews can run without persistent storage. */ }
  return [];
}
const favorites = new Set(loadList('favorites'));
function rememberFavorites() {
  try { localStorage.setItem('huanian.favorites', JSON.stringify([...favorites])); }
  catch { /* Session-only favorites when storage is unavailable. */ }
}

function brand() {
  return `<a class="brand" href="#home" aria-label="画年首页">
    <img width="44" height="44" src="assets/huanian.svg" alt="">
    <strong>画年</strong><span>HUA-NIAN</span></a>`;
}

function modeList(choose) {
  return modes.slice(0, choose ? 2 : 3).map(mode => {
    const item = `${icon(mode.icon)}<span><b>${mode.label}</b><small>${mode.hint}</small></span>`;
    if (!choose) return `<a href="${workUrl(mode.id)}">${item}${icon('chevron')}</a>`;
    return `<button type="button" data-mode-choice="${mode.id}" aria-pressed="${mode === homeMode}">${item}${icon('check')}</button>`;
  }).join('');
}

function styleOptionsHTML() {
  return STYLE_OPTIONS.map(option => `<button type="button" class="style-option" data-style-option="${option.id}" data-popup-keep aria-pressed="${prefs.style === option.id}" title="${option.name} · ${option.note}">
    <span class="style-swatch" aria-hidden="true">${option.marks.map(color => `<i style="background:${color}"></i>`).join('')}</span>
    <b>${option.name}</b><small>${option.note}</small>
    <span class="style-check" aria-hidden="true">${icon('check')}</span>
  </button>`).join('');
}

function themeBeads() {
  return `<div class="theme-beads" role="group" aria-labelledby="account-style-label">
    ${STYLE_OPTIONS.map(({id, name, note}) => `<button type="button" data-style-option="${id}" data-popup-keep
       aria-pressed="${prefs.style === id}" title="${name} · ${note}">${name}</button>`).join('')}
  </div>`;
}

function header(active) {
  const nav = [['home', '首页'], ['library', '年画图样库'], ['projects', '作品集'], ['works', '历史工程']];
  return `<header class="topbar">
    ${brand()}
    <nav class="nav" aria-label="主导航">
      ${nav.map(([path, label]) => `<a href="#${path}" ${active === path ? 'aria-current="page"' : ''}>${label}</a>`).join('')}
    </nav>
    <div class="nav-actions">
      <div class="popup">
        <button class="open-studio" data-popup aria-expanded="false">${icon('brush')}创作中心${icon('down')}</button>
        <div class="popover" hidden>${modeList(false)}<a href="#works">${icon('history')}<span><b>历史工程</b><small>找回之前的工程与聊天记录 · 只在本机</small></span>${icon('chevron')}</a></div>
      </div>
      <div class="popup account-popup">
        <button class="profile" type="button" data-popup aria-expanded="false" aria-haspopup="true" aria-label="个人中心与设置" title="个人中心与设置">
          <img src="assets/yangliuqing-a.jpg" alt="" width="39" height="39">
        </button>
        <div class="popover account-panel" hidden>
          <div class="account-head">
            <span class="account-avatar"><img src="assets/yangliuqing-a.jpg" alt="" width="44" height="44"></span>
            <div><b>年画访客</b><small>本地体验 · 偏好保存在这台设备</small></div>
          </div>
          <p class="account-label" id="account-style-label">外观风格</p>
          ${themeBeads()}
          <div class="account-sep" role="presentation"></div>
          <button type="button" class="account-item" data-open-prefs data-popup-keep>${icon('sliders')}<span><b>设置与偏好</b><small>字号、动效、本机数据</small></span>${icon('chevron')}</button>
          <a class="account-item" href="#works">${icon('history')}<span><b>历史工程</b><small>找回工程与聊天记录</small></span>${icon('chevron')}</a>
          <a class="account-item" href="#projects/favorites">${icon('love')}<span><b>我的收藏</b><small>点过爱心保存的图样</small></span>${icon('chevron')}</a>
          <button type="button" class="account-item" data-about>${icon('info')}<span><b>关于画年</b><small>原型说明与素材来源</small></span>${icon('chevron')}</button>
        </div>
      </div>
    </div>
  </header>`;
}

function footer() {
  return `<footer class="footer">
    <span>山东工艺美术学院 <i></i> 天工开物项目组</span>
    <div><button data-about>关于画年</button><a href="#projects/favorites">我的收藏</a></div>
  </footer>`;
}

function schoolCard(school, large = false, lazy = false) {
  const cover = school.cover || school.materials[0];
  return `<a href="#library/${school.id}" class="school-card" data-ink="${school.id}" style="--focus:${school.focus}">
    <img src="${cover.src}" alt="${school.name}流派图样：${cover.title}" decoding="async" width="720" height="540"${lazy ? ' loading="lazy"' : ''}>
    <span class="card-name">${school.name}</span>
    ${large ? `<span class="card-hint">${school.region} · ${school.materials.length} 张图样${icon('arrow')}</span>` : ''}
  </a>`;
}

// Two hanging pairs frame the calligraphy. Their pivots never move the print.
function hangingPair(side) {
  return `<div class="hanging-pair ${side}" aria-hidden="true">
    <span class="hanging palace"><img src="assets/motion/palace-lantern.png" width="212" height="508" alt=""></span>
    <span class="hanging fringe"><img src="assets/motion/red-tassel.png" width="145" height="484" alt=""></span>
  </div>`;
}

function home() {
  return `<div class="landing">
    ${header('home')}
    <main>
      <section class="hero" aria-label="年画创作入口">
        <div class="scene">
          <div class="reunion">
            <img class="scene-art" src="${HOME_ART.panorama}" alt="${HOME_ART.alt}" fetchpriority="high" decoding="async" width="${HOME_ART.panoramaWidth}" height="${HOME_ART.panoramaHeight}">
          </div>
          ${hangingPair('west')}${hangingPair('east')}
        </div>
        <div class="hero-heading">
          <div class="inscription">
            <h1>
              <span class="visually-hidden">让年画重回生活</span>
              <span class="title-lettering" aria-hidden="true"><img src="assets/lettering-transparent.png" width="2172" height="724" alt=""></span>
              <span class="title-sparks" aria-hidden="true">${Array.from({length: 16}, (_, n) => `<i style="--x:${3 + n * 6.4}%;--y:${15 + (n * 17 % 80)}%;--delay:-${(n * 1.7).toFixed(1)}s;--duration:${5 + n % 4}s"></i>`).join('')}</span>
              <span class="title-stamp" aria-hidden="true">画年</span>
            </h1>
            <p><i></i>中国年画 AI 创作工坊<i></i></p>
          </div>
        </div>
        <div class="hero-actions">
        <form class="story" aria-label="开始创作">
          <div class="popup">
            <button type="button" class="choose-mode" data-popup aria-expanded="false">
              ${icon(homeMode.icon)}<span>${homeMode.label}</span>${icon('down')}
            </button>
            <div class="popover" hidden>${modeList(true)}</div>
          </div>
          <input name="story" aria-label="故事或祝福" placeholder="写下你的故事或祝福…" autocomplete="off" maxlength="500">
          <button type="submit" class="begin" title="开始创作" aria-label="开始创作"><span>开始创作</span>${icon('arrow')}</button>
        </form>
        <button type="button" class="see-art" data-view="festival" aria-label="欣赏完整团圆年画">${icon('fit')}<span>赏画</span></button>
        </div>
      <section class="traditions" aria-labelledby="school-title">
        <div class="shelf-title">
          <h2 id="school-title">${icon('flower')}年画流派</h2>
          <button class="carousel-toggle" data-carousel-pause aria-label="暂停流派轮播" aria-pressed="false">${icon('pause')}</button>
          <span class="ornament"></span>
          <a href="#library">浏览图样库 ${icon('arrow')}</a>
        </div>
        <div class="carousel-shell">
          <button class="carousel-arrow previous" data-carousel-step="-1" aria-label="上一幅">${icon('back')}</button>
          <div class="carousel-window"><div class="carousel-track">
            <div class="carousel-group">${schools.map(school => schoolCard(school)).join('')}</div>
            <div class="carousel-group" aria-hidden="true">${schools.map(school => schoolCard(school).replace('<a href=', '<a tabindex="-1" href=')).join('')}</div>
          </div></div>
          <button class="carousel-arrow next" data-carousel-step="1" aria-label="下一幅">${icon('arrow')}</button>
        </div>
      </section>
      </section>
    </main>
    ${footer()}
  </div>`;
}

function titleBlock(title, back = 'home', backLabel = '首页') {
  return `<div class="page-title">
    <a class="back" href="#${back}">${icon('back')}${backLabel}</a>
    <h1>${title}</h1><span class="ornament"></span>
  </div>`;
}

function library() {
  return `<div class="catalog">${header('library')}
    <main class="page">
      ${titleBlock('年画图样库')}
      <div class="shelf-title">
        <h2>${icon('flower')}按流派选图</h2>
        <label class="search-box">${icon('search')}<input type="search" placeholder="搜索流派、地域或图样" aria-label="搜索流派、地域或图样"></label>
      </div>
      <div class="schools large">${schools.map(school => schoolCard(school, true, true)).join('')}</div>
      <p class="no-match" hidden>没有找到相关图样，试试“娃娃”“门神”或“杨柳青”。</p>
    </main>${footer()}</div>`;
}

function favoriteButton(key) {
  return `<button class="favorite" data-favorite="${key}" aria-label="收藏图样" aria-pressed="${favorites.has(key)}">${icon('love')}</button>`;
}

/* 图样卡片：
   - 作品集（album）不传 selected：`.pick` 仍是链接，点击进入详情页；
   - 图库详情页传 selected 与已选 pick：`.pick` 变成切换按钮（aria-pressed），已选卡片带序号徽标（1 主参考 / 2–4 辅参考）。 */
function materialCard(school, material, selected, pick) {
  const key = materialKey(school, material);
  const forGallery = !selected;
  const idx = pick ? pick.findIndex(item => item.key === key) : -1;
  const picked = idx >= 0;
  const tag = idx === 0 ? '主参考' : '辅参考';
  const inner = `<div class="print-image${material.id === 'original' ? ' original' : ''}">
      <img src="${material.thumb || material.src}" alt="${material.title}（${material.credit}）" decoding="async" loading="lazy" width="480" height="480">
      ${picked ? `<span class="pick-badge${idx === 0 ? ' is-main' : ''}" data-pick-badge="${key}"><b>${idx + 1}</b><em>${tag}</em></span>` : ''}
    </div>
    <div class="caption"><h3>${material.title}</h3>
      <small>${forGallery ? school.name : material.credit}</small>
    </div>`;
  const opener = forGallery
    ? `<a class="pick" href="#library/${key}">${inner}</a>`
    : `<button type="button" class="pick" data-pick-key="${key}" data-pick-order="${picked ? idx + 1 : 0}" aria-pressed="${picked}" aria-label="${picked ? `取消参考图：${material.title}（当前${tag}）` : `选择参考图：${material.title}（${school.name}）`}">${inner}</button>`;
  return `<article class="print${picked ? ' is-picked' : ''}${picked && idx === 0 ? ' is-main-pick' : ''}" data-ink="${key}" data-picked="${picked ? 'true' : 'false'}"${picked ? ` data-pick-order="${idx + 1}"` : ''}>
    ${opener}
    <button class="enlarge" aria-label="放大查看${material.title}" data-view="${key}">${icon('fit')}</button>
    ${favoriteButton(key)}
  </article>`;
}

/* 图库详情页顶部「已选参考」条：计数 + 缩略图（可逐张移除）+ 清空 */
function pickBarHTML() {
  const { list, count, schoolCount } = pickInfo();
  const thumbs = list.map((it, i) => `<li class="ref-thumb${i === 0 ? ' is-main' : ''}" data-pick-thumb="${it.key}">
      <img src="${it.material.thumb || it.material.src}" alt="${i === 0 ? '主参考' : '辅参考 ' + i}：${it.material.title}（${it.school.name}）" width="56" height="56" decoding="async">
      <b class="ref-thumb-no" aria-hidden="true">${i + 1}</b>
      <button type="button" class="ref-thumb-x" data-pick-remove="${it.key}" aria-label="移除参考图：${it.material.title}（${it.school.name}）" title="移除《${it.material.title}》">${icon('close')}</button>
    </li>`).join('');
  return `<section class="ref-pick-bar${count ? ' has-pick' : ''}" data-ref-pick-bar aria-label="已选参考图" tabindex="-1">
    <div class="ref-pick-head">
      <h2 class="ref-pick-title">${icon('check')}<span>已选参考图</span></h2>
      <p class="ref-pick-count" data-pick-count>已选 <b>${count}</b> / ${REF_PICK_MAX} 张参考 · <b>${schoolCount}</b> 个流派</p>
      ${count ? `<button type="button" class="ref-pick-clear" data-pick-clear>${icon('close')}<span>清空</span></button>` : ''}
    </div>
    ${count ? `<ol class="ref-pick-thumbs" aria-label="参考图顺序，第 1 张为主参考">${thumbs}</ol>
      <p class="ref-pick-hint">第 1 张是主参考，其余为顺序辅参考。可以跨流派组合，点击已选卡片可取消，再点新卡片接在末尾。</p>`
      : `<p class="ref-pick-hint">还没有选参考图。点击下方任意图样卡片即可选择（最多 4 张，可跨流派组合），再点一次取消。</p>`}
  </section>`;
}

/* 详情页侧栏：主参考摘要 + 三种创作方式 CTA（对话创作 / 专业创作 / 双生画布）；有已选图时 CTA 指向主参考所在流派 */
function modeBoxInnerHTML(pick) {
  const main = pick.list[0] || null;
  const launchArgs = main ? [main.school, main.material] : [];
  const summary = main
    ? `<div class="selected-print" data-pick-summary>
        <img src="${main.material.thumb || main.material.src}" alt="主参考图：${main.material.title}" decoding="async" width="240" height="240">
        <div><span>${icon('check')} 已选 ${pick.count} 张参考${pick.count > 1 ? ` · 主参考 ＋ ${pick.count - 1} 张辅参考` : ''}${pick.schoolCount > 1 ? ` · 跨流派融合示意（${pick.schoolCount} 个流派）` : ''}</span>
          <h2>${main.material.title}</h2>
          <p>${main.school.name} · ${main.material.credit}</p>
        </div>
      </div>`
    : `<div class="selected-print is-empty" data-pick-summary>
        <div class="selected-empty-mark" aria-hidden="true">${icon('image')}</div>
        <div><span>尚未选择参考图</span>
          <h2>空手也能开画</h2>
          <p>先挑好 1–4 张图样，或直接进入工作台再添加。</p>
        </div>
      </div>`;
  return `${summary}
    <h3>选择创作方式</h3>
    ${modes.map(mode => `<a class="launch" data-ref-launch="${mode.id}" href="${workUrl(mode.id, ...launchArgs)}">
      ${icon(mode.icon)}<span><b>${mode.label}</b><small>${mode.hint}</small></span>${icon('arrow')}
    </a>`).join('')}
    <p class="note">${main ? '已选参考图会随创作方式一起带入工作台。' : '共 4 张以内都能多选，也可以跨流派组合。'}</p>`;
}

/* 图库详情页分页：页码写进 #library/<流派>?page=N，只有一页的流派不显示分页条 */
function pagerHTML(school, current, pageCount) {
  if (pageCount <= 1) return '';
  const base = `#library/${school.id}?page=`;
  const start = (current - 1) * PRINTS_PER_PAGE + 1;
  const end = Math.min(current * PRINTS_PER_PAGE, school.materials.length);
  const step = (target, label, dir) => `<a class="pager-step" href="${base}${target}" rel="${dir === 'prev' ? 'prev' : 'next'}" aria-label="${label}">${dir === 'prev' ? icon('arrow') : ''}<span>${label}</span>${dir === 'prev' ? '' : icon('arrow')}</a>`;
  const nums = Array.from({ length: pageCount }, (_, i) => i + 1).map(n =>
    n === current
      ? `<span class="pager-num is-current" aria-current="page" aria-label="第 ${n} 页，当前页">${n}</span>`
      : `<a class="pager-num" href="#library/${school.id}?page=${n}" aria-label="第 ${n} 页">${n}</a>`
  ).join('');
  return `<nav class="pager" aria-label="${school.name}图样翻页">
    ${current > 1 ? step(current - 1, '上一页', 'prev') : `<span class="pager-step is-disabled" rel="prev" aria-disabled="true">${icon('arrow')}<span>上一页</span></span>`}
    <span class="pager-pages">${nums}</span>
    ${current < pageCount ? step(current + 1, '下一页', 'next') : `<span class="pager-step is-disabled" rel="next" aria-disabled="true"><span>下一页</span>${icon('arrow')}</span>`}
    <span class="pager-info">第 ${start}–${end} 幅 · 共 ${school.materials.length} 幅</span>
  </nav>`;
}

function schoolDetail(school, material, pageNum = 1) {
  const pick = pickInfo();
  const forThisSchool = pick.list.filter(it => it.schoolId === school.id).length;
  const pageCount = printPageCount(school);
  const current = clampPrintPage(school, pageNum);
  const pageStart = (current - 1) * PRINTS_PER_PAGE;
  const pageItems = school.materials.slice(pageStart, pageStart + PRINTS_PER_PAGE);
  return `<div class="catalog">${header('library')}
    <main class="page gallery-page${pageCount > 1 ? ' gallery-page--dense has-pager' : ''}">
      ${titleBlock('年画图样库', 'library', '全部流派')}
      <nav class="schools-nav" aria-label="切换年画流派">
        ${schools.map(item => `<a href="#library/${item.id}" ${item === school ? 'aria-current="page"' : ''}>${item.name}</a>`).join('')}
      </nav>
      ${pickBarHTML()}
      <div class="selection">
        <section class="proofs">
          <div class="shelf-title">
            <h2>${icon('flower')}${school.name}</h2>
            <span class="ornament"></span><small>共 ${school.materials.length} 幅 · 可多选，最多 4 张<span data-pick-school-count>${forThisSchool ? ` · 本流派已选 ${forThisSchool}` : ''}</span> · 支持跨流派</small>
          </div>
          <div class="prints" data-print-page="${current}">${pageItems.map(item => materialCard(school, item, material, pick.list)).join('')}</div>
          ${pagerHTML(school, current, pageCount)}
        </section>
        <aside class="mode-box">${modeBoxInnerHTML(pick)}</aside>
      </div>
    </main>${footer()}</div>`;
}

/* 局部刷新已选状态（不重建整页，保持焦点与滚动位置） */
function refreshPickUI() {
  const pick = pickInfo();
  const order = new Map(pick.list.map((it, i) => [it.key, i]));
  app.querySelectorAll('.prints .print').forEach(card => {
    const key = card.dataset.ink;
    const btn = card.querySelector('button.pick');
    if (!btn) return;
    const idx = order.has(key) ? order.get(key) : -1;
    const picked = idx >= 0;
    const tag = idx === 0 ? '主参考' : '辅参考';
    const title = (card.querySelector('.caption h3')?.textContent || '').trim();
    card.classList.toggle('is-picked', picked);
    card.classList.toggle('is-main-pick', picked && idx === 0);
    card.dataset.picked = picked ? 'true' : 'false';
    if (picked) card.dataset.pickOrder = String(idx + 1); else delete card.dataset.pickOrder;
    btn.dataset.pickOrder = picked ? String(idx + 1) : '0';
    btn.setAttribute('aria-pressed', String(picked));
    btn.setAttribute('aria-label', picked ? `取消参考图：${title}（当前${tag}）` : `选择参考图：${title}`);
    const box = card.querySelector('.print-image');
    box?.querySelector('.pick-badge')?.remove();
    if (box && picked) {
      box.insertAdjacentHTML('beforeend', `<span class="pick-badge${idx === 0 ? ' is-main' : ''}" data-pick-badge="${key}"><b>${idx + 1}</b><em>${tag}</em></span>`);
    }
  });
  const schoolCountEl = app.querySelector('[data-pick-school-count]');
  if (schoolCountEl && routeInfo?.school) {
    const here = pick.list.filter(it => it.schoolId === routeInfo.school.id).length;
    schoolCountEl.textContent = here ? ` · 本流派已选 ${here}` : '';
  }
  const bar = app.querySelector('.ref-pick-bar');
  if (bar) bar.outerHTML = pickBarHTML();
  const modeBox = app.querySelector('.mode-box');
  if (modeBox) modeBox.innerHTML = modeBoxInnerHTML(pick);
}

function album(savedOnly) {
  const works = savedOnly ? [...favorites].reverse().map(byKey) : allPrints.filter(item => item.material.id !== 'original');
  const cards = works.map(({school, material}) => materialCard(school, material)).join('');
  return `<div class="catalog">${header('projects')}
    <main class="page">
      ${titleBlock('作品集')}
      <div class="album-head">
        <nav class="schools-nav"><a href="#projects" ${!savedOnly ? 'aria-current="page"' : ''}>精选图样</a>
        <a href="#projects/favorites" ${savedOnly ? 'aria-current="page"' : ''}>我的收藏</a></nav>
        <p class="note">${savedOnly ? '收藏仅保存在当前浏览器' : 'AI 创作示意 · 点击图样带入创作'}</p>
      </div>
      ${cards ? `<div class="prints album-grid">${cards}</div>` : `<div class="blank">${icon('love')}<h2>还没有收藏图样</h2>
      <p>点亮图样旁的爱心，就能在这里找到它。</p><a class="red-link" href="#projects">挑选图样 ${icon('arrow')}</a></div>`}
    </main>${footer()}</div>`;
}

/* 弹窗里的「选为参考图」：真正切换参考图选择（再点一次取消），状态写进按钮文本与页面 */
function viewerPickButton(key) {
  const picked = pickInfo().list.some(it => it.key === key);
  return `<button type="button" class="red-link" data-viewer-pick="${key}" aria-pressed="${picked}">${picked ? '已选为参考图' : '选为参考图'} ${icon('arrow')}</button>`;
}

function showViewer(key) {
  const info = byKey(key);
  const material = info?.material || (key === 'festival' ? {title: HOME_ART.title, src: HOME_ART.panorama, alt: HOME_ART.alt, credit: '团队提供原画 · AI 扩图'} : {title: '阖家团圆', src: 'assets/reunion.png', credit: '团队提供插画'});
  const hasIntro = Boolean(material.intro);
  viewer.className = ['reunion', 'festival'].includes(key) ? 'panorama' : (hasIntro ? 'detail' : 'single');
  viewer.innerHTML = hasIntro
    ? `<figure>
        <img src="${material.src}" alt="${material.alt || material.title}" width="1200" height="1200">
        <figcaption><div class="viewer-copy"><h2 id="viewer-title">${material.title}</h2>
          <p>${info ? info.school.name + ' · ' : ''}${material.credit}</p>
          <h3>简介</h3>
          <p class="viewer-intro">${escapeHTML(material.intro).replace(/\n/g, '<br>')}</p></div>
          ${info ? viewerPickButton(key) : ''}
        </figcaption>
      </figure><button class="dismiss" aria-label="关闭预览" data-dismiss>${icon('close')}</button>`
    : `<figure>
        <img src="${material.src}" alt="${material.alt || material.title}">
        <figcaption><div><h2 id="viewer-title">${material.title}</h2><p>${info ? info.school.name + ' · ' : ''}${material.credit}</p></div>
          ${info ? viewerPickButton(key) : ''}
        </figcaption>
      </figure><button class="dismiss" aria-label="关闭预览" data-dismiss>${icon('close')}</button>`;
  viewer.showModal();
  /* 简介比图注区高时：底部渐隐 + 常显滚动条提示还有下文；滚到底后收起渐隐 */
  const copy = viewer.querySelector('.viewer-copy');
  if (copy) {
    copy.scrollTop = 0;
    const sync = () => copy.classList.toggle('has-more', copy.scrollHeight - copy.clientHeight - copy.scrollTop > 2);
    copy.addEventListener('scroll', sync, { passive: true });
    requestAnimationFrame(sync);
    setTimeout(sync, 260);
  }
}

function showAbout() {
  viewer.className = 'about';
  viewer.innerHTML = `<figure><img src="assets/reunion.png" alt="">
    <figcaption><h2 id="viewer-title">画年 · 中国年画 AI 创作工坊</h2>
    <p>从家中的老年画或一句祝福开始，用对话选题、配色，也能在双生画布上和设计师一起推敲构图与画幅。</p>
    <p>本版为交互原型。团圆插画和流派原图由团队提供，首页扩图、题字与创作示意图由 AI 生成。工作台使用预设图样。</p>
    <p>山东工艺美术学院 · 天工开物项目组</p></figcaption></figure>
    <button class="dismiss" aria-label="关闭介绍" data-dismiss>${icon('close')}</button>`;
  viewer.showModal();
}

function prefsHTML() {
  return `<div class="prefs-inner">
    <header class="prefs-head">
      <div><p class="prefs-eyebrow">设置与偏好</p><h2 id="prefs-title">把画年调成你喜欢的样子</h2></div>
      <button type="button" class="dismiss prefs-close" data-close-prefs aria-label="关闭设置">${icon('close')}</button>
    </header>
    <section class="prefs-section" aria-labelledby="prefs-style-title">
      <div class="prefs-section-head"><h3 id="prefs-style-title">外观风格</h3><p>四种年画风格各有自己的配色与光影。点一下即时切换，偏好会保存在这台设备上。</p></div>
      <div class="style-grid style-grid-lg" role="group" aria-labelledby="prefs-style-title">${styleOptionsHTML()}</div>
    </section>
    <section class="prefs-section" aria-labelledby="prefs-read-title">
      <div class="prefs-section-head"><h3 id="prefs-read-title">阅读与动效</h3></div>
      <div class="prefs-row">
        <div><b>对话字号</b><small>把工作台里的对话、选项和说明放大一号，看久了也不费眼。</small></div>
        <div class="seg" role="group" aria-label="对话字号">
          <button type="button" data-pref="largeText" data-value="0" aria-pressed="true">标准</button>
          <button type="button" data-pref="largeText" data-value="1" aria-pressed="false">大号</button>
        </div>
      </div>
      <div class="prefs-row">
        <div><b>动态效果</b><small>减弱后关闭场景动画、标题粒子与页面过渡。</small></div>
        <div class="seg" role="group" aria-label="动态效果">
          <button type="button" data-pref="motion" data-value="full" aria-pressed="true">标准</button>
          <button type="button" data-pref="motion" data-value="reduced" aria-pressed="false">减弱</button>
        </div>
      </div>
    </section>
    <section class="prefs-section" aria-labelledby="prefs-data-title">
      <div class="prefs-section-head"><h3 id="prefs-data-title">本机数据</h3><p>画年不联网、不上传。收藏、风格偏好、当前草稿与历史工程都只存在这台设备的浏览器里。历史工程可在导航「历史工程」里回看、继续或清空。</p></div>
      <div class="prefs-data">
        <p role="status">当前标签页草稿 <b data-draft-count>${draftCount()}</b> 份 · 收藏 <b>${favorites.size}</b> 张</p>
        <div class="prefs-data-actions">
          <a class="prefs-ghost" href="#works" data-close-prefs>查看历史工程</a>
          <button type="button" class="prefs-ghost" data-clear-drafts title="只清除当前标签页的草稿与审定记录，不会动历史工程">清除本机草稿</button>
        </div>
      </div>
    </section>
    <footer class="prefs-foot"><span>画年 · 交互原型 · 不调用真实模型</span><button type="button" class="prefs-done" data-close-prefs>完成</button></footer>
  </div>`;
}
function showPrefs() {
  if (!prefsDialog) return;
  if (viewer.open) viewer.close();
  prefsDialog.innerHTML = prefsHTML();
  syncPrefsUI();
  if (!prefsDialog.open) prefsDialog.showModal();
  document.querySelectorAll('[data-wk-head="settings"]').forEach(button => button.setAttribute('aria-pressed', 'true'));
}
const confirmDialog = document.getElementById('confirm-action');
function confirmAction(message,label='确认') {
  if (!confirmDialog || confirmDialog.open) return Promise.resolve(false);
  const [title,...details]=String(message).split('\n');
  confirmDialog.querySelector('#confirm-title').textContent=title;
  confirmDialog.querySelector('#confirm-detail').textContent=details.join('\n');
  confirmDialog.querySelector('[data-confirm-label]').textContent=label;
  confirmDialog.returnValue='cancel';
  return new Promise(resolve=>{
    confirmDialog.addEventListener('close',()=>resolve(confirmDialog.returnValue==='confirm'),{once:true});
    confirmDialog.showModal();
  });
}
window.HuaNianUI = { openSettings: showPrefs, confirm: confirmAction };
prefsDialog?.addEventListener('close', () => {
  document.querySelectorAll('[data-wk-head="settings"]').forEach(button => button.setAttribute('aria-pressed', 'false'));
});
async function clearLocalDrafts() {
  const count = draftCount();
  const status = prefsDialog.querySelector('.prefs-data p');
  if (!count) { if (status) status.textContent = '本机当前没有工作台草稿。历史工程不受影响。'; return; }
  if (!await confirmAction(`清除本机 ${count} 项工作台草稿？\n只清除当前标签页的草稿与审定记录；历史工程、收藏、风格与偏好都会保留。`,'清除草稿')) return;
  try {
    const keys = [];
    for (let n = 0; n < sessionStorage.length; n++) {
      const key = sessionStorage.key(n);
      if (key && (key.startsWith('huanian.workflow.') || key.startsWith('huanian.review.'))) keys.push(key);
    }
    keys.forEach(key => sessionStorage.removeItem(key));
  } catch { /* ignore */ }
  syncPrefsUI();
  const after = prefsDialog.querySelector('.prefs-data p');
  if (after) after.textContent = `已清除 ${count} 项本机草稿；历史工程、收藏与偏好未受影响。`;
}

/* ─────────────────────────── 历史工程（本机档案 · #works） ─────────────────────────── */
const worklogDialog = document.getElementById('worklog');
const workrenameDialog = document.getElementById('workrename');
const worksState = { query: '', mode: 'all', logId: '', logTrigger: null, renameId: '', renameTrigger: null };
const WORK_THEME_IMG = { '门神': ['zhuxianzhen', 'a'], '吉祥娃娃': ['yangliuqing', 'a'], '阖家团圆': ['taohuawu', 'b'] };
const WORK_ROLE_NAME = { ai: 'AI 小画师', user: '我', note: '旁白' };
const WORK_MODE_SHORT = { chat: '对话', pro: '专业', dual: '双生' };
const WORK_MODE_FULL = { chat: '对话创作', pro: '专业创作', dual: '双生画布' };
const WORK_MODE_ICON = { chat: 'chat', pro: 'nodes', dual: 'split' };
const WORK_FILTERS = [['all', '全部'], ['chat', '对话创作'], ['pro', '专业创作'], ['dual', '双生画布']];

function worksEsc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function workPad(n) { return String(n).padStart(2, '0'); }
function workFullDate(ts) {
  const d = new Date(Number(ts) || Date.now());
  return `${d.getFullYear()}-${workPad(d.getMonth() + 1)}-${workPad(d.getDate())} ${workPad(d.getHours())}:${workPad(d.getMinutes())}`;
}
function workWhen(ts, now) {
  const t = Number(ts) || 0;
  const base = now || Date.now();
  const diff = Math.max(0, base - t);
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + ' 小时前';
  const d = new Date(t);
  const stamp = `${workPad(d.getMonth() + 1)}-${workPad(d.getDate())} ${workPad(d.getHours())}:${workPad(d.getMinutes())}`;
  return d.getFullYear() === new Date(base).getFullYear() ? stamp : d.getFullYear() + '-' + stamp;
}
function workThumb(rec) {
  const pair = WORK_THEME_IMG[rec.story] || ['yangliuqing', 'a'];
  const school = findSchool(pair[0]);
  const material = school?.materials.find(item => item.id === pair[1]);
  return material ? (material.thumb || material.src) : 'assets/yangliuqing-a.jpg';
}
function workPlace(rec) {
  const school = rec.schoolId ? findSchool(rec.schoolId) : null;
  if (!school) return '自由创作';
  const material = school.materials.find(item => item.id === rec.material) || school.materials[0];
  return school.name + (material ? ' · ' + material.title : '');
}
function workLastMessage(rec) {
  const list = Array.isArray(rec.messages) ? rec.messages : [];
  for (let i = list.length - 1; i >= 0; i--) {
    const message = list[i];
    if (message && typeof message.text === 'string' && message.text.trim()) return message;
  }
  return null;
}
function workHaystack(rec) {
  const school = rec.schoolId ? findSchool(rec.schoolId) : null;
  const material = school?.materials.find(item => item.id === rec.material);
  return [
    rec.title, rec.story, rec.color, rec.layout, rec.ratio, rec.schoolId, rec.material,
    workPlace(rec), school?.name, school?.region, material?.title, material?.keywords,
    WORK_MODE_FULL[rec.mode] || '', WORK_MODE_SHORT[rec.mode] || '', rec.project?.draft || '',
    ...(Array.isArray(rec.messages) ? rec.messages.map(message => (message && typeof message.text === 'string' ? message.text : '')) : [])
  ].filter(Boolean).join('\n').toLowerCase();
}
function workMatches(rec, query, mode) {
  if (mode !== 'all' && rec.mode !== mode) return false;
  const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const hay = workHaystack(rec);
  return terms.every(term => hay.includes(term));
}
function workMessageTotal(list) {
  return list.reduce((total, rec) => total + (rec.stats?.messages ?? rec.messages?.length ?? 0), 0);
}
function workCardHTML(rec) {
  const id = worksEsc(rec.id);
  const title = worksEsc(rec.title);
  const mode = ['chat', 'pro', 'dual'].includes(rec.mode) ? rec.mode : 'chat';
  const stats = rec.stats || {};
  const messageCount = stats.messages ?? rec.messages?.length ?? 0;
  const nodeCount = stats.nodes ?? 0;
  const edgeCount = stats.edges ?? 0;
  const themes = [rec.story, rec.color, rec.layout, rec.ratio].filter(Boolean);
  const last = workLastMessage(rec);
  const excerpt = last
    ? `<span class="work-role">${worksEsc(WORK_ROLE_NAME[last.role] || '旁白')}</span>${worksEsc(String(last.text).replace(/\s+/g, ' ').trim())}`
    : '还没有对话，点「继续创作」聊一聊。';
  return `<li class="work-card" data-work-id="${id}">
    <div class="work-thumb">
      <img src="${workThumb(rec)}" alt="${worksEsc((rec.story || '吉祥娃娃') + '年画示意')}" loading="lazy" decoding="async" width="640" height="400">
      <span class="work-badge work-badge-${mode}">${icon(WORK_MODE_ICON[mode])}${WORK_MODE_SHORT[mode]}</span>
    </div>
    <div class="work-body">
      <div class="work-title-row">
        <h2 class="work-title">${title}</h2>
        <span class="work-when" title="更新于 ${workFullDate(rec.updatedAt)}">${workWhen(rec.updatedAt)}</span>
      </div>
      <p class="work-meta">
        <span class="work-place">${icon('folder')}${worksEsc(workPlace(rec))}</span>
        ${themes.length ? `<span class="work-theme">${icon('flower')}${worksEsc(themes.join(' · '))}</span>` : ''}
      </p>
      <p class="work-stats">消息 <b>${messageCount}</b> 条 · 节点 <b>${nodeCount}</b> 个${edgeCount ? ` · 连线 <b>${edgeCount}</b> 条` : ''}</p>
      <p class="work-excerpt${last ? '' : ' is-empty'}">${excerpt}</p>
      <div class="work-actions">
        <button type="button" class="work-btn work-go" data-works-resume="${id}" aria-label="继续创作「${title}」">${icon('brush')}<span>继续创作</span>${icon('arrow')}</button>
        <button type="button" class="work-btn" data-works-view="${id}" aria-label="查看「${title}」的对话记录">${icon('chat')}<span>查看对话</span></button>
        <button type="button" class="work-btn" data-works-rename="${id}" aria-label="重命名「${title}」">${icon('sliders')}<span>重命名</span></button>
        <button type="button" class="work-btn work-del" data-works-delete="${id}" aria-label="删除「${title}」">${icon('close')}<span>删除</span></button>
      </div>
    </div>
  </li>`;
}
function worksChipsHTML(list) {
  return WORK_FILTERS.map(([value, label]) => {
    const count = value === 'all' ? list.length : list.filter(rec => rec.mode === value).length;
    return `<button type="button" class="works-chip" data-works-filter="${value}" aria-pressed="${worksState.mode === value}">${label}<span class="works-chip-n" aria-hidden="true">${count}</span></button>`;
  }).join('');
}
function worksResultsHTML(list) {
  if (!list.length) {
    return `<div class="works-empty" data-works-empty>
      <span class="works-empty-icon" aria-hidden="true">${icon('history')}</span>
      <h2>还没有历史工程</h2>
      <p>去对话创作里选一个题材，或者在专业创作里摆一摆节点。<br>工程和聊天记录会自动收进这里，只存在这台设备上。</p>
      <div class="works-empty-actions">
        <a class="works-primary" href="#work/chat">${icon('chat')}<span>去对话创作</span></a>
        <a class="works-ghost" href="#work/pro">${icon('nodes')}<span>去专业创作</span></a>
      </div>
      <p class="works-empty-note">不用注册账号，也不会上传到服务器。</p>
    </div>`;
  }
  const filtered = list.filter(rec => workMatches(rec, worksState.query, worksState.mode));
  if (!filtered.length) {
    return `<div class="works-empty works-empty-filter" data-works-empty>
      <span class="works-empty-icon" aria-hidden="true">${icon('search')}</span>
      <h2>没有找到匹配的历史工程</h2>
      <p>试试更短的关键词，或者换一个工作台筛选。</p>
      <div class="works-empty-actions"><button type="button" class="works-ghost" data-works-reset>清除搜索与筛选</button></div>
    </div>`;
  }
  return `<ul class="works-grid" aria-label="历史工程列表">${filtered.map(workCardHTML).join('')}</ul>`;
}
function works() {
  const list = Workshop.works.list();
  worksState.query = '';
  worksState.mode = 'all';
  worksState.logTrigger = null;
  worksState.renameTrigger = null;
  return `<div class="catalog works-page">
    ${header('works')}
    <main class="works-shell" id="works-main">
      <section class="works-hero" aria-labelledby="works-title">
        <div class="works-hero-copy">
          <p class="works-eyebrow">${icon('history')}本机档案 · 只保存在这台设备</p>
          <h1 id="works-title">历史工程</h1>
          <p class="works-sub">每一段对话、每一版节点都会自动收进这里。记录只保存在这台设备的浏览器里，不会上传，也不需要登录账号。</p>
        </div>
        <div class="works-hero-side">
          <p class="works-total" data-works-total>共 <b>${list.length}</b> 个工程 · <b>${workMessageTotal(list)}</b> 条对话</p>
          <button type="button" class="works-clear" data-works-clear${list.length ? '' : ' hidden'}>${icon('close')}<span>清空全部历史工程</span></button>
        </div>
      </section>
      <section class="works-tools" data-works-tools aria-label="搜索与筛选历史工程"${list.length ? '' : ' hidden'}>
        <label class="works-search" for="works-search">
          ${icon('search')}
          <span class="visually-hidden">搜索历史工程</span>
          <input id="works-search" type="search" data-works-search placeholder="搜索标题、学校、题材或聊天内容…" autocomplete="off" maxlength="80">
        </label>
        <div class="works-filters">
          <div class="works-chips" role="group" aria-label="按创作模式筛选" data-works-chips>${worksChipsHTML(list)}</div>
          <p class="works-shown" data-works-shown role="status" aria-live="polite">共 ${list.length} 个工程</p>
        </div>
      </section>
      <div class="works-results" data-works-results>${worksResultsHTML(list)}</div>
      ${list.length ? `<p class="works-footnote">${icon('info')}历史记录最多保留 40 个工程；删除、清空或清除浏览器数据后无法找回，重要作品建议在工程里导出 JSON 备份。</p>` : ''}
    </main>
    ${footer()}
  </div>`;
}
function refreshWorksView() {
  const list = Workshop.works.list();
  const results = document.querySelector('[data-works-results]');
  if (!results) return list;
  results.innerHTML = worksResultsHTML(list);
  const total = document.querySelector('[data-works-total]');
  if (total) total.innerHTML = `共 <b>${list.length}</b> 个工程 · <b>${workMessageTotal(list)}</b> 条对话`;
  const tools = document.querySelector('[data-works-tools]');
  if (tools) tools.hidden = !list.length;
  const clear = document.querySelector('[data-works-clear]');
  if (clear) clear.hidden = !list.length;
  document.querySelectorAll('[data-works-filter]').forEach(chip => {
    const value = chip.dataset.worksFilter;
    chip.setAttribute('aria-pressed', worksState.mode === value ? 'true' : 'false');
    const n = chip.querySelector('.works-chip-n');
    if (n) n.textContent = String(value === 'all' ? list.length : list.filter(rec => rec.mode === value).length);
  });
  const shown = document.querySelector('[data-works-shown]');
  if (shown) {
    const filtered = list.filter(rec => workMatches(rec, worksState.query, worksState.mode));
    const filtering = Boolean(worksState.query.trim()) || worksState.mode !== 'all';
    shown.textContent = list.length ? (filtering ? `找到 ${filtered.length} 个工程` : `共 ${list.length} 个工程`) : '';
  }
  return list;
}
function resetWorksFilters() {
  worksState.query = '';
  worksState.mode = 'all';
  const input = document.querySelector('[data-works-search]');
  if (input) input.value = '';
}
function focusWorkButton(id, attr) {
  for (const node of document.querySelectorAll('[data-works-results] [' + attr + ']')) {
    if (node.getAttribute(attr) === id) { node.focus(); return; }
  }
  const fallback = document.querySelector('[data-works-search]') || document.querySelector('.works-empty .works-primary') || document.querySelector('.works-empty .works-ghost');
  if (fallback) fallback.focus();
}
function openWorklog(id, trigger) {
  if (!worklogDialog) return;
  const rec = Workshop.works.get(id);
  if (!rec) { refreshWorksView(); return; }
  const school = rec.schoolId ? findSchool(rec.schoolId) : null;
  const messages = Array.isArray(rec.messages) ? rec.messages : [];
  const stats = rec.stats || {};
  const meta = [WORK_MODE_FULL[rec.mode] || '对话创作', school ? school.name : '自由创作'];
  if (rec.story) meta.push(rec.story);
  const items = messages.map(message => {
    const role = message && ['ai', 'user', 'note'].includes(message.role) ? message.role : 'note';
    const text = message && message.text != null ? String(message.text) : '';
    return `<li class="worklog-msg worklog-${role}"><span class="worklog-role">${WORK_ROLE_NAME[role]}</span><p class="worklog-text">${worksEsc(text)}</p></li>`;
  }).join('');
  worklogDialog.innerHTML = `<div class="worklog-inner">
    <header class="worklog-head">
      <div class="worklog-head-copy">
        <p class="worklog-eyebrow">${icon('chat')}对话记录 · 只读</p>
        <h2 id="worklog-title">${worksEsc(rec.title)}</h2>
        <p class="worklog-meta">${worksEsc(meta.join(' · '))}</p>
        <p class="worklog-sub">${workFullDate(rec.updatedAt)} 更新 · 消息 ${stats.messages ?? messages.length} 条 · 节点 ${stats.nodes ?? 0} 个 · 连线 ${stats.edges ?? 0} 条</p>
      </div>
      <button type="button" class="worklog-close" data-works-close-log aria-label="关闭对话记录">${icon('close')}</button>
    </header>
    <div class="worklog-body" role="region" aria-label="聊天消息，只读" tabindex="0">
      ${items ? `<ol class="worklog-list">${items}</ol>` : `<p class="worklog-empty">这个工程还没有对话记录</p>`}
    </div>
    <footer class="worklog-foot"><span>${icon('info')}只读查看，不会改动工程</span><button type="button" class="works-primary" data-works-close-log>关闭</button></footer>
  </div>`;
  worksState.logId = id;
  worksState.logTrigger = trigger || null;
  if (!worklogDialog.open) worklogDialog.showModal();
  worklogDialog.querySelector('.worklog-close')?.focus();
}
function openWorkrename(id, trigger) {
  if (!workrenameDialog) return;
  const rec = Workshop.works.get(id);
  if (!rec) { refreshWorksView(); return; }
  worksState.renameId = id;
  worksState.renameTrigger = trigger || null;
  const input = workrenameDialog.querySelector('[data-workrename-input]');
  const hint = workrenameDialog.querySelector('[data-workrename-hint]');
  if (input) { input.value = rec.title; input.removeAttribute('aria-invalid'); }
  if (hint) { hint.textContent = ''; hint.hidden = true; }
  if (!workrenameDialog.open) workrenameDialog.showModal();
  if (input) { input.focus(); input.select(); }
}
workrenameDialog?.addEventListener('submit', event => {
  if (!event.target.matches('#workrename-form')) return;
  event.preventDefault();
  const input = workrenameDialog.querySelector('[data-workrename-input]');
  const hint = workrenameDialog.querySelector('[data-workrename-hint]');
  const id = worksState.renameId;
  if (!input || !id) return;
  const value = input.value.replace(/\s+/g, ' ').trim();
  if (!value) {
    if (hint) { hint.textContent = '名称不能为空，请先写下工程名称再保存。'; hint.hidden = false; }
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  input.removeAttribute('aria-invalid');
  if (hint) hint.hidden = true;
  const saved = Workshop.works.rename(id, value);
  if (!saved) { if(hint){hint.textContent='保存失败，请检查本机存储空间。';hint.hidden=false;} return; }
  workrenameDialog.close();
  if (saved) {
    refreshWorksView();
    focusWorkButton(id, 'data-works-rename');
  }
});
workrenameDialog?.addEventListener('input', event => {
  if (!event.target.matches('[data-workrename-input]')) return;
  const hint = workrenameDialog.querySelector('[data-workrename-hint]');
  if (hint && !hint.hidden && event.target.value.trim()) { hint.hidden = true; event.target.removeAttribute('aria-invalid'); }
});
workrenameDialog?.addEventListener('click', event => { if (event.target === workrenameDialog) workrenameDialog.close(); });
workrenameDialog?.addEventListener('close', () => {
  const trigger = worksState.renameTrigger;
  worksState.renameTrigger = null;
  if (trigger && trigger.isConnected) trigger.focus();
  else if (worksState.renameId) focusWorkButton(worksState.renameId, 'data-works-rename');
});
worklogDialog?.addEventListener('click', event => { if (event.target === worklogDialog) worklogDialog.close(); });
worklogDialog?.addEventListener('close', () => {
  const trigger = worksState.logTrigger;
  worksState.logTrigger = null;
  if (trigger && trigger.isConnected) trigger.focus();
  else if (worksState.logId) focusWorkButton(worksState.logId, 'data-works-view');
});

function readRoute() {
  /* 链接可能携带 ?pick=...（参考图随 CTA 带入）；图库详情页另外读取 ?page=N 作分页 */
  const [hashPath, query = ''] = location.hash.slice(1).split('?');
  const [page, section, id, subId] = hashPath.split('/');
  const school = findSchool(page === 'work' ? id : section);
  const chosenId = page === 'work' ? subId : id;
  const material = school?.materials.find(item => item.id === chosenId) || school?.materials[0];
  const inLibrary = page === 'library' && school;
  const chosenIndex = inLibrary && chosenId ? school.materials.findIndex(item => item.id === chosenId) : -1;
  const wantedPage = inLibrary ? new URLSearchParams(query).get('page') : null;
  const pageNum = inLibrary
    ? clampPrintPage(school, wantedPage || Math.floor(Math.max(0, chosenIndex) / PRINTS_PER_PAGE) + 1)
    : 1;
  return { page: ['library','projects','works','work'].includes(page) ? page : 'home', section, school, material, pageNum };
}

function mount(route, preserveScroll) {
  const { page, section, school, material, pageNum } = route;
  const inStudio = page === 'work';
  const scroll = preserveScroll ? window.scrollY : 0;
  const firstMount = !mountedOnce;
  const mountId = ++mountSerial;
  mountedOnce = true;
  if (viewer.open) viewer.close();
  if (confirmDialog?.open) confirmDialog.close('cancel');
  FestivalMotion.stop();
  if (routeInfo?.page === 'work') Workshop.destroy();
  routeInfo = route;

  if (inStudio) {
    const mode = getMode(section);
    document.title = mode.label + ' · 画年';
    app.innerHTML = Workshop.render(mode.id, school, material, homeText.trim() || undefined);
    homeText = '';
    Workshop.bind();
  } else if (page === 'library') {
    document.title = (school?.name || '年画图样库') + ' · 画年';
    app.innerHTML = school ? schoolDetail(school, material, pageNum) : library();
  } else if (page === 'works') {
    document.title = '历史工程 · 画年';
    /* 历史工程不读取图库带入的 pick：进入历史工程页即清理，避免继续创作时被旧选择污染 */
    clearPick();
    app.innerHTML = works();
  } else if (page === 'projects') {
    document.title = '作品集 · 画年';
    app.innerHTML = album(section === 'favorites');
  } else {
    document.title = '画年 HUA-NIAN · 中国年画 AI 创作工坊';
    app.innerHTML = home();
    app.querySelector('.story input').value = homeText;
    if (prefs.motion !== 'reduced') FestivalMotion.start(app.querySelector('.scene'), prefs.style);
  }
  window.scrollTo(0, scroll);
  app.querySelector('.schools-nav [aria-current]')?.scrollIntoView({block: 'nearest', inline: 'nearest'});

  // Move focus to the new view's main region, but never on first load and never
  // before a View Transition has swapped in the new DOM.
  if (firstMount) return;
  const moveFocus = () => requestAnimationFrame(() => {
    if (mountId !== mountSerial) return;
    const target = app.querySelector('main') || app.querySelector('.wk');
    if (!target) return;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  });
  const transition = activeTransition;
  if (transition) transition.finished.then(moveFocus, moveFocus);
  else moveFocus();
}

function routeMotion(from, next) {
  if (next.page === 'library') return next.school ? 'detail' : 'library';
  if (next.page === 'work') {
    if (from.page !== 'work') return 'studio';
    const order = ['chat','dual','pro'];
    return order.indexOf(next.section) < order.indexOf(from.section) ? 'mode-back' : 'mode';
  }
  return next.page;
}

function visibleSource(selector) {
  const candidates = [...app.querySelectorAll(selector)];
  return candidates.find(el => {
    const rect = el.getBoundingClientRect();
    const clip = el.closest('.carousel-window')?.getBoundingClientRect();
    return rect.width && rect.height && rect.right > (clip?.left ?? 0) &&
      rect.left < (clip?.right ?? innerWidth) && rect.bottom > 0 && rect.top < innerHeight;
  }) || candidates[0];
}

function navigate() {
  const next = readRoute();
  const from = routeInfo;
  const sameBook = from.page === 'library' && next.page === 'library' && from.school && next.school;
  const serial = ++navigationSerial;
  activeTransition?.skipTransition();
  activeTransition = undefined;
  app.querySelectorAll('[style*="view-transition-name"]').forEach(el => el.style.removeProperty('view-transition-name'));
  delete document.documentElement.dataset.routeMotion;
  hidePopups();
  if (sameBook && from.school === next.school && from.material === next.material && from.pageNum === next.pageNum) { routeInfo = next; return; }
  /* 同一流派翻页：回到页首，不保留旧页码的滚动位置 */
  if (sameBook && from.school === next.school && from.pageNum !== next.pageNum) window.scrollTo(0, 0);

  const reduced = document.hidden || reduceMotion.matches || prefs.motion === 'reduced';
  const type = routeMotion(from,next);
  const canAnimate = !reduced && !(sameBook && from.school === next.school);
  if (!document.startViewTransition || !canAnimate) {
    mount(next, sameBook);
    if (canAnimate) {
      document.documentElement.dataset.routeMotion=type;
      const content=app.querySelector('main, .wk-main');
      content?.classList.add('route-enter');
      content?.addEventListener('animationend',()=>{
        if(serial===navigationSerial){
          content.classList.remove('route-enter');
          delete document.documentElement.dataset.routeMotion;
        }
      },{once:true});
    }
    return;
  }

  let source, target;
  if (next.page==='library' && next.school && (!sameBook || from.school!==next.school)) {
    if(from.page==='home'||from.page==='library'&&!from.school){
      source=visibleSource(`[data-ink="${next.school.id}"] img`);
      target=`[data-ink="${next.school.id}/${next.material.id}"] img`;
    }
  } else if(next.page==='work'&&next.material&&from.page==='library'){
    source=visibleSource('.is-main-pick img') || visibleSource('.is-picked img');
    target=next.section==='chat' ? '.wk-chat-aside img' : '.wk-node[data-wk-node="reference"] img';
  }
  document.documentElement.dataset.routeMotion=type;
  if(source)source.style.viewTransitionName='print';
  let transition;
  try {
    transition=document.startViewTransition(()=>{
      // A skipped animation may still invoke its update callback. Mount only the newest route.
      if(serial!==navigationSerial)return;
      mount(next,sameBook);
      const arrival=source&&target&&app.querySelector(target);
      if(arrival)arrival.style.viewTransitionName='print';
    });
  } catch {
    mount(next,sameBook);
    delete document.documentElement.dataset.routeMotion;
    return;
  }
  activeTransition=transition;
  transition.ready.catch(()=>{});
  transition.finished.finally(()=>{
    if(serial===navigationSerial){
      app.querySelectorAll('[style*="view-transition-name"]').forEach(el=>el.style.removeProperty('view-transition-name'));
      delete document.documentElement.dataset.routeMotion;
      activeTransition=undefined;
    }
  }).catch(()=>{});
}

function hidePopups() {
  document.querySelectorAll('[data-popup][aria-expanded="true"]').forEach(button => {
    button.setAttribute('aria-expanded', 'false');
    button.nextElementSibling.hidden = true;
  });
}

document.addEventListener('click', async event => {
  const trigger = event.target.closest('[data-popup]');
  const wasOpen = trigger?.getAttribute('aria-expanded') === 'true';
  if (!event.target.closest('[data-popup-keep]')) hidePopups();
  if (trigger && !wasOpen) {
    trigger.setAttribute('aria-expanded', 'true');
    trigger.nextElementSibling.hidden = false;
    return;
  }
  /* ── 图库详情页：点击图样卡片 = 切换选中（多选，最多 4 张，可跨流派）。放大 / 收藏按钮不触发切换。 ── */
  if (routeInfo?.page === 'library' && routeInfo.school && event.target.closest('.prints .print')) {
    const card = event.target.closest('.prints .print');
    if (!event.target.closest('.enlarge, .favorite')) {
      const key = card.dataset.ink;
      const res = togglePick(key);
      if (!res.ok) {
        if (res.full) refsToast(`最多选 ${REF_PICK_MAX} 张参考图，已选满 ${REF_PICK_MAX} 张；请先移除一张再选新的。`);
        return;
      }
      refreshPickUI();
      if (res.removed) {
        const next = pickInfo();
        refsToast(`已移除《${res.title}》 · 已选 ${next.count} / ${REF_PICK_MAX} 张参考${next.count && next.list[0].key !== key ? `，主参考现为《${next.list[0].material.title}》` : ''}`);
      } else {
        refsToast(res.index === 0 ? `已选为主参考：《${res.title}》（第 1 / ${REF_PICK_MAX} 张）` : `已选为辅参考：《${res.title}》（第 ${res.index + 1} / ${REF_PICK_MAX} 张）`);
      }
      return;
    }
  }
  const button = event.target.closest('button, a');
  if (!button) {
    if (event.target === viewer) viewer.close();
    if (event.target === prefsDialog && prefsDialog) prefsDialog.close();
    return;
  }
  const action = button.dataset;
  /* ── 图库详情页：已选条里的移除 / 清空 ── */
  if (action.pickRemove) {
    const res = removePick(action.pickRemove);
    if (res) {
      refreshPickUI();
      const next = pickInfo();
      refsToast(`已移除《${res.title}》 · 已选 ${res.count} / ${REF_PICK_MAX} 张参考${res.count ? `，主参考为《${next.list[0].material.title}》` : ''}`);
      app.querySelector('.ref-pick-bar')?.focus({ preventScroll: true });
    }
    return;
  }
  if ('pickClear' in action) {
    clearPick();
    refreshPickUI();
    refsToast('已清空参考图，可以重新挑选（最多 4 张，可跨流派组合）。');
    app.querySelector('.ref-pick-bar')?.focus({ preventScroll: true });
    return;
  }
  /* ── 图样简介弹窗：点「选为参考图」切换选择（不关弹窗，提示与页面同步） ── */
  if (action.viewerPick) {
    const key = action.viewerPick;
    const res = togglePick(key);
    if (!res.ok) {
      if (res.full) refsToast(`最多选 ${REF_PICK_MAX} 张参考图，已选满 ${REF_PICK_MAX} 张；请先移除一张再选新的。`);
      return;
    }
    if (routeInfo?.page === 'library' && routeInfo.school) refreshPickUI();
    const nowPicked = pickInfo().list.some(it => it.key === key);
    button.setAttribute('aria-pressed', String(nowPicked));
    button.innerHTML = `${nowPicked ? '已选为参考图' : '选为参考图'} ${icon('arrow')}`;
    if (res.removed) refsToast(`已取消《${res.title}》的参考图选择`);
    else refsToast(res.index === 0 ? `已选为主参考：《${res.title}》（第 1 / ${REF_PICK_MAX} 张）` : `已选为辅参考：《${res.title}》（第 ${res.index + 1} / ${REF_PICK_MAX} 张）`);
    return;
  }
  /* ── 历史工程：#works 页面内的操作 ── */
  if ('worksFilter' in action) {
    worksState.mode = action.worksFilter;
    refreshWorksView();
    return;
  }
  if ('worksReset' in action) {
    resetWorksFilters();
    refreshWorksView();
    const input = document.querySelector('[data-works-search]') || document.querySelector('.works-empty .works-primary');
    if (input) input.focus();
    return;
  }
  if (action.worksView) { openWorklog(action.worksView, button); return; }
  if (action.worksRename) { openWorkrename(action.worksRename, button); return; }
  if (action.worksDelete) {
    const rec = Workshop.works.get(action.worksDelete);
    if (!rec) { refreshWorksView(); return; }
    if (!await confirmAction(`删除「${rec.title}」？\n它的聊天记录和本机工程快照会一起清除，无法撤销。`,'删除工程')) return;
    if(!Workshop.works.remove(rec.id)){refsToast('删除失败，请检查本机存储。');return;}
    refreshWorksView();
    const search = document.querySelector('[data-works-search]') || document.querySelector('.works-empty .works-primary') || document.querySelector('.works-empty .works-ghost');
    if (search) search.focus();
    return;
  }
  if ('worksClear' in action) {
    const list = Workshop.works.list();
    if (!list.length) return;
    if (!await confirmAction(`清空全部 ${list.length} 个历史工程？\n聊天记录、工程快照和对应的本机草稿都会清除，无法撤销。\n收藏、外观与偏好不受影响。`,'清空历史')) return;
    if(!Workshop.works.clear()){refsToast('清空失败，请检查本机存储。');return;}
    resetWorksFilters();
    refreshWorksView();
    const first = document.querySelector('.works-empty .works-primary') || document.querySelector('.works-empty .works-ghost');
    if (first) first.focus();
    return;
  }
  if (action.worksResume) {
    if (!Workshop.works.resume(action.worksResume)) refreshWorksView();
    return;
  }
  if ('worksCloseLog' in action) { worklogDialog?.close(); return; }
  if ('worksRenameCancel' in action) { workrenameDialog?.close(); return; }
  if (action.modeChoice) {
    homeMode = getMode(action.modeChoice);
    const selector = app.querySelector('.choose-mode');
    selector.innerHTML = `${icon(homeMode.icon)}<span>${homeMode.label}</span>${icon('down')}`;
    selector.nextElementSibling.innerHTML = modeList(true);
    app.querySelector('.story input').focus({ preventScroll: true });
  }
  if (button.closest('.wk') && button.matches('a[href^="#library"]') && !event.metaKey && !event.ctrlKey) {
    Workshop.rememberSketch();
  }
  if ('carouselPause' in action) {
    const shell = app.querySelector('.carousel-shell');
    const paused = shell.classList.toggle('is-paused');
    button.setAttribute('aria-pressed', paused);
    button.setAttribute('aria-label', paused ? '播放流派轮播' : '暂停流派轮播');
    button.innerHTML = icon(paused ? 'play' : 'pause');
  }
  if (action.carouselStep) {
    const window = app.querySelector('.carousel-window');
    const track = app.querySelector('.carousel-track');
    const groupWidth = track.firstElementChild.clientWidth;
    const animation = track.getAnimations()[0];
    if (animation && groupWidth) {
      const { duration, delay } = animation.effect.getTiming();
      const step = groupWidth / schools.length;
      const elapsed = Math.max(0, (animation.currentTime || 0) - delay);
      animation.currentTime = delay + (elapsed + Number(action.carouselStep) * duration * step / groupWidth + duration) % duration;
    } else {
      window.scrollBy({left: Number(action.carouselStep) * groupWidth / schools.length, behavior: prefs.motion==='reduced'||reduceMotion.matches?'instant':'smooth'});
    }
  }
  if (action.styleOption) window.HuaNianPrefs.set({ style: action.styleOption });
  if ('openPrefs' in action) { hidePopups(); showPrefs(); }
  if ('closePrefs' in action && prefsDialog) prefsDialog.close();
  if (action.pref === 'largeText') window.HuaNianPrefs.set({ largeText: action.value === '1' });
  if (action.pref === 'motion') window.HuaNianPrefs.set({ motion: action.value });
  if ('clearDrafts' in action) clearLocalDrafts();
  if (action.view) showViewer(action.view);
  if ('about' in action) showAbout();
  if ('dismiss' in action) viewer.close();
  if (action.favorite) {
    const key = action.favorite;
    if (favorites.has(key)) favorites.delete(key);
    else favorites.add(key);
    rememberFavorites();
    button.setAttribute('aria-pressed', favorites.has(key));
    if (routeInfo.page === 'projects' && routeInfo.section === 'favorites') mount(routeInfo, true);
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    document.querySelector('[data-popup][aria-expanded="true"]')?.focus();
    hidePopups();
  }
});
app.addEventListener('input', event => {
  if (event.target.matches('[data-works-search]')) {
    worksState.query = event.target.value;
    refreshWorksView();
    return;
  }
  if (event.target.matches('.story input')) homeText = event.target.value;
  if (!event.target.matches('.search-box input')) return;
  const term = event.target.value.trim();
  let results = 0;
  for (const card of app.querySelectorAll('.school-card')) {
    const school = findSchool(card.dataset.ink);
    const match = term
      ? school.materials.find(item => [school.name, school.region, item.title, item.keywords].join(' ').includes(term))
      : school.materials[0];
    card.hidden = !match;
    if (!match) continue;
    results++;
    /* 清空搜索后恢复流派封面（杨家埠用 1.74:1 的天河配封面，不再是第一张方图） */
    const cover = term ? { src: match.thumb || match.src, title: match.title } : (school.cover || school.materials[0]);
    card.href = term ? '#library/' + materialKey(school, match) : '#library/' + school.id;
    const img = card.querySelector('img');
    img.src = cover.src;
    img.alt = `${school.name}流派图样：${cover.title}`;
    img.style.objectPosition = term ? 'center 50%' : '';
  }
  app.querySelector('.no-match').hidden = results > 0;
});
app.addEventListener('submit', event => {
  if (!event.target.matches('.story')) return;
  event.preventDefault();
  homeText = event.target.elements.story.value;
  location.hash = workUrl(homeMode.id);
});

/* 图库参考图多选：供测试与其它脚本读取/驱动的稳定接口（存储键 huanian.refs.pick） */
window.HuaNianRefs = {
  key: REF_PICK_KEY,
  max: REF_PICK_MAX,
  list: () => pickInfo().list.map(it => ({ schoolId: it.schoolId, materialId: it.materialId, key: it.key, title: it.material.title, school: it.school.name, src: it.material.src })),
  count: () => pickInfo().count,
  schoolCount: () => pickInfo().schoolCount,
  toggle: key => togglePick(key),
  remove: key => removePick(key),
  clear: () => clearPick()
};

/* 首页流派轮播 · Dock 式悬停放大
   指针在轮播带内时，按与指针的水平距离给卡片写入 --dock（0–1），CSS 据此平滑放大；
   指针移到轮播带外或离开页面时复位（轮播暂停/恢复由 :hover 与 .is-paused 控制）。 */
(() => {
  const REACH = 2;          // 影响半径 = 卡片宽 × 2（左右各约两张卡）
  let frame = 0;
  let lastX = null;
  let active = false;
  const motionOff = () => prefs.motion === 'reduced' || reduceMotion.matches;
  const clearDock = () => {
    app.querySelectorAll('.carousel-group .school-card').forEach(card => {
      card.style.removeProperty('--dock');
      card.style.removeProperty('z-index');
    });
  };
  const stop = () => {
    if (!active && !frame) return;
    active = false; lastX = null;
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    clearDock();
  };
  const paint = () => {
    frame = 0;
    const track = app.querySelector('.carousel-track');
    if (!track || !active || lastX == null || motionOff()) { clearDock(); return; }
    for (const card of track.querySelectorAll('.carousel-group .school-card')) {
      const rect = card.getBoundingClientRect();
      const width = card.offsetWidth || 1;
      const center = rect.left + rect.width / 2;
      const t = Math.max(0, 1 - Math.abs(lastX - center) / (width * REACH));
      const eased = t * t * (3 - 2 * t);
      if (eased > 0.002) {
        card.style.setProperty('--dock', eased.toFixed(3));
        card.style.zIndex = String(Math.round(eased * 30));
      } else {
        card.style.removeProperty('--dock');
        card.style.removeProperty('z-index');
      }
    }
  };
  app.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const shell = event.target.closest ? event.target.closest('.carousel-shell') : null;
    if (!shell || event.target.closest('.carousel-arrow')) { stop(); return; }
    active = true; lastX = event.clientX;
    if (!frame) frame = requestAnimationFrame(paint);
  }, { passive: true });
  app.addEventListener('pointerleave', stop);
  window.addEventListener('blur', stop);
  reduceMotion.addEventListener?.('change', () => { if (motionOff()) stop(); });
})();

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.addEventListener('hashchange', navigate);
mount(readRoute(), false);
applyPrefs();

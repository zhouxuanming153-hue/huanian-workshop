/* =====================================================================
   画年 · 工作台引擎（玄墨鎏金版 · 随「设置」切换主题）
   ---------------------------------------------------------------------
   三种模式共享同一份工程（sessionStorage 保存当前标签页的工程；localStorage 的历史工程自动留存快照）：
     chat  对话创作：给长辈的「选择题 + 自由说话」
     pro   专业创作：自由画布，拖拽节点、直接连线；AI 一键整理是可选动作
     dual  双生画布：左边聊天，右边画布，同一份工程实时联动
   纯前端交互演示：不调用真实模型；图像为预设样张，页脚与节点内均有标注。
   ===================================================================== */
(function () {
  'use strict';

  let root = null;
  let S = null;
  const timers = { toast: 0, feedback: 0, flash: 0 };

  /* ─────────────────────────── 基础工具 ─────────────────────────── */
  const data = () => window.HuaNianData || { schools: [], modes: [] };
  const icon = (name, extra) => `<svg class="icon${extra ? ' ' + extra : ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"></use></svg>`;
  const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (obj) => JSON.parse(JSON.stringify(obj));
  const pad2 = (n) => String(n).padStart(2, '0');
  const stamp = () => { const d = new Date(); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const KEYS = ['story', 'color', 'layout', 'ratio'];

  /* ─────────────────────────── 选项与词典 ─────────────────────────── */
  const OPTION_DEFS = {
    story: {
      label: '题材', question: '想画哪一种题材？点一个就行，也可以直接跟我说。',
      items: [
        { name: '门神', hint: '镇宅守岁，一对门神贴门上', img: ['zhuxianzhen', 'a'], re: /门神|武将|秦琼|敬德|尉迟|镇宅|守门|贴门上|贴大门|辟邪/ },
        { name: '吉祥娃娃', hint: '胖娃娃抱鱼，添丁添福', img: ['yangliuqing', 'a'], re: /吉祥娃娃|娃娃|孩子|孙子|孙女|宝宝|胖小子|胖娃娃|抱鱼|连年有余|小孩|小朋友/ },
        { name: '阖家团圆', hint: '一家人围坐，热热闹闹', img: ['taohuawu', 'b'], re: /阖家团圆|团圆|全家|一家人|一家子|年夜饭|围坐|团聚|聚会|全家福/ }
      ]
    },
    color: {
      label: '主色调', question: '主色调想用哪一种？',
      items: [
        { name: '朱砂', hint: '喜庆、热烈', hex: '#c53c27', re: /朱砂|中国红|大红|红色|红火|红|喜庆/ },
        { name: '藤黄', hint: '明亮、富贵', hex: '#dfa333', re: /藤黄|明黄|金黄|金色|黄色|黄|富贵/ },
        { name: '石绿', hint: '清雅、生机', hex: '#468062', re: /石绿|翠绿|青绿|绿色|绿|翠|生机/ },
        { name: '花青', hint: '沉静、夜色', hex: '#315776', re: /花青|藏青|靛蓝|湖蓝|蓝色|蓝|夜色/ },
        { name: '墨色', hint: '素雅、水墨', hex: '#38302a', re: /墨色|水墨|黑色|黑|墨/ }
      ]
    },
    layout: {
      label: '画面构图', question: '画面想怎么排？',
      items: [
        { name: '居中', hint: '主体放在正中间', glyph: '中', re: /居中|中间|中央|正中/ },
        { name: '对称', hint: '左右成双成对', glyph: '对', re: /对称|两边|成双|成对|左右/ },
        { name: '满幅', hint: '铺满画面，热热闹闹', glyph: '满', re: /满幅|铺满|满满|满铺|挤满|满一点|热闹/ }
      ]
    },
    ratio: {
      label: '画幅比例', question: '画幅想做多大比例？',
      items: [
        { name: '1:1', hint: '方图 · 头像 / 社交方图', glyph: '方', re: /1\s*[:：比]\s*1|正方|方形|方图|方版/ },
        { name: '3:4', hint: '竖版 · 挂轴 / 门贴', glyph: '竖', re: /3\s*[:：比]\s*4|竖版|竖着|竖幅|竖|挂轴|条幅|立轴|立着/ },
        { name: '4:3', hint: '横版 · 横幅 / 封面', glyph: '横', re: /4\s*[:：比]\s*3|横版|横着|横|横幅|宽幅|宽屏/ }
      ]
    }
  };

  const STYLES = [
    { name: '天津杨柳青', hex: '#3c8a6e' },
    { name: '苏州桃花坞', hex: '#c98a9a' },
    { name: '山东杨家埠', hex: '#d8a13c' },
    { name: '河南朱仙镇', hex: '#c9482a' },
    { name: '高密扑灰年画', hex: '#8b6bb0' },
    { name: '河北武强', hex: '#3a8fa8' }
  ];

  const STAGES = [
    { id: 0, title: '构思与参考', tone: '#e2a85c' },
    { id: 1, title: '起稿与设色', tone: '#c59a6a' },
    { id: 2, title: '生成与精修', tone: '#e06a3d' },
    { id: 3, title: '审查与交付', tone: '#a9b779' }
  ];

  const CATALOG = [
    { type: 'reference', label: '图像参考', ico: '图', kind: '参考', stage: 0 },
    { type: 'story', label: '创作意图', ico: '意', kind: '意图', stage: 0 },
    { type: 'style', label: '流派风格', ico: '风', kind: '风格', stage: 0 },
    { type: 'layout', label: '画面构图', ico: '构', kind: '构图', stage: 1 },
    { type: 'line', label: '线稿与纹样', ico: '线', kind: '线稿', stage: 1 },
    { type: 'color', label: '主色调', ico: '色', kind: '设色', stage: 1 },
    { type: 'ratio', label: '画幅比例', ico: '幅', kind: '规格', stage: 1 },
    { type: 'generate', label: '图像生成', ico: '生', kind: '生成', stage: 2 },
    { type: 'refine', label: '局部精修', ico: '修', kind: '精修', stage: 2 },
    { type: 'text', label: '题款与印章', ico: '款', kind: '题款', stage: 2 },
    { type: 'culture', label: '文化审校', ico: '审', kind: '审校', stage: 3 },
    { type: 'rights', label: '素材授权', ico: '权', kind: '授权', stage: 3 },
    { type: 'review', label: '人工审定', ico: '定', kind: '审定', stage: 3 },
    { type: 'output', label: '多规格输出', ico: '出', kind: '输出', stage: 3 }
  ];
  const META = {};
  CATALOG.forEach((c) => { META[c.type] = c; });
  const DEFAULT_TYPES = ['reference', 'story', 'style', 'layout', 'line', 'color', 'ratio', 'generate', 'refine', 'culture', 'review', 'output'];
  const DEFAULT_EDGES = [
    ['reference', 'style'], ['story', 'layout'], ['style', 'layout'], ['layout', 'line'],
    ['line', 'generate'], ['color', 'generate'], ['ratio', 'generate'], ['generate', 'refine'],
    ['refine', 'culture'], ['culture', 'review'], ['review', 'output']
  ];
  /* 初始是「自由散排」：没有分组框、没有固定泳道，用户自己拖、自己连。 */
  const INITIAL_POS = {
    reference: [56, 40], story: [56, 308], style: [56, 494],
    layout: [350, 24], line: [350, 188], color: [350, 358], ratio: [350, 522],
    generate: [650, 68], refine: [650, 314], text: [650, 500],
    culture: [950, 28], rights: [950, 214], review: [950, 392], output: [950, 566]
  };
  const RIGHTS = ['已获授权 · 企业可用', '限定用途 · 仅约定期限内', '仅内部留存 · 不对外使用'];
  const CULTURE_ITEMS = [
    { id: 'meaning', text: '彩头寓意核对：题材吉祥，无歧义' },
    { id: 'color', text: '配色合乎流派习惯，不俗不艳' },
    { id: 'taboo', text: '人物、器物与文字无民俗禁忌' },
    { id: 'right', text: '参考图与题款来源清楚，可说明授权' }
  ];
  const QUALITIES = ['标准 · 2K', '高清 · 4K', '印刷 · 300dpi'];
  const STORY_IMG = [['zhuxianzhen', 'a'], ['yangliuqing', 'a'], ['taohuawu', 'b']];

  const materialSrc = (schoolId, matId) => {
    const schools = data().schools || [];
    const sc = schools.find((x) => x.id === schoolId);
    const mt = sc && (sc.materials || []).find((m) => m.id === matId);
    return mt ? mt.src : '';
  };
  const storyMat = (idx) => {
    const pair = STORY_IMG[idx] || STORY_IMG[1];
    return { src: materialSrc(pair[0], pair[1]), isOriginal: false };
  };

  /* ─────────────────────────── 参考图（多选 · 跨流派融合示意） ───────────────────────────
     project.refs: [{ schoolId, materialId, aspect }]，最多 4 张，顺序即参考顺序，第一项恒为主参考。
     主参考 aspect 恒为 ''；辅参考 aspect ∈ ['配色','纹样','构图']，默认「配色」。
     legacy 字段 project.schoolId / project.material 始终同步为 refs[0]（无参考时为 null）。
     演示版不做真实模型融合，多参考只做「融合示意」标注与素材合成示意。 */
  const REF_MAX = 4;
  const REF_PICK_KEY = 'huanian.refs.pick';
  const REF_ASPECTS = ['配色', '纹样', '构图'];
  const REF_ASPECT_DEFAULT = '配色';
  function clearPendingPick() {
    try { sessionStorage.removeItem(REF_PICK_KEY); } catch (err) { /* 无痕模式：忽略 */ }
  }
  /* 读取图库详情页写入的待带入 pick（校验有效、去重、最多 4 张），不修改存储 */
  function readPendingPick() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(REF_PICK_KEY) || 'null');
      if (!Array.isArray(raw)) return [];
      const out = [];
      raw.forEach((it) => {
        if (!it || typeof it !== 'object') return;
        const sc = (data().schools || []).find((x) => x.id === it.schoolId);
        const mt = sc && (sc.materials || []).find((m) => m.id === it.materialId);
        if (!mt || out.some((x) => x.schoolId === sc.id && x.materialId === mt.id)) return;
        if (out.length >= REF_MAX) return;
        out.push({ schoolId: sc.id, materialId: mt.id, aspect: out.length === 0 ? '' : REF_ASPECT_DEFAULT });
      });
      return out;
    } catch (err) { return []; }
  }
  /* 把 (schoolId, materialId) 解析成带详情的参考图对象；无效返回 null */
  function refRow(schoolId, materialId, aspect) {
    const schools = data().schools || [];
    const sc = schools.find((s) => s.id === schoolId);
    const mt = sc ? (sc.materials || []).find((m) => m.id === materialId) : null;
    if (!sc || !mt) return null;
    return {
      schoolId: sc.id, materialId: mt.id, aspect: aspect || '',
      school: sc, material: mt, src: mt.src, title: mt.title,
      credit: mt.credit || 'AI 创作示意', isOriginal: mt.id === 'original'
    };
  }
  /* 规范化 refs：过滤不存在的学校/素材、去重、上限 4、首项 aspect 清空、辅项非法回退「配色」 */
  function cleanRefs(list) {
    const out = [];
    const schools = data().schools || [];
    (Array.isArray(list) ? list : []).forEach((it) => {
      if (!it || typeof it !== 'object') return;
      const schoolId = it.schoolId || it.school;
      const materialId = it.materialId || it.material;
      if (!schoolId || !materialId) return;
      if (schools.length) {
        const sc = schools.find((s) => s.id === schoolId);
        if (!sc || !(sc.materials || []).some((m) => m.id === materialId)) return;
      }
      if (out.some((x) => x.schoolId === schoolId && x.materialId === materialId)) return;
      if (out.length >= REF_MAX) return;
      const main = out.length === 0;
      const aspect = !main && REF_ASPECTS.indexOf(it.aspect) >= 0 ? it.aspect : (main ? '' : REF_ASPECT_DEFAULT);
      out.push({ schoolId: String(schoolId), materialId: String(materialId), aspect });
    });
    return out;
  }
  /* 旧工程迁移：没有 refs 字段时，用 raw.schoolId + raw.material 生成单张主参考（素材无效则空） */
  function migrateRawRefs(raw) {
    if (!raw || !raw.schoolId || !raw.material) return [];
    return cleanRefs([{ schoolId: raw.schoolId, materialId: raw.material, aspect: '' }]);
  }
  /* 同步 legacy 字段：refs 非空时 schoolId / material 恒等于主参考；refs 为空时统一置 null（空状态） */
  function syncLegacyRefs(p) {
    if (!p) return p;
    p.refs = cleanRefs(p.refs);
    if (p.refs.length) {
      p.schoolId = p.refs[0].schoolId;
      p.material = p.refs[0].materialId;
    } else {
      p.schoolId = null;
      p.material = null;
    }
    return p;
  }
  /* 带详情的参考图列表（保持顺序，第一项为主参考） */
  function refsOf(p) {
    const list = p && Array.isArray(p.refs) ? p.refs : [];
    const out = [];
    list.forEach((r) => {
      if (!r) return;
      const row = refRow(r.schoolId, r.materialId, r.aspect);
      if (row) out.push(row);
    });
    return out;
  }
  /* 跨流派信息：names 按出现顺序去重；cross 表示覆盖 ≥2 个流派 */
  function crossOf(list) {
    const names = [];
    (list || []).forEach((r) => {
      const name = r.school && r.school.name ? r.school.name : '';
      if (name && names.indexOf(name) < 0) names.push(name);
    });
    return { names, cross: names.length >= 2 };
  }
  function crossTextOf(list) {
    const c = crossOf(list);
    if (!c.cross) return '';
    return '跨流派融合示意：' + c.names.join(' + ') + '（演示版为素材合成示意，不调用真实模型）';
  }

  /* ─────────────────────────── 工程数据 ─────────────────────────── */
  function makeNode(type) {
    const meta = META[type];
    const pos = INITIAL_POS[type] || [420, 240];
    return { id: type, type, title: meta.label, status: '待处理', version: 1, x: pos[0], y: pos[1], detail: '' };
  }

  function blankProject(school, material) {
    return {
      workId: newWorkId(),
      key: school ? school.id : 'flow',
      schoolId: school ? school.id : null,
      material: material ? material.id : null,
      refs: [],
      draft: '', instruction: '',
      story: null, color: null, layout: null, ratio: null,
      style: school ? school.name : null,
      confirmed: { story: false, color: false, layout: false, ratio: false },
      nodes: DEFAULT_TYPES.map(makeNode),
      edges: DEFAULT_EDGES.map(([from, to]) => ({ from, to })),
      audit: [],
      messages: [],
      turn: 0, started: false,
      requests: [],
      rawInputs: [],
      variant: 0,
      refine: { target: '局部', how: '' },
      inscription: { text: '', sign: '', pos: 'bottom' },
      cultureChecks: {}, culturePassed: false,
      rights: { scope: 0 },
      reviewDecision: '', reviewNote: '',
      outputs: { specs: ['4:3'], quality: QUALITIES[0] },
      exports: [],
      view: null,
      groups: []
    };
  }

  function normalizeProject(raw, school, material) {
    const base = blankProject(school,material);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
    const p = {...base,...raw};
    const plain = (value) => value && typeof value==='object' && !Array.isArray(value) ? value : {};
    const str = (value,fallback='') => typeof value==='string' ? value : fallback;
    const finite = (value,fallback=0) => typeof value==='number' && Number.isFinite(value) ? value : fallback;
    const entries = (value) => Array.isArray(value) ? value : [];
    if(typeof p.workId!=='string'||!p.workId)p.workId=newWorkId();
    p.key=school ? school.id : (typeof raw.key==='string' && (raw.key==='flow'||data().schools.some(s=>s.id===raw.key)) ? raw.key : 'flow');
    p.refs=Array.isArray(raw.refs)?cleanRefs(raw.refs):migrateRawRefs(raw);
    syncLegacyRefs(p);
    p.draft=str(raw.draft);p.instruction=str(raw.instruction);
    p.style=str(raw.style,school?.name || '') || null;
    p.confirmed={...base.confirmed};
    KEYS.forEach(key=>{
      const index=raw[key];
      p[key]=Number.isInteger(index)&&index>=0&&index<OPTION_DEFS[key].items.length?index:null;
      p.confirmed[key]=p[key]!==null&&plain(raw.confirmed)[key]===true;
    });
    p.variant=clamp(Math.trunc(finite(raw.variant)),0,2);
    p.turn=clamp(Math.trunc(finite(raw.turn)),0,5);
    p.started=raw.started===true;
    p.refine={target:str(plain(raw.refine).target,base.refine.target),how:str(plain(raw.refine).how)};
    const inscription=plain(raw.inscription);
    p.inscription={text:str(inscription.text),sign:str(inscription.sign),pos:str(inscription.pos,base.inscription.pos)};
    p.rights={scope:clamp(Math.trunc(finite(plain(raw.rights).scope)),0,RIGHTS.length-1)};
    p.outputs={specs: [...new Set(entries(plain(raw.outputs).specs).filter(spec=>['1:1','3:4','4:3'].includes(spec)))],quality:QUALITIES.includes(plain(raw.outputs).quality)?raw.outputs.quality:QUALITIES[0]};
    if(!p.outputs.specs.length)p.outputs.specs=base.outputs.specs;
    p.cultureChecks=Object.fromEntries(CULTURE_ITEMS.map(item=>[item.id,plain(raw.cultureChecks)[item.id]===true]));
    p.culturePassed=raw.culturePassed===true;
    p.reviewDecision=['pass','revise'].includes(raw.reviewDecision)?raw.reviewDecision:'';
    p.reviewNote=str(raw.reviewNote);

    // A deliberately cleared canvas is a valid project. Malformed data alone uses defaults.
    const nodes=Array.isArray(raw.nodes)?raw.nodes:base.nodes;
    const used=new Set();
    p.nodes=nodes.filter(n=>n&&Object.hasOwn(META,n.type)).map(n=>{
      const defaults=makeNode(n.type);
      const stem=typeof n.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(n.id)?n.id:n.type;
      let id=stem, suffix=2;
      while(used.has(id))id=stem+'-'+suffix++;
      used.add(id);
      return {...defaults,id,title:str(n.title,defaults.title),detail:str(n.detail),status:str(n.status,defaults.status),
        version:Math.max(1,Math.trunc(finite(n.version,1))),
        x:clamp(finite(n.x,defaults.x),-100000,100000),y:clamp(finite(n.y,defaults.y),-100000,100000)};
    });
    p.edges=[];
    const outgoing=new Map();
    const reachesTarget=(source,target)=>{
      const seen=new Set(), queue=[source];
      while(queue.length){
        const id=queue.pop();
        if(id===target)return true;
        if(seen.has(id))continue;
        seen.add(id); queue.push(...(outgoing.get(id)||[]));
      }
      return false;
    };
    (Array.isArray(raw.edges)?raw.edges:base.edges).forEach(edge=>{
      if(!edge||typeof edge.from!=='string'||typeof edge.to!=='string'||!used.has(edge.from)||!used.has(edge.to)||edge.from===edge.to)return;
      const targets=outgoing.get(edge.from)||[];
      if(targets.includes(edge.to)||reachesTarget(edge.to,edge.from))return;
      targets.push(edge.to);outgoing.set(edge.from,targets);p.edges.push({from:edge.from,to:edge.to});
    });
    p.audit=entries(raw.audit).filter(a=>a&&typeof a==='object').slice(-240).map(a=>({
      ...a,stamp:str(a.stamp),action:str(a.action),kind:str(a.kind,'记录'),
      ids:entries(a.ids).filter(id=>typeof id==='string'),
      versions:entries(a.versions).filter(v=>Number.isInteger(v)&&v>=1)
    }));
    p.messages=entries(raw.messages).filter(m=>m&&typeof m==='object'&&typeof m.text==='string').map(m=>({
      role:['user','ai','note'].includes(m.role)?m.role:'ai',text:m.text,
      chips:m.chips&&(['confirm','revise'].includes(m.chips.key)||Object.hasOwn(OPTION_DEFS,m.chips.key))?
        {key:m.chips.key,exclude:entries(m.chips.exclude).filter(Number.isInteger)}:null,
      result:m.role==='ai'&&m.result&&typeof m.result==='object'&&!Array.isArray(m.result)?resultSnapshot(m.result):null
    }));
    // Restore the latest draft in conversations saved before inline result cards existed.
    const legacyReplies=p.messages.filter(m=>m.role==='ai'&&m.text.includes('右边画布已经开始起稿了，您可以过去看看；'));
    if(p.turn===5&&legacyReplies.length&&!p.messages.some(m=>m.result)) {
      const latest=legacyReplies[legacyReplies.length-1];
      latest.result=resultSnapshot(p);
    }
    legacyReplies.forEach(m=>{m.text=m.text.replace('右边画布已经开始起稿了，您可以过去看看；','小稿已经起好了；');});
    p.requests=entries(raw.requests).filter(item=>typeof item==='string');
    p.rawInputs=entries(raw.rawInputs).filter(item=>item&&typeof item.text==='string');
    p.exports=entries(raw.exports).filter(item=>typeof item==='string'||item&&typeof item.text==='string').map(item=>typeof item==='string'?{text:item,stamp:''}:item);
    p.groups=entries(raw.groups).filter(g=>g&&STAGES.some(stage=>stage.id===g.stage)&&Array.isArray(g.ids)).map(g=>({
      stage:g.stage,title:str(g.title),ids:[...new Set(g.ids.filter(id=>used.has(id)))]
    })).filter(g=>g.ids.length);
    const view=plain(raw.view);
    p.view=Number.isFinite(view.x)&&Number.isFinite(view.y)&&Number.isFinite(view.scale)&&view.scale>0?
      {x:clamp(view.x,-100000,100000),y:clamp(view.y,-100000,100000),scale:clamp(view.scale,.16,2.4)}:null;
    delete p.drawer; delete p.panelTab; delete p.paletteOpen;
    return p;
  }

  const STORE_PREFIX = 'huanian.workflow.v3.';
  function storeId(key) { return STORE_PREFIX + key; }
  function saveProject() {
    if (!S) return;
    try { sessionStorage.setItem(storeId(S.project.key), JSON.stringify(S.project)); } catch (err) { /* 无痕模式下降级为内存工程 */ }
    scheduleArchive();
  }
  function loadProject(key) {
    try {
      const raw = sessionStorage.getItem(storeId(key));
      return raw ? JSON.parse(raw) : null;
    } catch (err) { return null; }
  }

  /* ─────────────────────────── 历史工程（localStorage · 只在本机） ───────────────────────────
     sessionStorage 仍是「当前会话工程」；localStorage 里按 workId 存一份快照和完整聊天记录。
     只有用户点「继续创作」时才把快照写回 sessionStorage，不会自动恢复。 */
  const WORKS_KEY = 'huanian.works.v1';
  const WORKS_MAX = 40;
  const ARCHIVE_DELAY = 380;
  const WORK_MODES = ['chat', 'pro', 'dual'];
  let archiveTimer = 0;
  let archiveDirty = false;
  function newWorkId() {
    return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  const workModeName = (id) => ({ chat: '对话创作', pro: '专业创作', dual: '双生画布' }[id] || '对话创作');
  const workModeBadge = (id) => ({ chat: '对话', pro: '专业', dual: '双生' }[id] || '对话');

  function readWorks() {
    try {
      const raw = JSON.parse(localStorage.getItem(WORKS_KEY) || '[]');
      const list = Array.isArray(raw) ? raw : (raw && typeof raw === 'object' ? Object.values(raw) : []);
      return list.filter((w) => w && typeof w === 'object' && w.id && w.project && typeof w.project === 'object').map((w) => {
        const p = Object.assign({}, w.project);
        const messages = Array.isArray(w.messages) ? w.messages : (Array.isArray(p.messages) ? p.messages : []);
        p.messages = messages;
        if (!p.workId) p.workId = String(w.id);
        const mode = WORK_MODES.includes(w.mode) ? w.mode : 'chat';
        return {
          id: String(w.id),
          title: String(w.title || defaultWorkTitle(p, mode)),
          customTitle: w.customTitle === true,
          mode,
          schoolId: w.schoolId || p.schoolId || null,
          material: w.material || p.material || null,
          story: w.story || optionName('story', p.story),
          color: w.color || optionName('color', p.color),
          layout: w.layout || optionName('layout', p.layout),
          ratio: w.ratio || optionName('ratio', p.ratio),
          messages,
          stats: Object.assign({ messages: messages.length, nodes: 0, edges: 0 }, w.stats || {}),
          updatedAt: Number(w.updatedAt) || 0,
          key: w.key || p.key || w.schoolId || 'flow',
          project: p
        };
      }).sort((a, b) => b.updatedAt - a.updatedAt);
    } catch (err) { return []; }
  }

  function writeWorks(list) {
    try { localStorage.setItem(WORKS_KEY, JSON.stringify(list)); return true; } catch (err) { return false; }
  }

  function defaultWorkTitle(p, modeId) {
    const modeName = workModeName(modeId);
    const draft = String((p && p.draft) || '').replace(/\s+/g, ' ').trim();
    if (draft) return draft.length > 18 ? draft.slice(0, 18) + '…' : draft;
    const theme = p ? optionName('story', p.story) : null;
    return theme ? `${theme} · ${modeName}` : `未命名年画 · ${modeName}`;
  }

  function workRecordFromProject(p, existing) {
    const copy = clone(p);
    const messages = Array.isArray(copy.messages) ? copy.messages : [];
    const nodes = Array.isArray(copy.nodes) ? copy.nodes : [];
    const edges = Array.isArray(copy.edges) ? copy.edges : [];
    const custom = !!(existing && existing.customTitle);
    return {
      id: copy.workId,
      title: (custom && existing.title) ? existing.title : defaultWorkTitle(copy, S.mode),
      customTitle: custom,
      mode: WORK_MODES.includes(S.mode) ? S.mode : 'chat',
      /* 记录级 legacy 字段与 refs 主参考保持一致：无参考图时就是 null（不再回退到 URL 里的素材） */
      schoolId: copy.schoolId || null,
      material: copy.material || null,
      story: optionName('story', copy.story),
      color: optionName('color', copy.color),
      layout: optionName('layout', copy.layout),
      ratio: optionName('ratio', copy.ratio),
      messages,
      stats: { messages: messages.length, nodes: nodes.length, edges: edges.length },
      updatedAt: Date.now(),
      key: copy.key,
      project: copy
    };
  }

  /* 立即把当前工程写入历史（同一 workId 原地更新；超过上限时淘汰最旧的非当前记录） */
  function archiveProject() {
    clearTimeout(archiveTimer); archiveTimer = 0;
    if (!S || !S.project || !S.project.workId) { archiveDirty = false; return false; }
    const id = S.project.workId;
    const list = readWorks();
    const existing = list.find((w) => w.id === id) || null;
    const record = workRecordFromProject(S.project, existing);
    const rest = list.filter((w) => w.id !== id).sort((a, b) => b.updatedAt - a.updatedAt);
    const ok = writeWorks([record].concat(rest).slice(0, WORKS_MAX));
    archiveDirty = false;
    return ok;
  }

  /* saveProject 很频繁（拖动、fitView、对话、编辑）：合并后再写 localStorage */
  function scheduleArchive() {
    archiveDirty = true;
    clearTimeout(archiveTimer);
    archiveTimer = setTimeout(function () { archiveTimer = 0; archiveProject(); }, ARCHIVE_DELAY);
  }

  function flushArchive() {
    if (!archiveDirty && !archiveTimer) return;
    archiveProject();
  }

  window.addEventListener('pagehide', flushArchive);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushArchive();
  });

  function workById(id) { return readWorks().find((w) => w.id === id) || null; }

  /* 重命名只改记录的标题，并标记为自定义，之后归档不再覆盖它 */
  function renameWork(id, title) {
    const next = String(title == null ? '' : title).replace(/\s+/g, ' ').trim();
    if (!next) return '';
    const list = readWorks();
    const rec = list.find((w) => w.id === id);
    if (!rec) return '';
    rec.title = next.slice(0, 40);
    rec.customTitle = true;
    return writeWorks(list) ? rec.title : '';
  }

  /* 删除记录；如果当前标签页的 sessionStorage 工程正好是它，也一并清掉 */
  function deleteWork(id) {
    const list = readWorks();
    const rec = list.find((w) => w.id === id);
    if (!rec) return false;
    if (!writeWorks(list.filter((w) => w.id !== id))) return false;
    if (S && S.project && S.project.workId === id) { clearTimeout(archiveTimer); archiveTimer = 0; archiveDirty = false; }
    try {
      const key = storeId((rec.project && rec.project.key) || rec.key || 'flow');
      const raw = sessionStorage.getItem(key);
      if (raw) {
        let current = null;
        try { current = JSON.parse(raw); } catch (err) { current = null; }
        if (!current || !current.workId || current.workId === id) sessionStorage.removeItem(key);
      }
    } catch (err) { /* 无痕模式：忽略 */ }
    return true;
  }

  /* 清空全部历史工程 + 相关的 sessionStorage 草稿（收藏、外观偏好等不受影响） */
  function clearWorks() {
    const list = readWorks();
    const keys = new Set(list.map((w) => storeId((w.project && w.project.key) || w.key || 'flow')));
    if (!writeWorks([])) return 0;
    if (S) { clearTimeout(archiveTimer); archiveTimer = 0; archiveDirty = false; }
    try {
      keys.forEach((key) => {
        if (sessionStorage.getItem(key) != null) sessionStorage.removeItem(key);
      });
    } catch (err) { /* 忽略 */ }
    return list.length;
  }

  /* 点「继续创作」：把快照写回对应的 sessionStorage key，再跳到原来的模式与学校/素材 */
  function resumeWork(id) {
    const rec = workById(id);
    if (!rec || !rec.project) return false;
    /* 从历史工程「继续创作」：不读取图库待带入的 pick，避免污染历史工程的参考图 */
    clearPendingPick();
    const schools = data().schools || [];
    const savedKey=rec.project.key || rec.key;
    const school=savedKey==='flow' ? null : (schools.find(s=>s.id===savedKey) || schools.find(s=>s.id===rec.schoolId) || null);
    const modeId = WORK_MODES.includes(rec.mode) ? rec.mode : 'chat';
    const key=school?school.id:'flow';
    const p = normalizeProject(rec.project, school, null);
    p.workId = rec.id;
    p.key = key;
    syncLegacyRefs(p);
    if (!p.messages.length) ensureGreeting(p);
    const material = school ? ((school.materials || []).find((m) => m.id === p.material) || school.materials[0]) : null;
    /* 只有真正没有 refs 字段的旧工程，才在素材无效时回退到该校第一张（保持旧行为）；新数据 refs 为空就是空状态 */
    if (school && material && !p.refs.length && !Array.isArray(rec.project.refs)) {
      p.refs = [{ schoolId: school.id, materialId: material.id, aspect: '' }];
      syncLegacyRefs(p);
    }
    try { sessionStorage.setItem(storeId(key), JSON.stringify(p)); } catch (err) { return false; }
    const mainMat = school && p.refs[0]?.schoolId===school.id ? (school.materials.find(m=>m.id===p.refs[0].materialId)||material) : null;
    location.hash = school
      ? '#work/' + modeId + '/' + school.id + '/' + (mainMat ? mainMat.id : 'a')
      : '#work/' + modeId;
    return true;
  }

  function findNode(id) { return S.project.nodes.find((n) => n.id === id); }
  function nodeEl(id) { return root ? root.querySelector(`.wk-node[data-wk-node="${id}"]`) : null; }
  const nodeName = (id) => { const n = findNode(id); return n ? n.title : id; };

  /* ─────────────────────────── 解析引擎（不联网的关键词 + 否定 + 多意图） ─────────────────────────── */
  function lastMatch(text, key) {
    let best = null;
    OPTION_DEFS[key].items.forEach((item, idx) => {
      const re = new RegExp(item.re.source, 'g');
      let m; let pos = -1;
      while ((m = re.exec(text)) !== null) { pos = m.index + m[0].length; if (m[0].length === 0) re.lastIndex++; }
      if (pos >= 0 && (!best || pos > best.pos)) best = { idx, pos };
    });
    return best ? best.idx : null;
  }
  const matchesAnyKey = (text) => KEYS.some((k) => lastMatch(text, k) !== null);

  function parseIntent(raw) {
    const input = String(raw || '').trim();
    const banned = {};
    const positive = [];
    const negativeClauses = [];
    const negRe = /^(?:不要|别要|别用|不用|不想要|不想|去掉|删掉|排除|除了|不喜欢|不是|别选|不选|别|不)/;
    const clauses = input.split(/[，。；;,.!！?？\n]+/).map((s) => s.trim()).filter(Boolean);
    clauses.forEach((clause) => {
      if (negRe.test(clause)) {
        let rest = clause.replace(negRe, '').replace(/^(?:要|用|把|那个|这个|太)/, '');
        rest = rest.replace(/^(?:要|用|把)/, '');
        const hit = {};
        KEYS.forEach((k) => { const idx = lastMatch(rest, k); if (idx !== null) hit[k] = idx; });
        if (Object.keys(hit).length) {
          Object.keys(hit).forEach((k) => { (banned[k] = banned[k] || []).push(hit[k]); });
          negativeClauses.push({ clause, hit });
        } else {
          negativeClauses.push({ clause, hit: {}, vague: true });
        }
      } else if (/^(?:要|把|用|想|还是|那|那就)/.test(clause) && clause.length <= 3) {
        /* “要绿”“那就黄”这类极短的补充，也算肯定句 */
        positive.push(clause);
      } else {
        positive.push(clause);
      }
    });
    const positiveText = positive.join('，');
    const found = {};
    KEYS.forEach((key) => {
      const idx = lastMatch(positiveText, key);
      if (idx !== null && !(banned[key] && banned[key].includes(idx))) found[key] = idx;
    });
    const unmatched = positive.filter((c) => !matchesAnyKey(c));
    return { found, banned, negativeClauses, unmatched, positiveText, input };
  }

  /* 兼容旧方法名：对话里自由输入的一句指令 */
  function readInstruction(text, project) {
    const parsed = parseIntent(text);
    const changes = {};
    KEYS.forEach((key) => {
      if (parsed.found[key] !== undefined && project[key] !== parsed.found[key]) changes[key] = parsed.found[key];
    });
    return { parsed, changes };
  }

  /* ─────────────────────────── 审计、反馈与刷新 ─────────────────────────── */
  function record(action, ids, kind) {
    const p = S.project;
    const hit = [];
    (ids || []).forEach((id) => {
      const n = p.nodes.find((x) => x.id === id) || p.nodes.find((x) => x.type === id);
      if (n && !hit.includes(n.id)) hit.push(n.id);
    });
    hit.forEach((id) => {
      const n = p.nodes.find((x) => x.id === id);
      n.version += 1;
      n.status = '已修改';
    });
    const entry = {
      stamp: stamp(), action, ids: hit, kind: kind || '用户编辑',
      versions: hit.map((id) => { const n = p.nodes.find((x) => x.id === id); return n.version; })
    };
    p.audit.push(entry);
    if (p.audit.length > 240) p.audit = p.audit.slice(-240);
    refreshMeta();
    refreshNodeFaces();
    return entry;
  }

  function feedback(msg) {
    if (!root) return;
    const el = root.querySelector('.wk-feedback');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    clearTimeout(timers.feedback);
    timers.feedback = setTimeout(() => { el.classList.remove('is-show'); }, 3400);
  }

  function toast(msg) {
    if (!root) return;
    const el = root.querySelector('.wk-toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(timers.toast);
    timers.toast = setTimeout(() => { el.hidden = true; }, 3600);
  }

  function flashNode(id) {
    const el = nodeEl(id);
    if (!el) return;
    el.classList.add('is-flash');
    clearTimeout(timers.flash);
    timers.flash = setTimeout(() => { if (el) el.classList.remove('is-flash'); }, 700);
  }

  function refreshMeta() {
    if (!root || !S) return;
    const p = S.project;
    const c = root.querySelector('.wk-count');
    if (c) c.textContent = `${p.nodes.length} 节点 · ${p.edges.length} 连线`;
    const a = root.querySelector('.wk-audit-count');
    if (a) a.textContent = `审计 ${p.audit.length}`;
    const aiBtn = root.querySelector('[data-wk-organize]');
    if (aiBtn) aiBtn.setAttribute('aria-pressed', p.groups && p.groups.length ? 'true' : 'false');
    const undo = root.querySelector('[data-wk-undo]');
    if (undo) { undo.disabled = !S.undoStack.length; undo.title = S.undoStack.length ? `撤销（${S.undoStack.length} 步可退）⌘Z` : '没有可撤销的操作'; }
    const redo = root.querySelector('[data-wk-redo]');
    if (redo) { redo.disabled = !S.redoStack.length; redo.title = S.redoStack.length ? '重做（⌘⇧Z）' : '没有可重做的操作'; }
  }

  /* 不整板重绘，只把每个节点的版本号 / 状态字同步成最新数据（拖动、连线、改名后立刻可见） */
  function refreshNodeFaces() {
    if (!root || !S) return;
    S.project.nodes.forEach(function (n) {
      const el = root.querySelector('.wk-node[data-wk-node="' + (window.CSS && CSS.escape ? CSS.escape(n.id) : n.id) + '"]');
      if (!el) return;
      const v = el.querySelector('.wk-node-ver');
      if (v) v.textContent = 'v' + n.version;
      const st = el.querySelector('.wk-node-status');
      if (st) { st.textContent = n.status; st.className = 'wk-node-status ' + statusClass(n.status); }
      el.setAttribute('title', n.title + ' · v' + n.version + ' · ' + n.status);
    });
  }

  /* ─────────────────────────── 对话创作 ─────────────────────────── */
  const optionName = (key, idx) => (idx === null || idx === undefined || !OPTION_DEFS[key].items[idx]) ? null : OPTION_DEFS[key].items[idx].name;

  function summaryLine(p) {
    return [
      '题材：' + (optionName('story', p.story) || '待选'),
      '主色：' + (optionName('color', p.color) || '待选'),
      '构图：' + (optionName('layout', p.layout) || '待选'),
      '比例：' + (optionName('ratio', p.ratio) || '待选')
    ].join(' · ');
  }

  // A result stores the parameters and references at the moment it was produced.
  // Later changes to the working canvas must not rewrite earlier chat previews.
  function resultSnapshot(p) {
    const result={refs:cleanRefs(p.refs),style:typeof p.style==='string'?p.style:'',variant:Number.isInteger(p.variant)?clamp(p.variant,0,2):0};
    KEYS.forEach(key=>{
      const index=p[key];
      result[key]=Number.isInteger(index)&&index>=0&&index<OPTION_DEFS[key].items.length?index:null;
    });
    return result;
  }

  function addDraftResult(p, text, action) {
    p.variant=(p.variant+1)%3;
    p.messages.push({role:'ai',text,chips:{key:'revise'},result:resultSnapshot(p)});
    record(action,['generate','output'],'AI 生成');
    const node=findNode('generate');
    if(node){node.status='已生成';node.detail='预设样图 · 变体 '+(p.variant+1);}
  }

  function ensureGreeting(p) {
    if (p.messages.length) return;
    p.messages.push({
      role: 'ai',
      text: '您好呀，我是画年小画师。想画一幅什么样的年画？点下面的题材就行，也可以直接打字告诉我——想到什么说什么。',
      chips: { key: 'story' }
    });
    p.turn = 0;
  }

  function pushAI(text, chips) {
    S.project.messages.push({ role: 'ai', text, chips: chips || null });
  }
  function pushUser(text) {
    S.project.messages.push({ role: 'user', text });
  }

  function scrollChatToBottom() {
    if (!root) return;
    const sc = root.querySelector('.wk-chat-scroll');
    if (sc) sc.scrollTop = sc.scrollHeight;
  }

  function afterChatAction() {
    if (!S) return;
    saveProject();
    refreshChat();
    refreshMeta();
    if (root.querySelector('.wk-viewport')) redrawBoard();
    if (S.drawer) refreshPanel();
  }

  function selectChoice(key, valueRaw) {
    if (!S) return;
    const p = S.project;
    if (key === 'confirm') { confirmPlan(); return; }
    if (key === 'revise') { revisePlan(); return; }
    if (!OPTION_DEFS[key]) return;
    const idx = parseInt(valueRaw, 10);
    const item = OPTION_DEFS[key].items[idx];
    if (!item) return;
    const was = p[key];
    p.messages.push({ role: 'user', text: item.name });
    p[key] = idx;
    p.confirmed[key] = true;
    p.started = true;
    if (key === 'story' && was !== idx) p.variant = 0;
    if (was !== idx || true) record(`对话选择${OPTION_DEFS[key].label}：「${item.name}」`, [key], '对话选择');
    pushAI(`好，${OPTION_DEFS[key].label}就用「${item.name}」。`);
    askNextOrSummary(p);
    afterChatAction();
    scrollChatToBottom();
    const active = document.activeElement;
    if (active && active.closest && active.closest('.wk-thread')) {
      const sc = root.querySelector('.wk-chat-scroll');
      if (sc) sc.focus({ preventScroll: true });
    }
  }

  function askNextOrSummary(p, exclude) {
    const next = KEYS.find((k) => !p.confirmed[k]);
    if (next) {
      p.messages.push({ role: 'ai', text: OPTION_DEFS[next].question, chips: { key: next, exclude: (exclude && exclude[next]) || [] } });
      p.turn = KEYS.indexOf(next);
    } else if (p.turn !== 5) {
      p.messages.push({ role: 'ai', text: '我复述一遍：' + summaryLine(p) + '。都对的话，就点下面这个按钮；想改，直接说或者点“再改改”。', chips: { key: 'confirm' } });
      p.turn = 4;
    } else {
      addDraftResult(p,'小稿已经按新方案更新了，您可以直接看看。','对话更新样稿：'+summaryLine(p)+'（预设样图示意）');
    }
  }

  function confirmPlan() {
    const p = S.project;
    const missing = KEYS.filter((k) => !p.confirmed[k]);
    if (missing.length) {
      pushAI('还差一项没定：' + missing.map((k) => OPTION_DEFS[k].label).join('、') + '。', { key: missing[0] });
      afterChatAction();
      return;
    }
    p.messages.push({ role: 'user', text: '就按这个来' });
    p.turn = 5; p.started = true;
    addDraftResult(p, `好嘞，小稿起好了！${p.style ? '按「' + p.style + '」的创作方案展示如下。' : '请看看下面这幅。'}想改哪里，随时跟我说。`, `确认方案并起稿：${summaryLine(p)}（预设样图示意）`);
    toast('已按您说的起稿：' + summaryLine(p));
    afterChatAction();
    scrollChatToBottom();
  }

  function revisePlan() {
    const p = S.project;
    p.messages.push({ role: 'user', text: '再改改' });
    p.messages.push({ role: 'ai', text: '好，想改哪里直接说——比如“颜色换成石绿”“画幅改成 3:4”；也可以点下面的题材重新选。', chips: { key: 'story' } });
    p.turn = 4;
    afterChatAction();
  }

  const STYLE_ALIASES = [
    ['天津杨柳青', /杨柳青/], ['苏州桃花坞', /桃花坞/], ['山东杨家埠', /杨家埠/],
    ['河南朱仙镇', /朱仙镇/], ['高密扑灰年画', /高密|扑灰/], ['河北武强', /武强/]
  ];

  function submitChat(raw) {
    if (!S) return false;
    const p = S.project;
    const text = String(raw || '').trim();
    if (!text) return false;
    p.messages.push({ role: 'user', text });
    p.rawInputs.push({ text, stamp: stamp() });
    p.instruction = text;
    const parsed = parseIntent(text);

    const changes = [];
    KEYS.forEach((key) => {
      if (parsed.found[key] !== undefined) {
        const idx = parsed.found[key];
        const was = p[key];
        const firstTime = !p.confirmed[key];
        p[key] = idx;
        p.confirmed[key] = true;
        if (firstTime || was !== idx) changes.push({ key, idx, label: OPTION_DEFS[key].label, name: OPTION_DEFS[key].items[idx].name });
        if (key === 'story' && was !== idx) p.variant = 0;
      }
    });

    /* 流派风格（不在四道必答题里，但任何一句都能提到） */
    const styleHit = STYLE_ALIASES.find(([, re]) => re.test(parsed.positiveText));
    if (styleHit && p.style !== styleHit[0]) {
      p.style = styleHit[0];
      changes.push({ key: 'style', name: styleHit[0], label: '流派风格' });
    }

    const pendingBan = {};
    Object.keys(parsed.banned).forEach((key) => {
      if (parsed.found[key] === undefined && OPTION_DEFS[key]) pendingBan[key] = parsed.banned[key];
    });

    const soft = [];
    parsed.unmatched.forEach((cl) => {
      if (cl && cl.length <= 60 && !/^(就|好|嗯|可以|行|对|是的|没错|嗯嗯|好呀|好的|再来一版|先这样|就这样)$/.test(cl)) {
        if (!p.requests.includes(cl)) p.requests.push(cl);
        soft.push(cl);
      }
    });

    if (changes.length) {
      record(`对话同步：${changes.map((c) => c.label + '改成「' + c.name + '」').join('，')}`, changes.map((c) => c.key), '对话同步');
      let reply = `好，记住了：${changes.map((c) => `${c.label}改成「${c.name}」`).join('，')}。`;
      if (soft.length) reply += `另外，「${soft.join('」「')}」我也记下了，成稿时会尽量照您说的改。`;
      p.messages.push({ role: 'ai', text: reply });
      const banKeys = Object.keys(pendingBan);
      if (banKeys.length) {
        const k = banKeys[0];
        const namesB = parsed.banned[k].map((i) => OPTION_DEFS[k].items[i].name).join('」和「');
        p.messages.push({ role: 'ai', text: `${OPTION_DEFS[k].label}不要「${namesB}」，那换一个？`, chips: { key: k, exclude: parsed.banned[k] } });
        p.turn = KEYS.indexOf(k);
      } else {
        const next = KEYS.find((k) => !p.confirmed[k]);
        if (next) {
          p.messages.push({ role: 'ai', text: OPTION_DEFS[next].question, chips: { key: next } });
          p.turn = KEYS.indexOf(next);
        } else if (p.turn !== 5) {
          p.messages.push({ role: 'ai', text: '我复述一遍：' + summaryLine(p) + '。都对的话，就点下面这个按钮；想改，直接说或者点“再改改”。', chips: { key: 'confirm' } });
          p.turn = 4;
        } else {
          addDraftResult(p,'新的方案已经更新，您可以直接看看。','对话更新样稿：'+summaryLine(p)+'（预设样图示意）');
        }
      }
    } else if (Object.keys(pendingBan).length) {
      const k = Object.keys(pendingBan)[0];
      const namesB = parsed.banned[k].map((i) => OPTION_DEFS[k].items[i].name).join('」和「');
      let reply = soft.length ? `这句我先记下：「${soft.join('」「')}」。` : '';
      reply += `${OPTION_DEFS[k].label}不要「${namesB}」，好。那您想换成哪一种？`;
      p.messages.push({ role: 'ai', text: reply, chips: { key: k, exclude: parsed.banned[k] } });
      p.turn = KEYS.indexOf(k);
      if (soft.length) record(`记下自由要求：${soft.join('；')}`, [], '对话记录');
    } else {
      let reply;
      if (soft.length) {
        reply = `这句话我先记在心里了：「${soft.join('」「')}」。等会儿画师会尽量照着改。`;
        record(`记下自由要求：${soft.join('；')}`, [], '对话记录');
      } else {
        reply = '这句我没太听明白——没关系，您可以直接点下面的选项，我一步一步陪您选。';
      }
      const next = KEYS.find((k) => !p.confirmed[k]);
      if (!next && p.turn === 5) {
        p.messages.push({ role: 'ai', text: reply + '现在这一版是：' + summaryLine(p) + '。想改哪里就说，比如“颜色换成石绿”。', chips: { key: 'revise' } });
      } else if (next) {
        p.messages.push({ role: 'ai', text: reply, chips: { key: next } });
        p.turn = KEYS.indexOf(next);
      } else {
        p.messages.push({ role: 'ai', text: reply + '现在这一版是：' + summaryLine(p) + '。', chips: { key: 'confirm' } });
        if (p.turn !== 5) p.turn = 4;
      }
    }
    p.started = true;
    afterChatAction();
    scrollChatToBottom();
    return true;
  }

  /* ─────────────────────────── 对话区域 HTML ─────────────────────────── */
  function choiceChipsHTML(key, exclude) {
    const p = S.project;
    const ex = exclude || [];
    let items = '';
    if (key === 'confirm') {
      items = `
        <button type="button" class="wk-choice is-wide" data-wk-choose="confirm">${icon('check')}<span class="wk-choice-text"><b>就按这个来，起稿</b></span></button>
        <button type="button" class="wk-choice is-soft" data-wk-choose="revise">${icon('brush')}<span class="wk-choice-text"><b>再改改</b></span></button>`;
    } else if (key === 'revise') {
      items = `<button type="button" class="wk-choice is-soft" data-wk-choose="revise">${icon('brush')}<span class="wk-choice-text"><b>再改改</b></span></button>`;
    } else if (OPTION_DEFS[key]) {
      OPTION_DEFS[key].items.forEach((item, idx) => {
        if (ex.includes(idx)) return;
        const on = p[key] === idx ? ' aria-pressed="true"' : ' aria-pressed="false"';
        let glyph = '';
        if (key === 'story' && item.img) {
          const src = materialSrc(item.img[0], item.img[1]);
          glyph = src ? `<img src="${esc(src)}" alt="" loading="lazy" draggable="false" width="44" height="44">` : `<span class="wk-glyph">${esc(item.name.slice(0, 1))}</span>`;
        } else if (key === 'color') {
          glyph = `<span class="wk-swatch" style="--c:${item.hex}"></span>`;
        } else {
          glyph = `<span class="wk-glyph" aria-hidden="true">${esc(item.glyph || '')}</span>`;
        }
        const tag = p[key] === idx ? `<span class="wk-choice-tag">已选</span>` : '';
        items += `<button type="button" class="wk-choice" data-wk-choose="${key}" data-value="${idx}"${on}>${glyph}<span class="wk-choice-text"><b>${esc(item.name)}</b><small>${esc(item.hint)}</small></span>${tag}</button>`;
      });
    }
    return `<div class="wk-choices" role="group" aria-label="可以这样回答">${items}</div>`;
  }

  function chatResultHTML(result, number) {
    const img=nodeImage(result);
    if(!img.src)return '';
    const title=optionName('story',result.story)||'年画小稿';
    const ratio=optionName('ratio',result.ratio)||'待选';
    const refs=refsOf(result);
    const color=OPTION_DEFS.color.items[result.color];
    const params=[color?`<span><i style="--result-ink:${color.hex}"></i>${esc(color.name)}</span>`:'',optionName('layout',result.layout)?`<span>${esc(optionName('layout',result.layout))}</span>`:'',ratio!=='待选'?`<span>${esc(ratio)}</span>`:''].join('');
    return `<figure class="wk-chat-result" data-wk-chat-result aria-label="第 ${number} 版年画样稿">
      <figcaption class="wk-result-heading"><span class="wk-result-mark">${icon('check')}</span><span><b>第 ${number} 版 · ${esc(title)}</b><small>${esc(result.style||'年画创作')} · 预设样张</small></span></figcaption>
      <div class="wk-result-art"><img src="${esc(img.src)}" class="${result.variant?'is-variant-'+result.variant:''}" alt="${esc(title)}样稿预览，${esc(img.alt)}" width="720" height="540" decoding="async"></div>
      ${params?`<div class="wk-result-params" aria-label="本版方案">${params}</div>`:''}
      <p class="wk-result-note">${refs.length?`主参考《${esc(refs[0].title)}》${refs.length>1?' · '+(refs.length-1)+' 张辅参考':''}。`:''}使用预设素材展示创作方案。</p>
    </figure>`;
  }

  function threadHTML(p) {
    let resultNumber=0;
    return p.messages.map((m) => {
      if (m.role === 'user') return `<li class="wk-msg wk-msg-user"><div class="wk-bubble">${esc(m.text)}</div></li>`;
      if (m.role === 'note') return `<li class="wk-msg wk-msg-note"><div class="wk-bubble">${icon('spark')}${esc(m.text)}</div></li>`;
      const chips = m.chips ? choiceChipsHTML(m.chips.key, m.chips.exclude) : '';
      const result=m.result?chatResultHTML(m.result,++resultNumber):'';
      return `<li class="wk-msg wk-msg-ai${result?' has-result':''}"><span class="wk-avatar-sm" aria-hidden="true">画</span><div class="wk-bubble">${esc(m.text)}${result}${chips}</div></li>`;
    }).join('');
  }

  function summaryStripHTML(p) {
    const parts = ['题材', '主色', '构图', '比例'].map((label, i) => {
      const key = KEYS[i];
      const name = optionName(key, p[key]);
      return `<span>${label} <b>${name ? esc(name) : '待选'}</b></span>`;
    });
    if (p.style) parts.push(`<span>流派 <b>${esc(p.style)}</b></span>`);
    return parts.join('');
  }

  /* 电脑宽屏右侧「案头卡」：只读摘要，不抢对话的注意力；窄屏与双生模式隐藏 */
  function chatAsideHTML(p) {
    const has = (k) => p[k] !== null && p[k] !== undefined;
    const chosen = KEYS.filter(has).length;
    const storyIdx = has('story') ? p.story : 1;
    const mat = storyMat(storyIdx);
    const storyName = optionName('story', p.story) || optionName('story', storyIdx);
    const rowOf = (k, label) => {
      const name = optionName(k, p[k]);
      const swatch = k === 'color' && name ? `<i class="wk-aside-swatch" style="background:${OPTION_DEFS.color.items[p.color].hex}"></i>` : '';
      return `<li><span>${label}</span><b class="${name ? '' : 'is-todo'}">${swatch}${name ? esc(name) : '待选'}</b></li>`;
    };
    const bars = KEYS.map((k) => `<i class="${has(k) ? 'on' : ''}"></i>`).join('');
    const done = p.turn >= 5 || p.started && chosen === 4;
    const note = p.turn >= 5
      ? '已经按这个方案起稿了。想改哪里，直接跟小画师说，工程里的节点也会同步。'
      : chosen === 4
        ? '四项都定下了。回到对话里点「就按这个来，起稿」就能落笔。'
        : `还差 ${4 - chosen} 项。跟着小画师的提问选就行，不用记专业词。`;
    const mainForLink = refInfo(p);
    const proHref = mainForLink.material ? `#work/pro/${mainForLink.school.id}/${mainForLink.material.id}` : '#work/pro';
    /* 案头卡图片：有参考图（refs）时优先主参考；多参考时在其下方注明“融合示意”。无 refs 时保持原来的题材预设样图 */
    const refList = refsOf(p);
    const refMain = refList[0] || null;
    const refExtra = refList.length - 1;
    const figureHTML = refMain
      ? `<figure class="wk-aside-figure is-ref"><img src="${esc(refMain.src)}" alt="主参考图：${esc(refMain.title)}（${esc(refMain.school.name)}）" width="320" height="200" loading="lazy" decoding="async"><span>参考：${esc(refMain.title)}（${esc(refMain.school.name)}）</span></figure>${refExtra > 0 ? `<p class="wk-aside-ref-extra" data-wk-aside-ref-extra>主参考 + ${refExtra} 张辅参考 · 跨流派融合示意</p>` : ''}`
      : `<figure class="wk-aside-figure"><img src="${mat.src}" alt="${esc(storyName)}预设样图" width="320" height="200" loading="lazy" decoding="async"><span>${esc(storyName)} · 预设样张</span></figure>`;
    return `<div class="wk-aside-card">
      <p class="wk-aside-kicker">案头 · 此刻的方案</p>
      <h2>${p.turn>=5?'小稿已起好':'小稿正在成形'}</h2>
      ${figureHTML}
      <ul class="wk-aside-list">${rowOf('story', '题材')}${rowOf('color', '主色')}${rowOf('layout', '构图')}${rowOf('ratio', '比例')}</ul>
      <div class="wk-aside-progress"><span class="wk-aside-bar" aria-hidden="true">${bars}</span><b>${chosen} / 4 已定</b></div>
      <p class="wk-aside-note">${note}</p>
      <a class="wk-aside-link" href="${proHref}" title="打开同一份工程的节点画布"><span>看同一份工程 · 专业创作</span>${icon('arrow')}</a>
    </div>`;
  }

  function chatHTML(p, mode) {
    const dual = mode === 'dual';
    const msgs = threadHTML(p);
    return `
      <section class="wk-chat${S.fontLarge ? ' is-large' : ''}" aria-label="对话创作">
        <div class="wk-chat-top">
          <div class="wk-chat-who">
            <span class="wk-avatar" aria-hidden="true">画</span>
            <div><b>画年小画师</b><small>${dual ? '左边说句话，右边画布马上跟上' : '一步一步来，慢慢说，不着急'}</small></div>
          </div>
          <div class="wk-chat-tools">
            <button type="button" class="wk-tool-chip" data-wk-font aria-pressed="${S.fontLarge ? 'true' : 'false'}" title="把字放大一点">${icon('search')}大字</button>
            <button type="button" class="wk-tool-chip" data-wk-speak title="朗读小画师说的话">${icon('mic')}朗读</button>
            <button type="button" class="wk-tool-chip" data-wk-restart title="从第一个问题重新来">${icon('history')}重来</button>
            ${dual ? `<button type="button" class="wk-icon-btn" data-wk-chat-toggle aria-label="收起对话，专心看画布" title="收起对话">${icon('chevron')}</button>` : ''}
          </div>
        </div>
        <div class="wk-chat-scroll" tabindex="0" aria-label="对话记录，可以上下滚动">
          <div class="wk-chat-main">
          <div class="wk-chat-intro">
            <h1>${dual ? '一起把年画聊出来' : '想画一幅怎样的年画？'}</h1>
            <p>${dual ? '您在左边说，右边画布同步记下每一步；也可以点画布上的节点，直接动手改。' : '点一下选项就能回答，不用说专业词；想到什么也可以直接打字。'}</p>
          </div>
          <div class="wk-summary-strip" aria-label="目前定下的方案">${summaryStripHTML(p)}</div>
          <ol class="wk-thread" aria-live="polite" aria-relevant="additions">${msgs}</ol>
          </div>
          <aside class="wk-chat-aside" aria-label="此刻的方案与进度">${chatAsideHTML(p)}</aside>
        </div>
        <div class="wk-chat-foot">
          <div class="wk-chat-foot-inner">
          <form class="wk-chat-form" data-wk-chat-form autocomplete="off">
            <div class="wk-chat-field">
              <textarea id="wk-chat-input" data-wk-chat-input rows="1" placeholder="直接说就行，比如：换成石绿横版" aria-label="告诉小画师你的想法"></textarea>
              <button type="button" class="wk-voice" data-wk-voice aria-label="语音输入" title="语音输入">${icon('mic')}<span>说</span></button>
            </div>
            <button type="submit" class="wk-chat-send" aria-label="发送" title="发送">${icon('send')}<span>发送</span></button>
          </form>
          <p class="wk-chat-foot-note"><b>画年小画师</b> · 交互演示，不录音、不联网；图像为预设样张</p>
          </div>
        </div>
      </section>`;
  }

  /* ─────────────────────────── 画布数据小工具 ─────────────────────────── */
  const labelOf = (key, idx) => (idx === null || idx === undefined ? '' : (OPTION_DEFS[key].items[idx] ? OPTION_DEFS[key].items[idx].name : ''));
  const statusClass = (st) => (/通过|已导出|已定稿|就绪|已完成/.test(st) ? 'is-done' : (/待|退回|未|失败/.test(st) ? 'is-warn' : ''));

  function refInfo(p) {
    const schools = data().schools || [];
    /* 参考图一律以 refs 为准：refs 非空取第一项为主参考；refs 为空（含 []）就是没有参考图。
       只有完全没有 refs 字段的旧原始对象，才回退读取 legacy 的 schoolId / material。 */
    const hasRefs = !!(p && Array.isArray(p.refs));
    const first = hasRefs ? (p.refs[0] || null) : null;
    const schoolId = hasRefs ? (first ? first.schoolId : null) : (p ? p.schoolId : null);
    const materialId = hasRefs ? (first ? first.materialId : null) : (p ? p.material : null);
    const sc = schools.find((s) => s.id === schoolId) || (!hasRefs && S && S.school ? S.school : null);
    const mt = sc ? (sc.materials || []).find((m) => m.id === materialId) || null : null;
    if (!sc || !mt) return { school: sc, material: null, src: '', title: '', credit: '', isOriginal: false };
    return { school: sc, material: mt, src: mt.src, title: mt.title, credit: mt.credit || '', isOriginal: mt.id === 'original' };
  }

  function nodeImage(p) {
    const ref = refInfo(p);
    if (ref.material) return { src: ref.src, isOriginal: ref.isOriginal, alt: `${ref.title}（${ref.credit || '参考图'}）` };
    const st = storyMat(p.story === null ? 1 : p.story);
    return { src: st.src, isOriginal: st.isOriginal, alt: `${labelOf('story', p.story === null ? 1 : p.story)} · 预设样图` };
  }

  function nodeBodyHTML(n) {
    const p = S.project;
    const t = n.type;
    if (t === 'reference') {
      const refList = refsOf(p);
      const ref = refList[0] || null;
      if (!ref) return `<span class="wk-elip">还没有参考图。点这里，从图样库挑一张带进来。</span>`;
      const extra = refList.length - 1;
      const cross = crossOf(refList).cross;
      /* 角标：多参考时注明“+N 张辅参考 · 跨流派融合示意”（不改变节点高度与图片尺寸）；单张时只标“主参考” */
      const badge = extra > 0
        ? `<em class="wk-node-ref-badge" data-wk-node-ref-badge>+${extra} 张辅参考 · ${cross ? '跨流派' : '多参考'}融合示意</em>`
        : `<em class="wk-node-ref-badge is-single" data-wk-node-ref-badge>主参考</em>`;
      return `<span class="wk-ref-face"><img width="180" height="180" class="wk-node-img${ref.isOriginal ? ' is-original' : ''}" src="${esc(ref.src)}" alt="主参考图：${esc(ref.title)}，${esc(ref.credit || '预设图样')}" loading="lazy" draggable="false">${badge}</span><b class="wk-elip-1">${esc(ref.title)}</b><small class="wk-elip-1">${esc(ref.school.name)} · ${esc(ref.credit || '预设图样')}</small>`;
    }
    if (t === 'story') {
      const name = labelOf('story', p.story);
      return `<b>${name ? esc(name) : '还没有定题材'}</b><small class="wk-elip">${esc(n.detail || p.draft || (name ? '由对话同步' : '点这里选，或直接告诉小画师'))}</small>`;
    }
    if (t === 'style') {
      return `<b>${esc(p.style || '待定')}</b><small>${p.schoolId ? '来自图样库所选流派' : '点这里挑六种流派之一'}</small>`;
    }
    if (t === 'layout') {
      const name = labelOf('layout', p.layout);
      return `<span class="wk-scheme">${OPTION_DEFS.layout.items.map((it, i) => `<span class="${p.layout === i ? 'on' : ''}">${esc(it.name)}</span>`).join('')}</span><small>${name ? esc(OPTION_DEFS.layout.items[p.layout].hint) : '待选 · 点开可选'}</small>`;
    }
    if (t === 'line') {
      return `<span class="wk-elip">${esc(n.detail || '保留木版刻线，按定稿版本更新纹样')}</span><small>${p.style ? '流派：' + esc(p.style) : '流派待定'}</small>`;
    }
    if (t === 'color') {
      const name = labelOf('color', p.color);
      return `<span class="wk-inks">${OPTION_DEFS.color.items.map((it, i) => `<span class="wk-ink${p.color === i ? ' on' : ''}" style="--c:${it.hex}"></span>`).join('')}</span><b>${name ? esc(name) : '待选'}</b><small>${name ? esc(OPTION_DEFS.color.items[p.color].hint) : '点开可选，也可直接说颜色'}</small>`;
    }
    if (t === 'ratio') {
      const name = labelOf('ratio', p.ratio);
      return `<span class="wk-formats">${OPTION_DEFS.ratio.items.map((it, i) => `<span class="wk-format${p.ratio === i ? ' on' : ''}" data-r="${it.name === '3:4' ? '34' : it.name === '4:3' ? '43' : '11'}"><i></i>${esc(it.name)}</span>`).join('')}</span><small>${name ? esc(OPTION_DEFS.ratio.items[p.ratio].hint) : '待选 · 点开可选'}</small>`;
    }
    if (t === 'generate') {
      const img = nodeImage(p);
      const refList = refsOf(p);
      const extra = refList.length - 1;
      const cross = crossOf(refList).cross;
      const badge = extra > 0 ? `<em class="wk-node-ref-badge is-gen" data-wk-node-ref-badge>+${extra} 张辅参考 · ${cross ? '跨流派' : '多参考'}融合示意</em>` : '';
      return `${img.src ? `<span class="wk-ref-face"><img width="180" height="180" class="wk-node-img${img.isOriginal ? ' is-original' : ''}${p.variant ? ' is-variant-' + p.variant : ''}" src="${esc(img.src)}" alt="${esc(img.alt)}" loading="lazy" draggable="false">${badge}</span>` : ''}<b>${p.story !== null ? esc(labelOf('story', p.story)) + ' · 样图' : '预设样图'}</b><small>${p.variant ? '变体 ' + (p.variant + 1) + ' · 示意样张' : '示意样张 · 不是真实生成'}</small>`;
    }
    if (t === 'refine') {
      const r = p.refine || {};
      return `<b class="wk-elip-1">${r.how ? esc(r.how) : '还没有修改要求'}</b><small>${r.how ? '只改「' + esc(r.target || '局部') + '」，其余不动' : '点开，在右侧说想改哪里'}</small>`;
    }
    if (t === 'text') {
      const ins = p.inscription || {};
      return `<b>${ins.text ? esc(ins.text) : '题款待定'}</b><small>${ins.text ? '落款：' + esc(ins.sign || '（未填）') : '点开填写题款与落款'}</small>`;
    }
    if (t === 'culture') {
      const done = CULTURE_ITEMS.filter((c) => p.cultureChecks && p.cultureChecks[c.id]).length;
      return `<b>${p.culturePassed ? '审校通过' : done ? '已核对 ' + done + ' / 4' : '尚未审校'}</b><small>${esc(n.detail || '彩头寓意、配色、禁忌、来源逐项核对')}</small>`;
    }
    if (t === 'rights') {
      return `<b>${esc(RIGHTS[p.rights.scope] || RIGHTS[0])}</b><small>授权范围写进检查器与审计</small>`;
    }
    if (t === 'review') {
      const d = p.reviewDecision;
      return `<b>${d === 'pass' ? '审定通过' : d === 'revise' ? '退回修改' : '待审定'}</b><small>${esc(p.reviewNote || '点开记录审定意见')}</small>`;
    }
    if (t === 'output') {
      return `<span class="wk-formats">${OPTION_DEFS.ratio.items.map((it) => `<span class="wk-format${p.outputs.specs.includes(it.name) ? ' on' : ''}" data-r="${it.name === '3:4' ? '34' : it.name === '4:3' ? '43' : '11'}"><i></i>${esc(it.name)}</span>`).join('')}</span><b>${p.exports.length ? '已导出 ' + p.exports.length + ' 次' : '尚未导出'}</b><small>${esc(p.outputs.quality)}</small>`;
    }
    return `<small>${esc(n.detail || '')}</small>`;
  }

  function nodeHTML(n) {
    const meta = META[n.type];
    const tone = STAGES[meta.stage].tone;
    const selected = S.selected.has(n.id);
    return `<button type="button" class="wk-node${selected ? ' is-selected' : ''}" data-wk-node="${esc(n.id)}" style="left:${n.x}px;top:${n.y}px;--tone:${tone}" aria-pressed="${selected ? 'true' : 'false'}" title="${esc(n.title)} · v${n.version} · ${esc(n.status)}">
      <span class="wk-port wk-in" data-wk-port="in" aria-hidden="true"></span>
      <span class="wk-port wk-out" data-wk-port="out" aria-hidden="true"></span>
      <span class="wk-node-head"><span class="wk-dot"></span><span class="wk-node-title">${esc(n.title)}</span><span class="wk-node-ver">v${n.version}</span></span>
      <span class="wk-node-body">${nodeBodyHTML(n)}</span>
      <span class="wk-node-foot"><span class="wk-node-status ${statusClass(n.status)}">${esc(n.status)}</span><span class="wk-node-kind">${esc(meta.kind)}</span></span>
    </button>`;
  }

  function paletteOpenOnCanvas() {
    const p = document.querySelector('.wk-palette');
    return !!(p && !p.hidden);
  }

  function renderPaletteInto(host) {
    const p = S.project;
    const html = `<aside class="wk-palette" aria-label="节点库"${S.paletteOpen ? '' : ' hidden'}>
      <div class="wk-palette-head"><b>节点库</b><small>点一下就加进画布</small></div>
      <div class="wk-palette-scroll">
        ${STAGES.map((st) => `<div class="wk-palette-group" style="--tone:${st.tone}"><h3>${esc(st.title)}</h3>${CATALOG.filter((c) => c.stage === st.id).map((c) => `<button type="button" class="wk-palette-item" data-wk-add="${c.type}" style="--tone:${st.tone}"><span class="wk-palette-ico">${esc(c.ico)}</span><span>${esc(c.label)}</span><span class="wk-palette-plus" aria-hidden="true">＋</span></button>`).join('')}</div>`).join('')}
        <p class="wk-palette-note">画布不替你分组——想怎么摆就怎么摆。点「AI 一键整理」才会按四类归好队，而且随时可以撤销。</p>
      </div>
    </aside>`;
    if (host) host.innerHTML = html;
    return html;
  }

  function canvasSectionHTML(p) {
    return `<section class="wk-canvas" aria-label="同源工程画布">${S.mode === 'pro' ? '<h1 class="visually-hidden">专业创作画布</h1>' : ''}
      ${renderPaletteInto(null)}
      <button type="button" class="wk-resizer wk-resizer-palette" data-wk-resizer="palette" role="separator" aria-orientation="vertical" aria-label="调整节点库宽度" aria-valuemin="148" aria-valuemax="280" aria-valuenow="178" title="拖动调整节点库宽度，双击恢复默认"><span class="wk-resizer-grip" aria-hidden="true"></span></button>
      <div class="wk-canvas-head">
        <div class="wk-legend">
          <button type="button" class="wk-legend-btn" data-wk-palette aria-expanded="${S.paletteOpen ? 'true' : 'false'}" aria-label="${S.paletteOpen ? '收起' : '展开'}节点库" title="节点库">${icon('grid')}</button>
          <span class="wk-legend-text"><b>同源工作流</b><small><span class="wk-count">${p.nodes.length} 节点 · ${p.edges.length} 连线</span> · <span class="wk-audit-count">审计 ${p.audit.length}</span></small></span>
        </div>
        <div class="wk-canvas-top">
          <button type="button" class="wk-icon-btn" data-wk-undo aria-label="撤销" title="撤销 ⌘Z">${icon('history')}</button>
          <button type="button" class="wk-icon-btn" data-wk-redo aria-label="重做" title="重做 ⌘⇧Z">${icon('history', 'is-flip')}</button>
          <button type="button" class="wk-ai-btn" data-wk-organize aria-pressed="${p.groups && p.groups.length ? 'true' : 'false'}" title="让 AI 按创作阶段归类并排整齐，连线一条不丢">${icon('spark')}<span class="long">AI 一键整理</span></button>
          <button type="button" class="wk-run-btn" data-wk-run aria-label="预览流程" title="检查流程连线，预览样图">${icon('play')}<span>预览流程</span></button>
          <button type="button" class="wk-icon-btn" data-wk-more aria-haspopup="menu" aria-expanded="false" aria-label="更多操作" title="更多操作">${icon('sliders')}</button>
          <div class="wk-menu" data-wk-menu role="menu" hidden>
            <button type="button" role="menuitem" data-wk-fit>${icon('fit')}适应画布</button>
            <button type="button" role="menuitem" data-wk-ungroup>${icon('grid')}解除 AI 归类</button>
            <hr>
            <button type="button" role="menuitem" data-wk-help>${icon('info')}操作说明 <small>?</small></button>
            <button type="button" role="menuitem" data-wk-export>${icon('folder')}导出工程 <small>.json</small></button>
            <button type="button" role="menuitem" data-wk-import>${icon('plus')}导入工程 <small>.json</small></button>
            <hr>
            <button type="button" role="menuitem" data-wk-clear>${icon('close')}清空本工程</button>
            <p class="wk-menu-note">撤销 ⌘Z · 重做 ⌘⇧Z · 复制 ⌘D · 删除 ⌫</p>
          </div>
        </div>
        ${S.mode === 'dual' ? `<button type="button" class="wk-chat-open" data-wk-chat-toggle aria-label="展开对话">${icon('chat')}<span>展开对话</span></button>` : ''}
      </div>
      <div class="wk-viewport" tabindex="0" aria-label="同源工程画布：拖动节点、从圆点拖出连线，或点节点打开检查器">
        <div class="wk-world">
          <div class="wk-grid" aria-hidden="true"></div>
          <div class="wk-groups"></div>
          <svg class="wk-paths" aria-hidden="true"></svg>
          <div class="wk-nodes"></div>
        </div>
        <div class="wk-marquee" hidden></div>
        <p class="wk-hint"><b>拖动</b>节点 · 从<b>圆点</b>拖出连线 · 点空白可平移 · 滚轮缩放</p>
        <div class="wk-feedback" role="status" aria-live="polite"></div>
        <div class="wk-navigation" aria-label="画布缩放">
          <button type="button" data-wk-zoom="-1" aria-label="缩小" title="缩小">${icon('minus')}</button>
          <output>100%</output>
          <button type="button" data-wk-zoom="1" aria-label="放大" title="放大">${icon('plus')}</button>
          <button type="button" data-wk-zoom="fit" aria-label="适应画布" title="适应画布">${icon('fit')}</button>
        </div>
      </div>
      <button type="button" class="wk-resizer wk-resizer-panel" data-wk-resizer="panel" role="separator" aria-orientation="vertical" aria-label="调整检查器宽度" aria-valuemin="300" aria-valuemax="520" aria-valuenow="344" title="拖动调整检查器宽度，双击恢复默认" hidden><span class="wk-resizer-grip" aria-hidden="true"></span></button>
      <aside class="wk-panel" data-wk-panel hidden></aside>
    </section>`;
  }

  /* ─────────────────────────── 检查器面板 HTML ─────────────────────────── */
  function auditHTML(p, onlyId) {
    const list = p.audit.filter((a) => !onlyId || (a.ids || []).includes(onlyId));
    if (!list.length) return `<div class="wk-audit-empty">${onlyId ? '这个节点还没有版本记录。<br>改一改它，或者从别的节点连一条线过来。' : '还没有审计事件。<br>每一次对话同步、拖动、连线或整理，都会记在这里。'}</div>`;
    return `<div class="wk-audit">${list.slice().reverse().map((a) => {
      const ai = /AI|对话|生成|整理|预览/.test(a.kind || '');
      const v = a.versions && a.versions.length ? ` <b>· 版本 → v${a.versions[a.versions.length - 1]}</b>` : '';
      return `<div class="wk-audit-item${ai ? ' is-ai' : ''}"><time>${esc(a.stamp || '')}</time><span class="wk-kind">${esc(a.kind || '记录')}</span>${esc(a.action)}${v}</div>`;
    }).join('')}</div>`;
  }

  function optButtons(key) {
    const p = S.project;
    return OPTION_DEFS[key].items.map((it, i) => {
      let lead = '';
      if (key === 'color') lead = `<span class="wk-swatch" style="--c:${it.hex}"></span>`;
      else if (key === 'story' && it.img) { const src = materialSrc(it.img[0], it.img[1]); if (src) lead = `<img src="${esc(src)}" alt="" loading="lazy" width="44" height="44">`; }
      return `<button type="button" class="wk-opt-btn${key === 'story' ? ' is-story' : ''}" data-wk-pick="${key}" data-value="${i}" aria-pressed="${p[key] === i ? 'true' : 'false'}">${lead}<span>${esc(it.name)}</span></button>`;
    }).join('');
  }

  function paramsHTML(n) {
    const p = S.project;
    const t = n.type;
    let own = '';
    if (t === 'reference') {
      own += refPanelHTML(p);
    } else if (t === 'story') {
      own += `<div class="wk-section-title">想画什么</div><div class="wk-opt-grid">${optButtons('story')}</div>`;
      own += `<div class="wk-field"><label for="wk-story">用一句话说说想要的样子</label><textarea class="wk-textarea" id="wk-story" data-wk-story placeholder="比如：给孙子画一张喜庆的年画，贴在客厅">${esc(n.detail || p.draft || '')}</textarea></div>`;
      own += `<button type="button" class="wk-primary-btn" data-wk-story-apply>${icon('spark')}交给小画师理解</button>`;
      own += `<p class="wk-help-note">这句话会走和对话里一样的理解步骤（题材 / 主色 / 构图 / 比例）。现在用的是本地规则，不联网、不调用真实模型。</p>`;
    } else if (t === 'style') {
      own += `<div class="wk-section-title">流派风格</div><div class="wk-opt-grid">${STYLES.map((st, i) => `<button type="button" class="wk-style-btn" data-wk-pick="style" data-value="${i}" aria-pressed="${p.style === st.name ? 'true' : 'false'}"><span class="wk-swatch" style="--c:${st.hex}"></span><span>${esc(st.name)}</span></button>`).join('')}</div><p class="wk-help-note">流派决定线条、配色与常见纹样；可以随时对比着换。</p>`;
    } else if (t === 'layout') {
      own += `<div class="wk-section-title">画面构图</div><div class="wk-opt-row">${optButtons('layout')}</div><p class="wk-help-note">${labelOf('layout', p.layout) ? esc(OPTION_DEFS.layout.items[p.layout].hint) : '还没选构图，点一个就行。'}</p>`;
    } else if (t === 'line') {
      own += `<div class="wk-field"><label for="wk-line-detail">线稿说明</label><textarea class="wk-textarea" id="wk-line-detail" data-wk-detail placeholder="比如：保留木版刻线，衣纹用杨家埠的粗线">${esc(n.detail || '')}</textarea></div><p class="wk-help-note">接上「图像生成」后，线稿会在真实模型里画出来。目前这里是预设示意，说明会写进工程与审计。</p>`;
    } else if (t === 'color') {
      own += `<div class="wk-section-title">主色调</div><div class="wk-opt-row">${optButtons('color')}</div><p class="wk-help-note">${labelOf('color', p.color) ? '当前是「' + esc(labelOf('color', p.color)) + '」——' + esc(OPTION_DEFS.color.items[p.color].hint) : '还没选颜色，点一个或直接说“换成石绿”。'}</p>`;
    } else if (t === 'ratio') {
      own += `<div class="wk-section-title">画幅比例</div><div class="wk-opt-row">${optButtons('ratio')}</div><p class="wk-help-note">${labelOf('ratio', p.ratio) ? '当前是 ' + esc(labelOf('ratio', p.ratio)) + '——' + esc(OPTION_DEFS.ratio.items[p.ratio].hint) : '还没选比例。'}</p>`;
    } else if (t === 'generate') {
      const img = nodeImage(p);
      const genRefs = refsOf(p);
      const genCross = crossOf(genRefs);
      const genTag = genRefs.length > 1 ? '多参考融合示意（以主参考为底）· ' : '';
      own += `<div class="wk-inspector-preview">${img.src ? `<img class="${img.isOriginal ? 'is-original' : ''}${p.variant ? ' is-variant-' + p.variant : ''}" src="${esc(img.src)}" alt="${esc(genTag + img.alt)}"><span class="wk-preview-tag">${genTag}预设样图 · 变体 ${p.variant + 1}</span>` : ''}</div>`;
      if (genRefs.length > 1) {
        own += `<p class="wk-help-note wk-ref-gen-note" data-wk-ref-gen-note>${icon('spark')}<span>多参考融合示意：当前样图仍以主参考《${esc(genRefs[0].title)}》为底，叠加 ${genRefs.length - 1} 张辅参考（${esc(genCross.names.join('、'))}）${genCross.cross ? '，属跨流派融合示意' : ''}；不调用真实模型，不代表真实生成的成图。</span></p>`;
      }
      own += `<button type="button" class="wk-primary-btn" data-wk-generate>${icon('spark')}换一版样图（预设）</button>`;
      own += `<p class="wk-help-note">演示只在本机把预设样图轮换 <b>三种变体</b>，不会上传提示词，也不是真实 AI 生成；接入模型后这一步才是真正的出图。</p>`;
    } else if (t === 'refine') {
      const r = p.refine || {};
      own += `<div class="wk-field"><label for="wk-refine-target">要改哪里</label><select class="wk-select" id="wk-refine-target" data-wk-refine-target>${['局部', '人物', '鱼 / 动物', '背景', '文字'].map((x) => `<option${r.target === x || (!r.target && x === '局部') ? ' selected' : ''}>${x}</option>`).join('')}</select></div>`;
      own += `<div class="wk-field"><label for="wk-refine-how">怎么改（一句话）</label><textarea class="wk-textarea" id="wk-refine-how" data-wk-refine-how placeholder="比如：鱼再红一点，别处不动">${esc(r.how || '')}</textarea></div>`;
      own += `<button type="button" class="wk-primary-btn" data-wk-refine-apply>${icon('brush')}记下这次局部修改</button>`;
      own += `<p class="wk-help-note">局部精修只改动点名的地方，其余保持不动；每条修改都会留一条记录，方便后面对照。接真实模型后这里会回传修改前后的对比图。</p>`;
    } else if (t === 'text') {
      const ins = p.inscription || {};
      own += `<div class="wk-field"><label for="wk-inscription">题款文字</label><input class="wk-input" id="wk-inscription" data-wk-inscription maxlength="20" placeholder="比如：岁岁平安" value="${esc(ins.text || '')}"></div>`;
      own += `<div class="wk-field"><label for="wk-signature">落款 / 印章</label><input class="wk-input" id="wk-signature" data-wk-signature maxlength="20" placeholder="比如：画年 · 丙午年" value="${esc(ins.sign || '')}"></div>`;
      own += `<div class="wk-field"><label for="wk-inscription-pos">放在哪里</label><select class="wk-select" id="wk-inscription-pos" data-wk-inscription-pos>${[['bottom', '画心下方'], ['top', '画心上方'], ['left', '左侧留白']].map(([v, label]) => `<option value="${v}"${(ins.pos || 'bottom') === v ? ' selected' : ''}>${label}</option>`).join('')}</select></div>`;
      own += `<button type="button" class="wk-primary-btn" data-wk-inscription-apply>${icon('check')}题款写进画里</button><p class="wk-help-note">题款与落款会同时写进导出的样图和审计记录。</p>`;
    } else if (t === 'culture') {
      own += `<div class="wk-section-title">逐项核对</div><div class="wk-check-list">${CULTURE_ITEMS.map((c) => `<label class="wk-check-item"><input type="checkbox" data-wk-culture-item="${c.id}"${p.cultureChecks && p.cultureChecks[c.id] ? ' checked' : ''}><span>${esc(c.text)}</span></label>`).join('')}</div>`;
      own += `<button type="button" class="wk-primary-btn" data-wk-culture-pass>${icon('check')}核对无误，标为通过</button>`;
      own += `<p class="wk-help-note">四项都勾选后才能通过。审校是 <b>人</b> 的责任：这里帮您把该问的话列清楚，不替您做判断。</p>`;
    } else if (t === 'rights') {
      own += `<div class="wk-section-title">授权范围</div><div class="wk-opt-row" style="flex-direction:column">${RIGHTS.map((label, i) => `<button type="button" class="${i === 0 ? 'wk-primary-btn' : 'wk-secondary-btn'}" data-wk-rights="${i}" aria-pressed="${p.rights.scope === i ? 'true' : 'false'}">${esc(label)}</button>`).join('')}</div><p class="wk-help-note">授权是给企业看的闸门：没有明确授权，样张就只停留在「内部留存」。真实合作里还需要书面授权书。</p>`;
    } else if (t === 'review') {
      own += `<div class="wk-section-title">审定结论</div><div class="wk-opt-row"><button type="button" class="wk-opt-btn" data-wk-review="pass" aria-pressed="${p.reviewDecision === 'pass' ? 'true' : 'false'}">通过</button><button type="button" class="wk-opt-btn" data-wk-review="revise" aria-pressed="${p.reviewDecision === 'revise' ? 'true' : 'false'}">退回修改</button></div>`;
      own += `<div class="wk-field"><label for="wk-review-note">审定意见</label><textarea class="wk-textarea" id="wk-review-note" data-wk-review-note placeholder="写给设计同学：哪里通过、哪里还要改">${esc(p.reviewNote || '')}</textarea></div>`;
      own += `<button type="button" class="wk-secondary-btn" data-wk-review-save>${icon('check')}保存审定意见</button><p class="wk-help-note">审定结论与意见会随工程导出，是给企业留痕的关键一步。</p>`;
    } else if (t === 'output') {
      own += `<div class="wk-section-title">要导出的规格</div><div class="wk-opt-row">${OPTION_DEFS.ratio.items.map((it) => `<button type="button" class="wk-opt-btn" data-wk-spec="${it.name}" aria-pressed="${p.outputs.specs.includes(it.name) ? 'true' : 'false'}">${esc(it.name)} · ${esc(it.hint.split(' · ')[0])}</button>`).join('')}</div>`;
      own += `<div class="wk-field"><label for="wk-quality">清晰度</label><select class="wk-select" id="wk-quality" data-wk-quality>${QUALITIES.map((q) => `<option${p.outputs.quality === q ? ' selected' : ''}>${q}</option>`).join('')}</select></div>`;
      own += `<button type="button" class="wk-primary-btn" data-wk-export-art>${icon('folder')}导出作品样张（PNG）</button>`;
      own += `<p class="wk-help-note">演示会把当前预设样图按所选比例裁切，并打上 <b>“画年 AI 示例”</b> 的标识后下载到本机——仅作流程演示，不代表真实模型输出。</p>`;
      if (p.exports.length) own += `<div class="wk-export-list">${p.exports.slice(-4).reverse().map((x) => `<div class="wk-export-row"><span>${esc(x.text)}</span><time>${esc(x.stamp)}</time></div>`).join('')}</div>`;
    }

    /* 通用微调字段：对需要说明的节点显示 */
    const extraDetail = ['layout', 'color', 'ratio', 'culture', 'rights', 'review', 'output', 'style', 'reference', 'story', 'text'].includes(t) ? '' : `<div class="wk-field"><label for="wk-node-detail">备注</label><textarea class="wk-textarea" id="wk-node-detail" data-wk-detail placeholder="给这个节点留一句话">${esc(n.detail || '')}</textarea></div>`;

    /* 连线管理 */
    const outgoing = p.edges.map((e, i) => ({ ...e, i })).filter((e) => e.from === n.id);
    const incoming = p.edges.map((e, i) => ({ ...e, i })).filter((e) => e.to === n.id);
    const connections = [...outgoing.map((e) => ({ ...e, dir: 'out' })), ...incoming.map((e) => ({ ...e, dir: 'in' }))]
      .map((e) => `<div class="wk-connection"><b>${esc(nodeName(e.from))}</b><span class="wk-conn-arrow">→</span><b>${esc(nodeName(e.to))}</b><button type="button" class="wk-conn-x" data-wk-unlink="${e.i}" aria-label="删除连线 ${esc(nodeName(e.from))} 到 ${esc(nodeName(e.to))}" title="删除这条连线">×</button></div>`).join('');
    const candidates = p.nodes.filter((x) => x.id !== n.id && !outgoing.some((e) => e.to === x.id) && !reaches(x.id, n.id));
    const linkControls = `<div class="wk-section-title">下游连线</div><div class="wk-connections">${connections || `<div class="wk-audit-empty">这个节点还没有连线。从它右侧的圆点拖一条出来，或者用下面的下拉框。</div>`}<div class="wk-conn-add"><select class="wk-select" data-wk-link-to aria-label="选择要连到的节点"${candidates.length ? '' : ' disabled'}>${candidates.length ? candidates.map((x) => `<option value="${esc(x.id)}">连到：${esc(x.title)}（${esc(META[x.type].kind)}）</option>`).join('') : `<option>没有可连的下游节点</option>`}</select><button type="button" class="wk-secondary-btn is-small" data-wk-link-btn${candidates.length ? '' : ' disabled'}>${icon('plus')}连线</button></div></div>`;

    const ops = `<div class="wk-node-operations"><button type="button" class="wk-secondary-btn" data-wk-duplicate>复制节点</button><button type="button" class="wk-secondary-btn is-danger" data-wk-remove>删除节点</button></div>
      <p class="wk-help-note">本地演示：改动会自动存进这台设备的「历史工程」，关掉标签页也能找回；也可以导出工程 JSON 备份。</p>`;

    return `<div class="wk-field"><label for="wk-node-title">节点名称</label><input class="wk-input" id="wk-node-title" data-wk-title maxlength="24" value="${esc(n.title)}"></div>
      ${own}${extraDetail}${linkControls}${ops}`;
  }

  function panelHTML() {
    const p = S.project;
    const n = S.drawer ? findNode(S.drawer) : null;
    if (!n) return '';
    const meta = META[n.type];
    const tone = STAGES[meta.stage].tone;
    const verCount = p.audit.filter((a) => (a.ids || []).includes(n.id)).length;
    let body;
    if (S.panelTab === 'audit') body = auditHTML(p, null);
    else if (S.panelTab === 'version') body = auditHTML(p, n.id);
    else body = paramsHTML(n);
    return `<div class="wk-inspector" style="--tone:${tone}">
      <div class="wk-inspector-head">
        <span class="wk-inspector-ico">${esc(meta.ico)}</span>
        <div class="wk-inspector-title"><h2>${esc(n.title)}</h2><div class="wk-panel-meta"><span class="wk-pill ${statusClass(n.status) === 'is-done' ? 'is-ok' : ''}">${esc(n.status)}</span><span class="wk-pill">v${n.version}</span><span>同源工程</span></div></div>
        <button type="button" class="wk-close-btn" data-wk-close aria-label="关闭检查器" title="关闭（Esc）">${icon('close')}</button>
      </div>
      <div class="wk-inspector-tabs" role="tablist" aria-label="节点信息">
        <button type="button" class="wk-tab" role="tab" data-wk-tab="params" aria-selected="${S.panelTab === 'params' ? 'true' : 'false'}">参数</button>
        <button type="button" class="wk-tab" role="tab" data-wk-tab="version" aria-selected="${S.panelTab === 'version' ? 'true' : 'false'}">版本 <small>${verCount}</small></button>
        <button type="button" class="wk-tab" role="tab" data-wk-tab="audit" aria-selected="${S.panelTab === 'audit' ? 'true' : 'false'}">审计 <small>${p.audit.length}</small></button>
      </div>
      <div class="wk-inspector-body" role="tabpanel">${body}</div>
    </div>`;
  }

  function refreshPanel() {
    if (!root) return;
    const panel = root.querySelector('.wk-panel');
    if (!panel) return;
    const n = S.drawer ? findNode(S.drawer) : null;
    if (!n) { S.drawer = ''; panel.hidden = true; panel.innerHTML = ''; syncResizers(); syncRefPicker(); return; }
    panel.hidden = false;
    panel.innerHTML = panelHTML();
    syncResizers();
    syncRefPicker();
  }

  function refreshChat(keepScroll) {
    if (!root) return;
    const p = S.project;
    const thread = root.querySelector('.wk-thread');
    if (!thread) return;
    thread.innerHTML = threadHTML(p);
    const strip = root.querySelector('.wk-summary-strip');
    if (strip) strip.innerHTML = summaryStripHTML(p);
    const aside = root.querySelector('.wk-chat-aside');
    if (aside) aside.innerHTML = chatAsideHTML(p);
    if (!keepScroll) scrollChatToBottom();
  }

  /* ─────────────────────────── 参考图：多选、主/辅与跨流派融合示意 ─────────────────────────── */
  function refPanelHTML(p) {
    const list = refsOf(p);
    const cross = crossOf(list);
    let html = '';
    if (!list.length) {
      html += `<div class="wk-ref-empty" data-wk-ref-empty>`;
      html += `<div class="wk-ref-empty-art" aria-hidden="true">${icon('image')}</div>`;
      html += `<b class="wk-ref-empty-title">还没有参考图</b>`;
      html += `<p class="wk-help-note">从图样库挑一张作为主参考，或者再叠加最多 ${REF_MAX - 1} 张辅参考，做出跨流派融合示意。第一张自动成为主参考。</p>`;
      html += `<div class="wk-ref-empty-actions">`;
      html += `<a class="wk-secondary-btn wk-ref-empty-link" href="#library/${S.school ? esc(S.school.id) : ''}">${icon('image')}去图样库挑选</a>`;
      html += `<button type="button" class="wk-primary-btn wk-ref-open-btn" data-wk-ref-open>${icon('plus')}从全部流派挑选参考图</button>`;
      html += `</div></div>`;
      return html;
    }
    const main = list[0];
    html += `<div class="wk-ref-hero wk-inspector-preview"><img class="${main.isOriginal ? 'is-original' : ''}" src="${esc(main.src)}" alt="主参考图：${esc(main.title)}（${esc(main.school.name)}）" data-wk-ref-main-img width="1200" height="750"><span class="wk-ref-main-tag">${icon('check')}主参考</span><span class="wk-preview-tag">${esc(main.title)} · ${esc(main.school.name)}</span></div>`;
    if (cross.cross) {
      html += `<p class="wk-ref-cross" data-wk-ref-cross role="status">${icon('spark')}<span>${esc(crossTextOf(list))}</span></p>`;
    }
    html += `<div class="wk-ref-list-head"><span class="wk-section-title">全部参考图（<b data-wk-ref-count>${list.length}</b>/${REF_MAX}）</span></div>`;
    html += `<p class="wk-ref-list-hint">第 1 张是主参考；其余为「主参考 + 辅参考」融合示意，可分别为每张辅参考指定融合方向。</p>`;
    html += `<ul class="wk-ref-list">` + list.map((it, i) => refRowHTML(it, i, list.length)).join('') + `</ul>`;
    html += `<div class="wk-ref-actions"><button type="button" class="wk-secondary-btn wk-ref-add-btn" data-wk-ref-open>${icon('plus')}从全部流派挑选参考图</button>${list.length >= REF_MAX ? `<span class="wk-ref-limit" data-wk-ref-limit>已选满 ${REF_MAX} 张，先移除一张再加入新的</span>` : ''}</div>`;
    html += `<p class="wk-help-note">参考图来自各流派图样库：<b>AI 创作示意</b>是预设图样，<b>团队原创</b>是真实图样局部。多参考只在节点与导出物上标注「融合示意」，不调用真实模型、不代表真实生成结果；演示不会上传图片，也不会用于训练。</p>`;
    return html;
  }

  function refRowHTML(it, i, total) {
    const isMain = i === 0;
    const aspect = it.aspect || REF_ASPECT_DEFAULT;
    const role = isMain ? '主参考' : `辅参考 · ${aspect}`;
    let h = `<li class="wk-ref-row${isMain ? ' is-main' : ''}" data-wk-ref-row="${i}">`;
    h += `<span class="wk-ref-row-index" aria-hidden="true">${i + 1}</span>`;
    h += `<img class="wk-ref-row-img" width="56" height="56" src="${esc(it.src)}" alt="${esc(it.title)}（${esc(it.school.name)}）" loading="lazy" draggable="false">`;
    h += `<div class="wk-ref-row-meta"><b class="wk-ref-row-title">${esc(it.title)}</b><small class="wk-ref-row-school">${esc(it.school.name)}</small><span class="wk-ref-role${isMain ? ' is-main' : ' is-aux'}" data-wk-ref-role>${esc(role)}</span></div>`;
    h += `<div class="wk-ref-row-actions">`;
    if (!isMain) h += `<button type="button" class="wk-ref-mini wk-ref-mini-main" data-wk-ref-main="${i}" aria-label="把《${esc(it.title)}》设为主参考">设为主参考</button>`;
    h += `<button type="button" class="wk-ref-mini is-danger" data-wk-ref-remove="${i}" aria-label="移除参考图《${esc(it.title)}》">移除</button>`;
    h += `</div>`;
    if (!isMain) {
      h += `<div class="wk-ref-aspects" role="group" aria-label="《${esc(it.title)}》的融合方向"><span class="wk-ref-aspects-label">融合方向</span>` + REF_ASPECTS.map((a) => `<button type="button" class="wk-ref-aspect${aspect === a ? ' is-on' : ''}" data-wk-ref-aspect="${a}" data-wk-ref-index="${i}" aria-pressed="${aspect === a ? 'true' : 'false'}">${a}</button>`).join('') + `</div>`;
    }
    h += `</li>`;
    return h;
  }

  function refPickerHTML() {
    const schools = data().schools || [];
    const groups = schools.map((sc) => {
      const mats = sc.materials || [];
      if (!mats.length) return '';
      return `<section class="wk-ref-picker-group" aria-labelledby="wk-ref-grp-${esc(sc.id)}"><h3 class="wk-ref-picker-group-title" id="wk-ref-grp-${esc(sc.id)}">${esc(sc.name)}<span>${mats.length} 张素材</span></h3><div class="wk-ref-picker-grid">` +
        mats.map((m) => {
          const key = sc.id + ':' + m.id;
          return `<button type="button" class="wk-ref-pick" data-wk-ref-add="${esc(key)}" aria-pressed="false"><span class="wk-ref-pick-img"><img src="${esc(m.src)}" alt="" width="320" height="240" loading="lazy" draggable="false"><em class="wk-ref-pick-tag" data-wk-ref-pick-tag></em></span><span class="wk-ref-pick-meta"><b>${esc(m.title)}</b><small>${esc(sc.name)} · ${esc(m.credit || '预设图样')}</small></span></button>`;
        }).join('') + `</div></section>`;
    }).join('');
    return `<dialog class="wk-ref-picker-dialog" data-wk-ref-picker aria-labelledby="wk-ref-picker-title"><div class="wk-ref-picker-inner"><header class="wk-ref-picker-head"><div><h2 id="wk-ref-picker-title">挑选参考图</h2><p class="wk-help-note">跨流派挑选：最多 ${REF_MAX} 张，第一张是主参考，之后再加的作为辅参考（最多 ${REF_MAX - 1} 张）。点一下加入；重复点击不会重复添加。</p></div><button type="button" class="wk-ref-picker-x" data-wk-ref-close aria-label="关闭参考图选择器">${icon('close')}</button></header><p class="wk-ref-picker-count" data-wk-ref-picker-count role="status" aria-live="polite">已选 0 / ${REF_MAX} 张</p><div class="wk-ref-picker-body">${groups || '<p class="wk-help-note">图样库暂时没有可用素材。</p>'}</div><footer class="wk-ref-picker-foot"><span class="wk-help-note">演示版为素材合成示意，不调用真实模型；加入后可在「图像参考」面板调整主参考与融合方向。</span><button type="button" class="wk-primary-btn" data-wk-ref-close>完成</button></footer></div></dialog>`;
  }

  function syncRefPicker() {
    if (!root || !S) return;
    const dlg = root.querySelector('[data-wk-ref-picker]');
    if (!dlg) return;
    const list = refsOf(S.project);
    const picked = {};
    list.forEach((it, i) => { picked[it.schoolId + ':' + it.materialId] = { i: i, it: it }; });
    Array.prototype.forEach.call(dlg.querySelectorAll('[data-wk-ref-add]'), (btn) => {
      const key = btn.getAttribute('data-wk-ref-add');
      const hit = picked[key];
      btn.classList.toggle('is-picked', !!hit);
      btn.classList.toggle('is-main', !!hit && hit.i === 0);
      btn.setAttribute('aria-pressed', hit ? 'true' : 'false');
      const tag = btn.querySelector('[data-wk-ref-pick-tag]');
      if (tag) tag.textContent = hit ? (hit.i === 0 ? '主参考' : `辅参考 ${hit.i + 1}`) : '';
    });
    const count = dlg.querySelector('[data-wk-ref-picker-count]');
    if (count) {
      const cross = crossOf(list);
      count.textContent = `已选 ${list.length} / ${REF_MAX} 张参考 · ${cross.names.length} 个流派` + (cross.cross ? ` · 跨流派融合示意（${cross.names.join(' + ')}）` : '');
      count.classList.toggle('is-full', list.length >= REF_MAX);
      count.classList.toggle('is-cross', cross.cross);
    }
  }

  function openRefPicker() {
    if (!root) return;
    const dlg = root.querySelector('[data-wk-ref-picker]');
    if (!dlg) return;
    syncRefPicker();
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    const body = dlg.querySelector('.wk-ref-picker-body');
    if (body) body.scrollTop = 0;
    const first = dlg.querySelector('[data-wk-ref-add]');
    if (first && typeof dlg.showModal === 'function') { try { first.focus({ preventScroll: true }); } catch (err) {} }
  }

  function closeRefPicker() {
    if (!root) return;
    const dlg = root.querySelector('[data-wk-ref-picker]');
    if (!dlg || !dlg.open) return;
    if (typeof dlg.close === 'function') dlg.close(); else { dlg.removeAttribute('open'); onRefPickerClosed(); }
  }

  function onRefPickerClick(e) {
    /* 点击 dialog 自身（backdrop 区域）关闭；内部内容不关闭 */
    if (e.target === e.currentTarget) closeRefPicker();
  }

  function onRefPickerClosed() {
    if (!root || !root.isConnected) return;
    const back = root.querySelector('.wk-panel [data-wk-ref-open]') || root.querySelector('[data-wk-ref-open]');
    if (back && typeof back.focus === 'function') { try { back.focus({ preventScroll: true }); } catch (err) {} }
  }

  function refreshRefs(focusSel) {
    if (!S || !root) return;
    syncLegacyRefs(S.project);
    saveProject();
    redrawBoard();
    refreshChat();
    refreshPanel();
    refreshMeta();
    syncRefPicker();
    if (focusSel) {
      let el = null;
      try { el = root.querySelector(focusSel); } catch (err) { el = null; }
      if (!el) el = root.querySelector('.wk-panel [data-wk-ref-open]') || root.querySelector('[data-wk-ref-open]');
      if (el && typeof el.focus === 'function') { try { el.focus({ preventScroll: true }); } catch (err) {} }
    }
  }

  function refOpAdd(schoolId, materialId) {
    if (!S || !root) return { ok: false, reason: 'nostate' };
    const p = S.project;
    const row = refRow(schoolId, materialId);
    if (!row) { toast('没有找到这张图样，换一张试试'); return { ok: false, reason: 'missing' }; }
    syncLegacyRefs(p);
    if (p.refs.some((r) => r.schoolId === row.schoolId && r.materialId === row.materialId)) {
      toast(`《${row.title}》已经在参考图里了，不重复添加`);
      return { ok: false, reason: 'dup' };
    }
    if (p.refs.length >= REF_MAX) {
      toast(`最多 ${REF_MAX} 张参考图，先移除一张再加入新的`);
      return { ok: false, reason: 'limit' };
    }
    pushUndo();
    const first = p.refs.length === 0;
    p.refs.push({ schoolId: row.schoolId, materialId: row.materialId, aspect: first ? '' : REF_ASPECT_DEFAULT });
    syncLegacyRefs(p);
    record(`加入参考图：${row.school.name}《${row.title}》${first ? '（作为主参考）' : '（作为辅参考，默认融合方向「配色」）'}`, ['reference', 'generate'], '参考图');
    refreshRefs(null);
    toast(first ? `已加入主参考：${row.school.name}《${row.title}》` : `已加入辅参考（${REF_ASPECT_DEFAULT}）：${row.school.name}《${row.title}》`);
    return { ok: true, index: p.refs.length - 1 };
  }

  function refOpRemove(i, focusSel) {
    if (!S || !root) return false;
    const p = S.project;
    syncLegacyRefs(p);
    const list = refsOf(p);
    const it = list[i];
    if (!it) return false;
    pushUndo();
    p.refs = cleanRefs(p.refs.filter((r) => !(r.schoolId === it.schoolId && r.materialId === it.materialId)));
    syncLegacyRefs(p);
    record(`移除参考图：${it.school.name}《${it.title}》${i === 0 ? '（原主参考，若还有其余参考则由新的第一张接任主参考）' : ''}`, ['reference', 'generate'], '参考图');
    refreshRefs(focusSel || null);
    toast(i === 0 ? (p.refs.length ? `已移除原主参考《${it.title}》，新的第一张自动接任主参考` : `已移除主参考《${it.title}》，现在没有参考图`) : `已移除参考图《${it.title}》`);
    return true;
  }

  function refOpSetMain(i, focusSel) {
    if (!S || !root) return false;
    const p = S.project;
    syncLegacyRefs(p);
    const list = refsOf(p);
    const it = list[i];
    if (!it || i === 0) return false;
    pushUndo();
    const prevMain = list[0];
    const moved = p.refs.splice(i, 1)[0];
    moved.aspect = '';
    p.refs.unshift(moved);
    if (p.refs[1]) p.refs[1].aspect = '';
    syncLegacyRefs(p);
    record(`设为主参考：${it.school.name}《${it.title}》（原主参考 ${prevMain.school.name}《${prevMain.title}》改为辅参考「${REF_ASPECT_DEFAULT}」）`, ['reference', 'generate'], '参考图');
    refreshRefs(focusSel || null);
    toast(`已将《${it.title}》设为主参考，原主参考《${prevMain.title}》降为辅参考`);
    return true;
  }

  function refOpSetAspect(i, aspect, focusSel) {
    if (!S || !root) return false;
    const p = S.project;
    syncLegacyRefs(p);
    const list = refsOf(p);
    const it = list[i];
    if (!it || i === 0 || REF_ASPECTS.indexOf(aspect) < 0 || it.aspect === aspect) return false;
    pushUndo();
    p.refs[i].aspect = aspect;
    syncLegacyRefs(p);
    record(`修改参考图融合方向：${it.school.name}《${it.title}》→「${aspect}」`, ['reference'], '参考图');
    refreshRefs(focusSel || null);
    toast(`《${it.title}》的融合方向改为「${aspect}」`);
    return true;
  }

  function applyPendingPick(p, pick, pristine) {
    const added = [];
    if (!pick || !pick.length) return added;
    const cur = Array.isArray(p.refs) ? p.refs : [];
    const replace = pristine || cur.length === 0;
    let next = replace ? [] : cur.slice();
    pick.forEach((it) => {
      if (next.length >= REF_MAX) return;
      if (next.some((r) => r.schoolId === it.schoolId && r.materialId === it.materialId)) return;
      next.push({ schoolId: it.schoolId, materialId: it.materialId, aspect: next.length === 0 ? '' : (it.aspect || REF_ASPECT_DEFAULT) });
      const row = refRow(it.schoolId, it.materialId);
      if (row) added.push({ school: row.school, material: row.material, title: row.title, first: next.length === 1 });
    });
    p.refs = cleanRefs(next);
    syncLegacyRefs(p);
    return added;
  }

  function describePickAdded(added) {
    if (!added.length) return '';
    const main = added.filter((x) => x.first)[0] || added[0];
    const others = added.filter((x) => x !== main);
    if (!others.length) return `从图库带入参考图：${main.school.name}《${main.title}》作为主参考`;
    const names = [];
    others.forEach((x) => { if (names.indexOf(x.school.name) < 0) names.push(x.school.name); });
    return `从图库带入参考图：主参考 ${main.school.name}《${main.title}》 + ${others.length} 张辅参考（${names.join('、')}）`;
  }

  function describePickAppended(added) {
    if (!added.length) return '';
    const parts = added.map((x) => `${x.school.name}《${x.title}》`);
    return `从图库追加辅参考（保留原主参考）：${parts.join('、')}`;
  }

  /* 对外的参考图工具：既可操作当前工作台工程，也可传入独立 / 历史工程对象做纯数据操作（供测试与导入校验） */
  function refsPublicList(proj) {
    if (!proj) return [];
    return refsOf(proj).map((it) => ({ schoolId: it.schoolId, materialId: it.materialId, aspect: it.aspect, title: it.title, school: it.school.name, credit: it.credit, src: it.src, isOriginal: it.isOriginal }));
  }

  const refsPublic = {
    list: function (proj) {
      const target = proj && typeof proj === 'object' ? proj : (S ? S.project : null);
      return refsPublicList(target);
    },
    add: function () {
      const args = Array.prototype.slice.call(arguments);
      const ext = !!(args[0] && typeof args[0] === 'object');
      const proj = ext ? args[0] : (S ? S.project : null);
      const sid = String(ext ? args[1] : args[0] || ''), mid = String(ext ? args[2] : args[1] || '');
      if (!proj) return { ok: false, reason: 'nostate' };
      if (!ext || proj === S?.project) return refOpAdd(sid, mid);
      /* 纯数据对象（非当前工程）：先规范化，再做与界面操作一致的增删改 */
      proj.refs = cleanRefs(proj.refs);
      const row = refRow(sid, mid);
      if (!row) return { ok: false, reason: 'missing' };
      if (proj.refs.some((r) => r.schoolId === sid && r.materialId === mid)) return { ok: false, reason: 'dup' };
      if (proj.refs.length >= REF_MAX) return { ok: false, reason: 'limit' };
      proj.refs.push({ schoolId: sid, materialId: mid, aspect: proj.refs.length ? REF_ASPECT_DEFAULT : '' });
      syncLegacyRefs(proj);
      return { ok: true, index: proj.refs.length - 1 };
    },
    remove: function () {
      const args = Array.prototype.slice.call(arguments);
      const ext = !!(args[0] && typeof args[0] === 'object');
      const proj = ext ? args[0] : (S ? S.project : null);
      const idx = Number(ext ? args[1] : args[0]);
      if (!proj) return false;
      if (!ext || proj === S?.project) return refOpRemove(idx, null);
      proj.refs = cleanRefs(proj.refs);
      if (!proj.refs[idx]) return false;
      proj.refs.splice(idx, 1);
      proj.refs = cleanRefs(proj.refs);
      syncLegacyRefs(proj);
      return true;
    },
    setMain: function () {
      const args = Array.prototype.slice.call(arguments);
      const ext = !!(args[0] && typeof args[0] === 'object');
      const proj = ext ? args[0] : (S ? S.project : null);
      const idx = Number(ext ? args[1] : args[0]);
      if (!proj) return false;
      if (!ext || proj === S?.project) return refOpSetMain(idx, null);
      proj.refs = cleanRefs(proj.refs);
      if (idx <= 0 || !proj.refs[idx]) return false;
      const moved = proj.refs.splice(idx, 1)[0];
      /* 原主参考降为辅参考：融合方向给默认「配色」（与面板内“设为主参考”一致） */
      if (proj.refs[0]) proj.refs[0].aspect = REF_ASPECT_DEFAULT;
      moved.aspect = '';
      proj.refs.unshift(moved);
      syncLegacyRefs(proj);
      return true;
    },
    setAspect: function () {
      const args = Array.prototype.slice.call(arguments);
      const ext = !!(args[0] && typeof args[0] === 'object');
      const proj = ext ? args[0] : (S ? S.project : null);
      const idx = Number(ext ? args[1] : args[0]);
      const aspect = String(ext ? args[2] : args[1] || '');
      if (!proj) return false;
      if (!ext || proj === S?.project) return refOpSetAspect(idx, aspect, null);
      proj.refs = cleanRefs(proj.refs);
      if (idx <= 0 || !proj.refs[idx] || REF_ASPECTS.indexOf(aspect) < 0) return false;
      proj.refs[idx].aspect = aspect;
      syncLegacyRefs(proj);
      return true;
    },
    pickCount: function (proj) {
      if (proj && typeof proj === 'object') return refsOf(proj).length;
      if (root && S && S.project) return refsOf(S.project).length;
      return readPendingPick().length;
    }
  };

  /* ─────────────────────────── 画布：视角、连线、分组 ─────────────────────────── */
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function viewportEl() { return root ? root.querySelector('.wk-viewport') : null; }
  function worldEl() { return root ? root.querySelector('.wk-world') : null; }

  function nodeGeom(id) {
    const n = findNode(id);
    if (!n) return null;
    const el = nodeEl(id);
    return { x: n.x, y: n.y, w: 216, h: el && el.offsetHeight ? el.offsetHeight : 148 };
  }
  function outPoint(id) { const g = nodeGeom(id); return g ? { x: g.x + g.w, y: g.y + g.h / 2 } : null; }
  function inPoint(id) { const g = nodeGeom(id); return g ? { x: g.x, y: g.y + g.h / 2 } : null; }
  function edgePathD(a, b) {
    const dx = Math.max(44, Math.abs(b.x - a.x) * 0.42);
    return 'M ' + a.x + ' ' + a.y + ' C ' + (a.x + dx) + ' ' + a.y + ', ' + (b.x - dx) + ' ' + b.y + ', ' + b.x + ' ' + b.y;
  }

  function drawPaths() {
    const svg = root && root.querySelector('.wk-paths');
    if (!svg || !S) return;
    const anySel = S.selected.size > 0;
    const paths = S.project.edges.map((e, i) => {
      const a = outPoint(e.from), b = inPoint(e.to);
      if (!a || !b) return '';
      const lit = anySel && (S.selected.has(e.from) || S.selected.has(e.to));
      const cls = 'wk-path' + (lit ? ' is-lit' : (anySel ? ' is-dim' : ''));
      return `<path class="${cls}" data-wk-edge="${i}" d="${edgePathD(a, b)}" marker-end="url(#wk-arrow)"></path>`;
    }).join('');
    svg.innerHTML = `<defs><marker id="wk-arrow" viewBox="0 0 10 10" refX="8.4" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 1 1 L 8.4 5 L 1 9" fill="none" stroke="rgba(228,190,134,.8)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></path></marker></defs>${paths}`;
    updateDraft();
  }

  function updateDraft() {
    const svg = root && root.querySelector('.wk-paths');
    if (!svg) return;
    let draft = svg.querySelector('.wk-path-draft');
    const g = S && S.gesture;
    if (!g || g.kind !== 'link' || !g.cur || !g.fromId) { if (draft) draft.remove(); return; }
    const anchor = g.dir === 'in' ? inPoint(g.fromId) : outPoint(g.fromId);
    if (!anchor) { if (draft) draft.remove(); return; }
    if (!draft) {
      draft = document.createElementNS(SVG_NS, 'path');
      draft.setAttribute('class', 'wk-path-draft');
      svg.appendChild(draft);
    }
    draft.setAttribute('d', g.dir === 'in' ? edgePathD(g.cur, anchor) : edgePathD(anchor, g.cur));
  }

  function groupRects() {
    if (!S || !Array.isArray(S.project.groups) || !S.project.groups.length) return [];
    return S.project.groups.map((g) => {
      const geoms = g.ids.map(nodeGeom).filter(Boolean);
      if (!geoms.length) return null;
      const minX = Math.min(...geoms.map((x) => x.x));
      const minY = Math.min(...geoms.map((x) => x.y));
      const maxX = Math.max(...geoms.map((x) => x.x + x.w));
      const maxY = Math.max(...geoms.map((x) => x.y + x.h));
      const st = STAGES.find((s) => s.id === g.stage) || {};
      return { stage: g.stage, title: g.title || st.title || '分组', count: geoms.length, x: minX - 28, y: minY - 50, w: maxX - minX + 60, h: maxY - minY + 80, tone: st.tone || '#e2a85c' };
    }).filter(Boolean);
  }

  function drawGroups() {
    const host = root && root.querySelector('.wk-groups');
    if (!host || !S) return;
    host.innerHTML = groupRects().map((r) => `<div class="wk-group" data-group="${esc(r.stage)}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;--tone:${r.tone}"><div class="wk-group-head"><i></i><b>${esc(r.title)}</b><small>${r.count} 个节点</small></div></div>`).join('');
  }

  function redrawBoard() {
    if (!root || !S) return;
    const nodesHost = root.querySelector('.wk-nodes');
    if (!nodesHost) return;
    nodesHost.innerHTML = S.project.nodes.map((n) => nodeHTML(n)).join('');
    drawGroups();
    drawPaths();
  }

  function applySelection() {
    if (!root || !S) return;
    root.querySelectorAll('.wk-node').forEach((el) => {
      const on = S.selected.has(el.getAttribute('data-wk-node'));
      el.classList.toggle('is-selected', on);
      el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    drawPaths();
  }

  /* 拖动节点时只更新与它相连的连线，连同草稿线；未受影响的 path 不重建，保持 DOM 稳定 */
  function updatePathsForNode(nodeId) {
    const svg = root && root.querySelector('.wk-paths');
    if (!svg) return;
    const edges = (S.project.edges || []);
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e.from !== nodeId && e.to !== nodeId) continue;
      const el = svg.querySelector('[data-wk-edge="' + i + '"]');
      if (!el) continue;
      el.setAttribute('d', edgePathD(outPoint(e.from), inPoint(e.to)));
    }
    if (typeof updateDraft === 'function') updateDraft();
  }

  function applyView() {
    if (!root || !S || !S.project.view) return;
    const v = S.project.view;
    const world = worldEl();
    if (world) world.style.transform = `translate(${Math.round(v.x * 100) / 100}px, ${Math.round(v.y * 100) / 100}px) scale(${v.scale})`;
    syncGrid();
    const out = root.querySelector('.wk-navigation output');
    if (out) { const txt = Math.round(v.scale * 100) + '%'; if (out.textContent !== txt) out.textContent = txt; }
  }

  /* 动态点阵（R8）：.wk-grid 是 .wk-world 的子元素，天然随平移/缩放一起变换；几何固定为 28 的整数倍并钉在世界原点（见 workshop.css）。
     只为性能与手感服务，每帧只做极轻的判断，不再反复写样式：
       · scale < GRID_HIDE：点阵隐藏（display:none，不进入绘制/合成，缩得很小再平移不再有密集点阵的重绘压力）；
       · 隐藏状态下放大到 ≥ GRID_SHOW：以视口中心为圆心泛起一圈涟漪，mask 圆形揭示点阵（减弱动效时直接出现）；
       · 两档阈值之间保持现状（滞回），避免在临界值附近来回抖动；
       · 初始进入画布按当前缩放直接落位，不播动画。 */
  const GRID_HIDE = 0.50;
  const GRID_SHOW = 0.55;
  const GRID_ORIGIN_X = 14000;   /* .wk-grid 几何：left -14000px / top -9800px —— 世界原点在点阵元素内的位置 */
  const GRID_ORIGIN_Y = 9800;
  const GRID_RIPPLE_MS = 1050;
  let gridFx = null;             /* { grid, hidden, raf, ring, animating } */

  function gridMotionReduced() {
    try {
      const pref = window.HuaNianPrefs && window.HuaNianPrefs.get ? window.HuaNianPrefs.get() : null;
      if (pref && pref.motion === 'reduced') return true;
    } catch (err) { /* noop */ }
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function clearGridRipple() {
    if (!gridFx) return;
    if (gridFx.raf) cancelAnimationFrame(gridFx.raf);
    gridFx.raf = 0;
    gridFx.animating = false;
    const grid = gridFx.grid;
    if (grid) {
      grid.classList.remove('is-rippling');
      ['--wk-rx', '--wk-ry', '--wk-r', '--wk-rf'].forEach((k) => grid.style.removeProperty(k));
    }
    if (gridFx.ring) gridFx.ring.classList.remove('is-on');
  }

  /* 涟漪涌现：以视口中心（= 世界坐标里的一个点）为圆心，mask 的硬半径从 0 扩到盖住视口四角；
     屏幕上同步一圈柔光圆环向外扩散。两者用同一条缓动曲线与时长（GRID_RIPPLE_MS / CSS 1.05s）。 */
  function startGridRipple(grid) {
    const vp = viewportEl();
    if (!vp || !S || !S.project.view) return;
    const v = S.project.view;
    const rect = vp.getBoundingClientRect();
    if (rect.width < 30 || rect.height < 30) return;
    clearGridRipple();
    const cx = rect.width / 2, cy = rect.height / 2;
    const wx = (cx - v.x) / v.scale, wy = (cy - v.y) / v.scale;  /* 涟漪圆心（世界坐标） */
    const cover = Math.hypot(cx, cy) / v.scale;                  /* 盖住视口四角所需的世界半径 */
    const feather = Math.max(22, 52 / v.scale);                  /* 边缘羽化宽度 */
    const total = cover + feather + 10;
    grid.style.setProperty('--wk-rx', (wx + GRID_ORIGIN_X).toFixed(1) + 'px');
    grid.style.setProperty('--wk-ry', (wy + GRID_ORIGIN_Y).toFixed(1) + 'px');
    grid.style.setProperty('--wk-r', '0px');
    grid.style.setProperty('--wk-rf', feather.toFixed(1) + 'px');
    grid.classList.add('is-rippling');
    let ring = vp.querySelector('.wk-ripple');
    if (!ring) {
      ring = document.createElement('span');
      ring.className = 'wk-ripple';
      ring.setAttribute('aria-hidden', 'true');
      vp.appendChild(ring);
    }
    const ringD = Math.hypot(rect.width, rect.height) + 30;
    ring.style.left = cx + 'px';
    ring.style.top = cy + 'px';
    ring.style.width = ringD + 'px';
    ring.style.height = ringD + 'px';
    ring.classList.remove('is-on');
    gridFx.ring = ring;
    if (gridMotionReduced()) {           /* 减弱动效：不播涟漪，直接把点阵全部带出 */
      grid.style.setProperty('--wk-r', total.toFixed(1) + 'px');
      clearGridRipple();
      return;
    }
    void ring.offsetWidth;               /* 重启动画 */
    ring.classList.add('is-on');
    gridFx.animating = true;
    const t0 = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    const tick = (now) => {
      if (!gridFx || gridFx.grid !== grid || !gridFx.animating) return;
      const t = Math.min(1, (now - t0) / GRID_RIPPLE_MS);
      grid.style.setProperty('--wk-r', (total * ease(t)).toFixed(1) + 'px');
      if (t < 1) { gridFx.raf = requestAnimationFrame(tick); }
      else {
        gridFx.raf = 0;
        gridFx.animating = false;
        grid.classList.remove('is-rippling');
        ['--wk-rx', '--wk-ry', '--wk-r', '--wk-rf'].forEach((k) => grid.style.removeProperty(k));
        if (gridFx.ring) gridFx.ring.classList.remove('is-on');
      }
    };
    gridFx.raf = requestAnimationFrame(tick);
  }

  function syncGrid() {
    if (!root || !S || !S.project.view) return;
    const world = worldEl();
    if (!world) return;
    const grid = world.querySelector('.wk-grid');
    if (!grid) return;
    const scale = S.project.view.scale;
    if (!gridFx || gridFx.grid !== grid) {
      if (gridFx) clearGridRipple();
      gridFx = { grid, hidden: null, raf: 0, ring: null, animating: false };
    }
    if (gridFx.hidden === null) {
      gridFx.hidden = scale < GRID_HIDE;
      grid.classList.toggle('is-grid-off', gridFx.hidden);
      return;
    }
    if (!gridFx.hidden && scale < GRID_HIDE) {
      gridFx.hidden = true;
      clearGridRipple();
      grid.classList.add('is-grid-off');
    } else if (gridFx.hidden && scale >= GRID_SHOW) {
      gridFx.hidden = false;
      grid.classList.remove('is-grid-off');
      startGridRipple(grid);
    }
  }

  function fitView(persist) {
    if (!root || !S) return;
    const vp = viewportEl();
    if (!vp) return;
    const p = S.project;
    const geoms = p.nodes.map((n) => nodeGeom(n.id)).filter(Boolean);
    if (!geoms.length) return;
    const rect = vp.getBoundingClientRect();
    if (rect.width < 30 || rect.height < 30) return;
    let visW = rect.width;
    const pn = root.querySelector('.wk-panel');
    if (pn && !pn.hidden && getComputedStyle(pn).position === 'absolute') {
      const pb = pn.getBoundingClientRect();
      const overlap = Math.min(rect.right, pb.right) - Math.max(rect.left, pb.left);
      if (overlap > 0) visW = Math.max(120, rect.width - overlap);
      if (visW < 200) visW = rect.width;
    }
    let minX = Math.min(...geoms.map((g) => g.x));
    let minY = Math.min(...geoms.map((g) => g.y));
    let maxX = Math.max(...geoms.map((g) => g.x + g.w));
    let maxY = Math.max(...geoms.map((g) => g.y + g.h));
    groupRects().forEach((r) => { minX = Math.min(minX, r.x); minY = Math.min(minY, r.y); maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h); });
    const availW = Math.max(100, visW - 28), availH = Math.max(100, rect.height - 136);
    const bw = Math.max(1, maxX - minX), bh = Math.max(1, maxY - minY);
    const scale = clamp(Math.min(availW / bw, availH / bh), 0.16, 1.12);
    const x = (visW - bw * scale) / 2 - minX * scale;
    const y = 66 + (availH - bh * scale) / 2 - minY * scale;
    p.view = { x, y, scale };
    if (persist !== false) saveProject();
    applyView();
  }

  function ensureView() {
    if (!S) return;
    if (!S.project.view) fitView(false); else applyView();
  }

  function zoomAt(cx, cy, factor) {
    const vp = viewportEl();
    if (!vp || !S) return;
    const p = S.project;
    if (!p.view) p.view = { x: 0, y: 0, scale: 1 };
    const v = p.view;
    const r = vp.getBoundingClientRect();
    const ns = clamp(v.scale * factor, 0.16, 2.4);
    const px = cx - r.left, py = cy - r.top;
    v.x = px - (px - v.x) * (ns / v.scale);
    v.y = py - (py - v.y) * (ns / v.scale);
    v.scale = ns;
    applyView();
  }

  /* ─────────────────────────── 撤销 / 重做 ─────────────────────────── */
  const SNAP_KEYS = ['story', 'color', 'layout', 'ratio', 'style', 'confirmed', 'nodes', 'edges', 'groups', 'variant', 'refine', 'inscription', 'cultureChecks', 'culturePassed', 'rights', 'reviewDecision', 'reviewNote', 'outputs', 'exports', 'material', 'turn', 'requests', 'refs', 'schoolId'];

  function snapshot() {
    const p = S.project, o = {};
    SNAP_KEYS.forEach((k) => { if (p[k] !== undefined) o[k] = clone(p[k]); });
    return o;
  }

  function restoreSnapshot(snap) {
    const p = S.project;
    SNAP_KEYS.forEach((k) => { if (snap[k] !== undefined) p[k] = clone(snap[k]); });
    syncLegacyRefs(p);
    S.selected = new Set(Array.from(S.selected).filter((id) => !!findNode(id)));
    if (S.drawer && !findNode(S.drawer)) S.drawer = null;
    saveProject();
    redrawBoard();
    refreshChat();
    refreshMeta();
    refreshPanel();
    syncRefPicker();
  }

  function pushUndo() {
    if (!S) return false;
    S.undoStack.push(snapshot());
    if (S.undoStack.length > 60) S.undoStack.shift();
    S.redoStack = [];
    refreshMeta();
    return true;
  }

  function undo() {
    if (!S) return;
    if (!S.undoStack.length) { feedback('没有可以撤销的操作了'); return; }
    S.redoStack.push(snapshot());
    restoreSnapshot(S.undoStack.pop());
    feedback('已撤销上一步');
  }

  function redo() {
    if (!S) return;
    if (!S.redoStack.length) { feedback('没有可以重做的操作了'); return; }
    S.undoStack.push(snapshot());
    restoreSnapshot(S.redoStack.pop());
    feedback('已重做');
  }

  /* ─────────────────────────── 画布动作：连线 ─────────────────────────── */
  function reaches(fromId, toId) {
    if (!S) return false;
    const seen = new Set();
    const stack = [fromId];
    while (stack.length) {
      const cur = stack.pop();
      if (cur === toId) return true;
      if (seen.has(cur)) continue;
      seen.add(cur);
      S.project.edges.forEach((e) => { if (e.from === cur) stack.push(e.to); });
    }
    return false;
  }

  function canConnect(fromId, toId) {
    const p = S.project;
    if (!findNode(fromId) || !findNode(toId)) return { ok: false, reason: '节点不存在' };
    if (fromId === toId) return { ok: false, reason: '不能把节点连到自己' };
    if (p.edges.some((e) => e.from === fromId && e.to === toId)) return { ok: false, reason: '这两个节点已经连过了' };
    if (reaches(toId, fromId)) return { ok: false, reason: '这样会绕成一个圈——连线只能从上游流向下游' };
    return { ok: true };
  }

  function linkEdge(fromId, toId, quiet) {
    const chk = canConnect(fromId, toId);
    if (!chk.ok) { if (!quiet) { toast(chk.reason); feedback(chk.reason); } return false; }
    pushUndo();
    S.project.edges.push({ from: fromId, to: toId });
    record(`连线「${nodeName(fromId)}」→「${nodeName(toId)}」`, [], '画布连线');
    saveProject();
    redrawBoard();
    if (S.drawer) refreshPanel();
    if (!quiet) feedback(`已连线：${nodeName(fromId)} → ${nodeName(toId)}（可撤销）`);
    return true;
  }

  function unlinkEdge(index) {
    if (!S) return;
    const p = S.project;
    const e = p.edges[index];
    if (!e) return;
    pushUndo();
    p.edges.splice(index, 1);
    record(`断开连线「${nodeName(e.from)}」→「${nodeName(e.to)}」`, [], '画布连线');
    saveProject();
    redrawBoard();
    if (S.drawer) refreshPanel();
    feedback('已断开这条连线（可撤销）');
  }

  /* ─────────────────────────── 画布动作：节点 ─────────────────────────── */
  function uniqueNodeId(base) {
    const p = S.project;
    const clean = String(base || 'node').replace(/[^a-zA-Z0-9_-]/g, '_') || 'node';
    if (!p.nodes.some((n) => n.id === clean)) return clean;
    let i = 2;
    while (p.nodes.some((n) => n.id === `${clean}-${i}`)) i += 1;
    return `${clean}-${i}`;
  }

  function freeSpot(x, y, w, h) {
    const p = S.project;
    let guard = 0;
    while (guard < 60 && p.nodes.some((n) => {
      const g = nodeGeom(n.id) || { x: n.x, y: n.y, w: 216, h: 148 };
      return x < g.x + g.w + 18 && x + w + 18 > g.x && y < g.y + g.h + 18 && y + h + 18 > g.y;
    })) { y += 176; guard += 1; }
    return { x: Math.round(x), y: Math.round(y) };
  }

  function addNode(type) {
    const m = META[type];
    if (!m || !S) return null;
    const p = S.project;
    pushUndo();
    const id = uniqueNodeId(type);
    const vp = viewportEl();
    let wx = 120, wy = 100;
    if (vp && p.view) {
      const r = vp.getBoundingClientRect();
      wx = (Math.min(r.width, 1100) / 2 - p.view.x) / p.view.scale - 108 + (Math.random() * 40 - 20);
      wy = (Math.min(r.height, 860) / 2 - p.view.y) / p.view.scale - 60 + (Math.random() * 40 - 20);
    } else {
      wx = 120 + (p.nodes.length % 4) * 260;
      wy = 100 + Math.floor(p.nodes.length / 4) * 200;
    }
    const spot = freeSpot(wx, wy, 216, 150);
    const node = makeNode(type);
    node.id = id; node.x = spot.x; node.y = spot.y;
    p.nodes.push(node);
    if (p.groups && p.groups.length) {
      const st = STAGES.find((s) => s.id === m.stage);
      const grp = p.groups.find((g) => g.stage === m.stage);
      if (grp) grp.ids.push(id);
      else if (st) p.groups.push({ stage: st.id, title: st.title, ids: [id] });
    }
    record(`新建节点「${m.label}」`, [id], '画布编辑');
    S.selected = new Set([id]);
    saveProject();
    redrawBoard();
    openDrawer(id, 'params');
    refreshMeta();
    feedback(`已添加「${m.label}」，拖到想放的位置，或从圆点拉线`);
    return node;
  }

  function duplicateNode(id) {
    const n = findNode(id);
    if (!n) return null;
    const p = S.project;
    pushUndo();
    const nid = uniqueNodeId(n.type);
    const copy = clone(n);
    copy.id = nid;
    copy.title = `${n.title} · 副本`.slice(0, 24);
    copy.version = 1; copy.status = '待处理';
    const spot = freeSpot(n.x + 30, n.y + 34, 216, 150);
    copy.x = spot.x; copy.y = spot.y;
    p.nodes.push(copy);
    if (p.groups && p.groups.length) {
      const grp = p.groups.find((g) => g.ids.includes(id));
      if (grp) grp.ids.push(nid);
    }
    record(`复制节点「${n.title}」`, [nid], '画布编辑');
    S.selected = new Set([nid]);
    saveProject();
    redrawBoard();
    openDrawer(nid, 'params');
    refreshMeta();
    feedback('已复制节点，可继续编辑（原节点不动）');
    return copy;
  }

  function removeNode(id, quiet) {
    const n = findNode(id);
    if (!n) return false;
    const p = S.project;
    pushUndo();
    let removedEdges = 0;
    p.edges = p.edges.filter((e) => { if (e.from === id || e.to === id) { removedEdges += 1; return false; } return true; });
    p.nodes = p.nodes.filter((x) => x.id !== id);
    (p.groups || []).forEach((g) => { g.ids = g.ids.filter((x) => x !== id); });
    p.groups = (p.groups || []).filter((g) => g.ids.length);
    S.selected.delete(id);
    if (S.drawer === id) S.drawer = null;
    record(`删除节点「${n.title}」${removedEdges ? `并移除 ${removedEdges} 条连线` : ''}`, [], '画布编辑');
    saveProject();
    redrawBoard();
    refreshPanel();
    if (!quiet) feedback(`已删除「${n.title}」${removedEdges ? `及 ${removedEdges} 条连线` : ''}（可撤销）`);
    return true;
  }

  function deleteSelection() {
    if (!S || !S.selected.size) return;
    const ids = Array.from(S.selected);
    if (ids.length === 1) { removeNode(ids[0]); return; }
    const p = S.project;
    pushUndo();
    let edgeCount = 0;
    p.edges = p.edges.filter((e) => { if (ids.includes(e.from) || ids.includes(e.to)) { edgeCount += 1; return false; } return true; });
    p.nodes = p.nodes.filter((x) => !ids.includes(x.id));
    (p.groups || []).forEach((g) => { g.ids = g.ids.filter((x) => !ids.includes(x)); });
    p.groups = (p.groups || []).filter((g) => g.ids.length);
    ids.forEach((id) => S.selected.delete(id));
    if (S.drawer && ids.includes(S.drawer)) S.drawer = null;
    record(`删除 ${ids.length} 个节点${edgeCount ? `并移除 ${edgeCount} 条连线` : ''}`, [], '画布编辑');
    saveProject();
    redrawBoard();
    refreshPanel();
    feedback(`已删除 ${ids.length} 个节点${edgeCount ? `和 ${edgeCount} 条连线` : ''}（可撤销）`);
  }

  /* ─────────────────────────── 流程预览 / AI 整理 ─────────────────────────── */
  function runPreview() {
    if (!S) return;
    const p = S.project;
    const connected = new Set();
    p.edges.forEach((e) => { connected.add(e.from); connected.add(e.to); });
    pushUndo();
    p.nodes.forEach((n) => { n.status = connected.has(n.id) ? '预览就绪' : '待连接'; });
    const loose = p.nodes.filter((n) => !connected.has(n.id)).length;
    record(`检查工作流：${p.nodes.length - loose} 个已连接节点，${loose} 个待连接。图像使用预设样图。`, [], '流程预览');
    saveProject();
    redrawBoard();
    if (S.drawer) refreshPanel();
    feedback(loose ? `检查完成：${p.nodes.length - loose} 个节点就绪，还有 ${loose} 个没连上线` : `流程检查完成 · ${p.nodes.length} 个节点就绪、连线完整（图像为预设样图）`);
  }

  function organizeWithAI() {
    if (!S) return;
    const p = S.project;
    pushUndo();
    const heights = {};
    p.nodes.forEach((n) => { const el = nodeEl(n.id); heights[n.id] = el && el.offsetHeight ? el.offsetHeight : 148; });
    const sorted = p.nodes.slice().sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
    const groups = STAGES
      .map((st) => ({ stage: st.id, title: st.title, ids: sorted.filter((n) => META[n.type] && META[n.type].stage === st.id).map((n) => n.id) }))
      .filter((g) => g.ids.length);
    const top = 74, padX = 32, padTop = 58, padBottom = 30, gapY = 26, gapX = 44, colW = 216;
    let x = 44;
    groups.forEach((g) => {
      const innerX = x + padX;
      let y = top + padTop;
      g.ids.forEach((id) => {
        const n = findNode(id);
        const h = heights[id] || 148;
        n.x = innerX; n.y = y;
        y += h + gapY;
      });
      x = innerX + colW + padX + gapX;
    });
    p.groups = groups;
    record(`AI 一键整理：按创作阶段归为 ${groups.length} 组，重排 ${p.nodes.length} 个节点，连线原样保留`, [], 'AI 整理');
    saveProject();
    redrawBoard();
    fitView();
    if (S.drawer) refreshPanel();
    feedback(`AI 已把 ${p.nodes.length} 个节点归为 ${groups.length} 类工序，连线一条没丢（可随时撤销）`);
    toast('AI 一键整理完成：四类工序分组，连线与版本都保留');
  }

  function ungroup() {
    if (!S) return;
    const p = S.project;
    if (!p.groups || !p.groups.length) { feedback('画布里还没有分组；默认就是自由摆放'); return; }
    pushUndo();
    p.groups = [];
    record('解除 AI 归类：节点保留当前位置，连线不变', [], 'AI 整理');
    saveProject();
    redrawBoard();
    if (S.drawer) refreshPanel();
    refreshMeta();
    feedback('已解除归类，节点、连线和版本都还在原位');
  }

  function resetProject() {
    if (!S) return;
    archiveProject();
    const key = S.project.key;
    const fresh = blankProject(S.school, S.material);
    fresh.key = key;
    ensureGreeting(fresh);
    syncLegacyRefs(fresh);
    closeRefPicker();
    S.project = fresh;
    S.selected = new Set();
    S.drawer = null;
    S.panelTab = 'params';
    S.undoStack = []; S.redoStack = [];
    S.threadHint = '';
    saveProject();
    redrawBoard();
    refreshChat();
    refreshPanel();
    refreshMeta();
    syncRefPicker();
    fitView();
    toast('已清空工程，回到最初状态');
  }

  /* ─────────────────────────── 导出 PNG / 工程 JSON ─────────────────────────── */
  function safeFileName(s) { return String(s || '').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60); }

  async function exportArtwork() {
    if (!S) return;
    const exporting = S;
    const p = S.project;
    const ratioName = (p.outputs.specs && p.outputs.specs[0]) || p.ratio || '4:3';
    const dims = { '1:1': [1080, 1080], '3:4': [1080, 1440], '4:3': [1080, 810] }[ratioName] || [1080, 810];
    const w = dims[0], h = dims[1];
    const name = `画年_${safeFileName(p.draft || '年画小稿')}_AI示例.png`;
    try {
      const img = new Image();
      const fallbackSrc = refInfo(p).src || storyMat(p.story === null ? 1 : p.story).src;
      if (!fallbackSrc) throw new Error('样图没有加载出来');
      img.src = fallbackSrc;
      await new Promise((resolve, reject) => {
        if (img.complete && img.naturalWidth) { resolve(); return; }
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('样图没有加载出来'));
      });
      if (S !== exporting || S.project !== p) return;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const g = cv.getContext('2d');
      g.fillStyle = '#f1e6d0';
      g.fillRect(0, 0, w, h);
      const barH = Math.round(h * 0.1);
      const artH = h - barH;
      const sc = Math.max(w / img.naturalWidth, artH / img.naturalHeight);
      const dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
      g.drawImage(img, (w - dw) / 2, (artH - dh) / 2, dw, dh);
      const pad = 40;
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      /* 多参考时在底栏追加一行「跨流派融合示意」小字；单张保持原布局不变，确保既有导出断言不受影响 */
      const exportRefs = refsOf(p);
      const multiRefs = exportRefs.length > 1;
      let refNote = '';
      if (multiRefs) {
        const auxNames = [];
        exportRefs.slice(1).forEach((r) => { if (auxNames.indexOf(r.school.name) < 0) auxNames.push(r.school.name); });
        const rawNote = `跨流派融合示意：主参考${exportRefs[0].school.name} + 辅参考${auxNames.join('、')}（预设素材合成，非真实生成）`;
        const maxNoteW = w - pad * 2;
        let fs = 16;
        g.font = `500 ${fs}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;
        while (fs > 11 && g.measureText(rawNote).width > maxNoteW) { fs -= 1; g.font = `500 ${fs}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`; }
        refNote = rawNote;
        while (refNote.length > 8 && g.measureText(refNote + '…').width > maxNoteW) refNote = refNote.slice(0, -1);
        if (refNote !== rawNote) refNote += '…';
        g.fillStyle = '#5a4632';
        g.font = `500 ${fs}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif`;
        g.textAlign = 'left';
        g.fillText(refNote, pad, artH + barH * 0.74);
      }
      const textY = multiRefs ? artH + barH * 0.36 : artH + barH / 2;
      g.fillStyle = '#2a1c12';
      g.font = '700 32px "Songti SC","STSong","Noto Serif SC",serif';
      g.fillText(`《${p.draft || '年画小稿'}》`, pad, textY);
      g.textAlign = 'right';
      g.fillStyle = '#7a6650';
      g.font = '500 19px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
      g.fillText('画年 AI 示例 · 仅供创作交流', w - pad, multiRefs ? artH + barH * 0.36 : artH + barH / 2);
      const sealW = 92, sealH = 92;
      const sx = w - pad - sealW, sy = artH - pad - sealH;
      g.fillStyle = 'rgba(176, 56, 36, .92)';
      g.beginPath();
      if (g.roundRect) g.roundRect(sx, sy, sealW, sealH, 14); else g.rect(sx, sy, sealW, sealH);
      g.fill();
      g.fillStyle = '#fff3df';
      g.textAlign = 'center';
      g.font = '700 22px "PingFang SC","Microsoft YaHei",sans-serif';
      g.fillText('AI', sx + sealW / 2, sy + 28);
      g.fillText('示例', sx + sealW / 2, sy + 60);
      g.textAlign = 'left';
      const url = cv.toDataURL('image/png');
      try { window.Workshop.lastExport = { url: url, width: w, height: h, refs: exportRefs.length, note: multiRefs ? refNote : null, at: Date.now() }; } catch (err) { /* ignore */ }
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      pushUndo();
      p.exports.push({ text: name, stamp: stamp() });
      if (p.exports.length > 8) p.exports = p.exports.slice(-8);
      record(`导出作品样张「${name}」：${ratioName} · ${p.outputs.quality || ''} · 含「AI 示例」水印（预设样图）`, ['output'], '作品导出');
      const out = findNode('output');
      if (out) out.status = '已导出';
      saveProject();
      redrawBoard();
      if (S.drawer) refreshPanel();
      refreshChat();
      toast('已导出 PNG，画心右下角带「AI 示例」印章');
      feedback('下载已开始：' + name);
    } catch (err) {
      toast('导出 PNG 未成功：' + (err && err.message ? err.message : '未知错误'));
      feedback('导出未成功，请稍后再试');
    }
  }

  function downloadText(name, text) {
    const blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (err) { /* ignore */ } }, 1500);
  }

  function exportProjectFile() {
    if (!S) return;
    const p = S.project;
    const school = refInfo(p).school || (data().schools || []).find((s) => s.id === p.schoolId);
    const payload = { app: 'huanian-workshop', schema: 3, exportedAt: new Date().toISOString(), project: p };
    const name = `画年工程_${safeFileName(school ? school.name : '同源工作流')}_${safeFileName(p.draft || '未命名')}.json`;
    downloadText(name, JSON.stringify(payload, null, 2));
    record(`导出工程 JSON（${p.nodes.length} 个节点，${p.edges.length} 条连线，${p.audit.length} 条审计）`, [], '工程导出');
    refreshPanel();
    feedback('已导出工程文件，换个标签页也能用「导入」继续（仅限本演示格式）');
  }

  function importProjectFile(file) {
    if (!file || !S) return;
    if (file.size > 2 * 1024 * 1024) { toast('这个文件超过 2MB，不像是本工具的工程文件'); return; }
    const reader = new FileReader();
    const importing = S, originalProject=S.project;
    reader.onload = () => {
      if (S !== importing || S.project!==originalProject) return;
      try {
        const obj = JSON.parse(String(reader.result || '{}'));
        const raw = obj && obj.project ? obj.project : obj;
        if (!raw || !Array.isArray(raw.nodes)) throw new Error('缺少节点数据');
        const key = S.project.key;
        const fresh = normalizeProject(raw, S.school, S.material);
        fresh.key = key;
        syncLegacyRefs(fresh);
        fresh.view = null;
        ensureGreeting(fresh);
        flushArchive();
        closeRefPicker();
        pushUndo();
        S.project = fresh;
        S.selected = new Set();
        S.drawer = null;
        S.panelTab = 'params';
        saveProject();
        redrawBoard();
        refreshChat();
        refreshPanel();
        refreshMeta();
        syncRefPicker();
        fitView();
        toast('已导入工程（可撤销，回到导入前）');
      } catch (err) {
        toast('导入失败：' + (err && err.message ? err.message : '不是有效的工程 JSON'));
      }
    };
    reader.onerror = () => { if (S === importing) toast('读取文件失败'); };
    reader.readAsText(file);
  }

  /* ─────────────────────────── 语音：朗读最新一句 / 语音输入（能力检测） ─────────────────────────── */
  function refreshSpeakButton() {
    if (!root) return;
    const btn = root.querySelector('[data-wk-speak]');
    if (!btn) return;
    const on = !!(S && S.speaking);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? '停止朗读' : '朗读最新一句');
    btn.title = on ? '停止朗读' : '朗读最新一句（本机语音，不上传）';
  }

  function refreshVoiceButton() {
    if (!root) return;
    const btn = root.querySelector('[data-wk-voice]');
    if (!btn) return;
    const on = !!(S && S.listening);
    btn.classList.toggle('is-listening', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.setAttribute('aria-label', on ? '正在听，点击停止' : '语音输入');
    btn.title = on ? '正在听……点击停止' : '用说话代替打字（需浏览器支持）';
  }

  function speak() {
    const synth = window.speechSynthesis;
    const Utter = window.SpeechSynthesisUtterance;
    if (!synth || !Utter) { toast('当前浏览器不支持朗读，可以换 Chrome / Edge 试试'); return; }
    try {
      if (synth.speaking || synth.pending) {
        synth.cancel();
        if (S) S.speaking = false;
        refreshSpeakButton();
        feedback('已停止朗读');
        return;
      }
      let msg = '你好，我是画年。咱们一步一步来。先选一个想画的题材：门神、吉祥娃娃，还是阖家团圆？也可以直接说一句话告诉我。';
      if (S && S.project.messages && S.project.messages.length) {
        const lastAI = S.project.messages.slice().reverse().find((m) => m.role === 'ai');
        if (lastAI && lastAI.text) msg = lastAI.text;
      }
      const speakingState=S;
      const u = new Utter(msg);
      u.lang = 'zh-CN'; u.rate = 0.9; u.pitch = 1.02;
      u.onend = () => { if (S === speakingState) { S.speaking = false; refreshSpeakButton(); } };
      u.onerror = () => { if (S === speakingState) { S.speaking = false; refreshSpeakButton(); } };
      S.speaking = true;
      synth.speak(u);
      refreshSpeakButton();
      feedback('正在朗读最新一句（本机语音，不会上传内容）');
    } catch (err) {
      toast('朗读不可用：' + (err && err.message ? err.message : '浏览器没有可用的中文语音'));
    }
  }

  function startVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      toast('当前浏览器不支持语音识别，可以换 Chrome / Edge 试试，或者直接打字');
      feedback('可以先点选项，或者打字，一样方便');
      return;
    }
    if (S && S.listening && S.recog) {
      try { S.recog.stop(); } catch (err) { /* ignore */ }
      return;
    }
    try {
      const listeningState=S;
      const recog = new SR();
      recog.lang = 'zh-CN';
      recog.interimResults = true;
      recog.continuous = false;
      recog.maxAlternatives = 1;
      recog.onstart = () => {
        if (S !== listeningState) return;
        S.listening = true;
        refreshVoiceButton();
        feedback('正在听……请说，比如「画个吉祥娃娃，朱砂红，竖版」');
      };
      recog.onresult = (ev) => {
        if (S !== listeningState) return;
        let text = '';
        for (let i = 0; i < ev.results.length; i += 1) text += ev.results[i][0].transcript;
        const input = root && root.querySelector('[data-wk-chat-input]');
        if (input) { input.value = text; input.focus(); }
      };
      recog.onerror = (ev) => {
        if (S !== listeningState) return;
        const map = { 'not-allowed': '浏览器没有麦克风权限', 'service-not-allowed': '浏览器没有麦克风权限', 'no-speech': '没有听到声音，再试一次', 'audio-capture': '没有找到麦克风', 'network': '语音识别需要网络，当前不可用' };
        toast((map[ev.error] || '语音识别没有成功') + '——直接打字也很快');
      };
      recog.onend = () => { if (S === listeningState) { S.listening = false; S.recog = null; refreshVoiceButton(); } };
      if (S) S.recog = recog;
      recog.start();
    } catch (err) {
      toast('语音识别未启动：' + (err && err.message ? err.message : '当前浏览器不支持'));
    }
  }

  /* ─────────────────────────── 工作台外壳与渲染入口 ─────────────────────────── */
  function modeFor(m) {
    const list = data().modes || [];
    return list.find((x) => x.id === m) || { id: m || 'chat', label: m === 'pro' ? '专业创作' : m === 'dual' ? '双生画布' : '对话创作', icon: m === 'pro' ? 'nodes' : m === 'dual' ? 'split' : 'chat' };
  }

  function headHTML(mode, schoolRef, materialRef) {
    const modes = data().modes || [];
    const base = schoolRef ? '/' + schoolRef.id + (materialRef ? '/' + materialRef.id : '') : '';
    return `<header class="wk-head">
      <a class="wk-origin" href="#home" title="回到画年首页" aria-label="画年 · 回到首页">
        <img src="assets/huanian.svg" alt="" width="34" height="34">
        <span class="wk-brand-name">画年</span>
      </a>
      <nav class="wk-modes" aria-label="创作模式">
        ${modes.map((m) => `<a class="wk-mode" href="#work/${m.id}${base}" aria-current="${m.id === mode ? 'page' : 'false'}" title="${esc(m.label)} · ${esc(m.hint || '')}">${icon(m.icon)}<span>${esc(m.label)}</span></a>`).join('')}
      </nav>
      <div class="wk-actions">
        <a class="wk-head-btn" href="#works" aria-label="历史工程与聊天记录" title="历史工程与聊天记录">${icon('history')}<span>历史工程</span></a>
        <button type="button" class="wk-head-btn" data-wk-head="ref" aria-pressed="false" aria-label="图像参考" title="打开或收起图像参考">${icon('image')}<span>图像参考</span></button>
        <button type="button" class="wk-head-btn" data-wk-head="review" aria-pressed="false" aria-label="审定意见" title="打开或收起审定意见">${icon('user')}<span>审定意见</span></button>
        <button type="button" class="wk-head-btn" data-wk-head="settings" aria-pressed="false" aria-label="设置与风格" title="设置与风格：外观、字号、动效">${icon('sliders')}<span>设置</span></button>
      </div>
    </header>`;
  }

  function footHTML(mode) {
    const tips = {
      chat: '对话里说的每一句，都会同步到同一份工程里；随时切到「专业创作」看节点。',
      pro: '自由画布 · 拖拽节点、从圆点拖出连线；「AI 一键整理」归类后仍可随时撤销。',
      dual: '同源联动：左边说话，右边画布与审计同步长出来。'
    };
    return `<footer class="wk-foot"><span>同源工作流 · 对话、节点、审计来自同一份工程</span><span>${esc(tips[mode] || '')}</span></footer>`;
  }

  function helpHTML() {
    return `<dialog class="wk-help-dialog" aria-labelledby="wk-help-title">
      <div class="wk-help-inner">
        <h2 id="wk-help-title">同源工作流 · 操作说明</h2>
        <p>画布默认是空的自由摆放，不强制分组。拖一拖、连一连，所有改动都写进同一份工程并记入审计。</p>
        <ul class="wk-shortcuts">
          <li><span>拖动节点 / 选中节点</span><kbd>鼠标拖拽 · 点击</kbd></li>
          <li><span>从右侧圆点拖出连线，或从左侧圆点反向连</span><kbd>拖圆点</kbd></li>
          <li><span>平移画布 / 缩放画布</span><kbd>拖空白 · 滚轮</kbd></li>
          <li><span>撤销 / 重做</span><kbd>⌘/Ctrl + Z / ⇧Z</kbd></li>
          <li><span>用方向键移动选中的节点（按住 Shift 加速）</span><kbd>方向键</kbd></li>
          <li><span>复制 / 删除选中的节点</span><kbd>⌘/Ctrl + D · Delete</kbd></li>
          <li><span>让 AI 按创作阶段归类并排整齐（可再解除）</span><kbd>AI 一键整理</kbd></li>
          <li><span>取消连线 / 取消选区 / 关闭检查器</span><kbd>Esc</kbd></li>
        </ul>
        <p>图像均为预设样张，用于演示交互；导出样张会带「AI 示例」水印。工程与聊天会自动保存到这台设备的「历史工程」（不上传服务器、不需要账号），也可以导出 / 导入 JSON 备份。</p>
        <button type="button" class="wk-primary-btn" data-wk-help-close>我知道了</button>
      </div>
    </dialog>`;
  }

  function render(mode, school, material, prompt) {
    const modeId = mode === 'pro' || mode === 'dual' ? mode : 'chat';
    const schoolRef = school ? {
      id: school.id, name: school.name, region: school.region || '', focus: school.focus || '',
      materials: (school.materials || []).map((m) => ({ id: m.id, title: m.title, src: m.src, credit: m.credit || 'AI 创作示意' }))
    } : null;
    const materialRef = material ? { id: material.id, title: material.title, src: material.src, credit: material.credit || 'AI 创作示意' } : null;
    const key = schoolRef ? schoolRef.id : 'flow';
    const saved = loadProject(key);
    const isNew = !saved;
    const p = normalizeProject(saved, schoolRef, materialRef);
    /* 图库带入的参考图（sessionStorage pick）：新工程 / 空的初始工程用 pick 初始化；已有进行中的工程则合并（保留主参考） */
    const pendingPick = readPendingPick();
    const savedRefsEmpty = !saved || saved.refs === undefined || !Array.isArray(saved.refs) || saved.refs.length === 0;
    const savedAudit0 = saved && Array.isArray(saved.audit) ? saved.audit : [];
    const onlyRefAudit = savedAudit0.every((a) => a && (a.kind === '图样带入' || a.kind === '参考图'));
    const userActed = !!(saved && (
      saved.started || saved.draft || saved.instruction || Number(saved.turn) > 0 || !onlyRefAudit ||
      (Array.isArray(saved.messages) && saved.messages.some((m) => m && m.role === 'user')) ||
      (Array.isArray(saved.requests) && saved.requests.length) ||
      (Array.isArray(saved.exports) && saved.exports.length) ||
      (saved.confirmed && Object.keys(saved.confirmed).some((k) => saved.confirmed[k]))
    ));
    /* 初始空状态 = 没有参考图、也没有任何用户操作（刚打开过工作台、只有问候语与带入参考图的记录仍算空） */
    const pristine = !saved || (savedRefsEmpty && !userActed);
    const hadRefsBefore = p.refs.length;
    const pickAdded = pendingPick.length ? applyPendingPick(p, pendingPick, pristine) : [];
    clearPendingPick();
    ensureGreeting(p);
    S = {
      project: p, school: schoolRef, material: materialRef, mode: modeId,
      selected: new Set(), drawer: null, panelTab: 'params',
      paletteOpen: modeId === 'pro' && window.innerWidth > 860,
      fontLarge: !!(window.HuaNianPrefs && window.HuaNianPrefs.get().largeText), listening: false, speaking: false, recog: null,
      pendingPrompt: prompt ? String(prompt) : '',
      threadHint: '', gesture: null, undoStack: [], redoStack: [],
      suppressClick: false, wheelTimer: 0, resizeTimer: 0
    };
    if (materialRef && materialRef.id && window.innerWidth > 1100 && modeId === 'pro' && p.nodes.some((n) => n.id === 'reference')) {
      S.drawer = 'reference'; S.panelTab = 'params';
    }
    if (pendingPick.length) {
      if (pickAdded.length) {
        record(hadRefsBefore > 0 && !pristine ? describePickAppended(pickAdded) : describePickAdded(pickAdded), ['reference', 'generate'], '参考图');
      }
    } else if (materialRef && materialRef.id && !p.refs.length && pristine) {
      /* 旧 URL #work/<mode>/<school>/<material>（不带 pick）：仍以该素材为主参考，兼容既有入口与书签 */
      p.refs = [{ schoolId: schoolRef.id, materialId: materialRef.id, aspect: '' }];
      syncLegacyRefs(p);
      record(`带入参考图「${materialRef.title}」作为图样参考（${materialRef.credit}）`, ['reference'], '图样带入');
    } else {
      syncLegacyRefs(p);
    }
    saveProject();
    const chatResizer = `<button type="button" class="wk-resizer wk-resizer-chat" data-wk-resizer="chat" role="separator" aria-orientation="vertical" aria-label="调整对话面板宽度" title="拖动调整对话面板宽度，双击恢复默认"><span class="wk-resizer-grip" aria-hidden="true"></span></button>`;
    const body = modeId === 'chat' ? chatHTML(p, modeId) : modeId === 'pro' ? canvasSectionHTML(p) : chatHTML(p, modeId) + chatResizer + canvasSectionHTML(p);
    const cls = 'wk' + (modeId === 'pro' ? ' wk-pro' : modeId === 'dual' ? ' wk-dual' : '');
    return `<div class="${cls}" data-wk-mode="${modeId}">
      ${headHTML(modeId, schoolRef, materialRef)}
      <div class="wk-main">${body}</div>
      ${footHTML(modeId)}
      <div class="wk-toast" role="status" aria-live="polite" hidden></div>
      <input type="file" class="wk-import-input" accept=".json,application/json" hidden aria-hidden="true" tabindex="-1">
      ${helpHTML()}
      ${refPickerHTML()}
    </div>`;
  }

  /* ─────────────────────────── 绑定 / 解绑 / 生命周期 ─────────────────────────── */
  const bound = [];
  function on(target, type, fn, opt) {
    target.addEventListener(type, fn, opt);
    bound.push([target, type, fn, opt]);
  }

  function unbind() {
    while (bound.length) {
      const item = bound.pop();
      item[0].removeEventListener(item[1], item[2], item[3]);
    }
  }

  function bind() {
    unbind();
    const wk = document.querySelector('.wk');
    if (!wk) return;
    root = wk;
    if (!S) return;
    S.gesture = null;
    refreshPanel();
    refreshMeta();
    redrawBoard();
    ensureView();
    refreshChat();
    const ci = root.querySelector('[data-wk-chat-input]');
    if (ci) autoSizeInput(ci);
    refreshVoiceButton();
    refreshSpeakButton();
    syncHeadButtons();
    syncHeadBounds();
    applyLayout(true);
    root.querySelectorAll('[data-wk-resizer]').forEach(function (r) {
      on(r, 'pointerdown', onResizerDown);
      on(r, 'dblclick', onResizerReset);
      on(r, 'keydown', onResizerKey);
    });
    const rpk = root.querySelector('[data-wk-ref-picker]');
    if (rpk) {
      on(rpk, 'click', onRefPickerClick);
      on(rpk, 'close', onRefPickerClosed);
      on(rpk, 'cancel', function (e) { /* Esc：交给浏览器关闭，close 事件里返还焦点 */ });
    }
    on(root, 'click', onRootClick);
    on(root, 'submit', onRootSubmit);
    on(root, 'input', onRootInput);
    on(root, 'change', onRootChange);
    on(root, 'keydown', onRootKeydown);
    on(root, 'pointerdown', onRootPointerDown);
    on(root, 'wheel', onRootWheel, { passive: false });
    on(root, 'dragstart', onRootDragStart);
    on(document, 'pointermove', onDocPointerMove);
    on(document, 'pointerup', onDocPointerUp);
    on(document, 'pointercancel', onDocPointerUp);
    on(document, 'click', onDocClick);
    on(document, 'keydown', onDocKeydown);
    on(window, 'resize', onWinResize);
    if (S.pendingPrompt) {
      const q = S.pendingPrompt;
      S.pendingPrompt = '';
      submitChat(q);
    }
  }

  function destroy() {
    if (S?.wheelTimer) saveProject();
    flushArchive();
    clearGridRipple();
    gridFx = null;
    unbind();
    if (S && S.recog) { try { S.recog.abort(); } catch (err) { /* noop */ } }
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (err) { /* noop */ } }
    clearTimeout(timers.toast); clearTimeout(timers.feedback); clearTimeout(timers.flash);
    if (S) { clearTimeout(S.wheelTimer); clearTimeout(S.resizeTimer); }
    S = null;
    root = null;
  }

  function rememberSketch() {
    if (!S) return;
    try {
      const p = S.project;
      sessionStorage.setItem('huanian.sketch.v3', JSON.stringify({
        school: p.schoolId, material: p.material, draft: p.draft || optionName('story', p.story) || '',
        nodes: p.nodes.length, edges: p.edges.length, savedAt: stamp()
      }));
    } catch (err) { /* noop */ }
  }

  /* ─────────────────────────── 抽屉、菜单与帮助 ─────────────────────────── */
  function syncHeadButtons() {
    if (!root || !S) return;
    const n = S.drawer ? findNode(S.drawer) : null;
    root.querySelectorAll('[data-wk-head]').forEach(function (b) {
      const kind = b.getAttribute('data-wk-head');
      if (kind === 'settings') return;
      const on = !!(n && ((kind === 'ref' && n.type === 'reference') || (kind === 'review' && n.type === 'review')));
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  /* 画布顶栏只落在画布可见区：避开左侧节点库与右侧检查器 */
  function syncHeadBounds() {
    if (!S || !root) return;
    const head = root.querySelector('.wk-canvas-head');
    const canvas = root.querySelector('.wk-canvas');
    const vp = viewportEl();
    if (!head || !canvas || !vp) return;
    const c = canvas.getBoundingClientRect();
    const v = vp.getBoundingClientRect();
    if (!c.width || !v.width) return;
    head.style.left = Math.max(0, v.left - c.left + 12) + 'px';
    head.style.right = Math.max(0, c.right - v.right + 12) + 'px';
  }

  function openDrawer(id, tab) {
    if (!S) return;
    const n = findNode(id);
    if (!n) return;
    S.drawer = id;
    S.panelTab = tab || 'params';
    refreshPanel();
    syncHeadButtons();
    syncHeadBounds();
    const state = S;
    // Panels change the available area, not the user's canvas camera.
    requestAnimationFrame(function () { if (S === state && root) { applyLayout(false); ensureView(); syncHeadBounds(); } });
  }

  function closeDrawer() {
    if (!S) return;
    S.drawer = null;
    S.panelTab = 'params';
    refreshPanel();
    syncHeadButtons();
    syncHeadBounds();
    const state = S;
    // Panels change the available area, not the user's canvas camera.
    requestAnimationFrame(function () { if (S === state && root) { applyLayout(false); ensureView(); syncHeadBounds(); } });
  }

  function toggleHeadDrawer(kind) {
    if (!S) return;
    if (kind === 'settings') {
      if (window.HuaNianUI && window.HuaNianUI.openSettings) window.HuaNianUI.openSettings();
      return;
    }
    const n = S.drawer ? findNode(S.drawer) : null;
    if (kind === 'ref') {
      if (n && n.type === 'reference') { closeDrawer(); return; }
      const ref = findNode('reference');
      if (!ref) { toast('画布上还没有「图像参考」节点，可从左侧节点库添加'); return; }
      openDrawer(ref.id, 'params');
      return;
    }
    if (kind === 'review') {
      if (n && n.type === 'review') { closeDrawer(); return; }
      const rv = S.project.nodes.find(function (x) { return x.type === 'review'; });
      if (!rv) { toast('画布上还没有「人工审定」节点，可从左侧节点库添加'); return; }
      openDrawer(rv.id, 'params');
    }
  }

  function clearSelection() {
    if (!S) return;
    S.selected = new Set();
    applySelection();
  }

  function toggleMenu(force) {
    if (!root) return;
    const m = root.querySelector('[data-wk-menu]');
    const b = root.querySelector('[data-wk-more]');
    if (!m) return;
    const open = force === undefined ? m.hidden : !!force;
    m.hidden = !open;
    if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { const first = m.querySelector('button'); if (first) first.focus(); }
    else if (b && document.activeElement && m.contains(document.activeElement)) b.focus();
  }
  function closeMenu() { toggleMenu(false); }

  function openHelp() {
    if (!root) return;
    const dlg = root.querySelector('.wk-help-dialog');
    if (!dlg || dlg.open) return;
    if (dlg.showModal) { try { dlg.showModal(); } catch (err) { dlg.setAttribute('open', ''); } }
    else dlg.setAttribute('open', '');
  }
  function closeHelp() {
    if (!root) return;
    const dlg = root.querySelector('.wk-help-dialog');
    if (!dlg) return;
    if (dlg.open && dlg.close) dlg.close();
    else dlg.removeAttribute('open');
  }

  function toggleChatCollapsed() {
    if (!S || !root) return;
    const collapsed = root.classList.toggle('is-chat-collapsed');
    toast(collapsed ? '已收起对话；需要时点画布顶部的「展开对话」' : '已展开对话');
    const state = S;
    setTimeout(function () { if (S === state && root) { ensureView(); syncHeadBounds(); } }, 90);
  }

  function autoSizeInput(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(Math.max(el.scrollHeight, 46), 132) + 'px';
  }

  /* ─────────────────────────── 顶部按钮与对话工具 ─────────────────────────── */
  function toggleFont() {
    if (!S || !root) return;
    S.fontLarge = !S.fontLarge;
    const chat = root.querySelector('.wk-chat');
    if (chat) chat.classList.toggle('is-large', S.fontLarge);
    const b = root.querySelector('[data-wk-font]');
    if (b) b.setAttribute('aria-pressed', S.fontLarge ? 'true' : 'false');
    if (window.HuaNianPrefs) window.HuaNianPrefs.set({ largeText: S.fontLarge });
    toast(S.fontLarge ? '已放大对话字号' : '已恢复常规字号');
  }

  async function restartChat() {
    if (!S) return;
    const state=S;
    if (!await window.HuaNianUI.confirm('重新开始这段对话？\n已选好的题材、颜色、构图、比例和画布上的节点都会保留，只是回到第一个问题。','重新开始') || S!==state) return;
    const p = S.project;
    pushUndo();
    p.messages = [];
    p.turn = 0; p.started = false;
    p.confirmed = { story: false, color: false, layout: false, ratio: false };
    p.requests = [];
    ensureGreeting(p);
    syncAfterChatEdit();
    toast('对话已回到第一个问题；画布与参数保持原样');
    setTimeout(function () { const i = root && root.querySelector('[data-wk-chat-input]'); if (i) i.focus(); }, 30);
  }

  function syncAfterChatEdit() {
    if (!S) return;
    saveProject();
    refreshChat();
    refreshMeta();
    if (root && root.querySelector('.wk-viewport')) redrawBoard();
    if (S.drawer) refreshPanel();
  }

  /* ─────────────────────────── 根节点点击委托 ─────────────────────────── */
  function onRootClick(e) {
    if (!S || !root) return;
    const t = e.target;
    if (!t || !t.closest) return;

    if (t.matches && t.matches('.wk-help-dialog')) { closeHelp(); return; }

    /* 参考图选择器（dialog）：关闭按钮、素材加入；dialog 内其他点击不再落到后面的节点/面板逻辑 */
    const rpkEl = t.closest('[data-wk-ref-picker]');
    if (rpkEl) {
      if (t.closest('[data-wk-ref-close]')) { closeRefPicker(); return; }
      const addBtn = t.closest('[data-wk-ref-add]');
      if (addBtn) {
        const pair = (addBtn.getAttribute('data-wk-ref-add') || '').split(':');
        refOpAdd(pair[0], pair[1]);
        syncRefPicker();
        return;
      }
      return;
    }
    /* 参考图面板：打开选择器 / 设为主参考 / 移除 / 改融合方向 */
    const refsCtl = t.closest('[data-wk-ref-open], [data-wk-ref-main], [data-wk-ref-remove], [data-wk-ref-aspect]');
    if (refsCtl) {
      if (refsCtl.hasAttribute('data-wk-ref-open')) { openRefPicker(); return; }
      if (refsCtl.hasAttribute('data-wk-ref-main')) { refOpSetMain(Number(refsCtl.getAttribute('data-wk-ref-main')), '[data-wk-ref-open]'); syncRefPicker(); return; }
      if (refsCtl.hasAttribute('data-wk-ref-remove')) { refOpRemove(Number(refsCtl.getAttribute('data-wk-ref-remove')), '[data-wk-ref-open]'); syncRefPicker(); return; }
      if (refsCtl.hasAttribute('data-wk-ref-aspect')) { refOpSetAspect(Number(refsCtl.getAttribute('data-wk-ref-index')), refsCtl.getAttribute('data-wk-ref-aspect'), '[data-wk-ref-open]'); syncRefPicker(); return; }
    }

    const head = t.closest('[data-wk-head]');
    if (head) { toggleHeadDrawer(head.getAttribute('data-wk-head')); return; }

    if (t.closest('[data-wk-font]')) { toggleFont(); return; }
    if (t.closest('[data-wk-speak]')) { speak(); return; }
    if (t.closest('[data-wk-restart]')) { restartChat(); return; }
    if (t.closest('[data-wk-voice]')) { startVoice(); return; }
    if (t.closest('[data-wk-chat-toggle]')) { toggleChatCollapsed(); return; }

    const choose = t.closest('[data-wk-choose]');
    if (choose) {
      if (choose.getAttribute('aria-pressed') === 'true') {
        if (root.querySelector('.wk-feedback')) feedback('这一项已经选好了，想换可以点别的选项。');
        return;
      }
      selectChoice(choose.getAttribute('data-wk-choose'), choose.getAttribute('data-value')); return;
    }

    if (t.closest('[data-wk-palette]')) { togglePalette(); return; }
    if (t.closest('[data-wk-undo]')) { undo(); return; }
    if (t.closest('[data-wk-redo]')) { redo(); return; }
    if (t.closest('[data-wk-organize]')) { organizeWithAI(); return; }
    if (t.closest('[data-wk-run]')) { runPreview(); return; }
    if (t.closest('[data-wk-more]')) { toggleMenu(); return; }
    if (t.closest('[data-wk-fit]')) { closeMenu(); fitView(); refreshMeta(); feedback('已把整张画布放到视野中间'); return; }
    if (t.closest('[data-wk-ungroup]')) { closeMenu(); ungroup(); return; }
    if (t.closest('[data-wk-help]')) { closeMenu(); openHelp(); return; }
    if (t.closest('[data-wk-help-close]')) { closeHelp(); return; }
    if (t.closest('[data-wk-export]')) { closeMenu(); exportProjectFile(); return; }
    if (t.closest('[data-wk-import]')) {
      closeMenu();
      const inp = root.querySelector('.wk-import-input');
      if (inp) { inp.value = ''; inp.click(); }
      return;
    }
    if (t.closest('[data-wk-clear]')) { closeMenu(); confirmClearProject(); return; }
    const zb = t.closest('[data-wk-zoom]');
    if (zb) { handleZoomButton(zb.getAttribute('data-wk-zoom')); return; }
    const add = t.closest('[data-wk-add]');
    if (add) { addNode(add.getAttribute('data-wk-add')); return; }

    /* 节点 / 端口 / 空白 */
    const portEl = t.closest('[data-wk-port]');
    const nodeEl = t.closest('.wk-node');
    if (portEl) return;
    if (nodeEl) {
      if (S.suppressClick) { S.suppressClick = false; return; }
      handleNodeClick(nodeEl.getAttribute('data-wk-node'), e);
      return;
    }
    const vp = t.closest('.wk-viewport');
    if (vp) {
      if (t.closest('.wk-navigation')) return;
      if (S.suppressClick) { S.suppressClick = false; return; }
      clearSelection();
      if (S.drawer) closeDrawer();
      return;
    }

    /* 检查器 */
    if (t.closest('[data-wk-close]')) { closeDrawer(); return; }
    const tab = t.closest('[data-wk-tab]');
    if (tab) { S.panelTab = tab.getAttribute('data-wk-tab'); refreshPanel(); return; }
    const pick = t.closest('[data-wk-pick]');
    if (pick) { handlePick(pick); return; }
    const ref = t.closest('[data-wk-ref]');
    if (ref) { handleRef(ref.getAttribute('data-wk-ref')); return; }
    if (t.closest('[data-wk-story-apply]')) { handleStoryApply(); return; }
    if (t.closest('[data-wk-generate]')) { handleGenerate(); return; }
    if (t.closest('[data-wk-refine-apply]')) { handleRefineApply(); return; }
    if (t.closest('[data-wk-inscription-apply]')) { handleInscriptionApply(); return; }
    if (t.closest('[data-wk-culture-pass]')) { handleCulturePass(); return; }
    const rights = t.closest('[data-wk-rights]');
    if (rights) { handleRights(Number(rights.getAttribute('data-wk-rights'))); return; }
    const rv = t.closest('[data-wk-review]');
    if (rv) { handleReviewDecision(rv.getAttribute('data-wk-review')); return; }
    if (t.closest('[data-wk-review-save]')) { handleReviewSave(); return; }
    const spec = t.closest('[data-wk-spec]');
    if (spec) { handleSpecToggle(spec.getAttribute('data-wk-spec')); return; }
    if (t.closest('[data-wk-export-art]')) { exportArtwork(); return; }
    const unlink = t.closest('[data-wk-unlink]');
    if (unlink) { unlinkEdge(Number(unlink.getAttribute('data-wk-unlink'))); return; }
    if (t.closest('[data-wk-link-btn]')) { handleLinkFromPanel(); return; }
    if (t.closest('[data-wk-duplicate]')) { if (S.drawer) duplicateNode(S.drawer); return; }
    if (t.closest('[data-wk-remove]')) { if (S.drawer) removeNode(S.drawer); return; }
  }

  function handleNodeClick(id, e) {
    if (!S || !findNode(id)) return;
    if (e.metaKey || e.ctrlKey) {
      if (S.selected.has(id)) S.selected.delete(id); else S.selected.add(id);
      applySelection();
      if (S.selected.size === 1 && S.selected.has(id)) openDrawer(id, 'params');
      return;
    }
    if (e.shiftKey) {
      S.selected.add(id);
      applySelection();
      openDrawer(id, 'params');
      return;
    }
    S.selected = new Set([id]);
    applySelection();
    if (S.drawer === id && S.panelTab === 'params') { syncHeadButtons(); return; }
    openDrawer(id, 'params');
  }

  function togglePalette() {
    if (!S || !root) return;
    S.paletteOpen = !S.paletteOpen;
    const p = root.querySelector('.wk-palette');
    if (p) p.hidden = !S.paletteOpen;
    const btn = root.querySelector('[data-wk-palette]');
    if (btn) {
      btn.setAttribute('aria-expanded', S.paletteOpen ? 'true' : 'false');
      btn.setAttribute('aria-label', (S.paletteOpen ? '收起' : '展开') + '节点库');
    }
    syncHeadBounds();
  }

  function handleZoomButton(val) {
    if (!S) return;
    if (val === 'fit') { fitView(); refreshMeta(); feedback('已把整张画布放到视野中间'); return; }
    const vp = viewportEl();
    if (!vp) return;
    const r = vp.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, val === '1' ? 1.18 : 1 / 1.18);
    saveProject();
    feedback('当前缩放 ' + Math.round(S.project.view.scale * 100) + '%');
  }

  async function confirmClearProject() {
    if (!S) return;
    const state=S;
    const msg='重新开始工程？\n当前工程会留存在历史工程中，接着创建一份初始工程。您可在历史工程中继续上一份创作。';
    if (!await window.HuaNianUI.confirm(msg,'创建新工程') || S!==state) return;
    resetProject();
    clearSelection();
    /* 清空后仍停留在「图像参考」面板：显示空状态与「去图样库挑选 / 从全部流派挑选参考图」入口，方便马上再加参考图 */
    S.drawer = (S.mode === 'pro' && window.innerWidth > 1100 && S.project && S.project.nodes.some((n) => n.id === 'reference')) ? 'reference' : null;
    S.panelTab = 'params';
    refreshPanel();
    syncHeadButtons();
    refreshChat();
    fitView();
    toast('已创建初始工程；上一份工程可在历史工程中查看');
  }

  /* ─────────────────────────── 检查器里的参数动作 ─────────────────────────── */
  function handlePick(btn) {
    if (!S) return;
    const key = btn.getAttribute('data-wk-pick');
    const raw = btn.getAttribute('data-value');
    const p = S.project;
    if (key === 'style') {
      const st = STYLES[Number(raw)];
      if (!st || p.style === st.name) return;
      pushUndo();
      p.style = st.name;
      record(`手动切换流派风格为「${st.name}」`, ['style'], '参数调整');
      p.messages.push({ role: 'note', text: `画布同步：流派风格改为「${st.name}」` });
      saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
      feedback(`流派风格已改为「${st.name}」`);
      return;
    }
    if (!OPTION_DEFS[key]) return;
    const idx = Number(raw);
    const item = OPTION_DEFS[key].items[idx];
    if (!item) return;
    if (p[key] === idx && p.confirmed[key]) return;
    pushUndo();
    p[key] = idx;
    p.confirmed[key] = true;
    if (key === 'story') { p.draft = item.name; p.variant = 0; }
    record(`手动调整${OPTION_DEFS[key].label}：「${item.name}」`, [key], '参数调整');
    p.messages.push({ role: 'note', text: `画布同步：${OPTION_DEFS[key].label}改为「${item.name}」` });
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
    feedback(`${OPTION_DEFS[key].label}已设为「${item.name}」，也会同步到对话里`);
  }

  function handleRef(id) {
    if (!S || !S.school) return;
    const p = S.project;
    const mat = S.school.materials.find(function (m) { return m.id === id; });
    if (!mat) return;
    /* 兼容旧入口：点同流派的素材 → 已在参考图里就设为主参考，否则替换主参考（其余辅参考保留） */
    const cur = refsOf(p);
    const hit = cur.findIndex(function (r) { return r.schoolId === S.school.id && r.materialId === id; });
    if (hit === 0) return;
    if (hit > 0) { refOpSetMain(hit, '[data-wk-ref-open]'); return; }
    pushUndo();
    if (p.refs.length) {
      p.refs[0] = { schoolId: S.school.id, materialId: id, aspect: '' };
    } else {
      p.refs.push({ schoolId: S.school.id, materialId: id, aspect: '' });
    }
    syncLegacyRefs(p);
    record(`切换主参考图为「${mat.title}」（${mat.credit}）`, ['reference', 'generate'], '参考图');
    refreshRefs('[data-wk-ref-open]');
    toast(`已换成主参考「${mat.title}」，预览也已更新`);
  }

  function handleStoryApply() {
    if (!S) return;
    const ta = root.querySelector('[data-wk-story]');
    const v = ta ? ta.value.trim() : '';
    if (!v) { toast('先写一句想要的样子，比如“给孙子画一张喜庆的年画”'); if (ta) ta.focus(); return; }
    const p = S.project;
    const r = readInstruction(v, p);
    const keys = Object.keys(r.changes);
    const story = findNode('story');
    const sameDraft = p.draft === v.slice(0, 120);
    const sameDetail = !!(story && story.detail === v.slice(0, 220));
    if (!keys.length && sameDraft && sameDetail) { feedback('这句话已经记在工程里了'); return; }
    pushUndo();
    p.draft = v.slice(0, 120);
    p.started = true;
    keys.forEach(function (k) {
      p[k] = r.changes[k];
      p.confirmed[k] = true;
      if (k === 'story') p.variant = 0;
    });
    if (story) story.detail = v.slice(0, 220);
    const styleHit = ['杨柳青', '桃花坞', '杨家埠', '朱仙镇', '高密', '武强'].find(function (k) { return v.indexOf(k) !== -1; });
    if (styleHit) {
      const st = STYLES.find(function (s) { return s.name.indexOf(styleHit) !== -1; });
      if (st && p.style !== st.name) p.style = st.name;
    }
    const labels = keys.map(function (k) { return OPTION_DEFS[k].label + '：' + (optionName(k, p[k]) || ''); });
    pushUser(v);
    pushAI(keys.length
      ? '收到，这句话里听出了：' + keys.map(function (k) { return OPTION_DEFS[k].label + '用「' + optionName(k, p[k]) + '」'; }).join('，') + '。已同步到工程与节点。'
      : '这句话我记在「创作意图」里了。没听出要改哪一项——可以点上面的题材 / 主色 / 构图 / 比例，或者再具体一点说，比如“换成石绿”“改成 3:4”。');
    record('补充创作要求「' + v.slice(0, 44) + (v.length > 44 ? '…' : '') + '」' + (keys.length ? ' → 同步：' + labels.join('、') : '（记入创作意图）'), keys.length ? keys : ['story'], keys.length ? '对话同步' : '参数调整');
    syncAfterChatEdit();
    feedback(keys.length ? '已按这句话同步：' + labels.join('、') : '已记入「创作意图」；没识别出要改的参数，可点上面的按钮');
  }

  function handleGenerate() {
    if (!S) return;
    const p = S.project;
    pushUndo();
    const nextVariant=(p.variant+1)%3;
    addDraftResult(p,'这是一版新的年画样稿，您可以直接查看。','更换预设样图变体（第 '+(nextVariant+1)+' 版，共 3 版）');
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
    toast('已换成第 ' + (p.variant + 1) + ' 版预设样图（仅本机演示，不是真实出图）');
  }

  function handleRefineApply() {
    if (!S) return;
    const p = S.project;
    const tgt = root.querySelector('[data-wk-refine-target]');
    const how = root.querySelector('[data-wk-refine-how]');
    const t = tgt ? tgt.value : '局部';
    const h = how ? how.value.trim() : '';
    if (!h) { toast('先写一句怎么改，比如“鱼再红一点，别处不动”'); if (how) how.focus(); return; }
    if (!p.refine) p.refine = { target: '局部', how: '' };
    if (p.refine.how === h && p.refine.target === t) { feedback('这条局部修改已经记在工程里了'); return; }
    pushUndo();
    p.refine.target = t;
    p.refine.how = h.slice(0, 80);
    record('局部精修（只改「' + t + '」）：' + p.refine.how + '（预设示意）', ['refine'], '参数调整');
    const n = findNode('refine');
    if (n) { n.status = '已提交'; n.detail = '范围：' + t + ' · ' + p.refine.how; }
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
    toast('已记下局部修改：只动「' + t + '」，其余保持不动');
  }

  function handleInscriptionApply() {
    if (!S) return;
    const p = S.project;
    const txt = root.querySelector('[data-wk-inscription]');
    const sig = root.querySelector('[data-wk-signature]');
    const pos = root.querySelector('[data-wk-inscription-pos]');
    const t = txt ? txt.value.trim() : '';
    const s = sig ? sig.value.trim() : '';
    const ps = pos ? pos.value : 'bottom';
    if (!p.inscription) p.inscription = { text: '', sign: '', pos: 'bottom' };
    if (p.inscription.text === t && p.inscription.sign === s && p.inscription.pos === ps) { feedback('题款没有变化'); return; }
    pushUndo();
    p.inscription = { text: t.slice(0, 20), sign: s.slice(0, 20), pos: ps };
    record('题款写入：「' + (t || '（空）') + '」' + (s ? ' · 落款「' + s + '」' : '') + '（' + ({ bottom: '画心下方', top: '画心上方', left: '左侧留白' }[ps] || ps) + '）', ['text'], '参数调整');
    const n = findNode('text');
    if (n) { n.status = '已题款'; n.detail = [t, s].filter(Boolean).join(' · '); }
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
    toast('题款已写进工程，导出样张时会一并带上');
  }

  function handleCulturePass() {
    if (!S) return;
    const p = S.project;
    const miss = CULTURE_ITEMS.filter(function (c) { return !(p.cultureChecks && p.cultureChecks[c.id]); });
    if (miss.length) {
      toast('还有 ' + miss.length + ' 项没核对：' + miss[0].text.split('：')[0]);
      feedback('请逐项勾选后再标为通过');
      return;
    }
    if (p.culturePassed) { feedback('文化审校已经标为通过'); return; }
    pushUndo();
    p.culturePassed = true;
    record('文化审校 4 项核对通过（人工确认）', ['culture'], '审校');
    const n = findNode('culture');
    if (n) { n.status = '通过'; n.detail = '彩头寓意、配色习惯、民俗禁忌、来源授权 4 项已核对'; }
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
    toast('文化审校已通过，审计里记下了这一笔');
  }

  function handleRights(i) {
    if (!S) return;
    const p = S.project;
    if (!RIGHTS[i] || (p.rights && p.rights.scope === i)) return;
    pushUndo();
    p.rights = { scope: i };
    record('授权范围设为「' + RIGHTS[i] + '」', ['rights'], '参数调整');
    const n = findNode('rights');
    if (n) n.status = RIGHTS[i].split(' · ')[0];
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
    toast('授权范围已记录：' + RIGHTS[i]);
  }

  function handleReviewDecision(v) {
    if (!S || (v !== 'pass' && v !== 'revise')) return;
    const p = S.project;
    if (p.reviewDecision === v) return;
    pushUndo();
    p.reviewDecision = v;
    record('人工审定：' + (v === 'pass' ? '通过' : '退回修改'), ['review'], '人工审定');
    const n = findNode('review');
    if (n) n.status = v === 'pass' ? '已通过' : '已退回';
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
    feedback(v === 'pass' ? '审定结论：通过' : '审定结论：退回修改，请在审定意见里写明要改哪里');
  }

  function handleReviewSave() {
    if (!S) return;
    const p = S.project;
    const ta = root.querySelector('[data-wk-review-note]');
    const v = ta ? ta.value.trim() : '';
    if (v === (p.reviewNote || '')) { feedback('审定意见没有变化'); return; }
    pushUndo();
    p.reviewNote = v.slice(0, 260);
    record('保存审定意见：' + (v ? '「' + v.slice(0, 40) + (v.length > 40 ? '…' : '') + '」' : '（清空）'), ['review'], '人工审定');
    const n = findNode('review');
    if (n) n.status = p.reviewDecision === 'pass' ? '已通过' : p.reviewDecision === 'revise' ? '已退回' : '已写意见';
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
    feedback('审定意见已保存进工程');
  }

  function handleSpecToggle(name) {
    if (!S) return;
    const p = S.project;
    const has = p.outputs.specs.indexOf(name) !== -1;
    if (has && p.outputs.specs.length === 1) { toast('至少保留一个导出规格'); return; }
    pushUndo();
    p.outputs.specs = has ? p.outputs.specs.filter(function (x) { return x !== name; }) : p.outputs.specs.concat([name]);
    record((has ? '取消导出规格 ' : '加入导出规格 ') + name, ['output'], '参数调整');
    saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
  }

  function handleLinkFromPanel() {
    if (!S || !S.drawer) return;
    const sel = root.querySelector('[data-wk-link-to]');
    if (!sel || !sel.value || sel.disabled) return;
    linkEdge(S.drawer, sel.value, false);
  }

  /* ─────────────────────────── 表单、输入与变更 ─────────────────────────── */
  function onRootSubmit(e) {
    if (!S) return;
    const form = e.target.closest('[data-wk-chat-form]');
    if (!form) return;
    e.preventDefault();
    const input = form.querySelector('[data-wk-chat-input]');
    const raw = input && input.value ? input.value.trim() : '';
    if (!raw) { if (input) input.focus(); feedback('可以点下面的选项，或者打一句话告诉我'); return; }
    if (input) { input.value = ''; input.style.height = ''; }
    submitChat(raw);
    if (input) input.focus({ preventScroll: true });
  }

  function onRootInput(e) {
    const t = e.target;
    if (t && t.matches && t.matches('[data-wk-chat-input]')) autoSizeInput(t);
  }

  function onRootChange(e) {
    if (!S) return;
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.matches('.wk-import-input')) {
      const f = t.files && t.files[0];
      if (f) importProjectFile(f);
      t.value = '';
      return;
    }
    if (t.matches('[data-wk-title]')) {
      const n = S.drawer ? findNode(S.drawer) : null;
      if (!n) return;
      const v = t.value.trim().slice(0, 24) || META[n.type].label;
      if (v === n.title) { return; }
      pushUndo();
      n.title = v;
      record('重命名节点为「' + v + '」', [n.id], '画布编辑');
      saveProject(); redrawBoard(); refreshChat(); refreshPanel(); refreshMeta();
      return;
    }
    if (t.matches('[data-wk-detail]')) {
      const n = S.drawer ? findNode(S.drawer) : null;
      if (!n) return;
      const v = t.value.trim();
      if (v === (n.detail || '')) return;
      pushUndo();
      n.detail = v.slice(0, 220);
      record('补充「' + n.title + '」的说明', [n.id], '画布编辑');
      saveProject(); redrawBoard(); refreshPanel(); refreshMeta();
      return;
    }
    if (t.matches('[data-wk-refine-target]')) {
      const n = S.drawer ? findNode(S.drawer) : null;
      if (!S.project.refine) S.project.refine = { target: '局部', how: '' };
      if (S.project.refine.target === t.value) return;
      pushUndo();
      S.project.refine.target = t.value;
      record('局部精修范围改为「' + t.value + '」', [n ? n.id : 'refine'], '参数调整');
      saveProject(); redrawBoard(); refreshMeta();
      return;
    }
    if (t.matches('[data-wk-inscription-pos]')) {
      if (!S.project.inscription) S.project.inscription = { text: '', sign: '', pos: 'bottom' };
      if (S.project.inscription.pos === t.value) return;
      pushUndo();
      S.project.inscription.pos = t.value;
      record('题款位置改为「' + ({ bottom: '画心下方', top: '画心上方', left: '左侧留白' }[t.value] || t.value) + '」', ['text'], '参数调整');
      saveProject(); redrawBoard(); refreshMeta();
      return;
    }
    if (t.matches('[data-wk-quality]')) {
      const p = S.project;
      if (p.outputs.quality === t.value) return;
      pushUndo();
      p.outputs.quality = t.value;
      record('输出清晰度改为「' + t.value + '」', ['output'], '参数调整');
      saveProject(); redrawBoard(); refreshMeta();
      feedback('导出清晰度：' + t.value + '（演示只做样张）');
      return;
    }
    if (t.matches('[data-wk-culture-item]')) {
      const p = S.project;
      const id = t.getAttribute('data-wk-culture-item');
      const item = CULTURE_ITEMS.find(function (c) { return c.id === id; });
      if (!p.cultureChecks) p.cultureChecks = {};
      if (t.checked) p.cultureChecks[id] = true;
      else delete p.cultureChecks[id];
      if (!t.checked && p.culturePassed) {
        p.culturePassed = false;
        record('取消核对项「' + (item ? item.text.split('：')[0] : id) + '」，审校状态退回待复审', ['culture'], '审校');
        const cn = findNode('culture');
        if (cn) cn.status = '待复审';
        redrawBoard(); refreshMeta(); refreshChat();
      } else {
        refreshMeta();
      }
      saveProject();
      return;
    }
  }

  function onRootKeydown(e) {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.matches('[data-wk-chat-input]')) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        const form = t.closest('form');
        if (form) {
          if (form.requestSubmit) form.requestSubmit();
          else form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
      }
      return;
    }
    if (e.key === 'Enter' && t.matches('input.wk-input')) { e.preventDefault(); t.blur(); }
  }

  /* ─────────────────────────── 画布指针手势 ─────────────────────────── */
  function clientToWorld(cx, cy) {
    const vp = viewportEl();
    const v = (S && S.project.view) || { x: 0, y: 0, scale: 1 };
    if (!vp) return { x: 0, y: 0 };
    const r = vp.getBoundingClientRect();
    return { x: (cx - r.left - v.x) / v.scale, y: (cy - r.top - v.y) / v.scale };
  }

  function startPan(e) {
    const v = S.project.view || { x: 0, y: 0, scale: 1 };
    S.gesture = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y, moved: false, pointerId: e.pointerId };
  }

  function startNodeDrag(nodeEl, e) {
    const id = nodeEl.getAttribute('data-wk-node');
    const n = findNode(id);
    if (!n) return;
    S.gesture = { kind: 'node', id, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moved: false, pointerId: e.pointerId, snap: snapshot() };
  }

  function startLinkGesture(nodeEl, portEl, e) {
    const id = nodeEl.getAttribute('data-wk-node');
    const dir = portEl.getAttribute('data-wk-port') === 'in' ? 'in' : 'out';
    const anchor = dir === 'out' ? outPoint(id) : inPoint(id);
    if (!anchor) return;
    S.gesture = { kind: 'link', fromId: id, dir: dir, sx: e.clientX, sy: e.clientY, cur: { x: anchor.x, y: anchor.y }, moved: false, pointerId: e.pointerId };
    nodeEl.classList.add('is-link-source');
  }

  function clearGestureClasses() {
    const vp = viewportEl();
    if (vp) vp.classList.remove('is-panning', 'is-linking');
    if (root) root.querySelectorAll('.wk-node.is-link-source, .wk-node.is-link-target, .wk-node.is-dragging').forEach(function (el) {
      el.classList.remove('is-link-source', 'is-link-target', 'is-dragging');
      if (el.style.zIndex) el.style.zIndex = '';
    });
  }

  function cancelGesture() {
    if (!S || !S.gesture) return;
    const g = S.gesture;
    S.gesture = null;
    clearGestureClasses();
    if (g.kind === 'node' && g.moved) {
      const n = findNode(g.id);
      if (n) { n.x = g.ox; n.y = g.oy; }
      redrawBoard();
    }
    if (g.kind === 'pan' && g.moved) {
      S.project.view.x = g.vx; S.project.view.y = g.vy;
      applyView();
    }
    updateDraft();
    feedback('已取消');
  }

  function highlightLinkTarget(cx, cy) {
    if (!root || !S || !S.gesture) return;
    const el = document.elementFromPoint(cx, cy);
    const tn = el && el.closest ? el.closest('.wk-node') : null;
    const tid = tn ? tn.getAttribute('data-wk-node') : null;
    root.querySelectorAll('.wk-node.is-link-target').forEach(function (x) { if (x !== tn) x.classList.remove('is-link-target'); });
    if (tn && tid && tid !== S.gesture.fromId) tn.classList.add('is-link-target');
    else if (tn) tn.classList.remove('is-link-target');
  }

  function onRootPointerDown(e) {
    if (!S || e.button !== 0) return;
    const t = e.target;
    if (!t || !t.closest) return;
    const vp = t.closest('.wk-viewport');
    if (!vp) return;
    if (t.closest('.wk-navigation') || t.closest('.wk-feedback') || t.closest('.wk-hint')) return;
    const nodeEl = t.closest('.wk-node');
    const portEl = t.closest('[data-wk-port]');
    if (nodeEl && portEl) { startLinkGesture(nodeEl, portEl, e); return; }
    if (nodeEl) { startNodeDrag(nodeEl, e); return; }
    startPan(e);
  }

  function onDocPointerMove(e) {
    if (!S || !S.gesture) return;
    const g = S.gesture;
    if (g.pointerId !== undefined && e.pointerId !== g.pointerId) return;
    const dx = e.clientX - g.sx;
    const dy = e.clientY - g.sy;
    const dist = Math.hypot(dx, dy);

    if (g.kind === 'pan') {
      if (!g.moved && dist > 5) {
        g.moved = true;
        const vp = viewportEl();
        if (vp) vp.classList.add('is-panning');
      }
      if (g.moved) {
        if (!S.project.view) S.project.view = { x: 0, y: 0, scale: 1 };
        S.project.view.x = g.vx + dx;
        S.project.view.y = g.vy + dy;
        applyView();
      }
      return;
    }

    if (g.kind === 'node') {
      if (!g.moved && dist > 4) {
        g.moved = true;
        S.suppressClick = true;
        S.undoStack.push(g.snap);
        if (S.undoStack.length > 60) S.undoStack = S.undoStack.slice(-60);
        S.redoStack = [];
        refreshMeta();
        const el = nodeEl(g.id);
        if (el) el.classList.add('is-dragging');
      }
      if (g.moved) {
        const n = findNode(g.id);
        if (!n) return;
        const sc = (S.project.view && S.project.view.scale) || 1;
        n.x = Math.round(g.ox + dx / sc);
        n.y = Math.round(g.oy + dy / sc);
        const el = nodeEl(g.id);
        if (el) { el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; el.style.zIndex = '6'; }
        drawGroups();
        updatePathsForNode(n.id);
      }
      return;
    }

    if (g.kind === 'link') {
      if (!g.moved && dist > 5) {
        g.moved = true;
        const vp = viewportEl();
        if (vp) vp.classList.add('is-linking');
      }
      if (g.moved) {
        g.cur = clientToWorld(e.clientX, e.clientY);
        updateDraft();
        highlightLinkTarget(e.clientX, e.clientY);
      }
    }
  }

  function onDocPointerUp(e) {
    if (!S || !S.gesture) return;
    const g = S.gesture;
    if (g.pointerId !== undefined && e.pointerId !== g.pointerId) return;
    S.gesture = null;
    clearGestureClasses();
    updateDraft();
    const clearSuppress = function () { setTimeout(function () { if (S) S.suppressClick = false; }, 0); };

    if (g.kind === 'pan') {
      if (g.moved) { saveProject(); S.suppressClick = true; clearSuppress(); }
      return;
    }

    if (g.kind === 'node') {
      if (!g.moved) return;
      const n = findNode(g.id);
      record('移动节点「' + (n ? n.title : '') + '」', [g.id], '画布操作');
      saveProject();
      refreshMeta();
      clearSuppress();
      return;
    }

    if (g.kind === 'link') {
      clearSuppress();
      if (!g.moved) {
        const sel = Array.from(S.selected).filter(function (id) { return id !== g.fromId && !!findNode(id); });
        if (sel.length === 1) {
          if (g.dir === 'out') linkEdge(g.fromId, sel[0], false);
          else linkEdge(sel[0], g.fromId, false);
        } else {
          feedback(g.dir === 'out' ? '按住右侧圆点，拖到目标节点上松手即可连线' : '按住左侧圆点，拖到目标节点上松手即可反向连线');
        }
        return;
      }
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const tn = el && el.closest ? el.closest('.wk-node') : null;
      const targetId = tn ? tn.getAttribute('data-wk-node') : null;
      if (!targetId || targetId === g.fromId) { feedback('没有连到节点上，连线已取消'); return; }
      if (g.dir === 'out') linkEdge(g.fromId, targetId, false);
      else linkEdge(targetId, g.fromId, false);
    }
  }

  function onRootWheel(e) {
    if (!S) return;
    const t = e.target;
    if (!t || !t.closest) return;
    const vp = t.closest('.wk-viewport');
    if (!vp) return;
    if (t.closest('.wk-panel')) return;
    e.preventDefault();
    // 缩放灵敏度按真实滚动量归一化（本轮修复）：
    //  · 不再“每个 wheel 事件固定 ±12%”（触控板一次轻扫会连发十几个事件，瞬间冲顶）；
    //  · 鼠标滚轮一格（约 100px）≈ 12.7%（exp(0.12)）；触控板 2–10px 的小步幅只移动 0.2%–1.2%，连续滚动平滑；
    //  · deltaMode 为行（1）按 16px/行、页（2）按一屏高换算；单次事件限幅 180px，快速甩轮也不会跳变；
    //  · 纯横向滚动（deltaY = 0）不再被误判成缩小。
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? vp.clientHeight : 1;
    const dy = clamp(e.deltaY * unit, -180, 180);
    if (!dy) return;
    zoomAt(e.clientX, e.clientY, Math.exp(-dy * 0.0012));
    clearTimeout(S.wheelTimer);
    S.wheelTimer = setTimeout(function () { if (S) saveProject(); }, 320);
  }

  function onRootDragStart(e) {
    const t = e.target;
    if (t && t.closest && t.closest('.wk-viewport')) e.preventDefault();
  }

  function onWinResize() {
    if (!S || !root) return;
    clearTimeout(S.resizeTimer);
    S.resizeTimer = setTimeout(function () { if (S && root && root.isConnected) { applyLayout(false); applyView(); syncHeadBounds(); } }, 160);
  }

  function onDocClick(e) {
    if (!S || !root) return;
    const m = root.querySelector('[data-wk-menu]');
    if (!m || m.hidden) return;
    const t = e.target;
    if (t && t.closest && (t.closest('[data-wk-menu]') || t.closest('[data-wk-more]'))) return;
    closeMenu();
  }

  /* ─────────────────────────── 全局键盘快捷操作 ─────────────────────────── */
  function onDocKeydown(e) {
    if (!S || !root || !root.isConnected) return;
    const t = e.target;
    const tag = (t && t.tagName) || '';
    const typing = /INPUT|TEXTAREA|SELECT/.test(tag) || !!(t && t.isContentEditable);
    const mod = e.metaKey || e.ctrlKey;

    if (e.key === 'Escape') {
      const dlg = root.querySelector('.wk-help-dialog');
      if (dlg && dlg.open) return;
      const rpkDlg = root.querySelector('[data-wk-ref-picker]');
      /* 参考图选择器：显式处理 Esc（原生 dialog 的 cancel 在部分环境/自动化按键下不触发），统一走 closeRefPicker 以便返还焦点 */
      if (rpkDlg && rpkDlg.open) { e.preventDefault(); closeRefPicker(); return; }
      if (S.gesture) { e.preventDefault(); cancelGesture(); return; }
      const menu = root.querySelector('[data-wk-menu]');
      if (menu && !menu.hidden) { e.preventDefault(); closeMenu(); return; }
      if (typing) return;
      if (S.selected.size) { e.preventDefault(); clearSelection(); return; }
      if (S.drawer) { e.preventDefault(); closeDrawer(); return; }
      return;
    }

    if (typing) return;
    const hasCanvas = !!root.querySelector('.wk-viewport');

    if (mod && (e.key === 'z' || e.key === 'Z')) {
      if (!hasCanvas) return;
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (mod && (e.key === 'y' || e.key === 'Y')) {
      if (!hasCanvas) return;
      e.preventDefault();
      redo();
      return;
    }
    if (mod && (e.key === 'd' || e.key === 'D')) {
      if (!hasCanvas) return;
      e.preventDefault();
      const sel = Array.from(S.selected);
      if (sel.length === 1) duplicateNode(sel[0]);
      else feedback('先选中一个节点，再按 ⌘/Ctrl + D 复制');
      return;
    }
    if (mod && (e.key === 'a' || e.key === 'A')) {
      if (!hasCanvas) return;
      e.preventDefault();
      S.selected = new Set(S.project.nodes.map(function (n) { return n.id; }));
      applySelection();
      feedback('已选中全部 ' + S.selected.size + ' 个节点');
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && S.selected.size && hasCanvas) {
      e.preventDefault();
      deleteSelection();
      return;
    }
    if (e.key === '?' && hasCanvas) { e.preventDefault(); openHelp(); return; }

    const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (arrows[e.key] && S.selected.size && hasCanvas) {
      const ids = Array.from(S.selected).filter(function (id) { return !!findNode(id); });
      if (!ids.length) return;
      e.preventDefault();
      const step = e.shiftKey ? 24 : 8;
      const ddx = arrows[e.key][0] * step;
      const ddy = arrows[e.key][1] * step;
      pushUndo();
      ids.forEach(function (id) { const n = findNode(id); n.x += ddx; n.y += ddy; });
      record('用方向键移动' + (ids.length === 1 ? '「' + findNode(ids[0]).title + '」' : '选中的 ' + ids.length + ' 个节点'), ids, '画布操作');
      saveProject(); redrawBoard(); refreshMeta();
    }
  }

  /* ─────────────────────────── 工作区模块比例（可拖拽分隔条，带上下限） ─────────────────────────── */
  const LAYOUT_KEY = 'huanian.layout.v1';
  const LAYOUT_LIMITS = {
    chat: { min: 340, max: 720, def: 480, varName: '--wk-chat-w', label: '对话面板' },
    palette: { min: 148, max: 280, def: 178, varName: '--wk-palette-w', label: '节点库' },
    panel: { min: 300, max: 520, def: 344, varName: '--wk-panel-w', label: '检查器' }
  };
  const LAYOUT_MIN_CANVAS = 380;

  function loadLayout() {
    const out = {};
    try {
      const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) || '{}') || {};
      Object.keys(LAYOUT_LIMITS).forEach(function (k) {
        const v = Number(saved[k]);
        if (isFinite(v) && v > 0) out[k] = v;
      });
    } catch (err) { /* noop */ }
    return out;
  }
  const savedLayout = loadLayout();

  function saveLayout() {
    try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(savedLayout)); } catch (err) { /* noop */ }
  }

  function currentPx(which) {
    const lim = LAYOUT_LIMITS[which];
    if (!root) return lim.def;
    const raw = getComputedStyle(root).getPropertyValue(lim.varName).trim();
    const v = parseFloat(raw);
    if (isFinite(v) && raw.endsWith('px')) return Math.round(v);
    const sel = which === 'chat' ? '.wk-chat' : which === 'palette' ? '.wk-palette' : '.wk-panel';
    const el = root.querySelector(sel);
    const r = el && el.getBoundingClientRect();
    return r && r.width ? Math.round(r.width) : lim.def;
  }

  function layoutRange(which) {
    if (!S || !root) return [LAYOUT_LIMITS[which].min, LAYOUT_LIMITS[which].min];
    const lim = LAYOUT_LIMITS[which];
    let lo = lim.min, hi = lim.max;
    const total = root.clientWidth;
    const panelEl = root.querySelector('.wk-panel');
    const panelOpen = !!(panelEl && !panelEl.hidden);
    const paletteOpen = !!(S.paletteOpen && root.querySelector('.wk-palette'));
    const panelW = currentPx('panel');
    const palW = currentPx('palette');
    if (which === 'chat') {
      if (S.mode !== 'dual') return [lo, lo];
      hi = Math.min(lim.max, total - (panelOpen ? panelW : 0) - (paletteOpen ? palW : 0) - LAYOUT_MIN_CANVAS);
    } else {
      const canvas = root.querySelector('.wk-canvas');
      const canvasW = canvas ? canvas.getBoundingClientRect().width : total;
      if (which === 'palette') hi = Math.min(lim.max, canvasW - (panelOpen ? panelW : 0) - LAYOUT_MIN_CANVAS);
      else hi = Math.min(lim.max, canvasW - (paletteOpen ? palW : 0) - LAYOUT_MIN_CANVAS);
    }
    if (hi < lo) hi = lo;
    return [lo, Math.floor(hi)];
  }

  function clampLayoutValue(which, value) {
    const r = layoutRange(which);
    return Math.max(r[0], Math.min(r[1], Math.round(value)));
  }

  function layoutInlineAllowed(which) {
    const w = window.innerWidth;
    if (which === 'chat') return !!(S && S.mode === 'dual' && w > 900);
    return w > 1100;
  }

  function layoutCurrentValue(which) {
    const rng = layoutRange(which);
    const want = savedLayout[which] != null ? savedLayout[which] : currentPx(which);
    return clampLayoutValue(which, want);
  }

  function applyLayout(initial) {
    if (!S || !root) return;
    Object.keys(LAYOUT_LIMITS).forEach(function (which) {
      const lim = LAYOUT_LIMITS[which];
      const val = layoutCurrentValue(which);
      if (layoutInlineAllowed(which)) {
        if (savedLayout[which] != null) root.style.setProperty(lim.varName, val + 'px');
      } else {
        root.style.removeProperty(lim.varName);
      }
      const res = root.querySelector('[data-wk-resizer="' + which + '"]');
      if (res) {
        const rng = layoutRange(which);
        const shown = savedLayout[which] != null ? val : currentPx(which);
        res.setAttribute('aria-valuemin', String(rng[0]));
        res.setAttribute('aria-valuemax', String(rng[1]));
        res.setAttribute('aria-valuenow', String(shown));
        res.setAttribute('aria-valuetext', lim.label + ' ' + shown + ' 像素');
        res.title = '拖动调整' + lim.label + '所占比例（' + rng[0] + '–' + rng[1] + ' 像素），双击恢复默认；聚焦后可用 ← → 微调';
      }
    });
  }

  function syncResizers() {
    if (!S || !root) return;
    const panel = root.querySelector('.wk-panel');
    const pr = root.querySelector('[data-wk-resizer="panel"]');
    if (pr) pr.hidden = !(panel && !panel.hidden);
    applyLayout(false);
  }

  function setLayoutValue(which, value) {
    if (!S || !root) return 0;
    const lim = LAYOUT_LIMITS[which];
    const val = clampLayoutValue(which, value);
    savedLayout[which] = val;
    if (layoutInlineAllowed(which)) root.style.setProperty(lim.varName, val + 'px');
    applyLayout(false);
    return val;
  }

  function noteLayout(which) {
    const lim = LAYOUT_LIMITS[which];
    const rng = layoutRange(which);
    toast(lim.label + '：' + currentPx(which) + ' 像素（可调 ' + rng[0] + '–' + rng[1] + ' 像素）');
  }

  function onResizerDown(e) {
    if (!S || !root || e.button !== 0) return;
    const r = e.currentTarget;
    const which = r.getAttribute('data-wk-resizer');
    if (!LAYOUT_LIMITS[which]) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startVal = currentPx(which);
    r.classList.add('is-dragging');
    try { r.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
    const move = function (ev) {
      if (!S || !root) return;
      const dx = ev.clientX - startX;
      const target = which === 'panel' ? startVal - dx : startVal + dx;
      setLayoutValue(which, target);
      syncHeadBounds();
    };
    const up = function (ev) {
      r.classList.remove('is-dragging');
      r.removeEventListener('pointermove', move);
      r.removeEventListener('pointerup', up);
      r.removeEventListener('pointercancel', up);
      try { if (r.hasPointerCapture && r.hasPointerCapture(ev.pointerId)) r.releasePointerCapture(ev.pointerId); } catch (err) { /* noop */ }
      saveLayout();
      if (S && root) {
        applyLayout(false);
        ensureView();
        syncHeadBounds();
        toast(LAYOUT_LIMITS[which].label + '已调整为 ' + currentPx(which) + ' 像素（范围 ' + layoutRange(which)[0] + '–' + layoutRange(which)[1] + '；双击恢复默认）');
      }
    };
    r.addEventListener('pointermove', move);
    r.addEventListener('pointerup', up);
    r.addEventListener('pointercancel', up);
  }

  function onResizerKey(e) {
    if (!S || !root) return;
    const r = e.currentTarget;
    const which = r.getAttribute('data-wk-resizer');
    if (!LAYOUT_LIMITS[which]) return;
    const range = layoutRange(which);
    const cur = Math.round(currentPx(which));
    const step = e.shiftKey ? 32 : 16;
    let next = null;
    if (e.key === 'ArrowLeft') next = which === 'panel' ? cur + step : cur - step;
    else if (e.key === 'ArrowRight') next = which === 'panel' ? cur - step : cur + step;
    else if (e.key === 'Home') next = range[0];
    else if (e.key === 'End') next = range[1];
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onResizerReset(e); return; }
    if (next == null) return;
    e.preventDefault();
    e.stopPropagation();
    setLayoutValue(which, next);
    saveLayout();
    ensureView();
    syncHeadBounds();
    noteLayout(which);
  }

  function onResizerReset(e) {
    if (!S || !root) return;
    const src = e && (e.currentTarget || e.target);
    const which = src && src.getAttribute ? src.getAttribute('data-wk-resizer') : '';
    if (!LAYOUT_LIMITS[which]) return;
    const lim = LAYOUT_LIMITS[which];
    delete savedLayout[which];
    root.style.removeProperty(lim.varName);
    saveLayout();
    applyLayout(false);
    ensureView();
    syncHeadBounds();
    toast(lim.label + '已恢复默认宽度');
  }

  /* 由 app.js 的偏好系统调用：大字开关同步到已经打开的工作台 */
  function applyPrefs() {
    if (!S || !root) return;
    const saved = window.HuaNianPrefs ? window.HuaNianPrefs.get() : null;
    if (!saved) return;
    S.fontLarge = !!saved.largeText;
    const chat = root.querySelector('.wk-chat');
    if (chat) chat.classList.toggle('is-large', S.fontLarge);
    const b = root.querySelector('[data-wk-font]');
    if (b) b.setAttribute('aria-pressed', S.fontLarge ? 'true' : 'false');
  }

  window.Workshop = {
    render, bind, destroy, rememberSketch, applyPrefs, flushArchive,
    refs: refsPublic,
    works: { list: readWorks, get: workById, rename: renameWork, remove: deleteWork, clear: clearWorks, resume: resumeWork, modeName: workModeName, modeBadge: workModeBadge }
  };
})();

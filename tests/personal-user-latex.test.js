'use strict';

/**
 * 个人分支用户消息气泡 LaTeX 数学公式渲染模块单元测试：
 * 覆盖模块打包隔离性、惰性样式挂载、行内与块级公式渲染、代码块/价格/环境变量防误伤、
 * 非破坏式 React 节点伴生挂载、MutationObserver 更新/卸载/编辑态还原、划选复制源码还原与线性性能压测。
 */

const assert = require('assert');
const vm = require('vm');
const {
  buildPersonalUserLatexInjection,
  USER_LATEX_START_MARKER,
  USER_LATEX_END_MARKER,
} = require('../src/build-injection');
const {
  buildPackedDomTranslatorInjection,
  injectUserLatexIntoPreload,
  transformExtractedFileForPack,
} = require('../src/personal-pack-transform');

let passed = 0;
let failed = 0;

function check(name, cond, detail) {
  if (cond) {
    console.log(`[PASS] ${name}`);
    passed++;
  } else {
    console.error(`[FAIL] ${name}${detail !== undefined ? ` -> ${detail}` : ''}`);
    failed++;
  }
}

// ============================================================
// 轻量级标准 DOM 模拟器（支持节点树、选择器、MutationObserver、Range 与 copy 事件）
// ============================================================
class MockClassList {
  constructor(owner) {
    this.owner = owner;
    this.set = new Set();
  }
  syncFromString(str) {
    this.set = new Set(String(str || '').split(/\s+/).filter(Boolean));
  }
  toString() {
    return Array.from(this.set).join(' ');
  }
  contains(cls) {
    return this.set.has(cls);
  }
  add(...names) {
    for (const n of names) {
      if (n) this.set.add(n);
    }
    this.owner._className = this.toString();
  }
  remove(...names) {
    for (const n of names) this.set.delete(n);
    this.owner._className = this.toString();
  }
}

class MockNode {
  constructor(nodeType) {
    this.nodeType = nodeType;
    this.parentNode = null;
    this.childNodes = [];
  }
  get isConnected() {
    let cur = this;
    while (cur) {
      if (cur.nodeType === 1 && cur.tagName === 'HTML') return true;
      cur = cur.parentNode;
    }
    return false;
  }
  get nextSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx >= 0 && idx + 1 < this.parentNode.childNodes.length
      ? this.parentNode.childNodes[idx + 1]
      : null;
  }
  get previousSibling() {
    if (!this.parentNode) return null;
    const idx = this.parentNode.childNodes.indexOf(this);
    return idx > 0 ? this.parentNode.childNodes[idx - 1] : null;
  }
  appendChild(child) {
    if (child.nodeType === 11) {
      const items = child.childNodes.slice();
      for (const item of items) this.appendChild(item);
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.childNodes.push(child);
    return child;
  }
  insertBefore(newNode, refNode) {
    if (newNode.nodeType === 11) {
      const items = newNode.childNodes.slice();
      for (const item of items) this.insertBefore(item, refNode);
      return newNode;
    }
    if (newNode.parentNode) newNode.parentNode.removeChild(newNode);
    if (!refNode) {
      return this.appendChild(newNode);
    }
    const idx = this.childNodes.indexOf(refNode);
    if (idx === -1) throw new Error('NotFoundError: reference node is not a child');
    newNode.parentNode = this;
    this.childNodes.splice(idx, 0, newNode);
    return newNode;
  }
  removeChild(child) {
    const idx = this.childNodes.indexOf(child);
    if (idx === -1) throw new Error('NotFoundError: child not found');
    this.childNodes.splice(idx, 1);
    child.parentNode = null;
    return child;
  }
  replaceChild(newChild, oldChild) {
    const idx = this.childNodes.indexOf(oldChild);
    if (idx === -1) throw new Error('NotFoundError: oldChild not found');
    if (newChild.parentNode) newChild.parentNode.removeChild(newChild);
    newChild.parentNode = this;
    oldChild.parentNode = null;
    this.childNodes[idx] = newChild;
    return oldChild;
  }
  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }
}

class MockText extends MockNode {
  constructor(val) {
    super(3);
    this.nodeValue = String(val ?? '');
  }
  get textContent() {
    return this.nodeValue;
  }
  set textContent(v) {
    this.nodeValue = String(v ?? '');
  }
  cloneNode() {
    return new MockText(this.nodeValue);
  }
}

class MockFragment extends MockNode {
  constructor() {
    super(11);
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => {
      for (const ch of n.childNodes) {
        if (ch.nodeType === 1) {
          if (matchesSimpleSelector(ch, sel)) out.push(ch);
          walk(ch);
        }
      }
    };
    walk(this);
    return out;
  }
}

function matchesSingleSelector(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  const s = sel.trim();
  const attrEq = /^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/.exec(s);
  if (attrEq) return el.getAttribute(attrEq[1]) === attrEq[2];
  const attrHas = /^\[([a-zA-Z0-9_-]+)\]$/.exec(s);
  if (attrHas) return el.getAttribute(attrHas[1]) !== null;
  if (s.startsWith('.')) return el.classList.contains(s.slice(1));
  if (s.startsWith('#')) return el.id === s.slice(1);
  return el.tagName === s.toUpperCase();
}

function matchesSimpleSelector(el, selector) {
  const parts = String(selector || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return false;
  if (!matchesSingleSelector(el, parts[parts.length - 1])) return false;
  if (parts.length === 1) return true;
  let idx = parts.length - 2;
  let cur = el.parentNode;
  while (cur && cur.nodeType === 1 && idx >= 0) {
    if (matchesSingleSelector(cur, parts[idx])) idx--;
    cur = cur.parentNode;
  }
  return idx < 0;
}

class MockElement extends MockNode {
  constructor(tagName, attrs = {}) {
    super(1);
    this.tagName = String(tagName || 'DIV').toUpperCase();
    this.attributes = new Map();
    this.style = {};
    this.classList = new MockClassList(this);
    this._className = '';
    this._innerHTML = '';
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class' || k === 'className') {
        this.className = v;
      } else {
        this.setAttribute(k, v);
      }
    }
  }
  get id() {
    return this.getAttribute('id') || '';
  }
  set id(v) {
    this.setAttribute('id', String(v));
  }
  get className() {
    return this._className;
  }
  set className(v) {
    this._className = String(v || '');
    this.classList.syncFromString(this._className);
  }
  get isContentEditable() {
    return this.getAttribute('contenteditable') === 'true';
  }
  getAttribute(name) {
    if (name === 'class') return this._className || null;
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }
  setAttribute(name, val) {
    if (name === 'class') {
      this.className = val;
      return;
    }
    this.attributes.set(name, String(val));
  }
  removeAttribute(name) {
    this.attributes.delete(name);
  }
  get textContent() {
    return this.childNodes.map((c) => c.textContent).join('');
  }
  set textContent(v) {
    this.childNodes = [];
    if (v !== '' && v !== null && v !== undefined) {
      this.appendChild(new MockText(String(v)));
    }
  }
  get innerHTML() {
    return this._innerHTML;
  }
  set innerHTML(v) {
    this._innerHTML = String(v || '');
  }
  closest(selector) {
    let cur = this;
    while (cur && cur.nodeType === 1) {
      if (matchesSimpleSelector(cur, selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const ch of node.childNodes) {
        if (ch.nodeType === 1) {
          if (matchesSimpleSelector(ch, selector)) out.push(ch);
          walk(ch);
        }
      }
    };
    walk(this);
    return out;
  }
  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
  cloneNode(deep = false) {
    const copy = new MockElement(this.tagName);
    copy.className = this.className;
    for (const [k, v] of this.attributes.entries()) copy.setAttribute(k, v);
    copy._innerHTML = this._innerHTML;
    if (deep) {
      for (const ch of this.childNodes) copy.appendChild(ch.cloneNode(true));
    }
    return copy;
  }
}

function createMockDocument() {
  const html = new MockElement('html');
  const head = new MockElement('head');
  const body = new MockElement('body');
  html.appendChild(head);
  html.appendChild(body);
  const listeners = new Map();

  const doc = {
    nodeType: 9,
    compatMode: 'CSS1Compat',
    readyState: 'complete',
    documentElement: html,
    head,
    body,
    createElement: (tag) => new MockElement(tag),
    createElementNS: (_ns, tag) => new MockElement(tag),
    createTextNode: (t) => new MockText(t),
    createDocumentFragment: () => new MockFragment(),
    getElementById: (id) => {
      const all = html.querySelectorAll('#' + id);
      return all[0] || null;
    },
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    querySelector: (sel) => html.querySelector(sel),
    addEventListener: (type, fn) => {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent: (type, eventObj) => {
      const list = listeners.get(type) || [];
      for (const fn of list) fn(eventObj);
    },
  };
  return doc;
}

// ============================================================
// 加载完整组装后的用户消息 LaTeX 模块并暴露内部测试钩子
// ============================================================
function loadUserLatexSandbox(options = {}) {
  const assembled = buildPersonalUserLatexInjection();
  const hookSnippet = [
    'globalThis.__latex_test_exports = {',
    '  parseAndRenderSegments,',
    '  applyBlockNewlineTrim,',
    '  processTextNode,',
    '  scanSubtree,',
    '  extractPlainTextFromRange,',
    '  getKatexRuntime,',
    '  ensureLatexStyles,',
    '};',
  ].join('\n');

  const lastEnd = assembled.lastIndexOf('})();');
  assert.notStrictEqual(lastEnd, -1, 'personal-user-latex.js 缺少 IIFE 结尾');
  const instrumented = assembled.slice(0, lastEnd) + '\n' + hookSnippet + '\n' + assembled.slice(lastEnd);

  const doc = options.document || createMockDocument();
  const observers = [];
  let activeSelection = null;

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.target = null;
      observers.push(this);
    }
    observe(target, cfg) {
      this.target = target;
      this.cfg = cfg;
    }
    disconnect() {}
    trigger(records) {
      this.cb(records);
    }
  }

  const win = {
    getSelection: () => activeSelection,
    ...(options.windowExtra || {}),
  };

  const sandbox = {
    console,
    document: doc,
    window: win,
    self: win,
    MutationObserver: MockMutationObserver,
    requestAnimationFrame: (fn) => fn(),
    queueMicrotask: (fn) => fn(),
    setTimeout: (fn) => { fn(); return 0; },
    clearTimeout: () => {},
    ...(options.extraGlobals || {}),
  };
  sandbox.globalThis = sandbox;

  vm.createContext(sandbox);
  vm.runInContext(instrumented, sandbox);

  return {
    assembled,
    doc,
    win,
    sandbox,
    observers,
    exports: sandbox.__latex_test_exports,
    setSelection: (sel) => { activeSelection = sel; },
  };
}

function createUserBubble(doc, children) {
  const bubble = doc.createElement('div');
  bubble.setAttribute('data-testid', 'user-message-bubble');
  const content = doc.createElement('div');
  content.setAttribute('data-testid', 'user-message-content');
  const quotable = doc.createElement('div');
  quotable.setAttribute('data-quotable', 'true');
  quotable.className = 'whitespace-pre-wrap select-text';
  for (const ch of children) quotable.appendChild(ch);
  content.appendChild(quotable);
  bubble.appendChild(content);
  doc.body.appendChild(bubble);
  return { bubble, content, quotable };
}

console.log('=== 开始运行用户消息气泡 LaTeX 渲染模块单元测试 ===\n');

// ============================================================
// 1. 打包组装、纯 LF、preload 导出隔离与幂等性校验
// ============================================================
{
  const bundle = buildPersonalUserLatexInjection();
  check('1.1 组装产物包含起止标记与纯 LF（无 CR）',
    bundle.startsWith(USER_LATEX_START_MARKER) &&
    bundle.endsWith(USER_LATEX_END_MARKER) &&
    !bundle.includes('\r'));
  check('1.2 组装产物已内联 KaTeX 0.19.1 与官方 gstatic 字体地址',
    bundle.includes('0.19.1') &&
    bundle.includes('https://www.gstatic.com/external_hosted/katex/dist/fonts/KaTeX_Main-Regular.woff2') &&
    !bundle.includes('/* __AGY_KATEX_RUNTIME__ */') &&
    !bundle.includes("/* __AGY_KATEX_CSS__ */ ''"));

  // 验证在带 CommonJS module/exports 的 Electron preload 环境中不会覆写宿主导出
  const preloadExports = { keepMe: 'ok', WCV_FLAG: 1 };
  const preloadModule = { exports: preloadExports };
  const env = loadUserLatexSandbox({
    extraGlobals: { module: preloadModule, exports: preloadExports },
  });
  const katexRt = env.exports.getKatexRuntime();
  check('1.3 Electron preload 隔离：KaTeX 惰性加载成功且不覆写宿主 module.exports',
    Boolean(katexRt && typeof katexRt.renderToString === 'function') &&
    preloadModule.exports === preloadExports &&
    preloadModule.exports.keepMe === 'ok' &&
    env.win.katex === undefined);

  // 验证重复执行受幂等守卫拦截
  const observerCountBefore = env.observers.length;
  vm.runInContext(bundle, env.sandbox);
  check('1.4 重复执行模块触发幂等守卫，不重复注册 MutationObserver',
    env.observers.length === observerCountBefore && env.win.__agyPersonalUserLatexInitialized === true);

  // 验证打包期仅向 dist/preload.js 注入且幂等，不污染 wizardPreload.js
  const fakePreload = [
    "'use strict';",
    '// Antigravity 2.0 Chinese Localization Engine Enhanced',
    'const __old = 1;',
    '// Antigravity 2.0 Chinese Localization Engine End',
    '',
  ].join('\n');
  const packedTranslator = buildPackedDomTranslatorInjection();
  const outPreloadOnce = transformExtractedFileForPack('dist/preload.js', fakePreload, packedTranslator, bundle);
  const outPreloadTwice = injectUserLatexIntoPreload(outPreloadOnce, bundle);
  const outWizard = transformExtractedFileForPack('dist/ideInstall/wizardPreload.js', fakePreload, packedTranslator, bundle);
  check('1.5 打包期仅向 dist/preload.js 幂等注入一次，wizardPreload.js 不冗余携带',
    outPreloadOnce.split(USER_LATEX_START_MARKER).length === 2 &&
    outPreloadTwice === outPreloadOnce &&
    !outWizard.includes(USER_LATEX_START_MARKER));

  let malformedRejected = false;
  try {
    injectUserLatexIntoPreload(fakePreload + '\n' + USER_LATEX_START_MARKER + '\n// broken', bundle);
  } catch (_) {
    malformedRejected = true;
  }
  check('1.6 残缺单侧 LaTeX 起止标记时 injectUserLatexIntoPreload 抛错阻断，不静默追加重复块', malformedRejected);
}

// ============================================================
// 2. 惰性加载与样式挂载验证
// ============================================================
{
  const env = loadUserLatexSandbox();
  const plainText = env.doc.createTextNode('主人今天天气不错，没有公式');
  createUserBubble(env.doc, [plainText]);
  env.exports.scanSubtree(env.doc);
  check('2.1 纯文本用户消息零开销跳过，不提前挂载 KaTeX 样式表',
    env.doc.getElementById('agy-personal-user-latex-katex') === null &&
    env.doc.getElementById('agy-personal-user-latex-overrides') === null &&
    plainText.nodeValue === '主人今天天气不错，没有公式');

  const mathText = env.doc.createTextNode('验证 $E=mc^2$ 成功');
  createUserBubble(env.doc, [mathText]);
  env.exports.scanSubtree(env.doc);
  const katexStyle = env.doc.getElementById('agy-personal-user-latex-katex');
  const overrideStyle = env.doc.getElementById('agy-personal-user-latex-overrides');
  const katexStarBlockMatch = overrideStyle && overrideStyle.textContent.match(/\[data-agy-user-latex="1"\] \.katex,\s*\[data-agy-user-latex="1"\] \.katex \* \{[^}]*\}/);
  check('2.2 首次遇到公式时惰性挂载 KaTeX 样式表与排版复位样式（不覆写 .katex * 的 white-space 与 unicode-bidi，且防分数溢出误触发折叠光标）',
    Boolean(katexStyle && katexStyle.textContent.includes('KaTeX_Main')) &&
    Boolean(overrideStyle &&
      overrideStyle.textContent.includes('text-autospace: no-autospace') &&
      overrideStyle.textContent.includes('overflow-x: auto') &&
      overrideStyle.textContent.includes('.katex-mathml') &&
      overrideStyle.textContent.includes('overflow-y: clip')) &&
    Boolean(katexStarBlockMatch &&
      !katexStarBlockMatch[0].includes('white-space') &&
      !katexStarBlockMatch[0].includes('unicode-bidi')));
}

// ============================================================
// 3. 行内 / 块级公式渲染、换行折叠、宏隔离与安全防护
// ============================================================
{
  const env = loadUserLatexSandbox();
  const parse = env.exports.parseAndRenderSegments;
  const trim = env.exports.applyBlockNewlineTrim;

  const segInline = parse('中文紧贴$x^2+y^2=r^2$成立，还有\\(\\alpha + \\beta\\)哦');
  check('3.1 中文紧贴行内 $...$ 与 \\(...\\) 均正确解析并渲染为 KaTeX',
    Array.isArray(segInline) &&
    segInline.filter((s) => s.type === 'math').length === 2 &&
    segInline.filter((s) => s.type === 'math').every((s) => !s.displayMode && s.html.includes('katex')));

  const segDisplay = parse('积分结果：\n$$\n\\int_0^\\infty e^{-x^2}\\,dx = \\frac{\\sqrt{\\pi}}{2}\n$$\n以及\\[\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}\\]');
  check('3.2 块级 $$...$$（多行）与 \\[...\\] 正确解析为 displayMode=true',
    Array.isArray(segDisplay) &&
    segDisplay.filter((s) => s.type === 'math').length === 2 &&
    segDisplay.filter((s) => s.type === 'math').every((s) => s.displayMode && s.html.includes('katex-display')));

  const segEscapedDollar = parse('公式里含转义金额 $\\$5 + \\$3 = \\$8$ 与矩阵 $$a \\\\ b$$');
  check('3.3 公式内转义 \\$ 与双反斜杠 \\\\ 不提前截断闭合',
    Array.isArray(segEscapedDollar) &&
    segEscapedDollar.filter((s) => s.type === 'math').length === 2 &&
    segEscapedDollar[1].raw === '$\\$5 + \\$3 = \\$8$' &&
    segEscapedDollar[3].raw === '$$a \\\\ b$$');

  // 单侧换行折叠与连续空行保留
  const blockText1 = '前文\n$$x+1$$\n后文';
  const trimmed1 = trim(parse(blockText1));
  check('3.4 块级公式紧邻单个 \\n 视觉折叠并记录 trimBefore/trimAfter',
    trimmed1[0].text === '前文' &&
    trimmed1[1].trimBefore === '\n' &&
    trimmed1[1].trimAfter === '\n' &&
    trimmed1[2].text === '后文');

  const blockText2 = '前文\n\n$$x+1$$\n\n后文';
  const trimmed2 = trim(parse(blockText2));
  check('3.5 块级公式前后双换行仅剥离 1 个，保留刻意空行',
    trimmed2[0].text === '前文\n' &&
    trimmed2[1].trimBefore === '\n' &&
    trimmed2[1].trimAfter === '\n' &&
    trimmed2[2].text === '\n后文');

  const blockText3 = '$$a$$\n$$b$$';
  const trimmed3 = trim(parse(blockText3));
  check('3.6 连续块级公式之间单 \\n 仅剥离一次不重复记录',
    trimmed3[0].trimAfter === '\n' &&
    trimmed3[1].text === '' &&
    trimmed3[2].trimBefore === undefined);

  const blockText4 = '$$a$$\n\n$$b$$';
  const trimmed4 = trim(parse(blockText4));
  check('3.6b 连续块级公式之间双 \\n 保留 1 个视觉空行以区分单换行',
    trimmed4[0].trimAfter === '\n' &&
    trimmed4[1].text === '\n' &&
    trimmed4[2].trimBefore === undefined);

  const segTextCjkPunct = parse('带文本分组标点 $\\text{成本，元} = x$ 正常渲染');
  check('3.6c \\text{...} 内部中文标点不受顶层标点防护误杀',
    Array.isArray(segTextCjkPunct) &&
    segTextCjkPunct.filter((s) => s.type === 'math').length === 1 &&
    segTextCjkPunct[1].raw === '$\\text{成本，元} = x$');

  // 官方宏与跨公式 \gdef 隔离
  const segSha = parse('$\\Sha + \\label{eq1} x$');
  check('3.7 兼容官方 \\Sha 与 \\label 宏定义',
    Array.isArray(segSha) && segSha[0].type === 'math' && segSha[0].html.includes('\u0428'));

  const segGdef = parse('$\\gdef\\secretmacro{999}\\secretmacro$ 然后 $\\secretmacro$');
  check('3.8 前一公式的 \\gdef 不泄漏污染后续公式（后者解析失败静默回退）',
    Array.isArray(segGdef) &&
    segGdef.filter((s) => s.type === 'math').length === 1 &&
    segGdef[1].text.includes('$\\secretmacro$'));

  // trust: false 防 XSS / 恶意 \href
  const segXss = parse('$\\href{javascript:alert(1)}{click}$');
  check('3.9 trust: false 阻止 \\href 恶意链接并静默回退原文',
    segXss === null);
}

// ============================================================
// 4. 防误伤护栏（价格、Shell 变量、标识符、代码块、转义、非法公式）
// ============================================================
{
  const env = loadUserLatexSandbox();
  const parse = env.exports.parseAndRenderSegments;

  const mustStayPlain = [
    ['中文双金额', '花了$50，又花了$100'],
    ['带逗号小数金额', '从$1,200.50涨到$2,500.00'],
    ['英文双金额', 'cost is $50 or $100 today'],
    ['空格分隔 Shell 变量', '$PATH 和 $HOME 都要配置'],
    ['中文紧贴 Shell 变量', '把$PATH和$HOME配好'],
    ['Shell 路径与 ${VAR} 混排', '目录$HOME/bin和${USER}环境变量'],
    ['代码标识符内美元符', 'foo$bar$baz'],
    ['三个连续美元符', '$$$x$$$'],
    ['跨换行单美元符', '第一行 $a\n第二行 b$'],
    ['行尾反斜杠紧贴换行', '第一行 $a\\\n第二行 b$'],
    ['行内 \\(...\\) 反斜杠紧贴空行', '\\(a\\\n\nb\\)'],
    ['开美元符后带空格', '$ x+1$'],
    ['闭美元符前带空格', '$x+1 $'],
    ['转义美元符', '\\$x+1\\$'],
    ['单反引号行内代码', '代码 `$E=mc^2$` 不应渲染'],
    ['双反引号行内代码', '代码 ``$$a+b$$`` 不应渲染'],
    ['反引号围栏代码块', '```tex\n$$\\int_0^1 x\\,dx$$\n$a+b$\n```'],
    ['波浪号围栏代码块', '~~~\n\\(x^2\\)\n~~~'],
    ['语法非法半截公式', '$\\frac{1$ 和 $\\notacommand{x}$'],
  ];

  for (const [label, sample] of mustStayPlain) {
    check(`4.防误伤 - ${label}`, parse(sample) === null, JSON.stringify(sample));
  }

  // 孤立价格后紧跟合法公式：价格原样保留，后面公式正常渲染
  const mixedPriceMath = parse('预算 $50，满足 $x+1=2$ 即可');
  check('4.边界 - 孤立价格 $50 保留原文，后续合法行内公式 $x+1=2$ 正常渲染',
    Array.isArray(mixedPriceMath) &&
    mixedPriceMath.length === 3 &&
    mixedPriceMath[0].type === 'plain' &&
    mixedPriceMath[0].text === '预算 $50，满足 ' &&
    mixedPriceMath[1].type === 'math' &&
    mixedPriceMath[1].raw === '$x+1=2$' &&
    mixedPriceMath[2].text === ' 即可');

  // 中文紧贴金额/Shell 变量 + 紧随以 \ 或 ( 开头的公式混排
  const cjkMixedCases = [
    ['花了$50，计算$\\frac{1}{2}$的结果', '$\\frac{1}{2}$'],
    ['预算$50，求$\\alpha+\\beta$的值', '$\\alpha+\\beta$'],
    ['价格$50，满足$(a+b)^2$即可', '$(a+b)^2$'],
    ['把$HOME和$PATH配好，再算$\\sqrt{2}$', '$\\sqrt{2}$'],
  ];
  for (const [sample, expectedMathRaw] of cjkMixedCases) {
    const segs = parse(sample);
    const mathSegs = Array.isArray(segs) ? segs.filter((s) => s.type === 'math') : [];
    check(`4.边界 - 中文紧贴混排仅渲染真实公式 (${expectedMathRaw})`,
      mathSegs.length === 1 && mathSegs[0].raw === expectedMathRaw,
      JSON.stringify(mathSegs.map((s) => s.raw)));
  }

  // 未闭合反引号不吞掉下一段落中的公式
  const unclosedTick = parse('这里有个孤立`反引号\n\n下一段公式 $a^2+b^2=c^2$');
  check('4.边界 - 未闭合反引号不跨空行吞噬后续段落公式',
    Array.isArray(unclosedTick) &&
    unclosedTick.some((s) => s.type === 'math' && s.raw === '$a^2+b^2=c^2$'));
}

// ============================================================
// 5. 非破坏式 DOM 挂载、引用芯片混排、作用域隔离与 MutationObserver 生命周期
// ============================================================
{
  const env = loadUserLatexSandbox();
  const doc = env.doc;

  // 5.1 引用芯片 + 链接 + 文本混排
  const t1 = doc.createTextNode('结合 ');
  const chip = doc.createElement('bdi', { class: 'context-scope-mention', 'data-quotable-inline': 'true' });
  chip.appendChild(doc.createTextNode('$chip_should_not_render$'));
  const t2 = doc.createTextNode(' 计算 $a+b=c$ 并查看 ');
  const link = doc.createElement('a', { href: 'https://example.com/$x$' });
  link.appendChild(doc.createTextNode('https://example.com/$x$'));
  const t3 = doc.createTextNode(' 的结果');

  const { content, quotable } = createUserBubble(doc, [t1, chip, t2, link, t3]);
  env.exports.scanSubtree(doc);

  const renderedRoots = quotable.querySelectorAll('[data-agy-user-latex="1"]');
  check('5.1 混排渲染：仅对含公式的 Text 节点插入伴生层，保留原 Text 节点原地不动',
    renderedRoots.length === 1 &&
    t2.parentNode === quotable &&
    t2.nodeValue === '' &&
    t2.nextSibling === renderedRoots[0] &&
    chip.textContent === '$chip_should_not_render$' &&
    link.textContent === 'https://example.com/$x$');

  // 5.2 非用户消息区与编辑态严格隔离
  const outsideDiv = doc.createElement('div', { 'data-quotable': 'true' });
  const outsideText = doc.createTextNode('$x=1$');
  outsideDiv.appendChild(outsideText);
  doc.body.appendChild(outsideDiv);

  const actionsDiv = doc.createElement('div', { 'data-testid': 'user-message-actions' });
  const actionsText = doc.createTextNode('$x=1$');
  actionsDiv.appendChild(actionsText);
  doc.body.appendChild(actionsDiv);

  const editableContent = doc.createElement('div', { 'data-testid': 'user-message-content' });
  const editableBox = doc.createElement('div', { 'data-quotable': 'true', contenteditable: 'true' });
  const editableText = doc.createTextNode('$x=1$');
  editableBox.appendChild(editableText);
  editableContent.appendChild(editableBox);
  doc.body.appendChild(editableContent);

  env.exports.scanSubtree(doc);
  check('5.2 作用域隔离：非 user-message-content、操作栏与 contenteditable 编辑区均不渲染',
    outsideText.nodeValue === '$x=1$' &&
    actionsText.nodeValue === '$x=1$' &&
    editableText.nodeValue === '$x=1$' &&
    outsideDiv.querySelectorAll('[data-agy-user-latex="1"]').length === 0 &&
    editableBox.querySelectorAll('[data-agy-user-latex="1"]').length === 0);

  // 5.3 React 更新原 Text 节点（characterData 回调）：更新为新公式，随后更新为纯文本
  const observer = env.observers[0];
  t2.nodeValue = '改为 $y=2x$ 哦';
  observer.trigger([{ type: 'characterData', target: t2 }]);
  const updatedRoots = quotable.querySelectorAll('[data-agy-user-latex="1"]');
  const updatedMath = quotable.querySelector('[data-agy-latex-raw]');
  check('5.3 React 更新文本为新公式：旧伴生层被替换且仅保留 1 份新公式',
    updatedRoots.length === 1 &&
    updatedMath &&
    updatedMath.getAttribute('data-agy-latex-raw') === '$y=2x$' &&
    t2.nodeValue === '');

  t2.nodeValue = '改成纯文本无公式';
  observer.trigger([{ type: 'characterData', target: t2 }]);
  check('5.4 React 更新文本为无公式纯文本：旧伴生层自动清除并正常展示原文',
    quotable.querySelectorAll('[data-agy-user-latex="1"]').length === 0 &&
    t2.nodeValue === '改成纯文本无公式');

  // 5.5 React 移除原 Text 节点（childList removedNodes 回调）：孤儿伴生层自动清理
  t2.nodeValue = '再渲染 $z=3$';
  observer.trigger([{ type: 'characterData', target: t2 }]);
  assert.strictEqual(quotable.querySelectorAll('[data-agy-user-latex="1"]').length, 1);
  quotable.removeChild(t2);
  observer.trigger([{ type: 'childList', removedNodes: [t2], addedNodes: [] }]);
  check('5.5 React 局部移除原 Text 节点时自动清理对应伴生层（零孤儿节点）',
    quotable.querySelectorAll('[data-agy-user-latex="1"]').length === 0);

  // 5.6 动态切换为编辑态再退出编辑态：进入时还原源码，退出时自动重渲公式
  const t4 = doc.createTextNode('编辑前 $f(x)=x^3$');
  quotable.appendChild(t4);
  observer.trigger([{ type: 'childList', removedNodes: [], addedNodes: [t4] }]);
  assert.strictEqual(t4.nodeValue, '');
  assert.strictEqual(quotable.querySelectorAll('[data-agy-user-latex="1"]').length, 1);
  content.setAttribute('contenteditable', 'true');
  observer.trigger([{ type: 'attributes', target: content, attributeName: 'contenteditable' }]);
  check('5.6a 容器切入 contenteditable 编辑态时自动撤回伴生层并还原原始 LaTeX',
    quotable.querySelectorAll('[data-agy-user-latex="1"]').length === 0 &&
    t4.nodeValue === '编辑前 $f(x)=x^3$');

  content.removeAttribute('contenteditable');
  observer.trigger([{ type: 'attributes', target: content, attributeName: 'contenteditable' }]);
  check('5.6b 容器退出 contenteditable 编辑态时自动重新渲染公式',
    quotable.querySelectorAll('[data-agy-user-latex="1"]').length === 1 &&
    t4.nodeValue === '');

  // 5.7 React 主动将 Text 节点置空为 "" 时必须清理旧伴生层，不残留旧公式
  t4.nodeValue = '';
  observer.trigger([{ type: 'characterData', target: t4 }]);
  check('5.7 React 主动将含公式 Text 节点置空为 "" 时清除旧伴生层（无残留公式）',
    quotable.querySelectorAll('[data-agy-user-latex="1"]').length === 0);

  // 5.8 同父级移动/重排 Text 节点（removedNodes + addedNodes 且 isConnected === true）不丢失正文
  const t5 = doc.createTextNode('移动保留 $a+b$');
  quotable.appendChild(t5);
  observer.trigger([{ type: 'childList', removedNodes: [], addedNodes: [t5] }]);
  assert.strictEqual(t5.nodeValue, '');
  assert.strictEqual(quotable.querySelectorAll('[data-agy-user-latex="1"]').length, 1);
  quotable.insertBefore(t5, quotable.childNodes[0]);
  observer.trigger([{ type: 'childList', removedNodes: [t5], addedNodes: [t5] }]);
  const movedRoot = quotable.querySelector('[data-agy-user-latex="1"]');
  const movedMath = movedRoot && movedRoot.querySelector('[data-agy-latex-raw]');
  check('5.8 同父级重排移动 Text 节点后恢复原文并在新位置紧邻重渲（不丢失正文）',
    quotable.querySelectorAll('[data-agy-user-latex="1"]').length === 1 &&
    t5.nextSibling === movedRoot &&
    movedMath &&
    movedMath.getAttribute('data-agy-latex-raw') === '$a+b$');

  // 5.9 React 在原 Text 节点与伴生层之间插入新元素兄弟或纯 Text 兄弟时，经 MutationObserver 自动修正紧邻顺序
  const insertedElSibling = doc.createElement('span');
  quotable.insertBefore(insertedElSibling, movedRoot);
  assert.notStrictEqual(t5.nextSibling, movedRoot);
  observer.trigger([{ type: 'childList', removedNodes: [], addedNodes: [insertedElSibling] }]);
  const alignedAfterEl = t5.nextSibling === movedRoot;

  const insertedTextSibling = doc.createTextNode('插队文本');
  quotable.insertBefore(insertedTextSibling, movedRoot);
  assert.notStrictEqual(t5.nextSibling, movedRoot);
  observer.trigger([{ type: 'childList', removedNodes: [], addedNodes: [insertedTextSibling] }]);
  const alignedAfterText = t5.nextSibling === movedRoot;
  check('5.9 伴生层与原 Text 节点之间被插入新元素或纯 Text 兄弟后，均经 observer 自动归位至紧邻位置',
    alignedAfterEl && alignedAfterText);

  // 5.10 异步 MutationObserver 行为验证：自身置空产生的 characterData 被消费不删伴生层
  const asyncQueue = [];
  const asyncEnv = loadUserLatexSandbox({
    extraGlobals: {
      queueMicrotask: (fn) => asyncQueue.push(fn),
    },
  });
  const asyncText = asyncEnv.doc.createTextNode('异步测试 $k=1$');
  const { quotable: asyncQuotable } = createUserBubble(asyncEnv.doc, [asyncText]);
  asyncEnv.exports.scanSubtree(asyncEnv.doc);
  // 模拟浏览器：MutationObserver 微任务早于后续 queueMicrotask 执行，看到自身写入的 ""
  asyncEnv.observers[0].trigger([{ type: 'characterData', target: asyncText }]);
  const keptAfterSelfEmpty = asyncQuotable.querySelectorAll('[data-agy-user-latex="1"]').length === 1;
  // 执行完清理微任务后，再模拟 React 真正把 Text 节点置空
  while (asyncQueue.length > 0) asyncQueue.shift()();
  asyncText.nodeValue = '';
  asyncEnv.observers[0].trigger([{ type: 'characterData', target: asyncText }]);
  const clearedAfterExternalEmpty = asyncQuotable.querySelectorAll('[data-agy-user-latex="1"]').length === 0;
  check('5.10 异步微任务区分自身置空与 React 主动置空（前者保留公式，后者清理旧公式）',
    keptAfterSelfEmpty && clearedAfterExternalEmpty);
}

// ============================================================
// 6. 划选复制（copy 事件）自动还原原始 LaTeX 源码
// ============================================================
{
  const env = loadUserLatexSandbox();
  const doc = env.doc;
  const rawMessage = '前文\n$$x+1$$\n中间 $a^2$ 后文';
  const t = doc.createTextNode(rawMessage);
  const { quotable } = createUserBubble(doc, [t]);
  env.exports.scanSubtree(doc);

  const rootSpan = quotable.querySelector('[data-agy-user-latex="1"]');
  const mathWraps = quotable.querySelectorAll('[data-agy-latex-raw]');
  assert.strictEqual(mathWraps.length, 2);

  // 6.1 选区完全落在块级公式内部：仅还原公式本体 $$x+1$$（不带外侧换行）
  const innerLeaf = mathWraps[0].querySelector('.katex') || mathWraps[0];
  let copiedText = '';
  let prevented = false;
  env.setSelection({
    isCollapsed: false,
    rangeCount: 1,
    getRangeAt: () => ({
      commonAncestorContainer: innerLeaf,
      startContainer: innerLeaf,
      endContainer: innerLeaf,
    }),
  });
  doc.dispatchEvent('copy', {
    clipboardData: { setData: (_type, data) => { copiedText = data; } },
    preventDefault: () => { prevented = true; },
  });
  check('6.1 划选单个公式内部时，copy 事件还原为纯公式源码 $$x+1$$',
    prevented === true && copiedText === '$$x+1$$');

  // 6.2 选区跨越整段伴生容器（含普通文本 + 块级公式折叠换行 + 行内公式）：逐字节还原原文
  copiedText = '';
  prevented = false;
  const makeFullRange = () => ({
    commonAncestorContainer: rootSpan,
    startContainer: rootSpan.childNodes[0],
    endContainer: rootSpan.childNodes[rootSpan.childNodes.length - 1],
    cloneRange: () => makeFullRange(),
    setStartBefore: () => {},
    setEndAfter: () => {},
    cloneContents: () => {
      const frag = doc.createDocumentFragment();
      for (const ch of rootSpan.childNodes) frag.appendChild(ch.cloneNode(true));
      return frag;
    },
  });
  env.setSelection({
    isCollapsed: false,
    rangeCount: 1,
    getRangeAt: () => makeFullRange(),
  });
  doc.dispatchEvent('copy', {
    clipboardData: { setData: (_type, data) => { copiedText = data; } },
    preventDefault: () => { prevented = true; },
  });
  check('6.2 跨普通文本与行内/块级公式划选复制时，100% 逐字节还原原始消息文本',
    prevented === true && copiedText === rawMessage,
    `actual=${JSON.stringify(copiedText)}`);

  // 6.3 选区位于不含公式的普通区域时，不拦截默认 copy 事件
  copiedText = '';
  prevented = false;
  const outsideNode = doc.createElement('p');
  outsideNode.appendChild(doc.createTextNode('普通段落'));
  doc.body.appendChild(outsideNode);
  env.setSelection({
    isCollapsed: false,
    rangeCount: 1,
    getRangeAt: () => ({
      commonAncestorContainer: outsideNode,
      startContainer: outsideNode.childNodes[0],
      endContainer: outsideNode.childNodes[0],
    }),
  });
  doc.dispatchEvent('copy', {
    clipboardData: { setData: (_type, data) => { copiedText = data; } },
    preventDefault: () => { prevented = true; },
  });
  check('6.3 非公式普通区域复制不拦截默认事件',
    prevented === false && copiedText === '');

  // 6.4 块级公式边界选区：仅选块级公式（即使 range 落在 rootSpan 上）、前文+公式、公式+后文均不多还原换行
  function testRangeCopy(nodes) {
    let out = '';
    let prev = false;
    const mk = () => ({
      commonAncestorContainer: rootSpan,
      startContainer: rootSpan,
      endContainer: rootSpan,
      cloneRange: () => mk(),
      setStartBefore: () => {},
      setEndAfter: () => {},
      cloneContents: () => {
        const frag = doc.createDocumentFragment();
        for (const n of nodes) frag.appendChild(n.cloneNode(true));
        return frag;
      },
    });
    env.setSelection({ isCollapsed: false, rangeCount: 1, getRangeAt: () => mk() });
    doc.dispatchEvent('copy', {
      clipboardData: { setData: (_t, d) => { out = d; } },
      preventDefault: () => { prev = true; },
    });
    return { out, prev };
  }

  const onlyDisplayCopy = testRangeCopy([mathWraps[0]]);
  const beforeAndDisplayCopy = testRangeCopy([rootSpan.childNodes[0], mathWraps[0]]);
  const displayAndAfterCopy = testRangeCopy([mathWraps[0], rootSpan.childNodes[2]]);
  check('6.4 块级公式边界选区按需还原换行（单独公式无多余换行，前+式与式+后精准匹配）',
    onlyDisplayCopy.prev && onlyDisplayCopy.out === '$$x+1$$' &&
    beforeAndDisplayCopy.prev && beforeAndDisplayCopy.out === '前文\n$$x+1$$' &&
    displayAndAfterCopy.prev && displayAndAfterCopy.out === '$$x+1$$\n中间 ',
    JSON.stringify({ onlyDisplayCopy, beforeAndDisplayCopy, displayAndAfterCopy }));

  // 6.5 跨气泡选区（用户气泡拖选至外部 AI 回复）绝不接管 copy，防止丢失换行或泄露双份公式文本
  const aiDiv = doc.createElement('div', { class: 'assistant-message' });
  aiDiv.appendChild(doc.createTextNode('AI回复'));
  doc.body.appendChild(aiDiv);
  copiedText = '';
  prevented = false;
  env.setSelection({
    isCollapsed: false,
    rangeCount: 1,
    getRangeAt: () => ({
      commonAncestorContainer: doc.body,
      startContainer: rootSpan,
      endContainer: aiDiv,
      cloneRange: () => ({ cloneContents: () => doc.createDocumentFragment() }),
      cloneContents: () => doc.createDocumentFragment(),
    }),
  });
  doc.dispatchEvent('copy', {
    clipboardData: { setData: (_type, data) => { copiedText = data; } },
    preventDefault: () => { prevented = true; },
  });
  check('6.5 跨气泡选区（commonAncestor 在 user-message-content 外）不拦截默认 copy 事件',
    prevented === false && copiedText === '');

  // 6.6 已被上层 defaultPrevented 的 copy 事件不覆盖剪贴板
  copiedText = '';
  env.setSelection({
    isCollapsed: false,
    rangeCount: 1,
    getRangeAt: () => ({
      commonAncestorContainer: innerLeaf,
      startContainer: innerLeaf,
      endContainer: innerLeaf,
    }),
  });
  doc.dispatchEvent('copy', {
    defaultPrevented: true,
    clipboardData: { setData: (_type, data) => { copiedText = data; } },
    preventDefault: () => {},
  });
  check('6.6 跳过已 defaultPrevented 的 copy 事件', copiedText === '');
}

// ============================================================
// 7. 线性复杂度防 ReDoS 压测
// ============================================================
{
  const env = loadUserLatexSandbox();
  const adversarial = '$a '.repeat(16000) + 'end';
  const t0 = Date.now();
  const res = env.exports.parseAndRenderSegments(adversarial);
  const elapsed = Date.now() - t0;
  check(`7.1 50,000 字符重复未闭合 $ 恶意串线性扫描无卡顿 (${elapsed} ms < 200 ms)`,
    res === null && elapsed < 200,
    `elapsed=${elapsed}ms`);

  const unclosedBrackets = '\\[ '.repeat(30000);
  const t1 = Date.now();
  const resBracket = env.exports.parseAndRenderSegments(unclosedBrackets);
  const elapsedBracket = Date.now() - t1;
  check(`7.2 90,000 字符重复未闭合 \\[ 恶意串线性扫描无卡顿 (${elapsedBracket} ms < 100 ms)`,
    resBracket === null && elapsedBracket < 100,
    `elapsed=${elapsedBracket}ms`);
}

console.log(`\n测试汇总: ${passed} 通过, ${failed} 失败`);
if (failed > 0) {
  process.exit(1);
}

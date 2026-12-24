'use strict';

/**
 * 个人分支打包期去空格与全域内联 HTML 排版增强回归测试
 *
 * 验证内容：
 * 1. stripCjkAsciiSpacing 精准移除汉字与拉丁字母或数字间的单个半角空格，严格保留 4 类符号/单位/中中分隔空格；
 * 2. 打包态注入脚本在静态词典与动态规则输出中均生效，且未翻译原句原样透传不被误改；
 * 3. app.asar.ready 内 preload、8 个独立内联 HTML 均完成 lang="zh-CN" 与 text-autospace 注入及去空格；
 * 4. app.asar.ready 内 Windows 原生菜单与系统弹窗脚本仍保留手动中西文空格，不发挤。
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const {
  INLINE_HTML_TARGETS,
  PACK_COMPACT_FLAG_ON,
  stripCjkAsciiSpacing,
  buildPackedDomTranslatorInjection,
  normalizeMainProcessPunctuation,
} = require('../src/personal-pack-transform');

const ROOT_DIR = path.resolve(__dirname, '..');
const readyAsarPath = path.join(ROOT_DIR, 'app.asar.ready');

console.log('=== 开始 personal-pack-transform 打包期去空格与全域排版增强测试 ===\n');

let passed = 0;
let total = 0;

function check(desc, actual, expected) {
  total++;
  try {
    assert.deepStrictEqual(actual, expected);
    console.log(`PASS [${total}]: ${desc}`);
    passed++;
  } catch (err) {
    console.error(`FAIL [${total}]: ${desc}`);
    console.error('   期望:', expected);
    console.error('   实际:', actual);
  }
}

function extractFileFromAsar(asarPath, relPath) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const pre = Buffer.alloc(16);
    fs.readSync(fd, pre, 0, 16, 0);
    const headerSize = pre.readUInt32LE(4);
    const jsonLen = pre.readUInt32LE(12);
    const headerBuf = Buffer.alloc(jsonLen);
    fs.readSync(fd, headerBuf, 0, jsonLen, 16);
    const header = JSON.parse(headerBuf.toString('utf-8'));
    const baseOffset = 8 + headerSize;
    let node = header;
    for (const seg of relPath.split('/').filter(Boolean)) {
      node = node.files[seg];
    }
    const size = Number(node.size);
    const offset = baseOffset + Number(node.offset);
    const out = Buffer.alloc(size);
    fs.readSync(fd, out, 0, size, offset);
    return out.toString('utf-8');
  } finally {
    fs.closeSync(fd);
  }
}

// 1. 纯函数边界测试：应移除汉字与字母或数字间的单个半角空格
check('去空格：中文与英文产品名', stripCjkAsciiSpacing('连接到 WSL'), '连接到WSL');
check('去空格：英文夹在中文中间', stripCjkAsciiSpacing('使用 Google AI Ultra 方案'), '使用Google AI Ultra方案');
check('去空格：中文与数字', stripCjkAsciiSpacing('最近 7 天'), '最近7天');
check('去空格：多段中文与数字交替', stripCjkAsciiSpacing('更新于 12 月 3 日'), '更新于12月3日');
check('去空格：复合耗时', stripCjkAsciiSpacing('工作了 2 分 47 秒'), '工作了2分47秒');
check('去空格：步骤计数', stripCjkAsciiSpacing('第 1 步，共 2 步'), '第1步，共2步');

// 2. 纯函数边界测试：必须保留的 4 类空格
check('保留：斜杠命令前缀空格', stripCjkAsciiSpacing('输入 /browser 来调用'), '输入 /browser来调用');
check('保留：点文件前缀空格', stripCjkAsciiSpacing('允许智能体访问 .gitignore 忽略的文件'), '允许智能体访问 .gitignore忽略的文件');
check('保留：艾特与冒号后缀空格', stripCjkAsciiSpacing('即可使用 @drive: 搜索文件'), '即可使用 @drive: 搜索文件');
check('保留：百分号后接汉字', stripCjkAsciiSpacing('100.0% 的自定义额度可用。'), '100.0% 的自定义额度可用。');
check('保留：加号后缀接汉字', stripCjkAsciiSpacing('配备 600,000+ 真实应用与 325+ 个连接器'), '配备600,000+ 真实应用与325+ 个连接器');
check('保留：反引号行内代码两侧空格', stripCjkAsciiSpacing('你可以使用 `/goal` 命令来……'), '你可以使用 `/goal` 命令来……');
check('保留：半角分隔符、破折号与运算符空格', stripCjkAsciiSpacing('远程 - SSH / 工作区 + 工作树 / 等待批准 — 点击重试'), '远程 - SSH / 工作区 + 工作树 / 等待批准 — 点击重试');
check('保留：全角间隔号两侧空格（仍移除中西文手动空格）', stripCjkAsciiSpacing('旁白视图 · AI 生成 / 由 Gemini Live 提供支持 · / · 已验证'), '旁白视图 · AI生成 / 由Gemini Live提供支持 · / · 已验证');
check('保留：数字与西文单位间空格', stripCjkAsciiSpacing('图片超过 20 MB 上限，且 view.json 超过 64 KB'), '图片超过20 MB上限，且view.json超过64 KB');
check('保留：中文动作前缀与中文任务名间的空格', stripCjkAsciiSpacing('正在运行 采集 Gemini、账号'), '正在运行 采集Gemini、账号');

// 3. 打包态注入引擎沙箱运行测试（静态词典 + 动态规则 + 缓存幂等 + 原文保护）
const packedInjection = buildPackedDomTranslatorInjection();
check('打包态注入脚本开启打包紧凑开关', packedInjection.includes(PACK_COMPACT_FLAG_ON), true);

const sandbox = {
  globalThis: {},
  console,
  setTimeout: () => 0,
  clearTimeout: () => {},
  queueMicrotask: (fn) => fn(),
  requestAnimationFrame: (fn) => fn(),
  Node: { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_FRAGMENT_NODE: 11 },
  Element: { prototype: {} },
  HTMLElement: function HTMLElement() {},
  ShadowRoot: function ShadowRoot() {},
  MutationObserver: class {
    observe() {}
    disconnect() {}
  },
  document: {
    readyState: 'complete',
    body: null,
    documentElement: { lang: 'en' },
    addEventListener: () => {},
    querySelectorAll: () => [],
  },
  window: {
    addEventListener: () => {},
    getComputedStyle: () => ({ position: 'static', display: 'block', visibility: 'visible' }),
  },
  history: { pushState: () => {}, replaceState: () => {} },
};
sandbox.globalThis = sandbox;
const exportSnippet = packedInjection.replace(
  /(\}\)\(\);\s*\/\/ Antigravity 2\.0 Chinese Localization Engine End\s*)$/,
  'globalThis.__packedTranslateString = translateString;\nglobalThis.__packedTranslateNode = translateNode;\nglobalThis.__packedTranslateTextNode = translateTextNode;\nglobalThis.__packedShouldSkipNode = shouldSkipNode;\nglobalThis.__packedTranslateProtectedUiAriaAttr = translateProtectedUiAriaAttr;\n$1'
);
vm.createContext(sandbox);
vm.runInContext(exportSnippet, sandbox);
const translatePacked = sandbox.__packedTranslateString;
const translatePackedNode = sandbox.__packedTranslateNode;
const translatePackedTextNode = sandbox.__packedTranslateTextNode;
const shouldSkipPackedNode = sandbox.__packedShouldSkipNode;
const translateProtectedUiAriaAttrPacked = sandbox.__packedTranslateProtectedUiAriaAttr;

check('打包态静态词典：Connect to WSL', translatePacked('Connect to WSL'), '连接到WSL');
check('打包态静态词典：Sign in with Google', translatePacked('Sign in with Google'), '使用Google账号登录');
check('打包态静态词典：Image exceeds the 20 MB maximum size', translatePacked('Image exceeds the 20 MB maximum size'), '图片超过20 MB上限');
check('打包态动态规则：Worked for 2m 47s', translatePacked('Worked for 2m 47s'), '工作了2分47秒');
check('打包态动态规则：Waiting for 30s timer, 9s left', translatePacked('Waiting for 30s timer, 9s left'), '正在等待30秒定时器，剩余9秒');
check('打包态动态规则：Waiting for 2 timers, 3 subagents/tasks running, 1 blocked', translatePacked('Waiting for 2 timers, 3 subagents/tasks running, 1 blocked'), '正在等待2个定时器，3个子智能体与任务正在运行，1项等待处理');
check('打包态动态规则：Running for 12m 30s', translatePacked('Running for 12m 30s'), '已运行12分30秒');
check('打包态动态规则：Thinking for 12s…', translatePacked('Thinking for 12s…'), '正在思考12秒……');
check('打包态动态规则：Started 3 subagents', translatePacked('Started 3 subagents'), '已启动3个子智能体');
check('打包态动态规则：2 tools disabled', translatePacked('2 tools disabled'), '已禁用2个工具');
check('打包态动态规则：Flash · This computer · Same conversation', translatePacked('Flash · This computer · Same conversation'), 'Flash · 本机 · 同一对话');
check('打包态静态词典：保留全角间隔号两侧空格', translatePacked('Signed in here · Available in Chrome'), '已在此处登录 · Chrome中可用');
check('打包态静态词典：保留前置间隔号空格', translatePacked('· verified'), '· 已验证');
check('打包态动态规则：破折号 — 保留两侧空格', translatePacked('Working — restore split view'), '正在工作 — 恢复分屏视图');
check('打包态动态规则：Next run on December 10 around 9:00 AM GMT+8', translatePacked('Next run on December 10 around 9:00 AM GMT+8'), '下次运行：12月10日09:00左右（GMT+8）');

// 3a. 打包态中文全角标点规范化（半角冒号、成对括号、弯引号与命令参数保护）
check('打包态标点：Ran command 半角冒号转全角且保留命令内直引号', translatePacked('Ran command: echo "a: b"'), '已运行命令：echo "a: b"');
check('打包态标点：Running command 半角冒号转全角', translatePacked('Running command: npm test'), '正在运行命令：npm test');
check('打包态标点：Ran 命令: 半角冒号转全角', translatePacked('Ran 命令: git status'), '已运行命令：git status');
check('打包态标点：Used MCP tool 半角冒号转全角', translatePacked('Used MCP tool: read_file'), '调用MCP工具：read_file');
check('打包态标点：Used tool 半角冒号转全角', translatePacked('Used tool: grep'), '调用工具：grep');
check('打包态标点：Generated image 半角冒号转全角', translatePacked('Generated image: banner.png'), '生成图像：banner.png');
check('打包态标点：Browser task 半角冒号转全角', translatePacked('Browser task: check status'), '浏览器任务：check status');
check('打包态标点：Opened browser 半角冒号转全角', translatePacked('Opened browser: https://example.com'), '已打开浏览器：https://example.com');
check('打包态标点：Read URL 半角冒号转全角', translatePacked('Read URL: https://example.com/a:b'), '读取URL：https://example.com/a:b');
check('打包态标点：Searched web 半角冒号转全角', translatePacked('Searched web: antigravity'), '网页搜索：antigravity');
check('打包态标点：Invoked subagent 半角冒号转全角并翻译内置子智能体名', translatePacked('Invoked subagent: research'), '调用子智能体：研究');
check('打包态标点：Searched for files 半角冒号转全角', translatePacked('Searched for files: *.js'), '搜索文件：*.js');
check('打包态标点：Searched for 冒号与直引号均转全角', translatePacked('Searched for "foo"'), '搜索：“foo”');
check('打包态标点：Code search 半角冒号转全角', translatePacked('Code search: translateString'), '代码搜索：translateString');
check('打包态标点：Internal search 半角冒号转全角', translatePacked('Internal search: quota'), '内部搜索：quota');
check('打包态标点：Listed directory 半角冒号转全角', translatePacked('Listed directory src/'), '列出目录：src/');
check('打包态标点：Select model current 半角冒号转全角', translatePacked('Select model, current: Gemini 4'), '选择模型，当前为：Gemini 4');
check('打包态标点：Opens external link 半角冒号转全角', translatePacked('Opens external link: https://example.com'), '打开外部链接：https://example.com');
check('打包态标点：Setting up WSL 半角冒号转全角', translatePacked('Setting up WSL: Ubuntu (Not running)'), '正在配置WSL：Ubuntu（未运行）');
check('打包态标点：Edited 文件增删统计转全角括号', translatePacked('Edited app.js +10 -2'), '编辑app.js（+10 -2）');
check('打包态标点：表情回应计数转全角括号', translatePacked('👍 (3), click to remove your reaction'), '👍（3），点击移除你的回应');
check('打包态标点：单节点 Send all (3) 转全角括号', translatePacked('Send all (3)'), '全部发送（3）');
check('打包态标点：单节点 Generation Steps (5) 转全角括号', translatePacked('Generation Steps (5)'), '生成步骤（5）');

// 3a2. 全前端审计补漏（子智能体步骤条、工具渲染器、上下文窗口、状态尾注与防误译）
check('全前端补漏：独立 Started', translatePacked('Started'), '已启动');
check('全前端补漏：子智能体单行 Started + 中文角色名', translatePacked('Started 本次改动全面审查员'), '已启动本次改动全面审查员');
check('全前端补漏：子智能体单行 Starting Browser Use', translatePacked('Starting Browser Use'), '正在启动浏览器操作');
check('全前端补漏：子智能体发消息 Messaged', translatePacked('Messaged 代码审查员'), '已向代码审查员发送消息');
check('全前端补漏：防止 Started 误译英文长句', translatePacked('Started the server on port 3000.'), 'Started the server on port 3000.');
check('全前端补漏：侧边提问来源 Started during', translatePacked('Started during “代码审查”. Show in main conversation'), '在“代码审查”期间发起。在主对话中查看');
check('全前端补漏：后台静默工作横幅', translatePacked('2 agents are working quietly in the background. Anything that needs your input will show up here.'), '2个智能体正在后台静默运行。任何需要你确认的内容都会显示在这里。');
check('全前端补漏：提问卡片 Asking / Asked / Question X of Y', [translatePacked('Asking'), translatePacked('Asked'), translatePacked('Question 2 of 5')], ['正在提问', '已提问', '第2 / 5个问题']);
check('全前端补漏：检查点范围与意图', translatePacked('Checkpoint #2 (Steps 3–8) (Intent Only)'), '检查点 #2（步骤3～8）（仅意图）');
check('全前端补漏：上下文窗口占用百分比', translatePacked('Context window 68% full'), '上下文窗口已使用68%');
check('全前端补漏：浏览器按键与点击步骤', [translatePacked('Clicked element "Submit"'), translatePacked("Typed 'hello' in Browser")], ['已点击元素“Submit”', '已在浏览器中输入“hello”']);
check('全前端补漏：终端与资源步骤前缀', [translatePacked('Reading terminal:'), translatePacked('Read resource: '), translatePacked('List resources: ')], ['正在读取终端：', '读取资源：', '列出资源：']);
check('全前端补漏：文件变更与行变更统计', [translatePacked('3 Files With Changes'), translatePacked('12 lines added, 4 lines removed')], ['3个已更改文件', '新增12行，删除4行']);
check('全前端补漏：状态尾注 (disabled by admin)', translatePacked('GitHub MCP (disabled by admin)'), 'GitHub MCP（已被管理员禁用）');
check('全前端补漏：高频按钮与加载提示', [translatePacked('Add env secret'), translatePacked('Browse Connectors'), translatePacked('Checking...')], ['添加环境变量机密', '浏览连接器', '正在检查……']);
check('全前端补漏：智能体通信标题 Message from Parent Agent 与动态角色', [translatePacked('Message from Parent Agent'), translatePacked('Message from 本次改动全面审查员'), translatePacked('Message from @worker-1'), translatePacked('Message from Designer (image-generator)')], ['来自父智能体的消息', '来自本次改动全面审查员的消息', '来自 @worker-1的消息', '来自Designer（图像生成器）的消息']);
check('全前端补漏：子智能体中断与拒绝步骤标题', [translatePacked('Interrupted 本次改动全面审查员'), translatePacked('Rejected Browser Use')], ['已中断本次改动全面审查员', '已拒绝浏览器操作']);
check('全前端补漏：v2.39.0 新增文案与动态规则', [translatePacked('Available plans'), translatePacked('Enlarged media: demo.png'), translatePacked('No automations match “daily”.'), translatePacked('Generating with Gemini 🍌')], ['可用方案', '放大查看的媒体：demo.png', '未找到与“daily”匹配的自动化任务。', '正在使用Gemini生成 🍌']);
check('v2.40.0 审查修复：Extra 统一译为极高且支持三段/连字符 IANA 时区', [translatePacked('Low–Extra'), translatePacked('Gemini 3.1 Pro · Extra'), translatePacked('No connectors match “drive”'), translatePacked('Daily at 9:00 AM America/Argentina/Buenos_Aires')], ['低–极高', 'Gemini 3.1 Pro · 极高', '未找到与“drive”匹配的连接器', '每天09:00 America/Argentina/Buenos_Aires']);

// 3b. 打包态 DOM 节点级全角间隔号保留两侧空格（独立 " · " / 首尾残留 / 未译 UI 标签，且跳过受保护代码区）
const mkDomText = (v) => ({ nodeType: 3, nodeValue: v, parentElement: null });
const mkDomEl = (tag, kids, attrs = {}) => {
  const el = {
    nodeType: 1,
    tagName: tag,
    childNodes: kids,
    firstChild: kids[0] || null,
    parentElement: null,
    classList: { contains: () => false },
    className: '',
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
    setAttribute: (k, v) => { attrs[k] = v; },
    get textContent() {
      return (el.childNodes || []).map((c) => (c.nodeType === 3 ? (c.nodeValue || '') : (c.textContent || ''))).join('');
    },
    closest: () => null,
  };
  kids.forEach((c) => { c.parentElement = el; });
  return el;
};
const sepNode = mkDomText(' · ');
const leadSepNode = mkDomText('· ');
const tailSpNode = mkDomText('Powered by Gemini Live · ');
const rawModelNode = mkDomText('Orchestrator · Gemini 4 Neon High');
const uiSpan = mkDomEl('SPAN', [sepNode, leadSepNode, tailSpNode, rawModelNode], { title: 'v2.38.0 · stable' });
translatePackedNode(uiSpan);
check('打包态 DOM：独立 " · " 分隔符节点保留空格', sepNode.nodeValue, ' · ');
check('打包态 DOM：独立 "· " 分隔符节点保留空格', leadSepNode.nodeValue, '· ');
check('打包态 DOM：带间隔号译文保留间隔号两侧空格', tailSpNode.nodeValue, '由Gemini Live提供支持 · ');
check('打包态 DOM：未译纯英文 UI 标签保留间隔号空格', rawModelNode.nodeValue, 'Orchestrator · Gemini 4 Neon High');
check('打包态 DOM：元素属性 title 保留间隔号空格', uiSpan.getAttribute('title'), 'v2.38.0 · stable');

const codeNode = mkDomText('A · B');
const codeEl = mkDomEl('CODE', [codeNode]);
translatePackedNode(codeEl);
check('打包态 DOM：受保护 <code> 内 " · " 原样保留不被改动', codeNode.nodeValue, 'A · B');

// 3c. 打包态三段文本节点拆分括号成对转为中文全角括号
const splitShowAllBtn = mkDomEl('BUTTON', [mkDomText('Show all ('), mkDomText('12'), mkDomText(')')]);
translatePackedNode(splitShowAllBtn);
check('打包态 DOM 三段括号：Show all (12)', splitShowAllBtn.childNodes.map((n) => n.nodeValue).join(''), '显示全部（12）');

const splitGenSteps = mkDomEl('DIV', [mkDomText('Generation Steps ('), mkDomText('4'), mkDomText(')')]);
translatePackedNode(splitGenSteps);
check('打包态 DOM 三段括号：Generation Steps (4)', splitGenSteps.childNodes.map((n) => n.nodeValue).join(''), '生成步骤（4）');

const splitHiddenBtn = mkDomEl('BUTTON', [mkDomText('Show all ('), mkDomText('3'), mkDomText(' hidden)')]);
translatePackedNode(splitHiddenBtn);
check('打包态 DOM 三段括号：Show all (3 hidden)', splitHiddenBtn.childNodes.map((n) => n.nodeValue).join(''), '显示全部（3个已隐藏）');

const splitResetBtn = mkDomEl('BUTTON', [mkDomText('Reset ('), mkDomText('5'), mkDomText(' cleared)')]);
translatePackedNode(splitResetBtn);
check('打包态 DOM 三段括号：Reset (5 cleared)', splitResetBtn.childNodes.map((n) => n.nodeValue).join(''), '重置（5项已清除）');

const splitRestoreBtn = mkDomEl('BUTTON', [mkDomText('Restore '), mkDomText('5'), mkDomText(' cleared')]);
translatePackedNode(splitRestoreBtn);
check('打包态 DOM 三段文本：Restore 5 cleared', splitRestoreBtn.childNodes.map((n) => n.nodeValue).join(''), '恢复已清除的5项');

const splitHideNonAdmin = mkDomEl('BUTTON', [mkDomText('Hide non-admin ('), mkDomText('4'), mkDomText(')')]);
translatePackedNode(splitHideNonAdmin);
check('打包态 DOM 三段括号：Hide non-admin (4)', splitHideNonAdmin.childNodes.map((n) => n.nodeValue).join(''), '隐藏非管理员（4）');

const splitSubagentsSpan = mkDomEl('SPAN', [mkDomText('3'), mkDomText(' subagents')]);
translatePackedNode(splitSubagentsSpan);
check('打包态 DOM 两段计数：3 subagents', splitSubagentsSpan.childNodes.map((n) => n.nodeValue).join(''), '3个子智能体');

const splitSubagentParen = mkDomEl('SPAN', [mkDomText('('), mkDomText('2'), mkDomText(' subagent'), mkDomText('s'), mkDomText(')')]);
translatePackedNode(splitSubagentParen);
check('打包态 DOM 五段计数：(2 subagents)', splitSubagentParen.childNodes.map((n) => n.nodeValue).join(''), '（2个子智能体）');

const splitQuestionsSpan = mkDomEl('SPAN', [mkDomText('3'), mkDomText(' question'), mkDomText('s')]);
translatePackedNode(splitQuestionsSpan);
check('打包态 DOM 三段计数：3 questions', splitQuestionsSpan.childNodes.map((n) => n.nodeValue).join(''), '3个问题');

const splitResultsDiv = mkDomEl('DIV', [mkDomText('4'), mkDomText(' result'), mkDomText('s')]);
translatePackedNode(splitResultsDiv);
check('打包态 DOM 三段计数：4 results', splitResultsDiv.childNodes.map((n) => n.nodeValue).join(''), '4条结果');

const splitTextResSpan = mkDomEl('SPAN', [mkDomText('2'), mkDomText(' '), mkDomText('text resources')]);
translatePackedNode(splitTextResSpan);
check('打包态 DOM 三段计数：2 text resources', splitTextResSpan.childNodes.map((n) => n.nodeValue).join(''), '2个文本资源');

// 3c-2. 用户消息气泡受保护区内的官方评论胶囊（Commented on: + 1 Comment）与审批继续气泡（Proceeded with，产物文件名保持原样）
const mkRichEl = (tagName, kids = [], attrs = {}, classes = []) => {
  const classSet = new Set(classes);
  const el = {
    nodeType: 1,
    tagName,
    childNodes: kids,
    firstChild: kids[0] || null,
    parentElement: null,
    nextElementSibling: null,
    previousElementSibling: null,
    childElementCount: kids.filter((c) => c.nodeType === 1).length,
    className: classes.join(' '),
    classList: { contains: (c) => classSet.has(c) },
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    hasAttribute: (k) => Object.prototype.hasOwnProperty.call(attrs, k),
    setAttribute: (k, v) => { attrs[k] = v; },
    get textContent() {
      return (el.childNodes || []).map((c) => (c.nodeType === 3 ? (c.nodeValue || '') : (c.textContent || ''))).join('');
    },
    matches(sel) {
      return sel.split(',').map((s) => s.trim()).some((part) => {
        if (!part) return false;
        let rest = part;
        const tagM = rest.match(/^([a-zA-Z0-9_-]+)/);
        if (tagM) {
          if (el.tagName.toUpperCase() !== tagM[1].toUpperCase()) return false;
          rest = rest.slice(tagM[1].length);
        }
        const clsMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
        for (const cm of clsMatches) {
          if (!classSet.has(cm[1])) return false;
        }
        const attrMatches = [...rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
        for (const am of attrMatches) {
          if (!el.hasAttribute(am[1])) return false;
          if (am[2] !== undefined && el.getAttribute(am[1]) !== am[2]) return false;
        }
        return true;
      });
    },
    closest(sel) {
      let cur = el;
      while (cur) {
        if (cur.matches && cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentElement;
      }
      return false;
    },
  };
  let prevEl = null;
  kids.forEach((c) => {
    c.parentElement = el;
    if (c.nodeType === 1) {
      c.previousElementSibling = prevEl;
      if (prevEl) prevEl.nextElementSibling = c;
      prevEl = c;
    }
  });
  return el;
};

// 场景 A：user-message-content 内的 Commented on: + 1 Comment 胶囊（整体挂载穿透）与用户手打正文隔离
const commentedOnT0 = mkDomText('Commented on:');
const commentedOnT1 = mkDomText(' ');
const commentedOnSpan = mkRichEl('SPAN', [commentedOnT0, commentedOnT1], {}, ['text-secondary-foreground']);
const commentCountText = mkDomText('1 Comment');
const commentCountSpan = mkRichEl('SPAN', [commentCountText], { 'data-testid': 'comment-pill-count', 'data-count': '1' });
const commentPillBtn = mkRichEl('BUTTON', [commentCountSpan], { 'data-testid': 'comment-pill', 'data-count': '1', 'data-quotable-inline': 'true' });
const commentRowDiv = mkRichEl('DIV', [commentedOnSpan, commentPillBtn], {}, ['flex', 'items-center', 'gap-2']);
const userTypedFakeComment = mkDomText('Commented on: 1 Comment');
const userTypedSpan = mkRichEl('SPAN', [userTypedFakeComment]);
const userTypedAlone = mkDomText('Commented on:');
const userTypedAloneSpan = mkRichEl('SPAN', [userTypedAlone]);
const userMsgContentDiv = mkRichEl('DIV', [commentRowDiv, userTypedSpan, userTypedAloneSpan], { 'data-testid': 'user-message-content' });
const userBubbleDiv = mkRichEl('DIV', [userMsgContentDiv], { 'data-testid': 'user-message-bubble' }, ['agy-user-bubble']);
const userStepDiv = mkRichEl('DIV', [userBubbleDiv], { 'data-testid': 'user-input-step' }, ['group/user-input-step']);
translatePackedNode(userStepDiv);
check('用户消息气泡评论标签穿透：Commented on:', commentedOnT0.nodeValue, '已评论：');
check('用户消息气泡评论胶囊穿透：1 Comment', commentCountText.nodeValue, '1条评论');
check('用户手打正文严格隔离：Commented on: 1 Comment', userTypedFakeComment.nodeValue, 'Commented on: 1 Comment');
check('用户手打孤立标签严格隔离：Commented on:', userTypedAlone.nodeValue, 'Commented on:');

// 场景 B：审批继续气泡（Ctd）Proceeded with 穿透，而对应实际文件名的产物胶囊 Learning Proposal 与工作区普通文件均保持英文原样
const proceededText = mkDomText('Proceeded with');
const proceededSpan = mkRichEl('SPAN', [proceededText]);
const artifactTitleText = mkDomText('Learning Proposal');
const artifactInnerSpan = mkRichEl('SPAN', [artifactTitleText]);
const artifactWrapSpan = mkRichEl('SPAN', [artifactInnerSpan]);
const artifactPillBtn = mkRichEl(
  'BUTTON',
  [artifactWrapSpan],
  { 'data-uri': 'file:///C:/Users/speec/.gemini/antigravity/brain/027a5734/learning_proposal.md', 'data-quotable-inline': 'true' }
);
const normalFileText = mkDomText('Implementation Plan');
const normalFileInnerSpan = mkRichEl('SPAN', [normalFileText]);
const normalFilePillBtn = mkRichEl(
  'BUTTON',
  [normalFileInnerSpan],
  { 'data-uri': 'file:///D:/Projects/demo/implementation_plan.md', 'data-quotable-inline': 'true' }
);
const ctdRowDiv = mkRichEl('DIV', [mkRichEl('SVG'), proceededSpan, artifactPillBtn, normalFilePillBtn], {}, ['flex']);
const ctdBubbleDiv = mkRichEl('DIV', [ctdRowDiv], {}, ['agy-user-bubble']);
const ctdStepDiv = mkRichEl('DIV', [ctdBubbleDiv], { 'data-testid': 'user-input-step' }, ['group/user-input-step']);
translatePackedNode(ctdStepDiv);
check('审批继续气泡穿透：Proceeded with', proceededText.nodeValue, '已继续处理');
check('审批继续产物文件名胶囊保持原样：Learning Proposal', artifactTitleText.nodeValue, 'Learning Proposal');
check('审批继续普通工作区文件严格隔离', normalFileText.nodeValue, 'Implementation Plan');
check('评论弹窗新增词条：Edit comment', translatePacked('Edit comment'), '编辑评论');
check('评论弹窗新增词条：Add Comment', translatePacked('Add Comment'), '添加评论');
check('对应实际文件名的产物标题保持原样：Learning Proposal', translatePacked('Learning Proposal'), 'Learning Proposal');
check('内置产物新增词条：Scratchpad', translatePacked('Scratchpad'), '草稿本');

// 场景 C：用户消息媒体附件与音频按钮穿透（严格隔离自定义文件名）
const clickToLoadText = mkDomText('Click to load');
const clickToLoadSpan = mkRichEl('SPAN', [clickToLoadText]);
const pausedMediaBtn = mkRichEl('BUTTON', [clickToLoadSpan], { 'aria-label': 'Click to load' });
const viewImgBtn = mkRichEl('BUTTON', [], { 'aria-label': 'View image attachment 2' });
const customFileBtn = mkRichEl('BUTTON', [mkRichEl('SPAN', [mkDomText('Done')])], { 'aria-label': 'Done.png' });
const mediaScrollDiv = mkRichEl('DIV', [pausedMediaBtn, viewImgBtn, customFileBtn], { 'data-testid': 'user-message-media-scroll' });
const audioPlayBtn = mkRichEl('BUTTON', [], { 'aria-label': 'Play' });
const audioRemoveBtn = mkRichEl('BUTTON', [], { 'aria-label': 'Remove audio' });
const audioDisplayDiv = mkRichEl('DIV', [audioPlayBtn, audioRemoveBtn], { 'data-testid': 'user-message-audio-display' });
const mediaUserStepDiv = mkRichEl('DIV', [mediaScrollDiv, audioDisplayDiv], { 'data-testid': 'user-input-step' }, ['group/user-input-step']);
translatePackedNode(mediaUserStepDiv);
check('用户媒体暂停占位文案穿透：Click to load', clickToLoadText.nodeValue, '点击加载');
check('用户媒体暂停按钮 aria-label 穿透：Click to load', pausedMediaBtn.getAttribute('aria-label'), '点击加载');
check('用户媒体附件按钮 aria-label 穿透：View image attachment 2', viewImgBtn.getAttribute('aria-label'), '查看图片附件2');
check('用户自定义附件文件名严格隔离', customFileBtn.getAttribute('aria-label'), 'Done.png');
check('用户音频播放按钮 aria-label 穿透：Play', audioPlayBtn.getAttribute('aria-label'), '播放');
check('用户音频移除按钮 aria-label 穿透：Remove audio', audioRemoveBtn.getAttribute('aria-label'), '移除音频');

// 场景 D：AI 回复 [data-markdown-root] 内代码块顶栏、内联小部件与内嵌插件/凭据卡片穿透（正文严格隔离）
const mdBodySettingsText = mkDomText('Settings');
const mdBodyP = mkRichEl('P', [mdBodySettingsText]);
const mdLangText = mkDomText('python');
const mdLangDiv = mkRichEl('DIV', [mdLangText]);
const mdPreviewText = mkDomText('Preview');
const mdPreviewBtn = mkRichEl('BUTTON', [mdPreviewText], { 'data-testid': 'code-block-preview-button' });
const mdRawText = mkDomText('Raw');
const mdRawBtn = mkRichEl('BUTTON', [mdRawText], { 'data-testid': 'code-block-raw-button' });
const mdToggleDiv = mkRichEl('DIV', [mdPreviewBtn, mdRawBtn], { 'data-testid': 'code-block-preview-toggle', 'aria-label': 'Markdown view mode' });
const mdCopyBtn = mkRichEl('BUTTON', [], { 'aria-label': 'Copy code' });
const mdTermBtn = mkRichEl('BUTTON', [], { 'aria-label': 'Insert in terminal' });
const mdCodeSurface = mkRichEl('DIV', [mdLangDiv, mdToggleDiv, mdCopyBtn, mdTermBtn], {}, ['md-code-surface']);
const mdEmbedOpenBtn = mkRichEl('BUTTON', [], { 'data-testid': 'agent-embed-open-button', 'aria-label': 'Open in tab' });
const mdEmbedFileText = mkDomText('Settings');
const mdEmbedDisabledText = mkDomText('Preview disabled (experiment off)');
const mdEmbedSrcText = mkDomText('Open Source Code');
const mdEmbedFallback = mkRichEl('DIV', [
  mkRichEl('SPAN', [mdEmbedFileText]),
  mkRichEl('SPAN', [mdEmbedDisabledText]),
  mkRichEl('A', [mdEmbedSrcText]),
], { 'data-testid': 'agent-embed-fallback' });
const mdPluginFallbackPrefix = mkDomText('Suggested plugin:');
const mdPluginFallbackCode = mkDomText('Settings');
const mdPluginFallback = mkRichEl('SPAN', [
  mdPluginFallbackPrefix,
  mkDomText(' '),
  mkRichEl('CODE', [mdPluginFallbackCode]),
], { 'data-testid': 'plugin-card-fallback' });
const mdCredActionText = mkDomText('Configure');
const mdCredActionBtn = mkRichEl('BUTTON', [mdCredActionText], { 'data-testid': 'chat-credential-card-action' });
const mdPluginCardBadge = mkDomText('Local only');
const mdPluginCardUnavail = mkDomText("Couldn't load the suggested plugin.");
const mdPluginCard = mkRichEl('DIV', [mkRichEl('SPAN', [mdPluginCardBadge])], { 'data-testid': 'plugin-suggestion-card' });
const mdPluginUnavailDiv = mkRichEl('DIV', [mdPluginCardUnavail], { 'data-testid': 'plugin-suggestion-card-unavailable' });
const mdRootDiv = mkRichEl('DIV', [
  mdBodyP, mdCodeSurface, mdEmbedOpenBtn, mdEmbedFallback, mdPluginFallback, mdCredActionBtn, mdPluginCard, mdPluginUnavailDiv,
], { 'data-markdown-root': '' });
translatePackedNode(mdRootDiv);
check('Markdown 正文段落严格隔离：Settings', mdBodySettingsText.nodeValue, 'Settings');
check('Markdown 代码块语言名严格隔离：python', mdLangText.nodeValue, 'python');
check('Markdown 代码块顶栏穿透：Preview', mdPreviewText.nodeValue, '预览');
check('Markdown 代码块顶栏穿透：Raw -> 源码', mdRawText.nodeValue, '源码');
check('Markdown 代码块视图模式 aria-label 穿透', mdToggleDiv.getAttribute('aria-label'), 'Markdown视图模式');
check('Markdown 代码块复制按钮 aria-label 穿透', mdCopyBtn.getAttribute('aria-label'), '复制代码');
check('Markdown 代码块终端按钮 aria-label 穿透', mdTermBtn.getAttribute('aria-label'), '插入到终端');
check('Markdown 内联小部件打开按钮穿透', mdEmbedOpenBtn.getAttribute('aria-label'), '在标签页中打开');
check('Markdown 内联小部件降级文件名严格隔离', mdEmbedFileText.nodeValue, 'Settings');
check('Markdown 内联小部件降级提示穿透', mdEmbedDisabledText.nodeValue, '预览已禁用（实验开关未开启）');
check('Markdown 内联小部件打开源代码穿透', mdEmbedSrcText.nodeValue, '打开源代码');
check('Markdown 插件降级前缀穿透', mdPluginFallbackPrefix.nodeValue, '推荐插件：');
check('Markdown 插件降级 code 严格隔离', mdPluginFallbackCode.nodeValue, 'Settings');
check('Markdown 凭据卡片按钮穿透', mdCredActionText.nodeValue, '配置');
check('Markdown 插件建议卡片徽章穿透', mdPluginCardBadge.nodeValue, '仅限本地');
check('Markdown 插件建议卡片不可用提示穿透', mdPluginCardUnavail.nodeValue, '无法加载推荐的插件。');

// 场景 E：拆段组合句（图像生成三段消息头 & Wait for 5s）
const imgDelightPrefix = mkDomText('Message from (');
const imgDelightTagText = mkDomText('image-generator');
const imgDelightTagSpan = mkRichEl('SPAN', [imgDelightTagText], { 'data-testid': 'image-gen-delight-msg-tag' });
const imgDelightSuffix = mkDomText(')');
const imgDelightTitle = mkRichEl('SPAN', [imgDelightPrefix, imgDelightTagSpan, imgDelightSuffix]);
translatePackedNode(imgDelightTitle);
check('拆段图像生成消息头：Message from (image-generator)', imgDelightPrefix.nodeValue + imgDelightTagText.nodeValue + imgDelightSuffix.nodeValue, '来自图像生成器的消息');

const imgDelightRolePrefix = mkDomText('Message from Designer (');
const imgDelightRoleTag = mkDomText('image-generator');
const imgDelightRoleSpan = mkRichEl('SPAN', [imgDelightRoleTag], { 'data-testid': 'image-gen-delight-msg-tag' });
const imgDelightRoleSuffix = mkDomText(')');
const imgDelightRoleTitle = mkRichEl('SPAN', [imgDelightRolePrefix, imgDelightRoleSpan, imgDelightRoleSuffix]);
translatePackedNode(imgDelightRoleTitle);
check('拆段具名角色图像生成消息头', imgDelightRolePrefix.nodeValue + imgDelightRoleTag.nodeValue + imgDelightRoleSuffix.nodeValue, '来自Designer（图像生成器）的消息');

const waitPrefix = mkDomText('Wait for');
const waitSpace = mkDomText(' ');
const waitNum = mkDomText('5');
const waitUnit = mkDomText('s');
const waitTitle = mkRichEl('SPAN', [waitPrefix, waitSpace, mkRichEl('SPAN', [waitNum, waitUnit])]);
translatePackedNode(waitTitle);
check('拆段等待步骤标题：Wait for 5s', waitPrefix.nodeValue + waitSpace.nodeValue + waitNum.nodeValue + waitUnit.nodeValue, '等待5秒');

// 场景 F：新增高频动态模板与静态词条
check('侧边提问复合计数条：1 Help · 2 Side Questions', translatePacked('1 Help · 2 Side Questions'), '1条帮助 · 2个侧边提问');
check('侧边提问计数：3 Side Questions', translatePacked('3 Side Questions'), '3个侧边提问');
check('侧边提问提示：View 1 help and 2 side questions', translatePacked('View 1 help and 2 side questions'), '查看1条帮助和2个侧边提问');
check('折叠步骤计数：(5 steps)', translatePacked('(5 steps)'), '（5步）');
check('折叠跳过标记：(skipped)', translatePacked('(skipped)'), '（已跳过）');
check('未解决计数：2 unresolved', translatePacked('2 unresolved'), '2条未解决');
check('站点计数：3 sites', translatePacked('3 sites'), '3个站点');
check('附件汇总：2 attachment(s)', translatePacked('2 attachment(s)'), '2个附件');
check('图片附件复数：3 image attachments', translatePacked('3 image attachments'), '3张图片附件');
check('附件上限：Maximum 10 attachments reached', translatePacked('Maximum 10 attachments reached'), '已达最大附件数量上限（10个）');
check('评论所在文件：2 comments in app.js', translatePacked('2 comments in app.js'), 'app.js中有2条评论');
check('归档分组标签：Conversations (Archived)', translatePacked('Conversations (Archived)'), '对话（已归档）');
check('查看文件冒号行号：Viewed src/app.js:10-20', translatePacked('Viewed src/app.js:10-20'), '已查看src/app.js:10-20');
check('等待批准运行命令', translatePacked('Waiting for approval to run command: npm test'), '正在等待批准运行命令：npm test');
check('PDF 跳页提示：Go to page 3', translatePacked('Go to page 3'), '跳转到第3页');
check('PDF 批注提示：Highlight annotation on page 3', translatePacked('Highlight annotation on page 3'), '第3页上的高亮批注');
check('PDF 滚动定位：Scroll to: Highlight on page 3', translatePacked('Scroll to: Highlight on page 3'), '滚动到：第3页上的Highlight');
check('停止任务提示：Stopping 2 tasks', translatePacked('Stopping 2 tasks'), '正在停止2个任务');
check('智能体完成通知：Agent finished: Fix tests', translatePacked('Agent finished: Fix tests'), '智能体已完成：Fix tests');
check('事件筛选匹配：Matches 3 of 5 event types', translatePacked('Matches 3 of 5 event types'), '匹配3 / 5种事件类型');
check('上下文 Token 明细：System Prompt: 1,234 tokens', translatePacked('System Prompt: 1,234 tokens'), '系统提示词：1,234个Token');
check('登录通用提示：Sign in to GitHub', translatePacked('Sign in to GitHub'), '登录GitHub');
check('查看更多分类：See 5 more plugins', translatePacked('See 5 more plugins'), '查看其余5个插件');

// 场景 F2：v2.41.1 专项补漏（Explored artifact 组合、定时任务触发时间、research 等内置子智能体）
check('v2.41.1 补漏：Explored artifact, ran command 与同类产物组合', [
  translatePacked('Explored artifact, ran command'),
  translatePacked('Explored artifacts, ran commands, edited artifact'),
  translatePacked('Explored, ran command'),
  translatePacked('Exploring artifact, running command'),
  translatePacked('Explored 2 artifacts, ran 1 command'),
  translatePacked('Explored artifact'),
], [
  '已探索产物，已执行命令',
  '已探索产物、已执行命令、已编辑产物',
  '已探索，已执行命令',
  '正在探索产物，正在运行命令',
  '已探索2个产物，已执行1条命令',
  '已探索产物',
]);
check('v2.41.1 补漏：定时任务触发时间（12 小时转 24 小时、整点与跨周日期）', [
  translatePacked('Today 10:00 PM'),
  translatePacked('Today 10 PM'),
  translatePacked('Tomorrow 9:05 AM'),
  translatePacked('Yesterday 8 PM'),
  translatePacked('Mon 9:00 PM'),
  translatePacked('Dec 15, 9:00 PM'),
  translatePacked('Dec 15, 2026, 9:00 PM'),
  translatePacked('Next run today around 10:00 PM GMT+8'),
  translatePacked('Next run on December 15 around 9:00 PM'),
], [
  '今天22:00',
  '今天22:00',
  '明天09:05',
  '昨天20:00',
  '周一21:00',
  '12月15日21:00',
  '2026年12月15日21:00',
  '下次运行：今天22:00左右（GMT+8）',
  '下次运行：12月15日21:00左右',
]);
check('v2.41.1 补漏：research 等内置子智能体结构化提示与防误伤', [
  translatePacked('Open Subagent: 代码审查员 (research)'),
  translatePacked('Open Subagent: research'),
  translatePacked('Message from research'),
  translatePacked('Message from 代码审查员 (research)'),
  translatePacked('Started research'),
  translatePacked('research'),
], [
  '打开子智能体：代码审查员（研究）',
  '打开子智能体：研究',
  '来自研究子智能体的消息',
  '来自代码审查员（研究）的消息',
  '已启动研究子智能体',
  'research',
]);

// 场景 F2-DOM：自动化单元格/日程编辑器 & 子智能体专属 DOM 上下文精准翻译（且防正文误伤）
const autoNextDateSpan = mkRichEl('SPAN', [mkDomText('Dec 15, 2026')], { 'data-testid': 'automation-next-run' });
const autoNextMobSpan = mkRichEl('SPAN', [mkDomText('Next')]);
const autoNextWrap = mkRichEl('SPAN', [autoNextMobSpan, autoNextDateSpan]);
translatePackedNode(autoNextWrap);
check('v2.41.1 DOM：自动化列表超 7 天月日与移动端 Next 标签', [autoNextMobSpan.childNodes[0].nodeValue, autoNextDateSpan.childNodes[0].nodeValue], ['下次', '2026年12月15日']);

const schedTimeOpt = mkRichEl('DIV', [mkDomText('7:30 PM')], { 'data-testid': 'schedule-time-option' });
const schedDomOpt = mkRichEl('DIV', [mkDomText('1st')], { 'data-testid': 'schedule-day-of-month-option' });
const schedUnitOpt = mkRichEl('DIV', [mkDomText('hours')], { 'data-testid': 'schedule-custom-unit-option' });
const schedAtSpan = mkRichEl('SPAN', [mkDomText('at')]);
const schedEditor = mkRichEl('DIV', [schedAtSpan, schedTimeOpt, schedDomOpt, schedUnitOpt], { 'data-testid': 'automation-schedule-editor' });
translatePackedNode(schedEditor);
check('v2.41.1 DOM：自动化日程编辑器时间/序数/单位与连接词', [
  schedAtSpan.childNodes[0].nodeValue,
  schedTimeOpt.childNodes[0].nodeValue,
  schedDomOpt.childNodes[0].nodeValue,
  schedUnitOpt.childNodes[0].nodeValue,
], ['在', '19:30', '1日', '小时']);

const subHeaderResearch = mkRichEl('SPAN', [mkDomText('research')], { 'data-testid': 'subagent-tab-header-title', title: 'research' });
const subCardResearch = mkRichEl('SPAN', [mkDomText('research')], { 'data-testid': 'coordinator-card-title', title: 'research' });
const subCardCustom = mkRichEl('SPAN', [mkDomText('Settings')], { 'data-testid': 'coordinator-card-title', title: 'Settings' });
const subRefSpan = mkRichEl('SPAN', [mkDomText('research')]);
const subRefCard = mkRichEl('DIV', [subRefSpan], { role: 'button', 'aria-label': 'Open Subagent: research' }, ['group/agent-ref']);
const subPermBtn = mkRichEl('BUTTON', [mkDomText('Open research')], { 'data-testid': 'subagent-permission-source', 'aria-label': 'Open Subagent: research' });
const plainResearchP = mkRichEl('P', [mkDomText('research')]);
for (const el of [subHeaderResearch, subCardResearch, subCardCustom, subRefCard, subPermBtn, plainResearchP]) {
  translatePackedNode(el);
}
check('v2.41.1 DOM：research 子智能体专属上下文翻译与自定义/正文严格保护', [
  subHeaderResearch.childNodes[0].nodeValue,
  subHeaderResearch.getAttribute('title'),
  subCardResearch.childNodes[0].nodeValue,
  subCardResearch.getAttribute('title'),
  subCardCustom.childNodes[0].nodeValue,
  subCardCustom.getAttribute('title'),
  subRefSpan.childNodes[0].nodeValue,
  subRefCard.getAttribute('aria-label'),
  subPermBtn.childNodes[0].nodeValue,
  plainResearchP.childNodes[0].nodeValue,
], [
  '研究子智能体',
  '研究子智能体',
  '研究子智能体',
  '研究子智能体',
  'Settings',
  'Settings',
  '研究子智能体',
  '打开子智能体：研究',
  '打开研究子智能体',
  'research',
]);

// 场景 G：快捷键、远程 SSH、Cookie 导入与自动化启用动态模板
check('快捷键冲突提示（多命令自动中文化）', translatePacked('Conflict: also assigned to Accept Step, Select Sidebar Item 2'), '冲突：也已分配给接受步骤、选择侧边栏第2项');
const resetShortcutBtn = mkRichEl('BUTTON', [], { 'aria-label': 'Reset Accept Step to default' });
translatePackedNode(resetShortcutBtn);
check('重置快捷键按钮 aria-label 命中 translateAriaActionLabel', resetShortcutBtn.getAttribute('aria-label'), '将“Accept Step”重置为默认');
check('远程 SSH 连接中', translatePacked('Connecting to devbox…'), '正在连接到devbox……');
check('不抢占语言服务器连接提示', translatePacked('Connecting to language server...'), '正在连接语言服务器……');
check('SSH 隐藏主机', translatePacked('Hide devbox from this list'), '从此列表中隐藏devbox');
check('Cookie 未找到提示', translatePacked('No cookies found for github.com in Chrome.'), '在Chrome中未找到github.com的Cookie。');
check('自动化启用提示', translatePacked('Enabled "Daily Digest".'), '已启用“Daily Digest”。');

// 场景 G2：v2.41.1 独立审查修复全覆盖回归（Markdown 预览阻断、自定义子智能体保护、aria-label 优先级、叠词消除、单节点重渲染与日程边界）
// 1) [data-markdown-root] 内 [data-testid="markdown-code-block-preview"] 中即便嵌套官方 testid 也必须严格跳过
const blockedPreviewRawText = mkDomText('Raw');
const blockedPreviewRawBtn = mkRichEl('BUTTON', [blockedPreviewRawText], { 'data-testid': 'code-block-raw-button' });
const blockedPreviewCredText = mkDomText('Configure');
const blockedPreviewCredBtn = mkRichEl('BUTTON', [blockedPreviewCredText], { 'data-testid': 'chat-credential-card-action' });
const blockedPreviewPluginText = mkDomText('Settings');
const blockedPreviewPluginCard = mkRichEl('DIV', [mkRichEl('SPAN', [blockedPreviewPluginText])], { 'data-testid': 'plugin-suggestion-card' });
const mdPreviewBlockerDiv = mkRichEl(
  'DIV',
  [blockedPreviewRawBtn, blockedPreviewCredBtn, blockedPreviewPluginCard],
  { 'data-testid': 'markdown-code-block-preview' }
);
const mdPreviewBlockerRoot = mkRichEl('DIV', [mdPreviewBlockerDiv], { 'data-markdown-root': '' });
translatePackedNode(mdPreviewBlockerRoot);
check('审查回归 #1：markdown-code-block-preview 内 code-block-raw-button 严格跳过', blockedPreviewRawText.nodeValue, 'Raw');
check('审查回归 #1：markdown-code-block-preview 内 chat-credential-card-action 严格跳过', blockedPreviewCredText.nodeValue, 'Configure');
check('审查回归 #1：markdown-code-block-preview 内 plugin-suggestion-card 严格跳过', blockedPreviewPluginText.nodeValue, 'Settings');

// 1b) 嵌套 [data-markdown-root] 阻断、直接调用 translateProtectedUiAriaAttr 阻断与 plugin-suggestion-card 内阻断容器
const nestedPreviewRawText = mkDomText('Raw');
const nestedPreviewRawBtn = mkRichEl('BUTTON', [nestedPreviewRawText], { 'data-testid': 'code-block-raw-button' });
const nestedPreviewToggle = mkRichEl('DIV', [nestedPreviewRawBtn], { 'data-testid': 'code-block-preview-toggle', 'aria-label': 'Markdown view mode' });
const nestedInnerMdRoot = mkRichEl('DIV', [nestedPreviewToggle], { 'data-markdown-root': '' });
const nestedPreviewBlocker = mkRichEl('DIV', [nestedInnerMdRoot], { 'data-testid': 'markdown-code-block-preview' });
const nestedOuterMdRoot = mkRichEl('DIV', [nestedPreviewBlocker], { 'data-markdown-root': '' });
translatePackedNode(nestedOuterMdRoot);
translateProtectedUiAriaAttrPacked(nestedPreviewToggle);
check('审查回归 #1b：嵌套 data-markdown-root 内 code-block-raw-button 严格跳过', nestedPreviewRawText.nodeValue, 'Raw');
check('审查回归 #1b：嵌套 data-markdown-root 内 code-block-preview-toggle aria-label 严格跳过', nestedPreviewToggle.getAttribute('aria-label'), 'Markdown view mode');
check('审查回归 #1b：嵌套阻断区内 shouldSkipNode 返回 true', shouldSkipPackedNode(nestedPreviewRawBtn), true);

const pluginCardBlockedText = mkDomText('Settings');
const pluginCardBlockedHost = mkRichEl('DIV', [pluginCardBlockedText], { 'data-testid': 'chat-credential-card-hosts' });
const pluginCardWrap = mkRichEl('DIV', [pluginCardBlockedHost], { 'data-testid': 'plugin-suggestion-card' });
const pluginCardMdRoot = mkRichEl('DIV', [pluginCardWrap], { 'data-markdown-root': '' });
translatePackedNode(pluginCardMdRoot);
check('审查回归 #1b：plugin-suggestion-card 内阻断容器严格跳过', pluginCardBlockedText.nodeValue, 'Settings');

// 2) subagent-permission-source 与 group/agent-ref 自定义子智能体名严格保护（含多层嵌套与自带括号角色名）
const permOpenCustomBtn = mkRichEl('BUTTON', [mkDomText('Open Settings')], { 'data-testid': 'subagent-permission-source' });
const permBareCustomBtn = mkRichEl('BUTTON', [mkDomText('Settings')], { 'data-testid': 'subagent-permission-source' });
const refCustomSpan = mkRichEl('SPAN', [mkDomText('Settings')]);
const refCustomCard = mkRichEl('DIV', [refCustomSpan], { role: 'button', 'aria-label': 'Open Subagent: Settings' }, ['group/agent-ref']);
const refDeepParenSpan = mkRichEl('SPAN', [mkDomText('Settings (Disabled)')]);
const refDeepParenCard = mkRichEl(
  'DIV',
  [mkRichEl('DIV', [mkRichEl('DIV', [mkRichEl('DIV', [refDeepParenSpan])])])],
  { role: 'button', 'aria-label': 'Open Subagent: Settings (Disabled) (research)' },
  ['group/agent-ref']
);
for (const el of [permOpenCustomBtn, permBareCustomBtn, refCustomCard, refDeepParenCard]) {
  translatePackedNode(el);
}
check('审查回归 #2：subagent-permission-source Open Settings 保留自定义名', permOpenCustomBtn.childNodes[0].nodeValue, '打开Settings');
check('审查回归 #2：subagent-permission-source 裸 Settings 保留原样', permBareCustomBtn.childNodes[0].nodeValue, 'Settings');
check('审查回归 #2：group/agent-ref 内自定义角色名 Settings 保留原样', refCustomSpan.childNodes[0].nodeValue, 'Settings');
check('审查回归 #2：group/agent-ref 自身 aria-label 仍正常翻译', refCustomCard.getAttribute('aria-label'), '打开子智能体：Settings');
check('审查回归 #2b：group/agent-ref 深层包装自带括号自定义角色名保留原样', refDeepParenSpan.childNodes[0].nodeValue, 'Settings (Disabled)');

// 3) aria-label 优先命中 translateAriaActionLabel，不被 coreWords 及同短语 title 缓存污染；用户媒体受保护按钮仍正常翻译
const moveEarlierBtn = mkRichEl('BUTTON', [], { title: 'Move English earlier', 'aria-label': 'Move English earlier' });
const runSettingsBtn = mkRichEl('BUTTON', [], { title: 'Run Settings now', 'aria-label': 'Run Settings now' });
translatePackedNode(moveEarlierBtn);
translatePackedNode(runSettingsBtn);
check('审查回归 #3：同短语 title 先译后 aria-label Move English earlier 仍不被 coreWords 污染', moveEarlierBtn.getAttribute('aria-label'), '将English向前移动');
check('审查回归 #3：同短语 title 先译后 aria-label Run Settings now 仍不被 coreWords 污染', runSettingsBtn.getAttribute('aria-label'), '立即运行“Settings”');
const viewImg1Btn = mkRichEl('BUTTON', [], { 'aria-label': 'View image attachment 1' });
const viewImg1Scroll = mkRichEl('DIV', [viewImg1Btn], { 'data-testid': 'user-message-media-scroll' });
const viewImg1Step = mkRichEl('DIV', [viewImg1Scroll], { 'data-testid': 'user-input-step' });
translatePackedNode(viewImg1Step);
check('审查回归 #3：user-message-media-scroll 内 View image attachment 1 正常翻译', viewImg1Btn.getAttribute('aria-label'), '查看图片附件1');

// 4) 子智能体前缀叠词与重复括号消除
check('审查回归 #4：子智能体前缀与裸括号类型规范化', [
  translatePacked('Open Subagent: self'),
  translatePacked('Open Subagent: research (research)'),
  translatePacked('Message from (research)'),
], [
  '打开子智能体',
  '打开子智能体：研究',
  '来自研究子智能体的消息',
]);

// 5) code-block-raw-button 单节点增量重渲染真正走 translateTextNode + isCodeBlockRawButtonTextNode 分支保持译为“源码”
const singleRawText = mkDomText('Raw');
const singleRawBtn = mkRichEl('BUTTON', [singleRawText], { 'data-testid': 'code-block-raw-button' });
const singleRawToggle = mkRichEl('DIV', [singleRawBtn], { 'data-testid': 'code-block-preview-toggle' });
const singleRawSurface = mkRichEl('DIV', [singleRawToggle], {}, ['md-code-surface']);
mkRichEl('DIV', [singleRawSurface], { 'data-markdown-root': '' });
check('审查回归 #5：白名单 toggle 内 code-block-raw-button 不被跳过', shouldSkipPackedNode(singleRawBtn), false);
translatePackedNode(singleRawBtn);
check('审查回归 #5：code-block-raw-button 单节点增量重渲染经 isCodeBlockRawButtonTextNode 译为源码', singleRawText.nodeValue, '源码');

// 6) 日程编辑器单复数单位、检查点浪纹线、09:00 AM + 时区严校验、步骤摘要防重复段与可选句号保留
const unitHourOpt = mkRichEl('DIV', [mkDomText('hour')], { 'data-testid': 'schedule-custom-unit-option' });
const unitWeeksOpt = mkRichEl('DIV', [mkDomText('weeks')], { 'data-testid': 'schedule-custom-unit-option' });
const unitDaysOpt = mkRichEl('DIV', [mkDomText('days')], { 'data-testid': 'schedule-custom-unit-option' });
for (const el of [unitHourOpt, unitWeeksOpt, unitDaysOpt]) {
  translatePackedNode(el);
}
check('审查回归 #6：schedule-custom-unit-option 单复数单位全覆盖', [
  unitHourOpt.childNodes[0].nodeValue,
  unitWeeksOpt.childNodes[0].nodeValue,
  unitDaysOpt.childNodes[0].nodeValue,
], ['小时', '周', '天']);
check('审查回归 #6：Checkpoint 范围统一浪纹线', translatePacked('Checkpoint (Steps 3-8)'), '检查点（步骤3～8）');
check('审查回归 #6：Today 09:00 AM GMT+8 前导零与时区', translatePacked('Today 09:00 AM GMT+8'), '今天09:00 GMT+8');
check('审查回归 #6：Today 9:00 AM sharp 非时区小写词拒译保持原样', translatePacked('Today 9:00 AM sharp'), 'Today 9:00 AM sharp');
check('审查回归 #6：Explored, explored 重复类型段拒译保持原样', translatePacked('Explored, explored'), 'Explored, explored');
check('审查回归 #6：needs ... to use your computer 保留有无句号一致', [
  translatePacked('Antigravity needs both permissions to use your computer'),
  translatePacked('Antigravity needs both permissions to use your computer.'),
], [
  'Antigravity需要这两项权限才能使用你的电脑',
  'Antigravity需要这两项权限才能使用你的电脑。',
]);

// 7) 后台任务通知行 system-message-row 标题（finished / failed / was canceled / Notification timeout reached）及同族定时通知回归
const sysFinishedText = mkDomText('尝试UAC提权导入WinHTTP代理 finished');
const sysFinishedSpan = mkRichEl('SPAN', [mkRichEl('SPAN', [sysFinishedText])], { title: '尝试UAC提权导入WinHTTP代理 finished' }, ['truncate', 'text-muted-foreground']);
const sysFinishedRow = mkRichEl('DIV', [mkRichEl('BUTTON', [mkRichEl('DIV', [sysFinishedSpan])])], { 'data-testid': 'system-message-row' });

const sysCanceledText = mkDomText('检查Clash服务日志与反重力实时网络连接 was canceled');
const sysCanceledSpan = mkRichEl('SPAN', [sysCanceledText], { title: '检查Clash服务日志与反重力实时网络连接 was canceled' }, ['truncate']);
const sysCanceledRow = mkRichEl('DIV', [mkRichEl('BUTTON', [sysCanceledSpan])], { 'data-testid': 'system-message-row' });

const sysFailedText = mkDomText('Unit test execution failed');
const sysFailedRow = mkRichEl('DIV', [mkRichEl('BUTTON', [mkRichEl('SPAN', [sysFailedText])])], { 'data-testid': 'system-message-row' });

const sysTimeoutText = mkDomText('Notification timeout reached');
const sysTimeoutSpan = mkRichEl('SPAN', [sysTimeoutText], { title: 'Notification timeout reached' });
const sysTimeoutRow = mkRichEl('DIV', [mkRichEl('BUTTON', [sysTimeoutSpan])], { 'data-testid': 'system-message-row' });

const sysPrefixedTimeoutText = mkDomText('尝试UAC提权导入WinHTTP代理: Notification timeout reached');
const sysPrefixedTimeoutRow = mkRichEl('DIV', [mkRichEl('BUTTON', [mkRichEl('SPAN', [sysPrefixedTimeoutText])])], { 'data-testid': 'system-message-row' });

// 非折叠直接行、裸状态词与大小写区分、Task finished/task failed、Agent finished 优先、含 $ 与 · 一致性
const sysDirectText = mkDomText('非折叠行任务 finished');
const sysDirectRow = mkRichEl('DIV', [mkRichEl('DIV', [mkRichEl('SPAN', [sysDirectText])])], { 'data-testid': 'system-message-row' });

const sysBareFinishedText = mkDomText('finished');
const sysBareFailedText = mkDomText('failed');
const sysCapFailedText = mkDomText('Failed');
const sysBareCanceledText = mkDomText('was canceled');
const sysTaskFinishedText = mkDomText('Task finished');
const sysTaskFailedLowerText = mkDomText('task failed');
const sysAgentFinishedText = mkDomText('Agent finished');
const sysDollarText = mkDomText('  保存 $1 $$ $& 价格 finished  ');
const sysMiddotText = mkDomText('项目 A · 测试 finished');
const sysMiddotSpan = mkRichEl('SPAN', [sysMiddotText], { title: '项目 A · 测试 finished' });
const sysSpecialRow = mkRichEl('DIV', [
  mkRichEl('BUTTON', [
    mkRichEl('SPAN', [sysBareFinishedText]),
    mkRichEl('SPAN', [sysBareFailedText]),
    mkRichEl('SPAN', [sysCapFailedText]),
    mkRichEl('SPAN', [sysBareCanceledText]),
    mkRichEl('SPAN', [sysTaskFinishedText]),
    mkRichEl('SPAN', [sysTaskFailedLowerText]),
    mkRichEl('SPAN', [sysAgentFinishedText]),
    mkRichEl('SPAN', [sysDollarText]),
    sysMiddotSpan,
  ]),
], { 'data-testid': 'system-message-row' });

// 动态规则优先权验证：system-message-row 内不得劫持已有 DYNAMIC_RULES
const sysBgRunningText = mkDomText('Background command is still running after 45s: rg failed');
const sysRunFailedText = mkDomText('Run failed: build finished');
const sysThreeFailedText = mkDomText('3 failed');
const sysPriorityRow = mkRichEl('DIV', [
  mkRichEl('BUTTON', [
    mkRichEl('SPAN', [sysBgRunningText]),
    mkRichEl('SPAN', [sysRunFailedText]),
    mkRichEl('SPAN', [sysThreeFailedText]),
  ]),
], { 'data-testid': 'system-message-row' });

// 防误伤守卫：展开正文区、bleed-contain、group/agent-ref、Markdown、PRE、CODE、跨行、助动词完整英文句与非 system-message-row
const sysBodyText = mkDomText('Build step finished');
const sysBodyContainer = mkRichEl('DIV', [mkRichEl('SPAN', [sysBodyText])], {}, ['text-secondary-foreground', 'pl-2']);
const sysBleedText = mkDomText('Bleed body finished');
const sysBleedContainer = mkRichEl('DIV', [mkRichEl('SPAN', [sysBleedText])], {}, ['overflow-y-auto', 'bleed-contain']);
const sysAgentRefText = mkDomText('Agent ref finished');
const sysAgentRefCard = mkRichEl('SPAN', [sysAgentRefText], {}, ['group/agent-ref']);
const sysMdText = mkDomText('Markdown text finished');
const sysMdRoot = mkRichEl('DIV', [mkRichEl('P', [sysMdText])], { 'data-markdown-root': '' });
const sysPreText = mkDomText('Pre code finished');
const sysPreEl = mkRichEl('PRE', [sysPreText]);
const sysCodeText = mkDomText('Inline code finished');
const sysCodeEl = mkRichEl('CODE', [sysCodeText]);
const sysGuardAuxText = mkDomText('Task has finished');
const sysMultilineText = mkDomText('Line 1\nfinished');
const sysGuardRow = mkRichEl('DIV', [
  mkRichEl('BUTTON', [
    mkRichEl('SPAN', [sysGuardAuxText]),
    mkRichEl('SPAN', [sysMultilineText]),
    sysAgentRefCard,
    sysMdRoot,
    sysPreEl,
    sysCodeEl,
  ]),
  sysBodyContainer,
  sysBleedContainer,
], { 'data-testid': 'system-message-row' });
const outsideFinishedSpan = mkRichEl('SPAN', [mkDomText('全链路验证 finished')]);

for (const el of [
  sysFinishedRow, sysCanceledRow, sysFailedRow, sysTimeoutRow, sysPrefixedTimeoutRow,
  sysDirectRow, sysSpecialRow, sysPriorityRow, sysGuardRow, outsideFinishedSpan,
]) {
  translatePackedNode(el);
}
check('后台任务通知行：<中文任务名> finished 文本与 title 属性同步翻译', [
  sysFinishedText.nodeValue,
  sysFinishedSpan.getAttribute('title'),
], [
  '已完成：尝试UAC提权导入WinHTTP代理',
  '已完成：尝试UAC提权导入WinHTTP代理',
]);
check('后台任务通知行：<中文任务名> was canceled 文本与 title 属性同步翻译', [
  sysCanceledText.nodeValue,
  sysCanceledSpan.getAttribute('title'),
], [
  '已取消：检查Clash服务日志与反重力实时网络连接',
  '已取消：检查Clash服务日志与反重力实时网络连接',
]);
check('后台任务通知行：<英文任务名> failed 保留原任务名', sysFailedText.nodeValue, '执行失败：Unit test execution');
check('后台任务通知行：Notification timeout reached 文本与 title 属性翻译', [
  sysTimeoutText.nodeValue,
  sysTimeoutSpan.getAttribute('title'),
], [
  '已达到通知超时',
  '已达到通知超时',
]);
check('后台任务通知行：带任务名前缀的 Notification timeout reached 翻译', sysPrefixedTimeoutText.nodeValue, '已达到通知超时：尝试UAC提权导入WinHTTP代理');
check('后台任务通知行：非折叠行、裸状态词、大小写、$ 与 · 口径一致', [
  sysDirectText.nodeValue,
  sysBareFinishedText.nodeValue,
  sysBareFailedText.nodeValue,
  sysCapFailedText.nodeValue,
  sysBareCanceledText.nodeValue,
  sysTaskFinishedText.nodeValue,
  sysTaskFailedLowerText.nodeValue,
  sysAgentFinishedText.nodeValue,
  sysDollarText.nodeValue,
  sysMiddotText.nodeValue,
  sysMiddotSpan.getAttribute('title'),
], [
  '已完成：非折叠行任务',
  '任务已完成',
  '任务执行失败',
  '已失败',
  '任务已取消',
  '任务已完成',
  '任务执行失败',
  '智能体已完成',
  '  已完成：保存 $1 $$ $& 价格  ',
  '已完成：项目 A · 测试',
  '已完成：项目 A · 测试',
]);
check('后台任务通知行：优先放行全部 DYNAMIC_RULES，绝不抢译语义颠倒', [
  sysBgRunningText.nodeValue,
  sysRunFailedText.nodeValue,
  sysThreeFailedText.nodeValue,
], [
  '后台命令已运行45秒，仍在执行：rg failed',
  '运行失败：build finished',
  '3项失败',
]);
check('后台任务通知行守卫：展开正文、bleed-contain、agent-ref、Markdown、PRE/CODE、跨行、助动词句与外部区域均不误译', [
  sysBodyText.nodeValue,
  sysBleedText.nodeValue,
  sysAgentRefText.nodeValue,
  sysMdText.nodeValue,
  sysPreText.nodeValue,
  sysCodeText.nodeValue,
  sysGuardAuxText.nodeValue,
  sysMultilineText.nodeValue,
  outsideFinishedSpan.childNodes[0].nodeValue,
], [
  'Build step finished',
  'Bleed body finished',
  'Agent ref finished',
  'Markdown text finished',
  'Pre code finished',
  'Inline code finished',
  'Task has finished',
  'Line 1\nfinished',
  '全链路验证 finished',
]);
// 幂等性校验：含同节点重扫、title 重扫与非缓存新建节点重入（如嵌套 "Fix build failed finished"）
translatePackedNode(sysFinishedRow);
translatePackedNode(sysTimeoutRow);
const reenterNested1 = mkDomText('Fix build failed finished');
const reenterNested1Row = mkRichEl('DIV', [mkRichEl('BUTTON', [mkRichEl('SPAN', [reenterNested1])])], { 'data-testid': 'system-message-row' });
translatePackedNode(reenterNested1Row);
const reenterFresh1 = mkDomText(reenterNested1.nodeValue);
const reenterFresh1Span = mkRichEl('SPAN', [reenterFresh1], { title: reenterNested1.nodeValue });
const reenterFresh1Row = mkRichEl('DIV', [mkRichEl('BUTTON', [reenterFresh1Span])], { 'data-testid': 'system-message-row' });
translatePackedNode(reenterFresh1Row);

const reenterNested2 = mkDomText('Fix Notification timeout reached finished');
const reenterNested2Row = mkRichEl('DIV', [mkRichEl('BUTTON', [mkRichEl('SPAN', [reenterNested2])])], { 'data-testid': 'system-message-row' });
translatePackedNode(reenterNested2Row);
const reenterFresh2 = mkDomText(reenterNested2.nodeValue);
const reenterFresh2Row = mkRichEl('DIV', [mkRichEl('BUTTON', [mkRichEl('SPAN', [reenterFresh2])])], { 'data-testid': 'system-message-row' });
translatePackedNode(reenterFresh2Row);
check('后台任务通知行同节点、title 与非缓存新建节点重入严格幂等', [
  sysFinishedText.nodeValue,
  sysFinishedSpan.getAttribute('title'),
  sysTimeoutText.nodeValue,
  reenterFresh1.nodeValue,
  reenterFresh1Span.getAttribute('title'),
  reenterFresh2.nodeValue,
], [
  '已完成：尝试UAC提权导入WinHTTP代理',
  '已完成：尝试UAC提权导入WinHTTP代理',
  '已达到通知超时',
  '已完成：Fix build failed',
  '已完成：Fix build failed',
  '已完成：Fix Notification timeout reached',
]);

check('后台任务与定时通知同族静态与动态词条全覆盖（打包紧凑模式，用户原样片段零篡改）', [
  translatePacked('Notification timeout reached'),
  translatePacked('Timer has expired'),
  translatePacked('Wait cancelled.'),
  translatePacked('Cron schedule completed'),
  translatePacked('Tool execution was canceled'),
  translatePacked('Task id "任务 1" finished with result:'),
  translatePacked('Task id "027a/task-2" failed with result:'),
  translatePacked('Task id "027a/task-3" was canceled with result:'),
  translatePacked('Cron trigger #3'),
  translatePacked('Cron schedule triggered (iteration 2).'),
  translatePacked('Cron schedule completed after 1 iteration.'),
  translatePacked('Cron schedule completed after 5 iterations.'),
  translatePacked('Cron schedule completed after reaching its maximum of 3 iterations.'),
  translatePacked('Cron schedule cancelled after 1 iteration.'),
  translatePacked('Cron schedule cancelled after 2 iterations.'),
  translatePacked('Scheduled timer of 1m (task "任务 1") has expired.'),
  translatePacked('Scheduled timer of 1m0s (task "t1") has expired.'),
  translatePacked('Scheduled timer of 1m30s has expired.'),
  translatePacked('Scheduled timer of 1h0m0s has expired.'),
  translatePacked('Scheduled timer of 1min30s has expired.'),
  translatePacked('  Task id "A · B" finished with result:'),
  translatePacked('Background command is still running after 45s: echo 测试 123'),
  translatePacked('Background command is still running after 45s:\nnpm test'),
], [
  '已达到通知超时',
  '定时器已到期',
  '等待已取消。',
  '定时计划已完成',
  '工具执行已取消',
  '任务“任务 1”执行完成：',
  '任务“027a/task-2”执行失败：',
  '任务“027a/task-3”已取消：',
  '定时触发 #3',
  '定时计划已触发（第2次）。',
  '定时计划已完成（共1次）。',
  '定时计划已完成（共5次）。',
  '定时计划已达上限（共3次），执行完成。',
  '定时计划已取消（共1次）。',
  '定时计划已取消（共2次）。',
  '定时1分钟（任务“任务 1”）已到期。',
  '定时1分钟（任务“t1”）已到期。',
  '定时1分钟30秒已到期。',
  '定时1小时已到期。',
  '定时1分钟30秒已到期。',
  '  任务“A · B”执行完成：',
  '后台命令已运行45秒，仍在执行：echo 测试 123',
  'Background command is still running after 45s:\nnpm test',
]);

// 标准模式（__AGY_PACK_AUTOSPACE_COMPACT__ = false）对照校验与 ReDoS 线性性能守卫
const { buildDomTranslatorInjection } = require('../src/build-injection');
const stdInjection = buildDomTranslatorInjection().replace(
  /(\}\)\(\);\s*\/\/ Antigravity 2\.0 Chinese Localization Engine End\s*)$/,
  'globalThis.__stdTranslateString = translateString;\nglobalThis.__stdTranslateNode = translateNode;\n$1'
);
const stdSandbox = {
  console,
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
  queueMicrotask: (fn) => fn(),
  requestAnimationFrame: (fn) => fn(),
  Node: { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_FRAGMENT_NODE: 11 },
  Element: { prototype: {} },
  HTMLElement: function HTMLElement() {},
  ShadowRoot: function ShadowRoot() {},
  MutationObserver: class {
    observe() {}
    disconnect() {}
  },
  document: {
    readyState: 'complete',
    body: null,
    documentElement: { lang: 'en' },
    addEventListener: () => {},
    querySelectorAll: () => [],
  },
  window: {
    addEventListener: () => {},
    getComputedStyle: () => ({ position: 'static', display: 'block', visibility: 'visible' }),
  },
  history: { pushState: () => {}, replaceState: () => {} },
};
stdSandbox.globalThis = stdSandbox;
vm.createContext(stdSandbox);
vm.runInContext(stdInjection, stdSandbox);
const translateStd = stdSandbox.__stdTranslateString;
const translateStdNode = stdSandbox.__stdTranslateNode;
check('后台任务与定时通知标准模式（非紧凑）空格口径一致', [
  translateStd('Task id "任务 1" failed with result:'),
  translateStd('Cron schedule completed after 1 iteration.'),
  translateStd('Scheduled timer of 1m0s (task "任务 1") has expired.'),
  translateStd('Scheduled timer of 1m30s has expired.'),
  translateStd('Background command is still running after 45s: echo 测试 123'),
], [
  '任务 "任务 1" 执行失败：',
  '定时计划已完成（共 1 次）。',
  '定时 1 分钟（任务“任务 1”）已到期。',
  '定时 1 分钟 30 秒已到期。',
  '后台命令已运行 45 秒，仍在执行：echo 测试 123',
]);
const redosStart = Date.now();
const redosInput = 'Background command is still running after 45s:' + ' '.repeat(50000) + '\nx';
const redosOut = translatePacked(redosInput);
const redosMs = Date.now() - redosStart;
check('["background"] 5 万长空白无 ReDoS 回溯且不跨行', [redosOut === redosInput, redosMs < 200], [true, true]);

// 场景 H：全界面 13 种 React 拆段组合句（均验证保留节点引用与打包紧凑效果）
const connDiv = mkRichEl('DIV', [mkDomText('3'), mkDomText(' on for this conversation')]);
translatePackedNode(connDiv);
check('拆段 Connectors 副标题', connDiv.childNodes.map((n) => n.nodeValue).join(''), '3个已在当前对话中启用');

const setTitleDiv = mkRichEl('DIV', [mkDomText('Settings - '), mkDomText('General')]);
translatePackedNode(setTitleDiv);
check('拆段设置页标题栏', setTitleDiv.childNodes.map((n) => n.nodeValue).join(''), '设置 - 通用');

const imgCntSpan = mkRichEl('SPAN', [mkDomText('2'), mkDomText(' '), mkDomText('images')]);
translatePackedNode(imgCntSpan);
check('拆段工具输出图片计数', imgCntSpan.childNodes.map((n) => n.nodeValue).join(''), '2张图片');

const chunkCollapseP = mkRichEl('P', [mkDomText('In this case, '), mkDomText('4'), mkDomText(' chunks were collapsed into one. Chunks included in this read:')]);
translatePackedNode(chunkCollapseP);
check('拆段页面分块合并说明', chunkCollapseP.childNodes.map((n) => n.nodeValue).join(''), '本次已将4个分块合并为一个，本次读取包含的分块：');

const diffInsDiv = mkRichEl('DIV', [mkDomText('5'), mkDomText(' insertion'), mkDomText('s'), mkDomText(' (+)')]);
translatePackedNode(diffInsDiv);
check('拆段 Diff 新增行提示', diffInsDiv.childNodes.map((n) => n.nodeValue).join(''), '5行新增（+）');

const diffDelDiv = mkRichEl('DIV', [mkDomText('1'), mkDomText(' deletion'), mkDomText(''), mkDomText(' (-)')]);
translatePackedNode(diffDelDiv);
check('拆段 Diff 删除行提示', diffDelDiv.childNodes.map((n) => n.nodeValue).join(''), '1行删除（-）');

const holdShiftKbd = mkRichEl('KBD', [mkDomText('Shift')]);
const holdUploadSpan = mkRichEl('SPAN', [mkDomText('Hold '), holdShiftKbd, mkDomText(' to upload')]);
translatePackedNode(holdUploadSpan);
check('拆段拖拽上传提示', holdUploadSpan.childNodes[0].nodeValue + 'Shift' + holdUploadSpan.childNodes[2].nodeValue, '按住Shift以上传');

const snapLi1B = mkDomText('Workspace > Restore to Snapshot');
const snapLi1 = mkRichEl('LI', [mkDomText('Go to '), mkRichEl('B', [snapLi1B]), mkDomText(' in the top menu.')]);
translatePackedNode(snapLi1);
check('拆段恢复快照步骤 1', snapLi1.childNodes[0].nodeValue + snapLi1B.nodeValue + snapLi1.childNodes[2].nodeValue, '前往顶部菜单中的工作区 > 恢复到快照。');

const snapLi2B = mkDomText('quick pick');
const snapLi2 = mkRichEl('LI', [mkDomText('Select the latest snapshot from the '), mkRichEl('B', [snapLi2B]), mkDomText('.')]);
translatePackedNode(snapLi2);
check('拆段恢复快照步骤 2', snapLi2.childNodes[0].nodeValue + snapLi2B.nodeValue + snapLi2.childNodes[2].nodeValue, '从快速选择列表中选择最新快照。');

const delStrongText = mkDomText('3 conversations');
const delConfirmP = mkRichEl('P', [mkDomText('This will permanently delete '), mkRichEl('STRONG', [delStrongText]), mkDomText(' '), mkDomText('within it.')]);
translatePackedNode(delConfirmP);
check('拆段永久删除确认提示', delConfirmP.childNodes[0].nodeValue + delStrongText.nodeValue + delConfirmP.childNodes[2].nodeValue + delConfirmP.childNodes[3].nodeValue, '这将永久删除其中的3对话。');

const pressKeySpan = mkRichEl('SPAN', [mkDomText('Pressed'), mkDomText(' '), mkRichEl('KBD', [mkDomText('Enter')]), mkDomText(' in Browser')]);
translatePackedNode(pressKeySpan);
check('拆段浏览器按键步骤', pressKeySpan.childNodes[0].nodeValue + pressKeySpan.childNodes[1].nodeValue + 'Enter' + pressKeySpan.childNodes[3].nodeValue, '已在浏览器中按下Enter');

const dailySpanTxt = mkDomText('Daily');
const dailyTimeTxt = mkDomText('9:00 AM');
const dailyAroundSpan = mkRichEl('SPAN', [mkRichEl('SPAN', [dailySpanTxt]), mkDomText(' around'), mkDomText(' '), mkRichEl('SPAN', [dailyTimeTxt])]);
translatePackedNode(dailyAroundSpan);
check('拆段自动化日程：Daily around', dailySpanTxt.nodeValue + dailyAroundSpan.childNodes[1].nodeValue + dailyAroundSpan.childNodes[2].nodeValue + dailyTimeTxt.nodeValue, '每天约9:00 AM');

const wkSpanTxt = mkDomText('Weekly');
const wkDayTxt = mkDomText('Monday');
const wkTimeTxt = mkDomText('8:30 AM');
const wkAroundSpan = mkRichEl('SPAN', [mkRichEl('SPAN', [wkSpanTxt]), mkDomText(' on'), mkDomText(' '), mkRichEl('SPAN', [wkDayTxt]), mkDomText(' around'), mkDomText(' '), mkRichEl('SPAN', [wkTimeTxt])]);
translatePackedNode(wkAroundSpan);
check('拆段自动化日程：Weekly on Monday around', wkSpanTxt.nodeValue + wkAroundSpan.childNodes[1].nodeValue + wkAroundSpan.childNodes[2].nodeValue + wkDayTxt.nodeValue + wkAroundSpan.childNodes[4].nodeValue + wkAroundSpan.childNodes[5].nodeValue + wkTimeTxt.nodeValue, '每周一约8:30 AM');

const spawnParentTxt = mkDomText('parent conversation');
const spawnP = mkRichEl('P', [mkDomText('Worker'), mkDomText(' spawned from'), mkDomText(' '), mkRichEl('SPAN', [spawnParentTxt]), mkDomText('.')]);
translatePackedNode(spawnP);
check('拆段子智能体派生提示', spawnP.childNodes[0].nodeValue + spawnP.childNodes[1].nodeValue + spawnP.childNodes[2].nodeValue + spawnParentTxt.nodeValue + spawnP.childNodes[4].nodeValue, '工作者派生自父对话。');

const managedAutoTxt = mkDomText('Nightly Sync');
const managedSpan = mkRichEl('SPAN', [mkDomText('This '), mkDomText('project'), mkDomText(' is managed by the'), mkDomText(' '), mkRichEl('STRONG', [managedAutoTxt]), mkDomText(' automation and can only be deleted by deleting that automation.')]);
translatePackedNode(managedSpan);
check('拆段危险区自动化托管提示', managedSpan.childNodes[0].nodeValue + managedSpan.childNodes[1].nodeValue + managedSpan.childNodes[2].nodeValue + managedSpan.childNodes[3].nodeValue + managedAutoTxt.nodeValue + managedSpan.childNodes[5].nodeValue, '此项目由自动化Nightly Sync托管，只能通过删除该自动化来删除。');

const switchLinkTxt = mkDomText('Plugins Manager');
const switchAccDiv = mkRichEl('DIV', [mkDomText('To switch accounts, sign out in the '), mkRichEl('A', [switchLinkTxt]), mkDomText(' and sign in again.')]);
translatePackedNode(switchAccDiv);
check('拆段切换账号引导', switchAccDiv.childNodes[0].nodeValue + switchLinkTxt.nodeValue + switchAccDiv.childNodes[2].nodeValue, '如需切换账号，请先在插件管理器中退出登录，然后重新登录。');

const signedLinkTxt = mkDomText('Plugins Manager');
const signedAsDiv = mkRichEl('DIV', [mkDomText('Signed in as '), mkDomText('alice@example.com'), mkDomText('. To use another account, add it in the'), mkDomText(' '), mkRichEl('A', [signedLinkTxt]), mkDomText(' and make it the default.')]);
translatePackedNode(signedAsDiv);
check('拆段设为默认账号引导', signedAsDiv.childNodes[0].nodeValue + signedAsDiv.childNodes[1].nodeValue + signedAsDiv.childNodes[2].nodeValue + signedAsDiv.childNodes[3].nodeValue + signedLinkTxt.nodeValue + signedAsDiv.childNodes[5].nodeValue, '已登录为alice@example.com。如需使用其他账号，请在插件管理器中添加并设为默认账号。');

const reviewCommentsSpan = mkRichEl('SPAN', [mkDomText('Review '), mkDomText('3'), mkDomText(' comment'), mkDomText('s')]);
translatePackedNode(reviewCommentsSpan);
check('v2.40.0 拆段评论审查紧凑模式：Review 3 comments', reviewCommentsSpan.childNodes.map((n) => n.nodeValue).join(''), '审查3条评论');

// 3d. 主进程 hudAgents 间隔号打包期保持两侧空格不变（Windows 本地包无此文件，直接对纯函数断言）
const hudSample = "text: `${(0, overlay_1.overlayDisplayName)(label)} · ${app || '正在启动'} · ${stopped ? '已停止' : paused ? '已暂停' : (m === 'foreground' ? '前台' : '后台')}`,";
check(
  '主进程标点规范：hudAgents.js 保留间隔号两侧空格',
  normalizeMainProcessPunctuation('dist/computer/hudAgents.js', hudSample),
  hudSample
);
check('打包态动态规则：Thought for 12s', translatePacked('Thought for 12s'), '思考了12秒');
check('打包态动态规则：Compacting · 42s / 1m 42s / 1h 2m 3s 实时时长格式化与边界幂等', [
  translatePacked('Compacting · 0s'),
  translatePacked('Compacting · <1m'),
  translatePacked('Compacting · 42s'),
  translatePacked('Compacting · 1m 42s'),
  translatePacked('Compacting · 1h 2m 3s'),
  translatePacked(translatePacked('Compacting · 1m 42s')),
  translatePacked('Compacting · Clone locally'),
  translatePacked('Compacting · 100ms'),
  translatePacked('Compacting · <1sin'),
  translatePacked('Compacting · $& $$ $1'),
  translatePacked('Compacting · custom-note'),
], [
  '正在压缩上下文 · 0秒',
  '正在压缩上下文 · 不到1分钟',
  '正在压缩上下文 · 42秒',
  '正在压缩上下文 · 1分42秒',
  '正在压缩上下文 · 1小时2分3秒',
  '正在压缩上下文 · 1分42秒',
  'Compacting · 克隆到本地',
  '正在压缩上下文 · 100ms',
  '正在压缩上下文 · <1sin',
  '正在压缩上下文 · $& $$ $1',
  '正在压缩上下文 · custom-note',
]);
check('打包态动态规则：Model unavailable 重试倒计时秒数汉化', [
  translatePacked('Model unavailable, retrying in 5s (attempt 2/5)'),
  translatePacked('Model unavailable, retrying in 12s'),
  translatePacked('Model unavailable, retrying (attempt 2/5)'),
  translatePacked('Model unavailable, retrying'),
], [
  '模型暂不可用，将在5秒后重试（第2/5次尝试）',
  '模型暂不可用，将在12秒后重试',
  '模型暂不可用，正在重试（第2/5次尝试）',
  '模型暂不可用，正在重试',
]);
check('打包态动态规则：Using browser 步骤耗时秒数汉化与反向边界', [
  translatePacked('Using browser · Open dashboard (12s)'),
  translatePacked('Using browser · Click (primary) (12s)'),
  translatePacked('Using browser · Thinking (15s)…'),
  translatePacked('Using browser · Open tab (2)'),
  translatePacked('Using browser · Ping (5ms)'),
  translatePacked('Using browser · (5s)'),
  translatePacked('Using browser · Open dashboard（12秒）'),
  translatePacked(translatePacked('Using browser · Open dashboard (12s)')),
], [
  '正在使用浏览器 · Open dashboard（12秒）',
  '正在使用浏览器 · Click (primary)（12秒）',
  '正在使用浏览器 · 思考中（15秒）……',
  '正在使用浏览器 · Open tab (2)',
  '正在使用浏览器 · Ping (5ms)',
  '正在使用浏览器 · (5s)',
  '正在使用浏览器 · Open dashboard（12秒）',
  '正在使用浏览器 · Open dashboard（12秒）',
]);
check('打包态动态规则：Stopped / Started voice chat 时长与非时长边界处理', [
  translatePacked('Stopped voice chat · 0s'),
  translatePacked('Stopped voice chat · <1m'),
  translatePacked('Stopped voice chat · 42s'),
  translatePacked('Stopped voice chat · 1m 05s'),
  translatePacked('Stopped voice chat · 1h 2m 03s'),
  translatePacked('Stopped voice chat · 100ms'),
  translatePacked('Stopped voice chat · <1mec'),
  translatePacked('Stopped voice chat · 10:30 AM'),
  translatePacked('Stopped voice chat · $& $$ $1'),
  translatePacked('Started voice chat · 10:30 AM'),
  translatePacked(translatePacked('Stopped voice chat · 1m 05s')),
], [
  '已结束语音对话 · 0秒',
  '已结束语音对话 · 不到1分钟',
  '已结束语音对话 · 42秒',
  '已结束语音对话 · 1分05秒',
  '已结束语音对话 · 1小时2分03秒',
  '已结束语音对话 · 100ms',
  '已结束语音对话 · <1mec',
  '已结束语音对话 · 10:30 AM',
  '已结束语音对话 · $& $$ $1',
  '已开启语音对话 · 10:30 AM',
  '已结束语音对话 · 1分05秒',
]);

// 3e. 工具组实时耗时节点（data-testid="tool-group-elapsed"）限定上下文汉化与红线隔离（打包态 + 标准态）
const elapsedSecTxt = mkDomText('42s');
const elapsedSecSpan = mkRichEl('SPAN', [elapsedSecTxt], { 'data-testid': 'tool-group-elapsed' });
translatePackedNode(elapsedSecSpan);
check('限定上下文：tool-group-elapsed 秒级计时', elapsedSecTxt.nodeValue, '42秒');

const elapsedMinTxt = mkDomText('1m 42s');
const elapsedMinSpan = mkRichEl('SPAN', [elapsedMinTxt], { 'data-testid': 'tool-group-elapsed' });
translatePackedNode(elapsedMinSpan);
check('限定上下文：tool-group-elapsed 分秒级计时', elapsedMinTxt.nodeValue, '1分42秒');
// 模拟 React 每秒跳变与幂等重扫
elapsedMinTxt.nodeValue = '1m 43s';
translatePackedNode(elapsedMinSpan);
const elapsedAfterTick = elapsedMinTxt.nodeValue;
translatePackedNode(elapsedMinSpan);
check('限定上下文：tool-group-elapsed 秒跳变与重扫幂等', [elapsedAfterTick, elapsedMinTxt.nodeValue], ['1分43秒', '1分43秒']);

const elapsedHrTxt = mkDomText('1h 2m 3s');
const elapsedHrSpan = mkRichEl('SPAN', [elapsedHrTxt], { 'data-testid': 'tool-group-elapsed' });
translatePackedNode(elapsedHrSpan);
check('限定上下文：tool-group-elapsed 时分秒级计时', elapsedHrTxt.nodeValue, '1小时2分3秒');

// 标准态（非紧凑）tool-group-elapsed 输出验证
const stdElapsedSecTxt = mkDomText('42s');
const stdElapsedMinTxt = mkDomText('1m 42s');
const stdElapsedHrTxt = mkDomText('1h 2m 3s');
translateStdNode(mkRichEl('SPAN', [stdElapsedSecTxt], { 'data-testid': 'tool-group-elapsed' }));
translateStdNode(mkRichEl('SPAN', [stdElapsedMinTxt], { 'data-testid': 'tool-group-elapsed' }));
translateStdNode(mkRichEl('SPAN', [stdElapsedHrTxt], { 'data-testid': 'tool-group-elapsed' }));
check(
  '限定上下文（标准态）：tool-group-elapsed 秒/分秒/时分秒输出',
  [stdElapsedSecTxt.nodeValue, stdElapsedMinTxt.nodeValue, stdElapsedHrTxt.nodeValue],
  ['42 秒', '1 分 42 秒', '1 小时 2 分 3 秒']
);

// 1～2 跳嵌套命中，3 跳超限拒绝
const hop1Txt = mkDomText('42s');
const hop1Wrap = mkRichEl('SPAN', [mkRichEl('SPAN', [hop1Txt])], { 'data-testid': 'tool-group-elapsed' });
translatePackedNode(hop1Wrap);
const hop2Txt = mkDomText('42s');
const hop2Wrap = mkRichEl('SPAN', [mkRichEl('SPAN', [mkRichEl('SPAN', [hop2Txt])])], { 'data-testid': 'tool-group-elapsed' });
translatePackedNode(hop2Wrap);
const hop3Txt = mkDomText('42s');
const hop3Wrap = mkRichEl('SPAN', [mkRichEl('SPAN', [mkRichEl('SPAN', [mkRichEl('SPAN', [hop3Txt])])])], { 'data-testid': 'tool-group-elapsed' });
translatePackedNode(hop3Wrap);
check('限定上下文：tool-group-elapsed 1～2 跳命中与 3 跳超限拒绝', [hop1Txt.nodeValue, hop2Txt.nodeValue, hop3Txt.nodeValue], ['42秒', '42秒', '42s']);

// <code> / <pre> 伪造拦截（含直接调用 translateTextNode 防穿透）
const codeElapsedTxt = mkDomText('42s');
mkRichEl('SPAN', [mkRichEl('CODE', [codeElapsedTxt])], { 'data-testid': 'tool-group-elapsed' });
translatePackedTextNode(codeElapsedTxt);
const preElapsedTxt = mkDomText('42s');
mkRichEl('PRE', [mkRichEl('SPAN', [preElapsedTxt], { 'data-testid': 'tool-group-elapsed' })]);
translatePackedTextNode(preElapsedTxt);
check('红线守护：<code>/<pre> 内伪造 tool-group-elapsed 不得被翻译', [codeElapsedTxt.nodeValue, preElapsedTxt.nodeValue], ['42s', '42s']);

const bareSecTxt = mkDomText('42s');
const bareMinTxt = mkDomText('24m');
const bareDurSpan = mkRichEl('SPAN', [bareSecTxt, mkDomText(' '), bareMinTxt]);
translatePackedNode(bareDurSpan);
check('红线守护：非 tool-group-elapsed 裸单段时长保持原样', [bareSecTxt.nodeValue, bareMinTxt.nodeValue], ['42s', '24m']);

const mdFakeElapsedSecTxt = mkDomText('42s');
const mdFakeElapsedMinTxt = mkDomText('1m 42s');
const mdFakeElapsedWrap = mkRichEl(
  'DIV',
  [
    mkRichEl('SPAN', [mdFakeElapsedSecTxt], { 'data-testid': 'tool-group-elapsed' }),
    mkRichEl('SPAN', [mdFakeElapsedMinTxt], { 'data-testid': 'tool-group-elapsed' }),
  ],
  { 'data-markdown-root': 'true' }
);
translatePackedNode(mdFakeElapsedWrap);
check('红线守护：Markdown 正文内伪造 tool-group-elapsed 不得被翻译', [mdFakeElapsedSecTxt.nodeValue, mdFakeElapsedMinTxt.nodeValue], ['42s', '1m 42s']);

// Markdown 内嵌放行控件（plugin-suggestion-card / markdown-table-menu）嵌套伪造 tool-group-elapsed 仍必须被独立拦截
const mdPluginElapsedTxt = mkDomText('42s');
const mdElapsedPluginCard = mkRichEl('DIV', [mkRichEl('SPAN', [mdPluginElapsedTxt], { 'data-testid': 'tool-group-elapsed' })], { 'data-testid': 'plugin-suggestion-card' });
const mdTableElapsedTxt = mkDomText('42s');
const mdElapsedTableMenu = mkRichEl('DIV', [mkRichEl('SPAN', [mdTableElapsedTxt], { 'data-testid': 'tool-group-elapsed' })], { 'data-testid': 'markdown-table-menu' });
const mdElapsedCarveOutRoot = mkRichEl('DIV', [mdElapsedPluginCard, mdElapsedTableMenu], { 'data-markdown-root': 'true' });
mdElapsedCarveOutRoot.querySelectorAll = () => [mdElapsedPluginCard, mdElapsedTableMenu];
translatePackedNode(mdElapsedCarveOutRoot);
translatePackedTextNode(mdPluginElapsedTxt);
translatePackedTextNode(mdTableElapsedTxt);
check(
  '红线守护：Markdown 放行控件内嵌套伪造 tool-group-elapsed 严格拦截',
  [mdPluginElapsedTxt.nodeValue, mdTableElapsedTxt.nodeValue],
  ['42s', '42s']
);
// 3f. v2.41.2 上游新增特性打包态去空格与个人润色验收（侧栏 · 本机、折叠总耗时、相对时间、遥测与账号连接）
const v2412ProjName = mkRichEl('SPAN', [mkDomText('GAME2')], { 'data-testid': 'project-header-name' });
const v2412Middot = mkDomText(' · ');
const v2412Loc = mkDomText('This computer');
const v2412Machine = mkRichEl('SPAN', [mkRichEl('SPAN', [v2412Middot], {}, ['whitespace-pre']), v2412Loc], { 'data-testid': 'project-header-machine' });
const v2412Header = mkRichEl('BUTTON', [mkRichEl('SPAN', [v2412ProjName, v2412Machine], { 'data-testid': 'project-header-label' })], { 'data-testid': 'project-header', 'data-project-card': 'true' });
translatePackedNode(v2412Header);
check('v2.41.2 打包态：侧栏 project-header-machine 保留 · 本机 间隔号空格且保护项目名', [v2412ProjName.childNodes[0].nodeValue, v2412Middot.nodeValue + v2412Loc.nodeValue], ['GAME2', ' · 本机']);

const v2412WorkedTxt = mkDomText('Worked for 2m 47s');
const v2412WorkedBtn = mkRichEl('BUTTON', [mkRichEl('SPAN', [v2412WorkedTxt])], { 'data-testid': 'worked-for-collapsible' });
translatePackedNode(v2412WorkedBtn);
check('v2.41.2 打包态：worked-for-collapsible 自然中文总耗时去空格', v2412WorkedTxt.nodeValue, '总耗时2分47秒');

const v2412FinalBtnTxt = mkDomText('Open Settings');
const v2412FinalBtn = mkRichEl('BUTTON', [mkRichEl('SPAN', [v2412FinalBtnTxt])], { 'data-testid': 'computer-live-final-open-app', title: 'Open Settings' });
translatePackedNode(v2412FinalBtn);
check('v2.41.2 打包态：computer-live-final-open-app 文本与 title 属性一致去空格', [v2412FinalBtnTxt.nodeValue, v2412FinalBtn.getAttribute('title')], ['打开Settings', '打开Settings']);

check('v2.41.2 打包态：新增词条与个人润色（browser · paused / 过期剩余小时 / 遥测禁用 / 账号连接）', [
  translatePacked('browser · paused'),
  translatePacked('Cloud · Expires Jan 20 (12 hours left)'),
  translatePacked('Required to create: title, account connection'),
  translatePacked('Telemetry is disabled for enterprise and Google Cloud plans. Antigravity does not collect any of your prompts, content, or model responses, but still collects general usage patterns (e.g., feature adoption, active user counts).'),
], [
  '浏览器 · 已暂停',
  '云端 · Jan 20过期（剩余12小时）',
  '创建前请补全：标题、账号连接',
  '企业版和Google Cloud方案已禁用遥测。Antigravity不会收集你的提示词、内容或模型回复，但仍会收集功能使用情况、活跃用户数等总体使用数据。',
]);

// 队列阻塞自定义任务标题原样保护（含中英空格、全角间隔号 ·、属性路径、特殊符号与符号前缀）
const v2412QueueTxt1 = mkDomText('Waiting on 1 subagent and 3 background tasks: Build App, 测试 App, +1 more');
const v2412QueueTxt2 = mkDomText('Waiting on 1 background task: 测试 · v1');
const v2412QueueAttrBtn = mkRichEl('BUTTON', [], {
  title: 'Waiting on 1 background task: 测试 · v1',
  'aria-label': 'Waiting on 1 background task: $& · $$ · foo  bar',
});
const v2412QueueWrap = mkRichEl('DIV', [mkRichEl('SPAN', [v2412QueueTxt1]), mkRichEl('SPAN', [v2412QueueTxt2]), v2412QueueAttrBtn]);
translatePackedNode(v2412QueueWrap);
check('v2.41.2 打包态：队列阻塞自定义任务标题空格、间隔号、属性与符号前缀原样保留', [
  v2412QueueTxt1.nodeValue,
  v2412QueueTxt2.nodeValue,
  v2412QueueAttrBtn.getAttribute('title'),
  v2412QueueAttrBtn.getAttribute('aria-label'),
  translatePacked('Waiting on 1 background task: $& · $$'),
  translatePacked('Waiting on 测试 App'),
  translatePacked('Waiting on /browser'),
  translatePacked('Waiting on 1 subagent'),
], [
  '正在等待1个子智能体和3个后台任务完成（Build App, 测试 App，另有1个）',
  '正在等待1个后台任务完成（测试 · v1）',
  '正在等待1个后台任务完成（测试 · v1）',
  '正在等待1个后台任务完成（$& · $$ · foo  bar）',
  '正在等待1个后台任务完成（$& · $$）',
  '正在等待 测试 App',
  '正在等待 /browser',
  '正在等待1个子智能体',
]);

// v2.42.0 新增词条与动态规则打包态回归（计算机使用复合耗时、配对、语音听写、标头规范与空属性代码区屏蔽用户气泡放行）
const v2420CodeCommentPill = mkRichEl('BUTTON', [mkDomText('1 Comment')], { 'data-testid': 'comment-pill' });
const v2420CodeBubble = mkRichEl('DIV', [mkRichEl('DIV', [v2420CodeCommentPill], { 'data-code': '' })], { 'data-testid': 'user-input-step' });
translatePackedNode(v2420CodeBubble);
check('v2.42.0 打包态：新增词条、复合耗时、引号与空属性 data-code 代码区守卫', [
  translatePacked('Using computer · Chrome · Thinking (1m 12s)…'),
  translatePacked('Using computer · Safari · Open tab (12s)'),
  translatePacked("Always allow 'Chrome'"),
  translatePacked('Your network blocked voice dictation. Ask your admin to allow HTTP/2 to voice.example.com and exempt it from TLS inspection.'),
  translatePacked('Expand media (i)'),
  translatePacked('Accept suggestion (Tab)'),
  translatePacked("Header names can't contain spaces or characters like : ( ) or @."),
  translatePacked('Updated 3 plugins; 1 paused to review changes'),
  translatePacked('Updated 20h ago'),
  v2420CodeCommentPill.childNodes[0].nodeValue,
], [
  '正在使用电脑 · Chrome · 思考中（1分12秒）……',
  '正在使用电脑 · Safari · Open tab（12秒）',
  '始终允许“Chrome”',
  '你的网络阻止了语音听写。请联系管理员放行到voice.example.com的HTTP/2连接并将其豁免于TLS检测。',
  '展开媒体（i）',
  '接受建议（Tab）',
  '标头名称不能包含空格，也不能包含冒号“:”、“@”或半角括号等字符。',
  '已更新3个插件；1个已暂停以供审查更改',
  '更新于20小时前',
  '1 Comment',
]);

// v2.42.0 API Keys 完整页面 DOM 与 Go 后端运行态提示打包态回归
const apiKeyBadgeActiveTxt = mkDomText('Active');
const apiKeyBadgePendingTxt = mkDomText('Inactive — Relaunch to apply');
const apiKeyErrorTxt = mkDomText("Couldn't read your saved Gemini API key from the OS keychain. Check keychain access or reset.");
const apiKeyInput = mkRichEl('INPUT', [], {
  type: 'password',
  placeholder: 'Enter API key',
  'aria-label': 'Gemini API Key',
  'data-testid': 'gemini-api-key-input',
});
const apiKeyToggleBtn = mkRichEl('BUTTON', [], {
  'aria-label': 'Show API key',
  'data-testid': 'gemini-api-key-visibility-toggle',
});
const apiKeyDelBtn = mkRichEl('BUTTON', [], {
  'aria-label': 'Delete key',
  title: 'Delete key',
  'data-testid': 'gemini-api-key-clear-button',
});
const apiKeySubtitleDiv = mkRichEl('DIV', [
  mkDomText('Add '),
  mkRichEl('SPAN', [mkRichEl('A', [mkDomText('your Google AI Studio key')])]),
  mkDomText(' to use Gemini models at API pricing for chats on this computer.'),
]);
const apiKeyBizDocDiv = mkRichEl('DIV', [
  mkDomText('For Antigravity Business consumption options, see '),
  mkRichEl('A', [mkDomText('documentation')]),
  mkDomText('.'),
]);
const apiKeysSection = mkRichEl('DIV', [
  mkRichEl('H3', [mkDomText('API Keys')]),
  apiKeySubtitleDiv,
  mkRichEl('SPAN', [mkRichEl('SPAN', [], { 'aria-hidden': 'true' }), mkRichEl('SPAN', [apiKeyBadgeActiveTxt])], { 'data-testid': 'api-keys-status-badge' }),
  mkRichEl('SPAN', [mkRichEl('SPAN', [], { 'aria-hidden': 'true' }), mkRichEl('SPAN', [apiKeyBadgePendingTxt])], { 'data-testid': 'api-keys-status-badge' }),
  mkRichEl('SPAN', [apiKeyErrorTxt], { 'data-testid': 'gemini-api-key-error' }),
  mkRichEl('FORM', [apiKeyInput, apiKeyToggleBtn, apiKeyDelBtn], { 'data-testid': 'api-keys-form' }),
  apiKeyBizDocDiv,
], { 'data-testid': 'api-keys-section' });
const nonBadgeActiveTxt = mkDomText('Active');
const nonBadgeActiveWrap = mkRichEl('SPAN', [nonBadgeActiveTxt]);
translatePackedNode(apiKeysSection);
translatePackedNode(nonBadgeActiveWrap);
check('v2.42.0 打包态：API Keys 完整组件 DOM、属性、作用域状态与企业文档链接全量验证', [
  apiKeysSection.childNodes[0].childNodes[0].nodeValue,
  apiKeySubtitleDiv.textContent,
  apiKeyBadgeActiveTxt.nodeValue,
  nonBadgeActiveTxt.nodeValue,
  apiKeyBadgePendingTxt.nodeValue,
  apiKeyErrorTxt.nodeValue,
  apiKeyInput.getAttribute('placeholder'),
  apiKeyInput.getAttribute('aria-label'),
  apiKeyToggleBtn.getAttribute('aria-label'),
  apiKeyDelBtn.getAttribute('aria-label'),
  apiKeyDelBtn.getAttribute('title'),
  apiKeyBizDocDiv.textContent,
], [
  'API密钥',
  '添加你的Google AI Studio密钥，即可在本机对话中按API价格使用Gemini模型。',
  '使用中',
  '活跃',
  '未生效 — 重新启动以应用',
  '无法从系统钥匙串读取已保存的Gemini API密钥。请检查钥匙串访问权限或重置。',
  '输入API密钥',
  'Gemini API密钥',
  '显示API密钥',
  '删除密钥',
  '删除密钥',
  '有关Antigravity Business的消耗选项，请参阅文档。',
]);
check('v2.42.0 打包态：Go 后端 API Key 与 AI Studio 剩余动态/静态提示全覆盖', [
  translatePacked('Key still active — Relaunch to stop'),
  translatePacked('Using previous key — Relaunch to update'),
  translatePacked('Your Gemini API key is only active for personal plans. Relaunch Antigravity to use your current plan.'),
  translatePacked('Your Gemini API key is only active for personal plans. Relaunch Antigravity Dev to use your current plan.'),
  translatePacked('Gemini API key contains invalid characters'),
  translatePacked('Gemini API key exceeds maximum length of 1024 bytes'),
  translatePacked('Gemini API key is not available over remote control'),
  translatePacked('Gemini API key is only supported for personal consumer accounts in Antigravity Hub'),
  translatePacked('authentication expired; please sign in again'),
  translatePacked('unable to verify signed-in user'),
  translatePacked('web search is not supported by underlying BYOK model client'),
  translatePacked('image generation is not supported by underlying BYOK model client'),
  translatePacked('failed to initialize Gemini API key secret store'),
  translatePacked('failed to delete Gemini API key'),
  translatePacked('Saved Gemini API key ending in 7'),
  translatePacked('Successfully imported project: 测试 App from AI Studio'),
], [
  '密钥仍在使用中 — 重新启动以停用',
  '仍在使用旧密钥 — 重新启动以更新',
  '你的Gemini API密钥仅对个人方案生效。请重新启动Antigravity以使用当前方案。',
  '你的Gemini API密钥仅对个人方案生效。请重新启动Antigravity Dev以使用当前方案。',
  'Gemini API密钥包含无效字符',
  'Gemini API密钥超出最大长度限制（1024字节）',
  '远程控制模式下不支持使用Gemini API密钥',
  'Antigravity Hub中仅个人消费级账号支持Gemini API密钥',
  '身份验证已过期，请重新登录',
  '无法验证已登录用户',
  '底层BYOK模型客户端不支持网页搜索',
  '底层BYOK模型客户端不支持图像生成',
  '初始化Gemini API密钥存储失败',
  '删除Gemini API密钥失败',
  '已保存尾号为7的Gemini API密钥',
  '已成功从AI Studio导入项目：测试 App',
]);
const packedAiStudioLongInput = 'Successfully imported project:' + ' '.repeat(50000) + 'x';
const packedAiStudioT0 = Date.now();
const packedAiStudioLongOut = translatePacked(packedAiStudioLongInput);
check('v2.42.0 打包态：AI Studio 导入纯空白拒译与 5 万空格失配线性防回溯', [
  translatePacked('Successfully imported project:   from AI Studio'),
  packedAiStudioLongOut === packedAiStudioLongInput,
  Date.now() - packedAiStudioT0 < 50,
], [
  'Successfully imported project:   from AI Studio',
  true,
  true,
]);

// v2.43.0 打包紧凑态回归：硬空格正则兼容、侧边提问术语统一、非法日期拒译与属性自定义名称保护
const v243MarketDiv = mkRichEl('DIV', [mkDomText('3个插件·Synced 2 minutes ago·Maintained by Foo · Bar')], {}, ['text-sm', 'text-muted-foreground']);
const v243MarketRow = mkRichEl('DIV', [v243MarketDiv], { 'data-testid': 'manage-marketplace-row-dev' });
const v243BundleDisP = mkRichEl('P', [mkDomText('3个插件. Disabling or removing the bundle applies only to the ones it installed.')], {}, ['text-sm']);
const v243BundleDisCommaP = mkRichEl('P', [mkDomText('1,234个插件. Disabling or removing the bundle applies only to the ones it installed.')], {}, ['text-sm']);
const v243BundleDisUnknownP = mkRichEl('P', [mkDomText('1,234个插件. Disabling or removing the bundle has unknown notice.')], {}, ['text-sm']);
const v243BundleOrgP = mkRichEl('P', [mkDomText('4个插件. Managed by your organization. Disabling the bundle turns off its plugins.')], {}, ['text-sm']);
const v243BundleOrgCommaP = mkRichEl('P', [mkDomText('1,234个插件. Managed by your organization.')], {}, ['text-sm']);
const v243BundleWrap = mkRichEl('DIV', [v243BundleDisP, v243BundleDisCommaP, v243BundleDisUnknownP, v243BundleOrgP, v243BundleOrgCommaP], { 'data-testid': 'bundle-detail' });
const v243WorkedCompactTxt = mkDomText('已工作6m');
const v243WorkedCompactBtn = mkRichEl('BUTTON', [mkRichEl('SPAN', [v243WorkedCompactTxt])], { 'data-testid': 'worked-for-collapsible' });
const v243WsNameSpan = mkRichEl('SPAN', [mkDomText('Alpha · Beta')]);
const v243WsBtn = mkRichEl('BUTTON', [v243WsNameSpan], {
  'data-testid': 'project-selector-trigger',
  'aria-label': '  Select workspace, current: Alpha · Beta (Lab-02)  ',
});
const v243LiveBtn = mkRichEl('BUTTON', [], {
  'data-testid': 'computer-subagent-open-live',
  'aria-label': ' Started Build · QA, Watch live ',
});
const v243McpCfgBtn = mkRichEl('BUTTON', [], {
  'data-testid': 'mcp-server-configure',
  'aria-label': ' Configure Dev · Tools, values missing ',
});
const v243SubagentLabelTxt = mkDomText('Started 测试 App');
const v243SubagentLabelSpan = mkRichEl('SPAN', [v243SubagentLabelTxt], {
  'data-testid': 'computer-subagent-label',
});
const v243FinalMiddotTxt = mkDomText('Open 测试 App');
const v243FinalMiddotBtn = mkRichEl('BUTTON', [mkRichEl('SPAN', [v243FinalMiddotTxt])], {
  'data-testid': 'computer-live-final-open-app',
  title: 'Open 测试 App',
});
const v243McpRemoveBtn = mkRichEl('BUTTON', [], {
  'data-testid': 'mcp-app-context-group-item-remove',
  'aria-label': ' Remove Dev · Tools ',
});
const v243EmptyDelSideQBtn = mkRichEl('BUTTON', [], {
  'aria-label': 'Delete side question: ',
});
const v243FilterBtn = mkRichEl('BUTTON', [], {
  'data-testid': 'conversations-palette-filter-trigger',
  'aria-label': ' Sort and filter conversations (3 active) ',
});
const v243DelSideQBtn = mkRichEl('BUTTON', [], {
  'aria-label': 'Delete side question: How does caching work?',
});
const v243UnsyncedP = mkRichEl('P', [mkDomText('测试 App has not synced yet. Its plugins show up here once it has.')]);
const v243UnsyncedBox = mkRichEl('DIV', [v243UnsyncedP], { 'data-testid': 'marketplace-unsynced' });
const v243ImportP = mkRichEl('P', [mkDomText("Choose what to bring over from 测试 App. Your existing setup won't be affected.")]);
const v243ImportBox = mkRichEl('DIV', [v243ImportP], { 'data-testid': 'settings-import-modal' });
const v243AlwaysTxt = mkDomText('Always allow 测试 App');
const v243AlwaysBtn = mkRichEl('BUTTON', [mkRichEl('SPAN', [v243AlwaysTxt])], {
  'data-testid': 'computer-app-policy-always',
  'data-decision-row': 'true',
});
const v243AutoRunTxt = mkDomText('Running: 测试 App');
const v243AutoRunRow = mkRichEl('DIV', [mkRichEl('DIV', [mkRichEl('SPAN', [v243AutoRunTxt], {}, ['truncate'])])], {
  'data-testid': 'automation-run',
  'data-outcome': 'running',
});
translatePackedNode(v243MarketRow);
translatePackedNode(v243BundleWrap);
translatePackedNode(v243WorkedCompactBtn);
translatePackedNode(v243WsBtn);
translatePackedNode(v243LiveBtn);
translatePackedNode(v243McpCfgBtn);
translatePackedNode(v243SubagentLabelSpan);
translatePackedNode(v243FinalMiddotBtn);
translatePackedNode(v243McpRemoveBtn);
translatePackedNode(v243EmptyDelSideQBtn);
translatePackedNode(v243FilterBtn);
translatePackedNode(v243DelSideQBtn);
translatePackedNode(v243UnsyncedBox);
translatePackedNode(v243ImportBox);
translatePackedNode(v243AlwaysBtn);
translatePackedNode(v243AutoRunRow);
check('v2.43.0 打包紧凑态：marketplaceStatus / bundle-detail / worked-for-collapsible 无空格与千分位兼容', [
  v243MarketDiv.textContent,
  v243BundleDisP.textContent,
  v243BundleDisCommaP.textContent,
  v243BundleDisUnknownP.textContent,
  v243BundleOrgP.textContent,
  v243BundleOrgCommaP.textContent,
  translatePacked('1,234 plugins. Adding the bundle installs plugins it gains later.'),
  translatePacked('1,234 plugins. Add bundle installs all of them.'),
  translatePacked('1 plugin. Add bundle installs it.'),
  translatePacked('1,234 plugins. Add bundle installs 567; the ones you already have stay as they are.'),
  v243WorkedCompactTxt.nodeValue,
], [
  '3个插件 · 上次同步：2分钟前 · 由Foo · Bar维护',
  '共3个插件。禁用或移除组合包仅影响由该组合包安装的插件。',
  '共1,234个插件。禁用或移除组合包仅影响由该组合包安装的插件。',
  '1,234个插件. Disabling or removing the bundle has unknown notice.',
  '4个插件。由你的组织管理。禁用此组合包会同时禁用其中的插件。',
  '1,234个插件。由你的组织管理。',
  '共1,234个插件。添加此组合包后，未来新增的插件将自动安装。',
  '共1,234个插件。点击“添加组合包”将全部安装。',
  '共1个插件。点击“添加组合包”即可安装。',
  '共1,234个插件。点击“添加组合包”将安装其余567个；已安装的插件保持不变。',
  '总耗时6分钟',
]);
check('v2.43.0 打包紧凑态：属性首尾空白、用户自定义名称间隔号保护、侧边提问统一与非法日期拒译', [
  v243WsBtn.getAttribute('aria-label'),
  v243LiveBtn.getAttribute('aria-label'),
  v243McpCfgBtn.getAttribute('aria-label'),
  v243SubagentLabelTxt.nodeValue,
  v243FinalMiddotTxt.nodeValue,
  v243FinalMiddotBtn.getAttribute('title'),
  v243McpRemoveBtn.getAttribute('aria-label'),
  v243EmptyDelSideQBtn.getAttribute('aria-label'),
  v243FilterBtn.getAttribute('aria-label'),
  v243DelSideQBtn.getAttribute('aria-label'),
  translatePacked('Delete side question: 测试 App'),
  translatePacked('Delete Side Question:'),
  translatePacked('Delete side question :'),
  translatePacked('3 comments on 测试 App. Open'),
  translatePacked('1 comment on 测试 App. Open'),
  translatePacked('2 comments on 测试 App'),
  translatePacked('Click to load video from cdn.example.com — "测试 App"'),
  translatePacked('Select workspace, current: 测试 App'),
  translatePacked('Managed by the Memory plugin. Disable the plugin to turn off or switch to built-in Memory'),
  v243UnsyncedP.textContent,
  v243ImportP.textContent,
  v243AlwaysTxt.nodeValue,
  v243AutoRunTxt.nodeValue,
  translatePacked('Delete side question: ' + 'q'.repeat(130)),
  translatePacked('Delete side question: ' + 'q'.repeat(161)),
  translatePacked('Feb 31, 9:00 AM'),
  translatePacked('Apr 31, 9:00 AM'),
  translatePacked('Feb 29, 2025, 9:00 AM'),
], [
  '  选择工作区，当前：Alpha · Beta（Lab-02）  ',
  ' 已启动Build · QA，实时观看 ',
  ' 配置Dev · Tools（部分配置项缺失） ',
  '已启动测试 App',
  '打开测试 App',
  '打开测试 App',
  ' 移除Dev · Tools ',
  'Delete side question: ',
  ' 排序并筛选对话（已启用3项） ',
  '删除侧边提问：How does caching work?',
  '删除侧边提问：测试 App',
  'Delete Side Question:',
  'Delete side question :',
  '针对“测试 App”的3条评论。打开',
  '针对“测试 App”的1条评论。打开',
  '针对“测试 App”的2条评论',
  '点击从cdn.example.com加载视频：“测试 App”',
  '选择工作区，当前：测试 App',
  '当前由“记忆”插件管理。禁用该插件后，即可关闭记忆功能或切换到内置记忆。',
  '测试 App尚未同步。同步后，其中的插件会显示在此处。',
  '请选择要从测试 App导入的内容。你现有的配置不会受到影响。',
  '始终允许测试 App',
  '正在运行：测试 App',
  '删除侧边提问：' + 'q'.repeat(130),
  'Delete side question: ' + 'q'.repeat(161),
  'Feb 31, 9:00 AM',
  'Apr 31, 9:00 AM',
  'Feb 29, 2025, 9:00 AM',
]);

check('打包态动态规则：Updated Dec 3', translatePacked('Updated Dec 3'), '更新于12月3日');
check('打包态动态规则：20h ago', translatePacked('20h ago'), '20小时前');
check('打包态动态规则：Editing webviewPopupSecurity.js', translatePacked('Editing webviewPopupSecurity.js'), '正在编辑webviewPopupSecurity.js');
check('打包态动态规则：Running 中文任务名保留中中空格并去除中西空格', translatePacked('Running 采集 Gemini、账号'), '正在运行 采集Gemini、账号');
check('打包态动态规则：Explored 3 files, ran 5 commands', translatePacked('Explored 3 files, ran 5 commands'), '已探索3个文件，已执行5条命令');
check('打包态动态规则：50% left 保留百分号后空格', translatePacked('50% left'), '50% 可用');
check('打包态缓存命中幂等：Worked for 2m 47s 二次调用', translatePacked('Worked for 2m 47s'), '工作了2分47秒');
check('打包态保护未命中译文的混合原句不被改动', translatePacked('未匹配 Foo Bar 自定义原句'), '未匹配 Foo Bar 自定义原句');

// 4. 核验 app.asar.ready 实际打包结果
if (fs.existsSync(readyAsarPath)) {
  const preloadPacked = extractFileFromAsar(readyAsarPath, 'dist/preload.js');
  check('app.asar.ready preload.js 启用打包期紧凑开关', preloadPacked.includes(PACK_COMPACT_FLAG_ON), true);
  check('app.asar.ready preload.js 静态词典已预去空格', preloadPacked.includes('"Connect to WSL": "连接到WSL"'), true);

  for (const rel of INLINE_HTML_TARGETS) {
    const htmlJs = extractFileFromAsar(readyAsarPath, rel);
    check(
      `app.asar.ready ${rel} 已注入 lang="zh-CN" 与 text-autospace`,
      htmlJs.includes('lang="zh-CN"') &&
        htmlJs.includes('text-autospace:normal') &&
        htmlJs.includes('text-spacing-trim:trim-start') &&
        htmlJs.includes('font-kerning:normal'),
      true
    );
  }

  const splashJs = extractFileFromAsar(readyAsarPath, 'dist/provisionSplash.js');
  check('app.asar.ready provisionSplash.js 中文与英文间手动空格已移除', splashJs.includes('正在下载Antigravity二进制组件……'), true);

  // 原生菜单、系统弹窗与错误提示保持手动中西文空格与间隔号两侧空格，同时完成标点规范化
  const sshArgsJs = extractFileFromAsar(readyAsarPath, 'dist/remote/sshArgs.js');
  check('app.asar.ready 原生弹窗 sshArgs.js 保留手动中西文空格', sshArgsJs.includes('SSH 端口转发失败'), true);
  check('app.asar.ready 原生弹窗 sshArgs.js 全角括号规范化', sshArgsJs.includes('无法连接到 SSH 主机（${String(code)}）。'), true);

  const trayCtrlJs = extractFileFromAsar(readyAsarPath, 'dist/computer/desktopTrayController.js');
  check('app.asar.ready 托盘 desktopTrayController.js 保留间隔号两侧空格', trayCtrlJs.includes('return `${r.label}${app} · ${STATUS_TEXT[r.status]}`;'), true);

  const mainJs = extractFileFromAsar(readyAsarPath, 'dist/main.js');
  check('app.asar.ready main.js 中文弯引号规范化', mainJs.includes('WSL 发行版“${WSL_DISTRO}”已不再安装。'), true);

  const wslJs = extractFileFromAsar(readyAsarPath, 'dist/wsl.js');
  check(
    'app.asar.ready wsl.js 全角冒号、弯引号与六点省略号规范化',
    wslJs.includes('无法在 WSL 中打开此位置：${winPath}') &&
      wslJs.includes('此文件夹属于 WSL 发行版“${unc[1]}”，但当前窗口连接到“${distro}”。') &&
      wslJs.includes("'正在下载 Antigravity 二进制组件……'") &&
      wslJs.includes('`正在安装到 ${distro}……`'),
    true
  );

  const signInCbJs = extractFileFromAsar(readyAsarPath, 'dist/remote/signInCallback.js');
  check('app.asar.ready signInCallback.js 全角括号规范化', signInCbJs.includes('无法完成登录（HTTP ${status}）。'), true);

  const sshBridgeJs = extractFileFromAsar(readyAsarPath, 'dist/remote/sshBridge.js');
  check('app.asar.ready sshBridge.js 中文弯引号规范化', sshBridgeJs.includes('请输入 SSH 主机，例如“devbox”或“user@host”。'), true);

  const sshConfigJs = extractFileFromAsar(readyAsarPath, 'dist/remote/sshConfigHosts.js');
  check(
    'app.asar.ready sshConfigHosts.js 全角括号规范化',
    sshConfigJs.includes('文件开头包含字节顺序标记（BOM）') && sshConfigJs.includes('不能位于网络共享路径上（${shown}）。'),
    true
  );

  const sshConnJs = extractFileFromAsar(readyAsarPath, 'dist/remote/sshConnection.js');
  check(
    'app.asar.ready sshConnection.js 全角括号与弯引号规范化',
    sshConnJs.includes('拒绝停止（HTTP ${status}）。') &&
      sshConnJs.includes('提供登录令牌（${why}）。') &&
      sshConnJs.includes('无法运行“${sshBin}”。') &&
      sshConnJs.includes('通过 SSH 隧道响应（${(0, types_1.sanitizeRemoteText)(lastErr, 200)}）。') &&
      sshConnJs.includes('重新登录（${errorMessage(err)}）。'),
    true
  );

  const sshDestJs = extractFileFromAsar(readyAsarPath, 'dist/remote/sshDestination.js');
  check(
    'app.asar.ready sshDestination.js 全部直引号转中文弯引号',
    !sshDestJs.includes('缺少 "@" 之前的用户名。') &&
      sshDestJs.includes('缺少“@”之前的用户名。') &&
      sshDestJs.includes('“]”后存在意外字符“${rest}”。') &&
      sshDestJs.includes('例如“devbox”或“user@host:2222”。'),
    true
  );

  const menuJs = extractFileFromAsar(readyAsarPath, 'dist/menu.js');
  check(
    'app.asar.ready 原生菜单 menu.js 保留手动中西文空格',
    menuJs.includes("'Connect to WSL': '连接到 WSL'") && menuJs.includes("'About Antigravity': '关于 Antigravity'"),
    true
  );

  const remoteMgrJs = extractFileFromAsar(readyAsarPath, 'dist/remote/remoteManager.js');
  check(
    'app.asar.ready remoteManager.js SERVER_TOO_OLD 使用中文全角括号',
    remoteMgrJs.includes('仍在运行旧版 Antigravity 服务端（${(0, types_1.sanitizeRemoteText)(running.version, 64)}），未能更新至'),
    true
  );
}

console.log(`\n=== personal-pack-transform 结果: ${passed}/${total} 通过 ===`);
if (passed !== total) {
  console.error('❌ personal-pack-transform 存在失败用例');
  process.exit(1);
}
console.log('✅ personal-pack-transform 全部通过');

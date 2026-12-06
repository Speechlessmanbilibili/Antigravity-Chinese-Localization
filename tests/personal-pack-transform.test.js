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
check('保留：分隔符与运算符空格', stripCjkAsciiSpacing('远程 - SSH / 工作区 + 工作树 / 旁白视图 · AI 生成'), '远程 - SSH / 工作区 + 工作树 / 旁白视图 · AI生成');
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
  'globalThis.__packedTranslateString = translateString;\n$1'
);
vm.createContext(sandbox);
vm.runInContext(exportSnippet, sandbox);
const translatePacked = sandbox.__packedTranslateString;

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
check('打包态动态规则：Next run on December 10 around 9:00 AM GMT+8', translatePacked('Next run on December 10 around 9:00 AM GMT+8'), '下次运行：12月10日9:00 AM GMT+8左右');
check('打包态动态规则：Thought for 12s', translatePacked('Thought for 12s'), '思考了12秒');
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

  // 原生菜单、系统弹窗与错误提示保持手动中西文空格（与 Web UI 形成鲜明对比）
  const sshArgsJs = extractFileFromAsar(readyAsarPath, 'dist/remote/sshArgs.js');
  check('app.asar.ready 原生弹窗 sshArgs.js 保留手动中西文空格', sshArgsJs.includes('SSH 端口转发失败'), true);
  const menuJs = extractFileFromAsar(readyAsarPath, 'dist/menu.js');
  check(
    'app.asar.ready 原生菜单 menu.js 保留手动中西文空格',
    menuJs.includes("'Connect to WSL': '连接到 WSL'") && menuJs.includes("'About Antigravity': '关于 Antigravity'"),
    true
  );
}

console.log(`\n=== personal-pack-transform 结果: ${passed}/${total} 通过 ===`);
if (passed !== total) {
  console.error('❌ personal-pack-transform 存在失败用例');
  process.exit(1);
}
console.log('✅ personal-pack-transform 全部通过');

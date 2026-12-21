'use strict';

/**
 * 个人分支打包期排版变换模块：
 * 1. 仅在打包生成 app.asar.ready 时移除静态词典、动态模板输出与内联 HTML 中“汉字与字母或数字之间”的单个半角空格，
 *    以及全角中文间隔号“·”两侧的半角空格，将中西文间距交给 Chromium 的 CSS text-autospace: normal 自动排版；
 * 2. 严格保留其余符号边界（如 /browser、.gitignore、@drive:、100% 的、600,000+ 真实、—、-、+、`）、
 *    纯西文与单位空格（如 64 KB、20 MB）及中中分隔空格（如 正在运行 采集……）；
 * 3. 为 8 个不经由 preload.js 的独立内联 HTML 页面注入 lang="zh-CN" 与全域中文排版增强样式；
 * 4. 在打包期精准规范主进程与弹窗文案中的残留半角冒号、成对半角括号、直引号、单省略号及全角间隔号两侧空格，
 *    同时严格保留原生菜单、托盘与系统对话框中的手动中西文空格，避免原生控件因不支持 text-autospace 而挤成一团；
 * 5. 在打包期仅向主窗口 dist/preload.js 幂等注入用户消息气泡 LaTeX 数学公式渲染模块（向导页 wizardPreload.js 不冗余携带）。
 */

const {
  buildDomTranslatorInjection,
  buildPersonalUserLatexInjection,
  USER_LATEX_START_MARKER,
  USER_LATEX_END_MARKER,
  dictionary,
  coreWords,
} = require('./build-injection');

const START_MARKER = '// Antigravity 2.0 Chinese Localization Engine Enhanced';
const END_MARKER = '// Antigravity 2.0 Chinese Localization Engine End';
const PACK_COMPACT_FLAG_OFF = 'const __AGY_PACK_AUTOSPACE_COMPACT__ = false;';
const PACK_COMPACT_FLAG_ON = 'const __AGY_PACK_AUTOSPACE_COMPACT__ = true;';

// 需要同步注入 lang="zh-CN"、text-autospace 样式与去除手动中西文空格的独立内联 HTML 模块（相对于 extracted/）
const INLINE_HTML_TARGETS = new Set([
  'dist/provisionSplash.js',
  'dist/loadingOverlay.js',
  'dist/ideInstall/wizardHtml.js',
  'dist/remote/disconnectedPage.js',
  'dist/remote/signInCallback.js',
  'dist/remote/sshPrompts.js',
  'dist/cablev2.js',
  'dist/mcpAppViews.js',
]);

// 无引号单行排版样式，可安全插入单引号、双引号或模板字符串包裹的内联 HTML </style> 之前
const INLINE_HTML_TYPOGRAPHY_CSS =
  ':root,body,button,input,textarea,select,option,dialog,[contenteditable=true],::placeholder,::before,::after{' +
  'text-spacing-trim:trim-start;text-autospace:normal;font-kerning:normal}' +
  'code,code *,code::before,code::after,pre,pre *,pre::before,pre::after,kbd,kbd *,kbd::before,kbd::after,samp,samp *,var,var *{' +
  'text-spacing-trim:space-all;text-autospace:no-autospace;font-feature-settings:normal}';

// 移除汉字与拉丁字母或数字之间的单个半角空格，以及全角中文间隔号“·”两侧的半角空格；
// 保留其余符号（/ . @ % + — -）、单位与中中分隔空格
function stripCjkAsciiSpacing(text) {
  if (typeof text !== 'string' || !text.includes(' ')) {
    return text;
  }
  return text
    .replace(/([\u4e00-\u9fff]) ([A-Za-z0-9])/g, '$1$2')
    .replace(/([A-Za-z0-9]) ([\u4e00-\u9fff])/g, '$1$2')
    .replace(/ +·/g, '·')
    .replace(/· +/g, '·');
}

// 对词典对象的所有中文译文值做确定性去空格，不改动原始对象与英文键名
function compactDictionaryObject(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    out[k] = typeof v === 'string' ? stripCjkAsciiSpacing(v) : v;
  }
  return out;
}

// 生成打包态注入脚本：静态词典已完成去空格且开启打包期动态去空格开关，零静态查表运行时开销
function buildPackedDomTranslatorInjection(customDictionary = dictionary, customCoreWords = coreWords) {
  const compactedDict = compactDictionaryObject(customDictionary);
  const compactedCore = compactDictionaryObject(customCoreWords);
  const assembled = buildDomTranslatorInjection(compactedDict, compactedCore);
  if (!assembled.includes(PACK_COMPACT_FLAG_OFF)) {
    throw new Error('dom-translator.js 缺少打包期自动间距开关常量 __AGY_PACK_AUTOSPACE_COMPACT__');
  }
  return assembled.replace(PACK_COMPACT_FLAG_OFF, PACK_COMPACT_FLAG_ON);
}

// 替换 preload.js / wizardPreload.js 中的内嵌汉化引擎块为打包态版本
function transformPreloadFileForPack(source, packedInjection = buildPackedDomTranslatorInjection()) {
  const startIdx = source.indexOf(START_MARKER);
  const endIdx = startIdx === -1 ? -1 : source.indexOf(END_MARKER, startIdx);
  if (startIdx === -1 || endIdx === -1) {
    throw new Error('preload 文件缺少标准汉化引擎起止标记，无法执行打包期替换');
  }
  return source.slice(0, startIdx) + packedInjection + source.slice(endIdx + END_MARKER.length);
}

// 幂等向主窗口 preload.js 注入或更新用户消息气泡 LaTeX 渲染模块（不注入向导页 wizardPreload.js）
function injectUserLatexIntoPreload(source, userLatexInjection = buildPersonalUserLatexInjection()) {
  const startIdx = source.indexOf(USER_LATEX_START_MARKER);
  const endIdx = source.indexOf(USER_LATEX_END_MARKER);
  if ((startIdx !== -1 && endIdx === -1) || (startIdx === -1 && endIdx !== -1) || (startIdx !== -1 && endIdx < startIdx)) {
    throw new Error('preload 文件中的用户消息 LaTeX 渲染模块起止标记残缺或顺序异常，无法执行打包期替换');
  }
  if (startIdx !== -1 && endIdx !== -1) {
    return source.slice(0, startIdx) + userLatexInjection + source.slice(endIdx + USER_LATEX_END_MARKER.length);
  }
  const normalizedTail = source.endsWith('\n') ? source : source + '\n';
  return normalizedTail + '\n' + userLatexInjection + '\n';
}

// 为独立内联 HTML 页面注入简中语言标记、text-autospace 样式并移除汉字与字母或数字间的手动空格
function transformInlineHtmlModule(relPath, source) {
  let out = source;
  // 1. 统一文档根节点语言为 zh-CN
  out = out.replace(/<html\s+lang="en"/gi, '<html lang="zh-CN"');
  out = out.replace(/<html>/gi, '<html lang="zh-CN">');

  // 2. 幂等注入全域中文排版增强样式（位于首个 </style> 之前）
  if (!out.includes('text-autospace:normal')) {
    const closeStyleIdx = out.indexOf('</style>');
    if (closeStyleIdx === -1) {
      throw new Error(`${relPath} 未找到 </style> 标签，无法注入内联排版样式`);
    }
    out = out.slice(0, closeStyleIdx) + INLINE_HTML_TYPOGRAPHY_CSS + out.slice(closeStyleIdx);
  }

  // 3. 移除内联中文文案中汉字与字母或数字之间的单个半角空格（不破坏任何纯 ASCII JS 语法或 HTML 属性）
  out = stripCjkAsciiSpacing(out);
  return out;
}

// 主进程脚本打包期中文标点精确规范映射表（仅修正半角冒号/括号/直引号、单省略号及全角间隔号两侧空格，保留原生控件中西文空格）
const MAIN_PROCESS_PUNCTUATION_PATCHES = {
  'dist/computer/hudAgents.js': [
    [
      "text: `${(0, overlay_1.overlayDisplayName)(label)} · ${app || '正在启动'} · ${stopped ? '已停止' : paused ? '已暂停' : (m === 'foreground' ? '前台' : '后台')}`,",
      "text: `${(0, overlay_1.overlayDisplayName)(label)}·${app || '正在启动'}·${stopped ? '已停止' : paused ? '已暂停' : (m === 'foreground' ? '前台' : '后台')}`,",
    ],
  ],
  'dist/computer/desktopTrayController.js': [
    [
      'return `${r.label}${app} · ${STATUS_TEXT[r.status]}`;',
      'return `${r.label}${app}·${STATUS_TEXT[r.status]}`;',
    ],
  ],
  'dist/main.js': [
    [
      'WSL 发行版 "${WSL_DISTRO}" 已不再安装。',
      'WSL 发行版“${WSL_DISTRO}”已不再安装。',
    ],
  ],
  'dist/wsl.js': [
    [
      '此文件夹属于 WSL 发行版 "${unc[1]}"，但当前窗口连接到 "${distro}"。',
      '此文件夹属于 WSL 发行版“${unc[1]}”，但当前窗口连接到“${distro}”。',
    ],
    [
      '无法在 WSL 中打开此位置: ${winPath}',
      '无法在 WSL 中打开此位置：${winPath}',
    ],
    [
      "'正在下载 Antigravity 二进制组件\\u2026'",
      "'正在下载 Antigravity 二进制组件……'",
    ],
    [
      '`正在安装到 ${distro}\\u2026`',
      '`正在安装到 ${distro}……`',
    ],
  ],
  'dist/provisionSplash.js': [
    [
      "text.startsWith('Installing into ') ? text.replace('Installing into ', '正在安装到 ') : text",
      "text.startsWith('Installing into ') ? text.replace('Installing into ', '正在安装到 ').replace(/(?:\\.\\.\\.|\\u2026)$/, '……') : text",
    ],
  ],
  'dist/remote/signInCallback.js': [
    [
      '${host} 上的 Antigravity 无法完成登录 (HTTP ${status})。请返回 Antigravity 重新发起登录。',
      '${host} 上的 Antigravity 无法完成登录（HTTP ${status}）。请返回 Antigravity 重新发起登录。',
    ],
  ],
  'dist/remote/sshArgs.js': [
    [
      '无法连接到 SSH 主机 (${String(code)})。',
      '无法连接到 SSH 主机（${String(code)}）。',
    ],
  ],
  'dist/remote/sshBridge.js': [
    [
      '请输入 SSH 主机，例如 "devbox" 或 "user@host"。',
      '请输入 SSH 主机，例如“devbox”或“user@host”。',
    ],
  ],
  'dist/remote/sshConfigHosts.js': [
    [
      '文件开头包含字节顺序标记 (BOM)',
      '文件开头包含字节顺序标记（BOM）',
    ],
    [
      '不能位于网络共享路径上 (${shown})。',
      '不能位于网络共享路径上（${shown}）。',
    ],
  ],
  'dist/remote/sshConnection.js': [
    [
      '${this.label} 上的 Antigravity 服务端拒绝停止 (HTTP ${status})。',
      '${this.label} 上的 Antigravity 服务端拒绝停止（HTTP ${status}）。',
    ],
    [
      '${this.label} 上的 Antigravity 服务端未向此窗口提供登录令牌 (${why})。',
      '${this.label} 上的 Antigravity 服务端未向此窗口提供登录令牌（${why}）。',
    ],
    [
      '无法运行 "${sshBin}"。请安装 OpenSSH 或设置环境变量 ANTIGRAVITY_SSH_BIN。',
      '无法运行“${sshBin}”。请安装 OpenSSH 或设置环境变量 ANTIGRAVITY_SSH_BIN。',
    ],
    [
      '${this.label} 上的 Antigravity 服务端未通过 SSH 隧道响应 (${(0, types_1.sanitizeRemoteText)(lastErr, 200)})。',
      '${this.label} 上的 Antigravity 服务端未通过 SSH 隧道响应（${(0, types_1.sanitizeRemoteText)(lastErr, 200)}）。',
    ],
    [
      '请关闭占用该端口的程序后重新登录。(${errorMessage(err)})',
      '请关闭占用该端口的程序后重新登录（${errorMessage(err)}）。',
    ],
  ],
  'dist/remote/sshDestination.js': [
    ['缺少 "@" 之前的用户名。', '缺少“@”之前的用户名。'],
    ['用户名不能以 "-" 开头。', '用户名不能以“-”开头。'],
    ['"${shown}" 不是有效的用户名。', '“${shown}”不是有效的用户名。'],
    ['主机名不能以 "-" 开头。', '主机名不能以“-”开头。'],
    ['"${host}" 不是有效的主机名。', '“${host}”不是有效的主机名。'],
    ['端口 "${port}" 无效：请使用 1 到 65535 之间的数字。', '端口“${port}”无效：请使用 1 到 65535 之间的数字。'],
    ['"${addr}" 不是有效的 IPv6 地址。', '“${addr}”不是有效的 IPv6 地址。'],
    ['"${hostPort}" 中的 IPv6 地址后缺少 "]"。', '“${hostPort}”中的 IPv6 地址后缺少“]”。'],
    ['"]" 后存在意外字符 "${rest}"。', '“]”后存在意外字符“${rest}”。'],
    ['用户名 "${s}" 中的百分号编码无效。', '用户名“${s}”中的百分号编码无效。'],
    ['请在 ssh:// URI 的用户名中将 "@" 写作 %40。', '请在 ssh:// URI 的用户名中将“@”写作 %40。'],
    ['请输入 SSH 主机，例如 "devbox" 或 "user@host:2222"。', '请输入 SSH 主机，例如“devbox”或“user@host:2222”。'],
    ['SSH 主机地址不能以 "-" 开头。', 'SSH 主机地址不能以“-”开头。'],
  ],
};

// 按文件精确规范主进程文案中的残留半角标点与间隔号空格，不改动原生控件的中西文空格
function normalizeMainProcessPunctuation(relPath, source) {
  const patches = MAIN_PROCESS_PUNCTUATION_PATCHES[relPath];
  if (!patches || patches.length === 0) {
    return source;
  }
  let out = source;
  for (const [from, to] of patches) {
    if (out.includes(from)) {
      out = out.split(from).join(to);
    }
  }
  return out;
}

// 统一文件级打包变换入口：处理 preload、主进程中文标点规范化及 8 个内联 HTML 排版增强
function transformExtractedFileForPack(relPath, source, packedInjection, userLatexInjection) {
  const normalizedRel = String(relPath || '').replace(/\\/g, '/');
  if (normalizedRel === 'dist/preload.js') {
    const withTranslator = transformPreloadFileForPack(source, packedInjection);
    return injectUserLatexIntoPreload(withTranslator, userLatexInjection);
  }
  if (normalizedRel === 'dist/ideInstall/wizardPreload.js') {
    return transformPreloadFileForPack(source, packedInjection);
  }
  let out = normalizeMainProcessPunctuation(normalizedRel, source);
  if (INLINE_HTML_TARGETS.has(normalizedRel)) {
    out = transformInlineHtmlModule(normalizedRel, out);
  }
  return out;
}

module.exports = {
  INLINE_HTML_TARGETS,
  INLINE_HTML_TYPOGRAPHY_CSS,
  MAIN_PROCESS_PUNCTUATION_PATCHES,
  PACK_COMPACT_FLAG_OFF,
  PACK_COMPACT_FLAG_ON,
  USER_LATEX_START_MARKER,
  USER_LATEX_END_MARKER,
  stripCjkAsciiSpacing,
  compactDictionaryObject,
  buildPackedDomTranslatorInjection,
  buildPersonalUserLatexInjection,
  normalizeMainProcessPunctuation,
  transformPreloadFileForPack,
  injectUserLatexIntoPreload,
  transformInlineHtmlModule,
  transformExtractedFileForPack,
};

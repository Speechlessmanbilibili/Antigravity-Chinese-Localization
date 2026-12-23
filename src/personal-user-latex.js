// Antigravity Personal User Message LaTeX Renderer Start
// 个人 Fork 用户消息气泡 LaTeX 数学公式渲染模块：
// 1. 仅作用于已发送的用户消息正文（[data-testid="user-message-content"] 内 [data-quotable="true"]），
//    零改动 React 原始状态与底层数据，气泡下方复制与撤回按钮天然保持原始 LaTeX；
// 2. 采用“保留原 Text 节点原地占位 + 紧邻伴生渲染层”策略，绝不移除或移动 React 管理的节点；
// 3. 惰性初始化纯 JS 版 KaTeX 与样式表，未出现公式时不产生额外渲染与样式开销；
// 4. 支持行内 $...$、\(...\) 与块级 $$...$$、\[...\]，内置防代码块/金额/环境变量误伤护栏，
//    解析失败静默回退原文，并支持划选复制自动还原为原始 LaTeX 源码。
(function() {
  // 幂等初始化守卫，防止 preload 重复执行导致监听器与样式重复挂载
  if (typeof window !== 'undefined') {
    if (window.__agyPersonalUserLatexInitialized) return;
    window.__agyPersonalUserLatexInitialized = true;
  }

  // 兼容无完整 DOM 的单元测试沙箱环境
  if (typeof document === 'undefined' || !document) return;

  const USER_CONTENT_SELECTOR = '[data-testid="user-message-content"]';
  const QUOTABLE_SELECTOR = '[data-quotable="true"]';
  const RENDER_ROOT_ATTR = 'data-agy-user-latex';
  const RAW_LATEX_ATTR = 'data-agy-latex-raw';
  const TRIM_BEFORE_ATTR = 'data-agy-trim-before';
  const TRIM_AFTER_ATTR = 'data-agy-trim-after';
  const KATEX_STYLE_ID = 'agy-personal-user-latex-katex';
  const OVERRIDE_STYLE_ID = 'agy-personal-user-latex-overrides';

  // 安全与性能上限常量：防极端超长粘贴或恶意宏展开造成渲染卡顿
  const MAX_TEXT_LENGTH = 100000;
  const MAX_FORMULA_LENGTH = 4000;
  const MAX_FORMULAS_PER_NODE = 200;

  // 绝不进入渲染的语义或交互容器标签
  const SKIP_TAGS = new Set([
    'A',
    'BDI',
    'BUTTON',
    'CODE',
    'INPUT',
    'KBD',
    'MATH',
    'NOSCRIPT',
    'PRE',
    'SAMP',
    'SCRIPT',
    'STYLE',
    'SVG',
    'TEXTAREA',
  ]);

  // 与 Antigravity 官方 AI 回复保持一致的基础 KaTeX 宏定义（每次调用浅拷贝，避免 \gdef 跨公式污染）
  const BASE_MACROS = {
    '\\label': '\\@firstoftwo{}',
    '\\Sha': '\\mathord{\\text{\u0428}}',
  };

  // 打包期由 src/build-injection.js 注入的 KaTeX CSS（字体复用官方 gstatic 托管源）
  const KATEX_CSS_TEXT = /* __AGY_KATEX_CSS__ */ '';

  // 针对用户气泡内 whitespace-pre-wrap 与 word-break: break-word 的样式复位，防止公式被拆断或排版异常
  const OVERRIDE_CSS_TEXT = [
    '[data-agy-user-latex="1"] {',
    '  display: inline;',
    '}',
    '[data-agy-user-latex="1"] .agy-user-math-inline {',
    '  display: inline;',
    '  white-space: normal;',
    '  word-break: normal;',
    '  overflow-wrap: normal;',
    '}',
    '[data-agy-user-latex="1"] .agy-user-math-display {',
    '  display: block;',
    '  margin: 0.5em 0;',
    '  overflow-x: auto;',
    '  overflow-y: hidden;',
    '  text-align: center;',
    '  white-space: normal;',
    '  word-break: normal;',
    '  overflow-wrap: normal;',
    '  max-width: 100%;',
    '}',
    '[data-agy-user-latex="1"] .agy-user-math-display > .katex-display {',
    '  margin: 0;',
    '}',
    '[data-agy-user-latex="1"] .katex,',
    '[data-agy-user-latex="1"] .katex * {',
    '  word-break: normal;',
    '  overflow-wrap: normal;',
    '  text-spacing-trim: space-all;',
    '  text-autospace: no-autospace;',
    '}',
    '[data-agy-user-latex="1"] .katex {',
    '  font-size: 1.1em;',
    '  unicode-bidi: isolate;',
    '}',
    // 钉死隐藏的 MathML 辅助定位框，避免其飘移撑大外层 scrollHeight
    '[data-agy-user-latex="1"] .katex .katex-mathml {',
    '  top: 0;',
    '  left: 0;',
    '}',
    // 截断 KaTeX 内部 .pstrut 向下 1～2px 不可见布局溢出，防止短公式气泡误触发 user-message-content 的溢出折叠与 cursor-pointer 手型光标；
    // 上下留 2px 安全内边距保证可见笔画绝不被裁切，且不干扰真正多行长消息的正常折叠展开
    '[data-testid="user-message-content"]:has([data-agy-user-latex="1"]) > [data-quotable="true"] {',
    '  padding-top: 2px;',
    '  padding-bottom: 2px;',
    '  overflow-y: clip;',
    '  overflow-x: visible;',
    '}',
  ].join('\n');

  // 惰性初始化纯 JS 版 KaTeX 运行时，严格隔离 module/exports 避免污染 Electron preload 导出对象
  let cachedKatex = null;
  let katexLoadAttempted = false;
  function getKatexRuntime() {
    if (katexLoadAttempted) return cachedKatex;
    katexLoadAttempted = true;
    try {
      const loader = function() {
        const module = { exports: {} };
        const exports = module.exports;
        const define = undefined;
        /* __AGY_KATEX_RUNTIME__ */
        return module.exports;
      };
      const loaded = loader();
      if (loaded && typeof loaded.renderToString === 'function') {
        cachedKatex = loaded;
      }
    } catch (_) {
      cachedKatex = null;
    }
    return cachedKatex;
  }

  // 按需幂等挂载 KaTeX 样式表与用户气泡排版复位样式（解决全新空白对话中官方 KaTeX CSS 懒加载尚未触发的问题）
  function ensureLatexStyles() {
    if (typeof document.createElement !== 'function') return;
    const container = document.head || document.documentElement;
    if (!container || typeof container.appendChild !== 'function') return;

    if (KATEX_CSS_TEXT) {
      const existingKatex = typeof document.getElementById === 'function'
        ? document.getElementById(KATEX_STYLE_ID)
        : null;
      if (!existingKatex) {
        const katexStyle = document.createElement('style');
        katexStyle.id = KATEX_STYLE_ID;
        katexStyle.textContent = KATEX_CSS_TEXT;
        container.appendChild(katexStyle);
      }
    }

    const existingOverride = typeof document.getElementById === 'function'
      ? document.getElementById(OVERRIDE_STYLE_ID)
      : null;
    if (!existingOverride) {
      const overrideStyle = document.createElement('style');
      overrideStyle.id = OVERRIDE_STYLE_ID;
      overrideStyle.textContent = OVERRIDE_CSS_TEXT;
      container.appendChild(overrideStyle);
    } else if (existingOverride.textContent !== OVERRIDE_CSS_TEXT) {
      existingOverride.textContent = OVERRIDE_CSS_TEXT;
    }
  }

  // 快速字符判断工具（全部为 O(1) 字符码比较，零正则回溯）
  function isAsciiAlphaNum(ch) {
    if (!ch) return false;
    const c = ch.charCodeAt(0);
    return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  }

  function isInlineWhitespace(ch) {
    return ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n' || ch === '\f' || ch === '\v';
  }

  // 中文全角句逗标点：不应裸出现在单 $ 数学模式顶层，也不应紧邻单 $ 闭定界符之前
  const CJK_SENTENCE_PUNCT = new Set(['，', '。', '；', '：', '！', '？', '、']);

  // 闭 $ 紧后若出现 ASCII 字母/数字或新公式/Shell 变量起始符（\ { (），判定为误配对
  function isInvalidInlineDollarAfter(ch) {
    return isAsciiAlphaNum(ch) || ch === '\\' || ch === '{' || ch === '(';
  }

  // 检查单 $ 行内表达式的数学模式顶层（跳过 \text / \mathrm / \textrm / \operatorname / \mbox / \hbox 文本分组）
  // 是否裸含中文全角句逗标点，用于阻断“预算$50，求$...”一类的跨句误配对
  function hasBareCjkSentencePunctInMath(expr) {
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (ch === '\\') {
        let j = i + 1;
        while (j < expr.length && ((expr.charCodeAt(j) >= 65 && expr.charCodeAt(j) <= 90) || (expr.charCodeAt(j) >= 97 && expr.charCodeAt(j) <= 122))) {
          j++;
        }
        const cmd = expr.slice(i + 1, j);
        if (cmd === 'text' || cmd === 'textrm' || cmd === 'mathrm' || cmd === 'operatorname' || cmd === 'mbox' || cmd === 'hbox') {
          let k = j;
          while (k < expr.length && (expr[k] === ' ' || expr[k] === '\t')) k++;
          if (k < expr.length && expr[k] === '{') {
            let depth = 1;
            k++;
            while (k < expr.length && depth > 0) {
              if (expr[k] === '\\') {
                k += 2;
                continue;
              }
              if (expr[k] === '{') depth++;
              else if (expr[k] === '}') depth--;
              k++;
            }
            i = k;
            continue;
          }
        }
        i = j > i + 1 ? j : i + 2;
        continue;
      }
      if (CJK_SENTENCE_PUNCT.has(ch)) {
        return true;
      }
      i++;
    }
    return false;
  }

  // 判断当前位置是否处于行首（含最多 3 个前导空格），用于识别围栏代码块
  function isAtFenceLineStart(text, idx) {
    let p = idx - 1;
    let spaces = 0;
    while (p >= 0 && text[p] === ' ') {
      spaces++;
      p--;
    }
    return spaces <= 3 && (p < 0 || text[p] === '\n' || text[p] === '\r');
  }

  // 跳过围栏代码块（``` 或 ~~~），返回块结束后的索引；若非合法围栏开头返回 -1
  function scanFencedCodeBlock(text, startIdx) {
    const ch = text[startIdx];
    if (ch !== '`' && ch !== '~') return -1;
    if (!isAtFenceLineStart(text, startIdx)) return -1;

    let fenceLen = 0;
    let p = startIdx;
    while (p < text.length && text[p] === ch) {
      fenceLen++;
      p++;
    }
    if (fenceLen < 3) return -1;

    // 推进到开围栏信息串行尾；反引号围栏的信息串中不得包含反引号（遵循 CommonMark）
    while (p < text.length && text[p] !== '\n') {
      if (ch === '`' && text[p] === '`') return -1;
      p++;
    }
    if (p < text.length && text[p] === '\n') p++;

    // 逐行查找匹配的关闭围栏
    while (p < text.length) {
      const lineStart = p;
      let leadSpaces = 0;
      while (p < text.length && text[p] === ' ' && leadSpaces < 4) {
        leadSpaces++;
        p++;
      }
      if (leadSpaces <= 3 && p < text.length && text[p] === ch) {
        let closeLen = 0;
        while (p < text.length && text[p] === ch) {
          closeLen++;
          p++;
        }
        while (p < text.length && (text[p] === ' ' || text[p] === '\t' || text[p] === '\r')) {
          p++;
        }
        if (closeLen >= fenceLen && (p >= text.length || text[p] === '\n')) {
          return p < text.length ? p + 1 : p;
        }
      }
      // 跳过当前行剩余部分
      p = lineStart;
      while (p < text.length && text[p] !== '\n') p++;
      if (p < text.length && text[p] === '\n') p++;
    }

    // 未闭合围栏按 CommonMark 延伸至文本末尾
    return text.length;
  }

  // 跳过行内代码（支持多反引号定界，不跨空行），返回结束索引；未闭合则返回 -1
  function scanInlineCode(text, startIdx) {
    if (text[startIdx] !== '`') return -1;
    let tickLen = 0;
    let p = startIdx;
    while (p < text.length && text[p] === '`') {
      tickLen++;
      p++;
    }
    while (p < text.length) {
      if (text[p] === '\n') {
        // 不跨空行，避免单个孤立反引号吞掉后续段落中的全部公式
        let q = p + 1;
        while (q < text.length && (text[q] === ' ' || text[q] === '\t' || text[q] === '\r')) q++;
        if (q < text.length && text[q] === '\n') return -1;
        p++;
        continue;
      }
      if (text[p] === '`') {
        let closeLen = 0;
        while (p < text.length && text[p] === '`') {
          closeLen++;
          p++;
        }
        if (closeLen === tickLen) {
          return p;
        }
        continue;
      }
      p++;
    }
    return -1;
  }

  // 查找 \(...\) 或 \[...\] 的闭合位置（尊重反斜杠转义，行内 \(...\) 不跨空行且 \ 后紧跟换行不跳过换行）
  function findEscapedMathClose(text, contentStart, closeChar, allowBlankLine) {
    const limit = Math.min(text.length, contentStart + MAX_FORMULA_LENGTH);
    let p = contentStart;
    while (p < limit) {
      const ch = text[p];
      if (!allowBlankLine && ch === '\n') {
        let q = p + 1;
        while (q < limit && (text[q] === ' ' || text[q] === '\t' || text[q] === '\r')) q++;
        if (q < limit && text[q] === '\n') return -1;
      }
      if (ch === '\\') {
        if (p + 1 < text.length && text[p + 1] === closeChar) {
          return p;
        }
        if (!allowBlankLine && p + 1 < limit && (text[p + 1] === '\n' || text[p + 1] === '\r')) {
          p += 1;
          continue;
        }
        p += 2;
        continue;
      }
      p++;
    }
    return -1;
  }

  // 查找块级 $$...$$ 的闭合位置（尊重反斜杠转义，跳过超过 2 个连续 $ 的串）
  function findDisplayDollarClose(text, contentStart) {
    const limit = Math.min(text.length, contentStart + MAX_FORMULA_LENGTH);
    let p = contentStart;
    while (p < limit) {
      if (text[p] === '\\') {
        p += 2;
        continue;
      }
      if (text[p] === '$') {
        let run = 0;
        while (p + run < text.length && text[p + run] === '$') run++;
        if (run === 2) {
          return p;
        }
        p += run;
        continue;
      }
      p++;
    }
    return -1;
  }

  // 查找行内 $...$ 的闭合位置：
  // 不跨换行（行尾反斜杠紧贴换行亦立即中止）、开 $ 后非空白、闭 $ 前非空白与中文句逗标点、
  // 闭 $ 后非 ASCII 字母/数字及新公式或 Shell 起始符（\ { (），遇到非法未转义 $ 立即中止保持 O(N)
  function findInlineDollarClose(text, openIdx) {
    const contentStart = openIdx + 1;
    if (contentStart >= text.length) return -1;
    if (isAsciiAlphaNum(text[openIdx - 1])) return -1;
    if (isInlineWhitespace(text[contentStart]) || text[contentStart] === '$') return -1;

    const limit = Math.min(text.length, contentStart + MAX_FORMULA_LENGTH);
    let p = contentStart;
    while (p < limit) {
      const ch = text[p];
      if (ch === '\n' || ch === '\r') {
        return -1;
      }
      if (ch === '\\') {
        if (p + 1 >= limit || text[p + 1] === '\n' || text[p + 1] === '\r') {
          return -1;
        }
        p += 2;
        continue;
      }
      if (ch === '$') {
        // 若遇到 $$ 或闭 $ 不合法，说明当前开 $ 并非合法行内公式，立即退出避免跨段回扫
        if (text[p + 1] === '$') return -1;
        if (isInlineWhitespace(text[p - 1]) || CJK_SENTENCE_PUNCT.has(text[p - 1])) return -1;
        if (isInvalidInlineDollarAfter(text[p + 1])) return -1;
        return p;
      }
      p++;
    }
    return -1;
  }

  // 调用 KaTeX 试渲染并验证语法与安全性；语法不合法或触发受限 HTML 命令时返回 null 以静默回退原文
  function createKatexOptions(displayMode, onUntrusted) {
    return {
      displayMode: Boolean(displayMode),
      throwOnError: true,
      strict: 'ignore',
      trust: () => {
        if (typeof onUntrusted === 'function') onUntrusted();
        return false;
      },
      output: 'htmlAndMathml',
      maxSize: 20,
      maxExpand: 200,
      macros: Object.assign({}, BASE_MACROS),
    };
  }

  function renderFormulaToHtml(expr, displayMode) {
    const katex = getKatexRuntime();
    if (!katex) return null;
    let untrustedTriggered = false;
    try {
      const html = katex.renderToString(
        expr,
        createKatexOptions(displayMode, () => {
          untrustedTriggered = true;
        })
      );
      return untrustedTriggered ? null : html;
    } catch (_) {
      return null;
    }
  }

  // 优先使用 katex.render 纯 DOM API 挂载节点（兼容 Chromium Trusted Types，零 innerHTML 注入面）；
  // 在缺少 createElementNS / createDocumentFragment 的极简模拟 DOM 环境下安全回退至已生成的静态 HTML
  function mountRenderedFormula(mathWrap, seg) {
    const katex = getKatexRuntime();
    if (
      katex &&
      typeof katex.render === 'function' &&
      typeof document.createDocumentFragment === 'function' &&
      typeof document.createElementNS === 'function'
    ) {
      try {
        katex.render(seg.expr, mathWrap, createKatexOptions(seg.displayMode));
        return;
      } catch (_) {
        // 若宿主 DOM 实现不完整则回退至预渲染 HTML
      }
    }
    mathWrap.innerHTML = seg.html;
  }

  // 单趟线性词法扫描与试渲染：若整段文本没有任何可成功渲染的公式，返回 null 以避免多余 DOM 变更
  function parseAndRenderSegments(text) {
    if (typeof text !== 'string' || !text || text.length > MAX_TEXT_LENGTH) return null;
    if (text.indexOf('$') === -1 && text.indexOf('\\(') === -1 && text.indexOf('\\[') === -1) {
      return null;
    }

    const segments = [];
    let plainBuf = '';
    let renderedCount = 0;
    let attempts = 0;
    let i = 0;
    // 缓存下一次合法闭合定界符的快速位置提示，将大量未闭合 \[ / \( / $$ 压降至严格线性 O(N)
    let nextDisplayBracketHint = -2;
    let nextInlineParenHint = -2;
    let nextDisplayDollarHint = -2;

    function getNextCloseHint(delim, fromIdx, cached) {
      if (cached === -1) return -1;
      if (cached >= fromIdx) return cached;
      return text.indexOf(delim, fromIdx);
    }

    function flushPlain() {
      if (plainBuf) {
        segments.push({ type: 'plain', text: plainBuf });
        plainBuf = '';
      }
    }

    while (i < text.length) {
      const ch = text[i];

      // 1. 优先跳过围栏代码块
      if (ch === '`' || ch === '~') {
        const fenceEnd = scanFencedCodeBlock(text, i);
        if (fenceEnd !== -1) {
          plainBuf += text.slice(i, fenceEnd);
          i = fenceEnd;
          continue;
        }
      }

      // 2. 跳过行内反引号代码
      if (ch === '`') {
        const codeEnd = scanInlineCode(text, i);
        if (codeEnd !== -1) {
          plainBuf += text.slice(i, codeEnd);
          i = codeEnd;
          continue;
        }
        // 未闭合的反引号按普通字符消耗整串
        while (i < text.length && text[i] === '`') {
          plainBuf += '`';
          i++;
        }
        continue;
      }

      // 3. 反斜杠转义及 \(...\)、\[...\] 数学公式
      if (ch === '\\' && i + 1 < text.length) {
        const next = text[i + 1];
        if ((next === '(' || next === '[') && attempts < MAX_FORMULAS_PER_NODE) {
          const isDisplay = next === '[';
          const closeChar = isDisplay ? ']' : ')';
          const closeDelim = isDisplay ? '\\]' : '\\)';
          const hint = isDisplay
            ? (nextDisplayBracketHint = getNextCloseHint(closeDelim, i + 2, nextDisplayBracketHint))
            : (nextInlineParenHint = getNextCloseHint(closeDelim, i + 2, nextInlineParenHint));
          const closePos = hint !== -1 && hint < i + 2 + MAX_FORMULA_LENGTH
            ? findEscapedMathClose(text, i + 2, closeChar, isDisplay)
            : -1;
          if (closePos !== -1) {
            const expr = text.slice(i + 2, closePos);
            if (expr.trim()) {
              attempts++;
              const html = renderFormulaToHtml(expr, isDisplay);
              if (html !== null) {
                flushPlain();
                segments.push({
                  type: 'math',
                  displayMode: isDisplay,
                  expr,
                  raw: text.slice(i, closePos + 2),
                  html,
                });
                renderedCount++;
                i = closePos + 2;
                continue;
              }
            }
          }
        }
        // 其余转义序列（含 \$、\\ 等）原样保留并成对前进
        plainBuf += text.slice(i, i + 2);
        i += 2;
        continue;
      }

      // 4. 美元符号定界公式（$$...$$ 与 $...$）
      if (ch === '$') {
        let run = 0;
        while (i + run < text.length && text[i + run] === '$') run++;

        if (run >= 3) {
          // 连续 3 个及以上美元符号不视为合法定界符，原样跳过
          plainBuf += text.slice(i, i + run);
          i += run;
          continue;
        }

        if (run === 2 && attempts < MAX_FORMULAS_PER_NODE) {
          nextDisplayDollarHint = getNextCloseHint('$$', i + 2, nextDisplayDollarHint);
          const closePos = nextDisplayDollarHint !== -1 && nextDisplayDollarHint < i + 2 + MAX_FORMULA_LENGTH
            ? findDisplayDollarClose(text, i + 2)
            : -1;
          if (closePos !== -1) {
            const expr = text.slice(i + 2, closePos);
            if (expr.trim()) {
              attempts++;
              const html = renderFormulaToHtml(expr, true);
              if (html !== null) {
                flushPlain();
                segments.push({
                  type: 'math',
                  displayMode: true,
                  expr,
                  raw: text.slice(i, closePos + 2),
                  html,
                });
                renderedCount++;
                i = closePos + 2;
                continue;
              }
            }
          }
          plainBuf += '$$';
          i += 2;
          continue;
        }

        if (run === 1 && attempts < MAX_FORMULAS_PER_NODE) {
          const closePos = findInlineDollarClose(text, i);
          if (closePos !== -1) {
            const expr = text.slice(i + 1, closePos);
            if (expr.trim() && !hasBareCjkSentencePunctInMath(expr)) {
              attempts++;
              const html = renderFormulaToHtml(expr, false);
              if (html !== null) {
                flushPlain();
                segments.push({
                  type: 'math',
                  displayMode: false,
                  expr,
                  raw: text.slice(i, closePos + 1),
                  html,
                });
                renderedCount++;
                i = closePos + 1;
                continue;
              }
            }
          }
          plainBuf += '$';
          i += 1;
          continue;
        }
      }

      plainBuf += ch;
      i++;
    }

    flushPlain();
    return renderedCount > 0 ? segments : null;
  }

  // 在 whitespace-pre-wrap 容器中，块级公式（display: block）紧邻的单个换行会产生额外空白行；
  // 视觉上折叠紧贴块级公式单侧的至多 1 个换行，同时保留连续块级公式间刻意留出的空行，
  // 并将折叠掉的换行记录在属性中以便复制时按需无损还原
  function applyBlockNewlineTrim(segments) {
    const normalized = segments.map((seg) => Object.assign({}, seg));
    const trimmedLeadingPlainIdx = new Set();
    for (let idx = 0; idx < normalized.length; idx++) {
      const seg = normalized[idx];
      if (seg.type !== 'math' || !seg.displayMode) continue;

      if (idx > 0 && normalized[idx - 1].type === 'plain') {
        const prevText = normalized[idx - 1].text;
        // 若前一段 plain 刚被前一个块级公式剥离过开头换行且当前仅剩 1 个空行换行符，则保留它以维持视觉空行区分
        const keepBlankGapBetweenDisplays =
          trimmedLeadingPlainIdx.has(idx - 1) && (prevText === '\n' || prevText === '\r\n');
        if (!keepBlankGapBetweenDisplays) {
          if (prevText.endsWith('\r\n')) {
            normalized[idx - 1].text = prevText.slice(0, -2);
            seg.trimBefore = '\r\n';
          } else if (prevText.endsWith('\n')) {
            normalized[idx - 1].text = prevText.slice(0, -1);
            seg.trimBefore = '\n';
          }
        }
      }

      if (idx + 1 < normalized.length && normalized[idx + 1].type === 'plain') {
        const nextText = normalized[idx + 1].text;
        if (nextText.startsWith('\r\n')) {
          normalized[idx + 1].text = nextText.slice(2);
          seg.trimAfter = '\r\n';
          trimmedLeadingPlainIdx.add(idx + 1);
        } else if (nextText.startsWith('\n')) {
          normalized[idx + 1].text = nextText.slice(1);
          seg.trimAfter = '\n';
          trimmedLeadingPlainIdx.add(idx + 1);
        }
      }
    }
    return normalized;
  }

  // 判断元素自身是否属于不可进入的跳过或编辑态区域
  function isSkippedElement(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = (el.tagName || '').toUpperCase();
    if (SKIP_TAGS.has(tag)) return true;
    if (el.isContentEditable) return true;
    if (el.getAttribute) {
      if (el.getAttribute(RENDER_ROOT_ATTR) === '1') return true;
      if (el.getAttribute('contenteditable') === 'true') return true;
      if (el.getAttribute('data-lexical-editor') === 'true') return true;
      if (el.getAttribute('role') === 'textbox') return true;
      const tid = el.getAttribute('data-testid');
      if (tid === 'chat-mention-chip') return true;
    }
    if (el.classList && (
      el.classList.contains('context-scope-mention') ||
      el.classList.contains('katex') ||
      el.classList.contains('katex-display') ||
      el.classList.contains('katex-html') ||
      el.classList.contains('katex-mathml')
    )) {
      return true;
    }
    return false;
  }

  // 判断某个节点是否处于用户消息正文区的合法渲染范围内（位于 user-message-content 下的 data-quotable="true" 中，且无跳过或编辑态祖先）
  function isEligibleTextNode(textNode) {
    if (!textNode || textNode.nodeType !== 3) return false;
    let cur = textNode.parentNode;
    let inQuotable = false;
    let inUserContent = false;
    let depth = 0;

    while (cur && cur.nodeType === 1 && depth < 16) {
      if (isSkippedElement(cur)) return false;
      if (cur.getAttribute) {
        if (cur.getAttribute('data-quotable') === 'true') {
          inQuotable = true;
        }
        if (cur.getAttribute('data-testid') === 'user-message-content') {
          inUserContent = true;
          break;
        }
      }
      cur = cur.parentNode;
      depth++;
    }
    return inQuotable && inUserContent;
  }

  // 追踪原始 Text 节点与其紧邻伴生渲染容器的映射（WeakMap 避免内存泄漏）
  const textNodeState = new WeakMap();

  function isNodeConnected(node) {
    if (!node) return false;
    if (typeof node.isConnected === 'boolean') return node.isConnected;
    const root = document.documentElement || document.body;
    return Boolean(root && typeof root.contains === 'function' && root.contains(node));
  }

  function scheduleClearPendingSelfEmpty(state) {
    const clear = () => {
      if (state.pendingSelfEmpty) {
        state.pendingSelfEmpty = false;
      }
    };
    if (typeof queueMicrotask === 'function') {
      queueMicrotask(clear);
    } else if (typeof Promise === 'function') {
      Promise.resolve().then(clear);
    } else {
      setTimeout(clear, 0);
    }
  }

  function detachRenderedSpan(textNode, restoreRaw) {
    const state = textNodeState.get(textNode);
    if (!state) return;
    if (state.renderedSpan && state.renderedSpan.parentNode) {
      state.renderedSpan.parentNode.removeChild(state.renderedSpan);
    }
    state.pendingSelfEmpty = false;
    textNodeState.delete(textNode);
    if (restoreRaw && textNode.nodeValue === '') {
      textNode.nodeValue = state.rawText;
    }
  }

  function buildRenderedSpan(segments) {
    const rootSpan = document.createElement('span');
    rootSpan.setAttribute(RENDER_ROOT_ATTR, '1');
    rootSpan.className = 'agy-user-latex-root';

    const trimmedSegments = applyBlockNewlineTrim(segments);
    for (let idx = 0; idx < trimmedSegments.length; idx++) {
      const seg = trimmedSegments[idx];
      if (seg.type === 'plain') {
        if (seg.text) {
          rootSpan.appendChild(document.createTextNode(seg.text));
        }
        continue;
      }

      const mathWrap = document.createElement('span');
      mathWrap.className = seg.displayMode ? 'agy-user-math-display' : 'agy-user-math-inline';
      mathWrap.setAttribute(RAW_LATEX_ATTR, seg.raw);
      if (seg.trimBefore) {
        mathWrap.setAttribute(TRIM_BEFORE_ATTR, seg.trimBefore);
      }
      if (seg.trimAfter) {
        mathWrap.setAttribute(TRIM_AFTER_ATTR, seg.trimAfter);
      }
      mountRenderedFormula(mathWrap, seg);
      rootSpan.appendChild(mathWrap);
    }

    return rootSpan;
  }

  // 对单个 Text 节点执行非破坏式 LaTeX 伴生渲染：
  // 绝不删除或移动原 Text 节点，仅清空其显示值并在紧邻位置插入伴生渲染容器
  function processTextNode(textNode) {
    if (!textNode || textNode.nodeType !== 3) return false;
    const existing = textNodeState.get(textNode);

    if (!isEligibleTextNode(textNode)) {
      if (existing) {
        detachRenderedSpan(textNode, true);
      }
      return false;
    }

    const currentVal = textNode.nodeValue || '';
    if (existing) {
      // 原节点仍保持占位空串且伴生容器完好在原父节点内：校验紧邻顺序，若被插入新兄弟则归位
      if (currentVal === '' && existing.renderedSpan && existing.renderedSpan.parentNode === textNode.parentNode) {
        if (textNode.nextSibling !== existing.renderedSpan && typeof textNode.parentNode.insertBefore === 'function') {
          textNode.parentNode.insertBefore(existing.renderedSpan, textNode.nextSibling || null);
        }
        return false;
      }
      // React 更新了文本内容或伴生层被外部清理：先移除旧伴生层再按最新值重新评估
      detachRenderedSpan(textNode, false);
    }

    if (!currentVal) return false;
    const segments = parseAndRenderSegments(currentVal);
    if (!segments) return false;

    const parent = textNode.parentNode;
    if (!parent || typeof parent.insertBefore !== 'function') return false;

    ensureLatexStyles();
    const renderedSpan = buildRenderedSpan(segments);
    const state = {
      rawText: currentVal,
      renderedSpan,
      pendingSelfEmpty: true,
    };
    textNodeState.set(textNode, state);
    try {
      textNode.nodeValue = '';
      parent.insertBefore(renderedSpan, textNode.nextSibling || null);
      scheduleClearPendingSelfEmpty(state);
    } catch (_) {
      state.pendingSelfEmpty = false;
      textNode.nodeValue = currentVal;
      if (renderedSpan.parentNode) {
        renderedSpan.parentNode.removeChild(renderedSpan);
      }
      textNodeState.delete(textNode);
      return false;
    }
    return true;
  }

  // 递归扫描单个 quotable 容器内的合法 Text 节点
  function scanQuotableContainer(container) {
    if (!container || container.nodeType !== 1 || isSkippedElement(container)) return;
    const stack = [container];
    let visited = 0;
    while (stack.length > 0 && visited < 2000) {
      const cur = stack.pop();
      if (!cur) continue;
      if (cur.nodeType === 3) {
        processTextNode(cur);
        continue;
      }
      if (cur.nodeType === 1) {
        if (cur !== container && isSkippedElement(cur)) continue;
        visited++;
        const children = cur.childNodes;
        if (children && children.length > 0) {
          // 倒序入栈保证 DOM 正序遍历，并在遍历快照中跳过刚刚插入的伴生渲染层
          for (let i = children.length - 1; i >= 0; i--) {
            stack.push(children[i]);
          }
        }
      }
    }
  }

  // 扫描指定根元素或整棵文档中的用户消息内容区
  function scanSubtree(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      processTextNode(root);
      return;
    }
    if (root.nodeType !== 1 && root.nodeType !== 9) return;

    // 若节点本身位于某个 user-message-content 内，直接对其所属 quotable 容器扫描
    if (root.nodeType === 1 && typeof root.closest === 'function') {
      const closestUserContent = root.closest(USER_CONTENT_SELECTOR);
      if (closestUserContent) {
        const closestQuotable = root.closest(QUOTABLE_SELECTOR);
        if (closestQuotable && closestUserContent.contains(closestQuotable)) {
          scanQuotableContainer(closestQuotable);
          return;
        }
        const quotables = typeof closestUserContent.querySelectorAll === 'function'
          ? closestUserContent.querySelectorAll(QUOTABLE_SELECTOR)
          : [];
        for (let i = 0; i < quotables.length; i++) {
          scanQuotableContainer(quotables[i]);
        }
        return;
      }
    }

    if (typeof root.querySelectorAll !== 'function') return;
    const targets = root.querySelectorAll(USER_CONTENT_SELECTOR + ' ' + QUOTABLE_SELECTOR);
    for (let i = 0; i < targets.length; i++) {
      scanQuotableContainer(targets[i]);
    }
  }

  // 清理被 React 移除或移动的原始 Text 节点对应的伴生渲染层：
  // 若节点仍在文档树中（同父级或跨节点重排移动），先恢复原文并入队重渲，避免正文丢失；
  // 若已脱离文档树，则彻底清理伴生层避免孤儿节点残留
  function cleanupRemovedTree(node) {
    let needsFlush = false;
    if (!node) return false;
    if (node.nodeType === 3) {
      if (textNodeState.has(node)) {
        const stillConnected = isNodeConnected(node);
        detachRenderedSpan(node, stillConnected);
        if (stillConnected) {
          pendingNodes.add(node);
          needsFlush = true;
        }
      }
      return needsFlush;
    }
    if (node.nodeType !== 1 || !node.childNodes) return false;
    const stack = [node];
    let visited = 0;
    while (stack.length > 0 && visited < 2000) {
      const cur = stack.pop();
      if (!cur) continue;
      if (cur.nodeType === 3) {
        if (textNodeState.has(cur)) {
          const stillConnected = isNodeConnected(cur);
          detachRenderedSpan(cur, stillConnected);
          if (stillConnected) {
            pendingNodes.add(cur);
            needsFlush = true;
          }
        }
      } else if (cur.nodeType === 1 && cur.childNodes) {
        visited++;
        for (let i = cur.childNodes.length - 1; i >= 0; i--) {
          stack.push(cur.childNodes[i]);
        }
      }
    }
    return needsFlush;
  }

  // 若容器进入编辑态，恢复其内部所有已渲染的 Text 节点为原始纯文本
  function restoreTreeIfEditable(root) {
    if (!root || root.nodeType !== 1) return;
    const stack = [root];
    let visited = 0;
    while (stack.length > 0 && visited < 2000) {
      const cur = stack.pop();
      if (!cur) continue;
      if (cur.nodeType === 3) {
        if (textNodeState.has(cur) && !isEligibleTextNode(cur)) {
          detachRenderedSpan(cur, true);
        }
      } else if (cur.nodeType === 1 && cur.childNodes) {
        visited++;
        for (let i = cur.childNodes.length - 1; i >= 0; i--) {
          stack.push(cur.childNodes[i]);
        }
      }
    }
  }

  // 向上查找最近的公式包装节点 [data-agy-latex-raw]
  function findClosestMathWrapper(node) {
    let cur = node && node.nodeType === 3 ? node.parentNode : node;
    while (cur && cur.nodeType === 1) {
      if (cur.getAttribute && cur.getAttribute(RAW_LATEX_ATTR) !== null) {
        return cur;
      }
      if (cur.getAttribute && cur.getAttribute('data-testid') === 'user-message-content') {
        return null;
      }
      cur = cur.parentNode;
    }
    return null;
  }

  // 按文档顺序收集选区片段中的实质内容单元（非空文本、公式包装与 <br>），
  // 用于精准判断公式节点在选区中前后是否存在非空内容，从而按需还原块级折叠换行
  function collectSubstantiveUnits(root) {
    const units = [];
    function walk(node) {
      if (!node || !node.childNodes) return;
      for (let i = 0; i < node.childNodes.length; i++) {
        const ch = node.childNodes[i];
        if (!ch) continue;
        if (ch.nodeType === 3) {
          if (ch.nodeValue && ch.nodeValue.length > 0) {
            units.push(ch);
          }
        } else if (ch.nodeType === 1) {
          if (ch.getAttribute && ch.getAttribute(RAW_LATEX_ATTR) !== null) {
            units.push(ch);
            continue;
          }
          if ((ch.tagName || '').toUpperCase() === 'BR') {
            units.push(ch);
            continue;
          }
          walk(ch);
        }
      }
    }
    walk(root);
    return units;
  }

  // 读取单个公式包装节点对应的原始 LaTeX 源码（按需拼接块级公式折叠掉的前后换行）
  function readRawLatexWithTrims(mathEl, includeBefore, includeAfter) {
    if (!mathEl || !mathEl.getAttribute) return '';
    const before = includeBefore ? (mathEl.getAttribute(TRIM_BEFORE_ATTR) || '') : '';
    const raw = mathEl.getAttribute(RAW_LATEX_ATTR) || '';
    const after = includeAfter ? (mathEl.getAttribute(TRIM_AFTER_ATTR) || '') : '';
    return before + raw + after;
  }

  // 将单条用户消息选区片段中所有渲染后的公式节点还原为原始 LaTeX 纯文本
  function extractPlainTextFromRange(range) {
    if (!range) return null;
    const startMath = findClosestMathWrapper(range.startContainer);
    const endMath = findClosestMathWrapper(range.endContainer);

    // 选区完全落在同一个公式内部时，直接还原该公式的完整原始 LaTeX（不附带外侧块级折叠换行）
    if (startMath && startMath === endMath) {
      return startMath.getAttribute(RAW_LATEX_ATTR) || '';
    }

    if (typeof range.cloneRange !== 'function' || typeof range.cloneContents !== 'function') {
      return null;
    }

    const expanded = range.cloneRange();
    // 若选区起点或终点切进了某个公式内部，吸附到完整公式包装外侧避免复制出残缺 MathML/HTML
    if (startMath && typeof expanded.setStartBefore === 'function') {
      expanded.setStartBefore(startMath);
    }
    if (endMath && typeof expanded.setEndAfter === 'function') {
      expanded.setEndAfter(endMath);
    }

    const frag = expanded.cloneContents();
    if (!frag || typeof frag.querySelectorAll !== 'function') return null;

    const mathNodes = frag.querySelectorAll('[' + RAW_LATEX_ATTR + ']');
    if (!mathNodes || mathNodes.length === 0) return null;

    // 统计选区内的有序实质内容单元，用于判定每个公式前后是否被一并选中了邻接内容
    const units = collectSubstantiveUnits(frag);
    const unitIndexMap = new Map();
    for (let i = 0; i < units.length; i++) {
      unitIndexMap.set(units[i], i);
    }

    // 保留单气泡内部的 <br> 换行
    const brNodes = frag.querySelectorAll('br');
    for (let i = 0; i < brNodes.length; i++) {
      const brEl = brNodes[i];
      if (brEl.parentNode) {
        brEl.parentNode.replaceChild(document.createTextNode('\n'), brEl);
      }
    }

    for (let i = 0; i < mathNodes.length; i++) {
      const mEl = mathNodes[i];
      if (!mEl.parentNode) continue;
      const pos = unitIndexMap.has(mEl) ? unitIndexMap.get(mEl) : -1;
      const includeBefore = pos > 0;
      const includeAfter = pos >= 0 && pos < units.length - 1;
      const rawText = readRawLatexWithTrims(mEl, includeBefore, includeAfter);
      mEl.parentNode.replaceChild(document.createTextNode(rawText), mEl);
    }

    return frag.textContent || '';
  }

  // 监听划选复制事件：仅当选区完全位于同一条用户消息气泡内且涉及公式节点时，将剪贴板还原为原始 LaTeX
  function setupCopyRestoreHandler() {
    if (typeof document.addEventListener !== 'function') return;
    document.addEventListener('copy', (event) => {
      try {
        if (!event || event.defaultPrevented || !event.clipboardData || typeof event.clipboardData.setData !== 'function') {
          return;
        }
        const sel = typeof window !== 'undefined' && typeof window.getSelection === 'function'
          ? window.getSelection()
          : null;
        if (!sel || sel.isCollapsed || !sel.rangeCount) return;

        const range = sel.getRangeAt(0);
        const common = range.commonAncestorContainer;
        const commonEl = common && common.nodeType === 3 ? common.parentNode : common;
        if (!commonEl || commonEl.nodeType !== 1) return;

        // 仅在选区完全位于同一条 user-message-content 内部时接管，避免跨入 AI 回复或多条气泡破坏原生排版
        const inUserMsg = typeof commonEl.closest === 'function' && Boolean(commonEl.closest(USER_CONTENT_SELECTOR));
        if (!inUserMsg) return;

        const restored = extractPlainTextFromRange(range);
        if (typeof restored === 'string' && restored.length > 0) {
          event.clipboardData.setData('text/plain', restored);
          if (typeof event.preventDefault === 'function') {
            event.preventDefault();
          }
        }
      } catch (_) {
        // 降级放行浏览器默认复制行为
      }
    });
  }

  // 合并同一帧内的新增/变更节点，快速过滤非用户消息区变动（AI 流式输出零开销）
  const pendingNodes = new Set();
  let flushScheduled = false;

  function scheduleFlush() {
    if (flushScheduled) return;
    flushScheduled = true;
    const run = () => {
      flushScheduled = false;
      const batch = Array.from(pendingNodes);
      pendingNodes.clear();
      for (let i = 0; i < batch.length; i++) {
        scanSubtree(batch[i]);
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(run);
    } else if (typeof queueMicrotask === 'function') {
      queueMicrotask(run);
    } else {
      setTimeout(run, 16);
    }
  }

  function isRelevantMutationTarget(node) {
    if (!node) return false;
    if (node.nodeType === 3) {
      return isEligibleTextNode(node) || textNodeState.has(node);
    }
    if (node.nodeType !== 1) return false;
    if (node.getAttribute && node.getAttribute(RENDER_ROOT_ATTR) === '1') return false;
    if (typeof node.closest === 'function' && node.closest(USER_CONTENT_SELECTOR)) {
      return true;
    }
    if (typeof node.querySelector === 'function' && node.querySelector(USER_CONTENT_SELECTOR)) {
      return true;
    }
    return false;
  }

  function startObserver() {
    const root = document.body || document.documentElement;
    if (!root || typeof MutationObserver !== 'function') return;
    try {
      const observer = new MutationObserver((mutations) => {
        let hasWork = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === 'characterData') {
            const target = m.target;
            if (target && target.nodeType === 3) {
              const st = textNodeState.get(target);
              if (target.nodeValue === '') {
                if (st && st.pendingSelfEmpty) {
                  // 自身清空占位触发的异步回调：消费标记直接跳过，避免多余重扫
                  st.pendingSelfEmpty = false;
                  continue;
                }
                if (st) {
                  // React 或外部将文本节点主动置空：立即移除旧伴生渲染层，避免残留旧公式
                  detachRenderedSpan(target, false);
                }
                continue;
              }
              if (st) {
                st.pendingSelfEmpty = false;
              }
              if (st || isEligibleTextNode(target)) {
                pendingNodes.add(target);
                hasWork = true;
              }
            }
          } else if (m.type === 'attributes') {
            if (m.target && m.target.nodeType === 1) {
              restoreTreeIfEditable(m.target);
              // 退出编辑态切回普通气泡时重新入队渲染公式
              if (!isSkippedElement(m.target) && isRelevantMutationTarget(m.target)) {
                pendingNodes.add(m.target);
                hasWork = true;
              }
            }
          } else if (m.type === 'childList') {
            if (m.removedNodes && m.removedNodes.length > 0) {
              for (let j = 0; j < m.removedNodes.length; j++) {
                if (cleanupRemovedTree(m.removedNodes[j])) {
                  hasWork = true;
                }
              }
            }
            if (m.addedNodes && m.addedNodes.length > 0) {
              for (let j = 0; j < m.addedNodes.length; j++) {
                const added = m.addedNodes[j];
                if (added && added.previousSibling && textNodeState.has(added.previousSibling)) {
                  pendingNodes.add(added.previousSibling);
                  hasWork = true;
                }
                if (isRelevantMutationTarget(added)) {
                  pendingNodes.add(added);
                  hasWork = true;
                }
              }
            }
          }
        }
        if (hasWork) {
          scheduleFlush();
        }
      });

      observer.observe(root, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['contenteditable'],
      });
    } catch (_) {
      // 极简沙箱缺少完整 MutationObserver 实现时静默降级
    }
  }

  function bootstrap() {
    setupCopyRestoreHandler();
    scanSubtree(document);
    startObserver();
  }

  if (document.readyState === 'loading' && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }
})();
// Antigravity Personal User Message LaTeX Renderer End

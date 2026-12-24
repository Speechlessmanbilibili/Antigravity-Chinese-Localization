// 个人 Fork 中文排版增强模块：在渲染进程与子框架中启用上下文标点挤压、中西文自动间距与字距微调
(function() {
  // 幂等初始化守卫，避免重复挂载样式或语言监听
  if (typeof window !== 'undefined') {
    if (window.__agyPersonalTypographyInitialized) return;
    window.__agyPersonalTypographyInitialized = true;
  }

  // 兼容无完整 DOM 的单元测试沙箱环境，缺少基础接口时安全退出
  if (typeof document === 'undefined' || !document) return;

  // 注入样式节点的固定标识，用于幂等去重与重载后自愈
  const STYLE_ELEMENT_ID = 'agy-personal-typography';
  // 强制同步的简体中文文档语言标识，用于激活字体简中字形与中文断行避头尾规则
  const TARGET_HTML_LANG = 'zh-CN';

  // 中文排版增强样式：界面正文、表单控件、对话框、输入框与伪元素全量启用，仅排除代码、终端与数学公式等语义区域
  const TYPOGRAPHY_CSS = [
    ':root,',
    'body,',
    'button,',
    'input,',
    'textarea,',
    'select,',
    'option,',
    'dialog,',
    '[contenteditable="true"],',
    '::placeholder,',
    '::before,',
    '::after {',
    '  text-spacing-trim: trim-start;',
    '  text-autospace: normal;',
    '  font-kerning: normal;',
    '}',
    '',
    'code,',
    'code *,',
    'code::before,',
    'code::after,',
    'pre,',
    'pre *,',
    'pre::before,',
    'pre::after,',
    'kbd,',
    'kbd *,',
    'kbd::before,',
    'kbd::after,',
    'samp,',
    'samp *,',
    'var,',
    'var *,',
    '.monaco-editor,',
    '.monaco-editor *,',
    '.xterm,',
    '.xterm *,',
    '.katex,',
    '.katex *,',
    '[data-testid="markdown-code-block-preview"],',
    '[data-testid="markdown-code-block-preview"] * {',
    '  text-spacing-trim: space-all;',
    '  text-autospace: no-autospace;',
    '  font-feature-settings: normal;',
    '}'
  ].join('\n');

  // 同步文档根节点语言为简体中文，已一致时不重复写入以免触发无效属性变更
  function syncDocumentLang() {
    const root = document.documentElement;
    if (root && root.lang !== TARGET_HTML_LANG) {
      root.lang = TARGET_HTML_LANG;
    }
  }

  // 幂等挂载个人排版样式表，优先挂入 head 末尾并在节点缺失时自动补建
  function ensureTypographyStyle() {
    if (typeof document.createElement !== 'function') return;
    const container = document.head || document.documentElement;
    if (!container || typeof container.appendChild !== 'function') return;

    const existing = typeof document.getElementById === 'function'
      ? document.getElementById(STYLE_ELEMENT_ID)
      : null;
    if (existing) {
      if (existing.textContent !== TYPOGRAPHY_CSS) {
        existing.textContent = TYPOGRAPHY_CSS;
      }
      return;
    }

    const styleEl = document.createElement('style');
    styleEl.id = STYLE_ELEMENT_ID;
    styleEl.textContent = TYPOGRAPHY_CSS;
    container.appendChild(styleEl);
  }

  // 监听根节点 lang 属性，防止上游前端初始化时将其重置为英文
  function watchDocumentLang() {
    const root = document.documentElement;
    if (!root || typeof MutationObserver !== 'function') return;
    try {
      const langObserver = new MutationObserver(() => {
        syncDocumentLang();
      });
      langObserver.observe(root, { attributes: true, attributeFilter: ['lang'] });
    } catch (_) {
      // 极简沙箱环境中 MutationObserver 缺少完整实现时静默降级
    }
  }

  function applyPersonalTypography() {
    syncDocumentLang();
    ensureTypographyStyle();
    watchDocumentLang();
  }

  applyPersonalTypography();

  // 页面仍在解析阶段时，待 DOM 就绪后再校验一次以防前端框架重建 head
  if (document.readyState === 'loading' && typeof document.addEventListener === 'function') {
    document.addEventListener('DOMContentLoaded', () => {
      syncDocumentLang();
      ensureTypographyStyle();
    }, { once: true });
  }
})();

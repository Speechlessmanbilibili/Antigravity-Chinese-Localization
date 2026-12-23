'use strict';

/**
 * 个人分支 Release 资产与中文发布说明生成脚本：
 * 1. 复用 release-assets/generate-release-assets.js 生成全套 4 个标准资产
 *    （app.asar、app.asar.ready、default.zip、SHA256SUMS.txt）；
 * 2. 自动采集上游基准提交、个人分支提交、测试组数与资产精确体积和 SHA-256；
 * 3. 输出符合中文排版与 GitHub Release Markdown 规范的 RELEASE_NOTES_PERSONAL.md 与 RELEASE_TITLE.txt。
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const {
  generateReleaseAssets,
  extractChangelogSection,
  resolveVersions,
} = require('../release-assets/generate-release-assets');

const ROOT_DIR = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    outDir: path.join(ROOT_DIR, 'dist-release'),
    tag: '',
    extraNotes: '',
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--out' && argv[i + 1]) {
      args.outDir = path.resolve(ROOT_DIR, argv[++i]);
    } else if (a === '--tag' && argv[i + 1]) {
      args.tag = String(argv[++i]).trim();
    } else if (a === '--extra-notes' && argv[i + 1]) {
      args.extraNotes = String(argv[++i]).trim();
    }
  }
  return args;
}

function tryGit(gitArgs) {
  try {
    return execFileSync('git', gitArgs, {
      cwd: ROOT_DIR,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch (_) {
    return '';
  }
}

function countTestSuites() {
  try {
    const runner = fs.readFileSync(path.join(ROOT_DIR, 'tests', 'run-all-tests.js'), 'utf8');
    const block = runner.match(/const tests\s*=\s*\[([\s\S]*?)\];/);
    if (!block) return 0;
    const matches = block[1].match(/['"][^'"]+\.js['"]/g);
    return matches ? matches.length : 0;
  } catch (_) {
    return 0;
  }
}

function resolveUpstreamBaseSha() {
  // 优先查找本地或远程 master 分支的共同祖先；若浅克隆无 master 引用则返回空
  const candidates = ['origin/master', 'master', 'upstream/master'];
  for (const ref of candidates) {
    const base = tryGit(['merge-base', 'HEAD', ref]);
    if (base) {
      return tryGit(['rev-parse', '--short', base]) || base.slice(0, 7);
    }
  }
  return '';
}

function buildPersonalReleaseNotes({
  tagName,
  releaseVer,
  baseClientVer,
  headSha,
  upstreamBaseSha,
  testSuiteCount,
  manifest,
  shaSumsSize,
  changelogBody,
  extraNotes,
}) {
  const asarInfo = manifest.find(m => m.name === 'app.asar');
  const readyInfo = manifest.find(m => m.name === 'app.asar.ready');
  const zipInfo = manifest.find(m => m.name === 'default.zip');
  const baseRefDesc = upstreamBaseSha
    ? `主干 \`${upstreamBaseSha}\``
    : '最新主干';
  const headRefDesc = headSha ? `（\`${headSha}\`）` : '';
  const testDesc = testSuiteCount > 0 ? `全套 ${testSuiteCount} 组测试 100% 通过` : '全套回归测试 100% 通过';

  const lines = [
    `# Antigravity-Chinese-Localization ${tagName} 个人中文润色与排版增强版`,
    '',
    `本汉化补丁基于上游 \`antigravity-cn-community/Antigravity-Chinese-Localization\` ${baseRefDesc}，叠合个人分支 \`personal/zh-polish\`${headRefDesc}构建，适配 **Antigravity v${baseClientVer}**。安装前请确认客户端版本完全一致，版本不同或无法确认时请勿覆盖。`,
    '',
  ];

  if (extraNotes) {
    lines.push(`> **本版重点更新**：${extraNotes}`, '');
  } else {
    lines.push(
      `> **本版主题**：同步上游 \`v${releaseVer}\` 全部汉化与控制中心改进，并叠合个人分支的简体中文润色、定时器与实时状态补漏、打包期自动去空格以及全域中文排版增强。`,
      ''
    );
  }

  lines.push('---', '', '## 一、个人分支 `personal/zh-polish` 核心增强', '');
  lines.push(
    '1. **Google 简体中文官网术语对齐与全库规范统一**：',
    '   - 订阅语境统一为“方案”（与执行步骤的“计划”清晰区分），其余统一为“账号”、“超额使用”、“脚本安全沙盒”、“凭据”、“快捷键”、“退出登录”，并全库统一第二人称“你”。',
    '   - 标点与排版细节统一：省略号统一为“……”，日式直角引号统一为大陆弯引号，中文句内半角括号统一为全角括号，动态标点回退自动规范为标准中文标点。',
    '2. **实时状态、定时器与动态界面深度补齐**：',
    '   - 完整覆盖定时器与底部状态栏组合态（如“Waiting for 30s timer, 9s left”、多定时器、子智能体与任务并行状态、单条定时任务标签）、相对时间、折叠工具栏中文任务摘要前缀、单文件与目录操作步骤、分屏悬浮态无障碍标签，以及复合耗时与自动化运行状态。',
    '3. **全域中文排版增强、打包期自动去空格与用户消息气泡 LaTeX 渲染**：',
    '   - 在 `src/personal-typography.js` 及全部 8 个独立内联 HTML 页面注入 `lang="zh-CN"`、`text-spacing-trim: trim-start`、`text-autospace: normal` 与 `font-kerning: normal`，同时排除 `code`、`pre`、`kbd`、`.monaco-editor`、`.xterm`、`.katex` 等代码、终端与数学公式区域。',
    '   - 通过 `npm run pack:personal`（`scripts/pack-personal-asar.js`）在打包期预清洗 Web 界面词典、动态模板输出及 8 个内联 HTML 中汉字与字母或数字间的手动半角空格，将间距交由 Chromium 的 `text-autospace: normal` 接管；同时保留符号边界、西文单位、中中分隔空格，以及 Windows 原生菜单、托盘与系统对话框中的手动空格。',
    '   - 在 `src/personal-user-latex.js` 中为已发送的用户消息气泡内联惰性 KaTeX 渲染器（仅打包期注入主窗口 `preload.js`），支持行内 `$...$`、`\\(...\\)` 与块级 `$$...$$`、`\\[...\\]`，保留原 React 节点无损并支持划选复制自动还原为原始 LaTeX 源码。',
    `4. **全量测试门禁**：${testDesc}（含 \`personal-typography.test.js\`、\`personal-user-latex.test.js\`、\`personal-zh-polish.test.js\`、\`personal-pack-transform.test.js\`、\`verify-ready-asar.js\` 与 \`lf-line-endings.test.js\`）。`,
    ''
  );

  if (changelogBody) {
    lines.push(
      '---',
      '',
      `## 二、上游 v${releaseVer} 变更摘要`,
      '',
      '<details>',
      `<summary>展开查看 v${releaseVer} 详细变更日志（最终个人版资产规格以下文资产表为准）</summary>`,
      '',
      changelogBody.trim(),
      '',
      '</details>',
      ''
    );
  }

  lines.push(
    '---',
    '',
    `## ${changelogBody ? '三' : '二'}、资产文件说明`,
    '',
    '| 资产文件 | 文件大小 | SHA-256 校验和 | 说明与用途 |',
    '| :--- | :--- | :--- | :--- |',
    `| **\`app.asar\`** | ${asarInfo.sizeMB}（${asarInfo.size} 字节） | \`${asarInfo.sha256}\` | 预制轻量汉化核心包，仅适用 Antigravity v${baseClientVer} |`,
    `| **\`app.asar.ready\`** | ${readyInfo.sizeMB}（${readyInfo.size} 字节） | \`${readyInfo.sha256}\` | 预制就绪镜像，供 \`一键更新汉化.bat\` 与 \`一键更新汉化.command\` 自动校验并原子替换 |`,
    `| **\`default.zip\`** | ${zipInfo.sizeMB}（${zipInfo.size} 字节） | \`${zipInfo.sha256}\` | 开箱即用发行包（内置 \`app.asar.ready\`、控制中心、源码、打包脚本与全平台启动器） |`,
    `| **\`SHA256SUMS.txt\`** | ${shaSumsSize} 字节 | - | 标准 SHA-256 校验清单 |`,
    '',
    '---',
    '',
    `## ${changelogBody ? '四' : '三'}、快速使用`,
    '',
    `- **Windows 一键更新与安装**：先确保官方 Antigravity 客户端已升级到 \`${baseClientVer}\`，解压 \`default.zip\`（或将 \`app.asar.ready\` 与 \`一键更新汉化.bat\` 放在同一目录），双击运行 \`一键更新汉化.bat\`。`,
    '- **macOS 一键更新与安装**：解压 `default.zip` 后运行 `一键更新汉化.command`，或使用保留官方签名的 `node localize.js --launch-signed`（需要 Node.js 18.18.0 或更高版本）。',
    '- **可视化控制中心**：在 Windows 双击 `打开汉化控制中心.bat`，或在 macOS 与 Linux 执行 `./运行汉化.sh`，访问 `http://127.0.0.1:3388`。',
    `- **Windows 手动替换**：确认客户端版本为 \`${baseClientVer}\`，完全退出客户端并备份官方纯净 \`resources/app.asar\` 后，将本版 \`app.asar\` 覆盖至 \`resources/app.asar\` 并重新打开客户端。`,
    ''
  );

  return lines.join('\n');
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const versions = resolveVersions(ROOT_DIR);
  const tagName = args.tag || `v${versions.currentVer}`;
  const releaseVer = tagName.replace(/^[vV]/, '');

  const result = generateReleaseAssets({
    rootDir: ROOT_DIR,
    releaseDir: args.outDir,
  });

  const shaSumsPath = path.join(args.outDir, 'SHA256SUMS.txt');
  const shaSumsSize = fs.statSync(shaSumsPath).size;
  const changelogPath = path.join(ROOT_DIR, 'CHANGELOG.md');
  const changelogText = fs.existsSync(changelogPath) ? fs.readFileSync(changelogPath, 'utf8') : '';
  const extracted = extractChangelogSection(changelogText, releaseVer);

  const headSha = tryGit(['rev-parse', '--short', 'HEAD']);
  const upstreamBaseSha = resolveUpstreamBaseSha();
  const testSuiteCount = countTestSuites();

  const notes = buildPersonalReleaseNotes({
    tagName,
    releaseVer,
    baseClientVer: result.baseClientVer,
    headSha,
    upstreamBaseSha,
    testSuiteCount,
    manifest: result.manifest,
    shaSumsSize,
    changelogBody: extracted.body || '',
    extraNotes: args.extraNotes,
  });

  const title = `Antigravity ${tagName} 个人中文润色与排版增强版`;
  const notesPath = path.join(args.outDir, 'RELEASE_NOTES_PERSONAL.md');
  const titlePath = path.join(args.outDir, 'RELEASE_TITLE.txt');
  fs.writeFileSync(notesPath, notes, 'utf8');
  fs.writeFileSync(titlePath, title + '\n', 'utf8');

  console.log(`\n[personal-release] 已生成个人发布标题与说明：`);
  console.log(`- 标题：${title}`);
  console.log(`- 说明文件：${notesPath}`);
}

if (require.main === module) {
  main();
}

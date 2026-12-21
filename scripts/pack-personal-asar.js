'use strict';

/**
 * 个人分支专用轻量 app.asar.ready 打包脚本：
 * 在临时暂存目录对 extracted/ 执行打包期去空格、主窗口 preload.js 用户消息气泡 LaTeX 渲染注入与内联 HTML 排版增强变换，
 * 不污染 Git 跟踪的 src/ 与 extracted/，并逐个校验所有 dist/*.js 语法合法性后调用 @electron/asar@3.2.18 瘦身打包。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const {
  INLINE_HTML_TARGETS,
  buildPackedDomTranslatorInjection,
  buildPersonalUserLatexInjection,
  transformExtractedFileForPack,
} = require('../src/personal-pack-transform');

const ROOT_DIR = path.resolve(__dirname, '..');
const EXTRACTED_DIR = path.join(ROOT_DIR, 'extracted');
const OUTPUT_ASAR = path.join(ROOT_DIR, 'app.asar.ready');

function walkDistJs(dir, relPrefix, out) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const abs = path.join(dir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      walkDistJs(abs, rel, out);
    } else if (entry.isFile() && rel.endsWith('.js')) {
      out.push({ abs, rel });
    }
  }
}

function main() {
  if (!fs.existsSync(EXTRACTED_DIR)) {
    console.error(`错误：未找到提取目录 ${EXTRACTED_DIR}`);
    process.exit(1);
  }

  const stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-personal-pack-'));
  console.log(`[pack-personal] 创建临时打包暂存目录：${stagingDir}`);

  try {
    fs.cpSync(EXTRACTED_DIR, stagingDir, { recursive: true });

    const packedInjection = buildPackedDomTranslatorInjection();
    const userLatexInjection = buildPersonalUserLatexInjection();
    const distDir = path.join(stagingDir, 'dist');
    const distJsFiles = [];
    walkDistJs(distDir, 'dist', distJsFiles);

    let preloadTransformed = 0;
    let inlineHtmlTransformed = 0;
    let mainPunctTransformed = 0;

    for (const { abs, rel } of distJsFiles) {
      const original = fs.readFileSync(abs, 'utf8');
      const transformed = transformExtractedFileForPack(rel, original, packedInjection, userLatexInjection);
      if (transformed !== original) {
        fs.writeFileSync(abs, transformed, 'utf8');
        if (rel === 'dist/preload.js' || rel === 'dist/ideInstall/wizardPreload.js') {
          preloadTransformed++;
        } else if (INLINE_HTML_TARGETS.has(rel)) {
          inlineHtmlTransformed++;
        } else {
          mainPunctTransformed++;
        }
      }
      // 打包前对每个 dist/*.js 执行完整 JS 语法校验，杜绝任何字符串引号或模板破坏
      new vm.Script(transformed, { filename: `staging/${rel}` });
    }

    console.log(
      `[pack-personal] 变换完成：preload=${preloadTransformed} 个，内联 HTML=${inlineHtmlTransformed} 个，主进程标点=${mainPunctTransformed} 个，已校验 ${distJsFiles.length} 个 JS 文件语法。`
    );

    const isWin = process.platform === 'win32';
    const asarArgs = ['--yes', '@electron/asar@3.2.18', 'pack', stagingDir, OUTPUT_ASAR, '--unpack-dir', '**/chrome-devtools-mcp{,/**}'];
    if (fs.existsSync(path.join(stagingDir, 'icon.ico'))) {
      asarArgs.push('--unpack', 'icon.ico');
    }
    const res = isWin
      ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npx', ...asarArgs], {
          cwd: ROOT_DIR,
          stdio: 'inherit',
          shell: false,
        })
      : spawnSync('npx', asarArgs, {
          cwd: ROOT_DIR,
          stdio: 'inherit',
          shell: false,
        });
    if (res.error) throw res.error;
    if (res.status !== 0) {
      process.exit(res.status || 1);
    }

    const buf = fs.readFileSync(OUTPUT_ASAR);
    const sha256 = crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
    console.log(`[pack-personal] 打包完成：${OUTPUT_ASAR}`);
    console.log(`[pack-personal] 体积：${buf.length} 字节 (${(buf.length / 1024 / 1024).toFixed(2)} MiB)`);
    console.log(`[pack-personal] SHA-256：${sha256}`);
  } finally {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
}

if (require.main === module) {
  main();
}

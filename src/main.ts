#!/usr/bin/env node
// ↑ shebang：告诉操作系统用 node 来执行这个文件（CLI 工具的标准写法）

import { parseOptions, readHtmlInput } from './cli.js';
import { extractTweetId } from './url-parser.js';
import { buildArticle, buildFromHtml } from './builder.js';
import { writeArticle } from './writer.js';
import { XmdError } from './types/errors.js';
// ↑ 从项目其他模块导入需要的函数和类型。.js 后缀是 ESM 模块的要求

async function main(): Promise<void> {
  // 第一步：让 cli.ts 解析用户输入的参数，得到一个结构化的配置对象
  const opts = parseOptions();

  try {
    // ── 模式一：用户提供了 HTML（管道输入 / --stdin / --html 文件）──
    // 判断条件：显式用了 --stdin 或 --html，或者没有任何参数但 stdin 被管道重定向了
    if (opts.html || opts.stdin || (!opts.url && !process.stdin.isTTY)) {
      const html = await readHtmlInput(opts);       // 读 stdin 或读 HTML 文件
      const article = buildFromHtml(html, opts.url); // HTML → Markdown → Article 对象
      const filePath = await writeArticle(           // 写出 .md 文件
        article,
        'stdin',            // 没有 tweetId，用 'stdin' 占位命名
        opts.output,        // -o 指定的路径（可选）
        opts.dir,           // -d 指定的目录（可选）
        !opts.noFrontmatter // --no-frontmatter 时跳过 YAML 头部
      );
      console.log(`Saved to: ${filePath}`);
      return;  // 结束，不再走下面的 URL 模式
    }

    // ── 模式二：URL 模式（主要流程）──
    // 用户没有提供 URL 且 stdin 也没数据 → 报错退出
    if (!opts.url) {
      console.error('Error: No URL provided. See --help for usage.');
      process.exit(1);
    }

    // 从 URL 里提取纯数字的 tweet ID
    const tweetId = extractTweetId(opts.url);

    if (opts.verbose) {
      console.error(`Tweet ID: ${tweetId}`);  // -v 时输出调试信息（用 stderr，不污染 stdout）
    }

    // 核心：builder 负责三层降级抓取，返回一个 Article 对象
    const article = await buildArticle({
      url: opts.url,
      tweetId,
      verbose: opts.verbose,
      noFxtwitter: opts.noFxtwitter,
    });

    // 把 Article 写成 .md 文件
    const filePath = await writeArticle(
      article,
      tweetId,              // 用于自动生成文件名（如果没指定 -o）
      opts.output,
      opts.dir,
      !opts.noFrontmatter
    );

    console.log(`Saved to: ${filePath}`);
  } catch (err) {
    // 我们的错误：友好地显示信息
    if (err instanceof XmdError) {
      console.error(`Error: ${err.message}`);
    } else {
      // 意料之外的错误（网络、文件系统等）
      console.error(`Unexpected error: ${(err as Error).message}`);
    }
    // -v 模式打印完整堆栈，方便排查问题
    if (opts.verbose) {
      console.error((err as Error).stack);
    }
    process.exit(1);  // 告诉系统"异常退出"
  }
}

// 程序的唯一入口：调用 main()，启动一切
main();

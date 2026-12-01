'use strict';

/**
 * md2html.js — 把掘金侧的 Markdown 还原成博客页 HTML。
 *
 * 只用于「从掘金拉回来的新文章」：这类文章以 posts/<slug>.md 为源，
 * blog-<slug>.html 由本模块生成。手写的 blog-*.html 永远不会被这里覆盖。
 *
 * 覆盖范围：标题 / 段落 / 有序无序列表（含嵌套）/ 围栏代码 / 引用 /
 * 表格 / 图片 / 链接 / 分隔线 / 粗斜体 / 行内代码 / 脚注式纯文本。
 * 原始 HTML 块做白名单保留（去掉 script/style/iframe 与 on* 事件）。
 */

const SITE = 'https://bayshier.github.io/GYZApp/';

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escAttr(str) {
  return esc(str).replace(/'/g, '&#39;');
}

// 行内：按标记切分，文本统一转义
function inlineMd(text) {
  let out = '';
  let i = 0;
  const s = String(text);

  while (i < s.length) {
    const rest = s.slice(i);

    // 行内代码
    let m = rest.match(/^`([^`]+)`/);
    if (m) { out += '<code>' + esc(m[1]) + '</code>'; i += m[0].length; continue; }

    // 图片
    m = rest.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/);
    if (m) {
      out += '<img src="' + escAttr(absUrl(m[2])) + '" alt="' + escAttr(m[1]) + '"' +
        (m[3] ? ' title="' + escAttr(m[3]) + '"' : '') + ' loading="lazy">';
      i += m[0].length;
      continue;
    }

    // 链接
    m = rest.match(/^\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/);
    if (m) {
      out += '<a href="' + escAttr(absUrl(m[2])) + '"' +
        (/^https?:/i.test(m[2]) ? ' target="_blank" rel="noopener"' : '') +
        (m[3] ? ' title="' + escAttr(m[3]) + '"' : '') + '>' + inlineMd(m[1]) + '</a>';
      i += m[0].length;
      continue;
    }

    // 粗体
    m = rest.match(/^\*\*([^*]+)\*\*/);
    if (m) { out += '<strong>' + inlineMd(m[1]) + '</strong>'; i += m[0].length; continue; }

    // 斜体
    m = rest.match(/^\*([^*]+)\*/);
    if (m) { out += '<em>' + inlineMd(m[1]) + '</em>'; i += m[0].length; continue; }

    // 删除线
    m = rest.match(/^~~([^~]+)~~/);
    if (m) { out += '<del>' + inlineMd(m[1]) + '</del>'; i += m[0].length; continue; }

    // 反斜杠转义
    m = rest.match(/^\\([\\`*_{}[\]()#+\-.!|>~])/);
    if (m) { out += esc(m[1]); i += m[0].length; continue; }

    // 裸 URL
    m = rest.match(/^https?:\/\/[^\s<>()（）"']+/);
    if (m) {
      out += '<a href="' + escAttr(m[0]) + '" target="_blank" rel="noopener">' + esc(m[0]) + '</a>';
      i += m[0].length;
      continue;
    }

    // 普通字符（一次吃一个，遇到特殊符号才切）
    const ch = s.charAt(i);
    if ('`![](*~\\'.indexOf(ch) >= 0) { out += esc(ch); i++; continue; }
    let j = i;
    while (j < s.length && '`![](*~\\'.indexOf(s.charAt(j)) < 0 && !/^https?:\/\//.test(s.slice(j))) j++;
    if (j === i) j = i + 1;
    out += esc(s.slice(i, j));
    i = j;
  }
  return out;
}

function absUrl(url) {
  if (!url) return '';
  if (/^(https?:|mailto:|tel:|data:)/i.test(url)) return url;
  if (url.charAt(0) === '#') return url;
  return SITE + url.replace(/^\.?\//, '');
}

function sanitizeRawHtml(html) {
  return String(html)
    .replace(/<\s*(script|style|iframe|object|embed|form|input)[\s\S]*?<\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|style|iframe|object|embed|form|input)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '');
}

function isTableSep(line) {
  return /^\s*\|?[\s:-]*-[\s:|-]*$/.test(line) && line.indexOf('-') >= 0 && /\|/.test(line);
}

function splitRow(line) {
  let s = line.trim();
  if (s.charAt(0) === '|') s = s.slice(1);
  if (s.charAt(s.length - 1) === '|') s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

function markdownToHtmlBody(md) {
  const lines = String(md).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // 空行
    if (!line.trim()) { i++; continue; }

    // 围栏代码
    const fence = line.match(/^\s*(```+|~~~+)(.*)$/);
    if (fence) {
      const marker = fence[1];
      const lang = (fence[2] || '').trim();
      const buf = [];
      i++;
      while (i < lines.length && !new RegExp('^\\s*' + marker.charAt(0) + '{' + marker.length + ',}').test(lines[i])) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      out.push('<pre><code' + (lang ? ' class="language-' + escAttr(lang) + '"' : '') + '>' +
        esc(buf.join('\n')) + '</code></pre>');
      continue;
    }

    // 标题：页面已有 h1.article-title，所以 markdown 的 # 降到 h2，其余层级原样保留
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      const level = h[1].length === 1 ? 2 : h[1].length;
      out.push('<h' + level + '>' + inlineMd(h[2].trim()) + '</h' + level + '>');
      i++;
      continue;
    }

    // 分隔线
    if (/^\s*([-*_])\s*\1\s*\1[\s\1]*$/.test(line)) { out.push('<hr>'); i++; continue; }

    // 表格
    if (line.indexOf('|') >= 0 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].indexOf('|') >= 0 && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      let html = '<table><thead><tr>';
      for (const c of head) html += '<th>' + inlineMd(c) + '</th>';
      html += '</tr></thead><tbody>';
      for (const r of rows) {
        html += '<tr>';
        for (let k = 0; k < head.length; k++) html += '<td>' + inlineMd(r[k] || '') + '</td>';
        html += '</tr>';
      }
      html += '</tbody></table>';
      out.push(html);
      continue;
    }

    // 引用
    if (/^\s*>/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        buf.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      out.push('<blockquote>' + markdownToHtmlBody(buf.join('\n')) + '</blockquote>');
      continue;
    }

    // 列表
    if (/^\s*(?:[-*+]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items = [];
      while (i < lines.length && /^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i])) {
        const m = lines[i].match(/^\s*(?:[-*+]|\d+\.)\s+([\s\S]*)$/);
        items.push(m[1]);
        i++;
        // 缩进续行并入当前项
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*(?:[-*+]|\d+\.)\s+/.test(lines[i])) {
          items[items.length - 1] += ' ' + lines[i].trim();
          i++;
        }
      }
      const tagName = ordered ? 'ol' : 'ul';
      out.push('<' + tagName + '>' + items.map((t) => '<li>' + inlineMd(t) + '</li>').join('') + '</' + tagName + '>');
      continue;
    }

    // 原始 HTML 块（整行以 < 开头）
    if (/^\s*</.test(line)) {
      const buf = [];
      while (i < lines.length && lines[i].trim()) { buf.push(lines[i]); i++; }
      out.push(sanitizeRawHtml(buf.join('\n')));
      continue;
    }

    // 段落（吃到空行或下一个块级标记）
    const buf = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() &&
      !/^(#{1,6}\s|\s*>|\s*(?:[-*+]|\d+\.)\s|```|~~~|\s*<)/.test(lines[i]) &&
      !(lines[i].indexOf('|') >= 0 && i + 1 < lines.length && isTableSep(lines[i + 1]))) {
      buf.push(lines[i].trim());
      i++;
    }
    out.push('<p>' + inlineMd(buf.join(' ')) + '</p>');
  }

  return out.join('\n\n');
}

function buildPage(post) {
  const tags = (post.tags || []).slice(0, 4);
  const tagHtml = tags.map((t, idx) =>
    '<span class="tag' + (idx === 0 ? ' hot' : '') + '">' + esc(t) + '</span>'
  ).join('\n            ');

  const endLinks = [];
  endLinks.push('<span><a href="easin.html">← 返回主页</a></span>');
  if (post.juejinUrl) {
    endLinks.push('<span><a href="' + escAttr(post.juejinUrl) + '" target="_blank" rel="noopener">掘金原文 ↗</a></span>');
  }

  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '',
    '<head>',
    '    <meta charset="UTF-8">',
    '    <meta name="viewport" content="width=device-width, initial-scale=1.0">',
    '    <meta name="description" content="' + escAttr(post.brief || post.title) + '">',
    '    <meta name="theme-color" content="#0a0e16">',
    '    <title>' + esc(post.title) + ' — Easin\'s Blog</title>',
    '    <link rel="shortcut icon" href="icon_logo.png" type="image/png">',
    '    <link rel="icon" href="icon_logo.png" type="image/png">',
    '    <link rel="stylesheet" href="css/blog.css?v=' + (post.cssVersion || '20261201') + '">',
    '</head>',
    '',
    '<body>',
    '    <div class="article-wrap">',
    '',
    '        <a class="back-home" href="easin.html">← 返回主页</a>',
    '',
    '        <div class="article-meta">',
    '            ' + tagHtml,
    '        </div>',
    '',
    '        <h1 class="article-title">' + esc(post.title) + '</h1>',
    '        <div class="article-date">',
    '            ' + esc(post.dateLabel || '') + ' · by <a href="https://github.com/bayshier" target="_blank" rel="noopener">Easin</a>',
    '        </div>',
    '',
    markdownToHtmlBody(post.markdown),
    '',
    '        <div class="article-end">',
    '            ' + endLinks.join('\n            '),
    '        </div>',
    '',
    '    </div>',
    '</body>',
    '',
    '</html>',
    ''
  ].join('\n');
}

module.exports = {
  markdownToHtmlBody,
  buildPage,
  sanitizeRawHtml
};
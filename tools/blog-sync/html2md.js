'use strict';

/**
 * html2md.js — 把博客页（blog-*.html）的正文转成 GFM Markdown。
 *
 * 设计原则：只读不写。HTML 是这些文章的源，本模块永不回写 HTML，
 * 因此转换损失只会体现在掘金那一份，博客版式零风险。
 *
 * 富内容降级（掘金 Markdown 表达不了的东西）：
 *   <video>          → 一行「▶ 视频演示」链接
 *   内联 <svg>       → 丢弃图形，保留 figcaption 文字
 *   .pi-grid/.pc-grid → 顺序平铺
 *   .repo-cards      → 项目列表（名称 + 描述 + 链接）
 *   rowspan/colspan  → 拆成标准 GFM 表，合并值重复填充
 */

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..');
const SITE = 'https://bayshier.github.io/GYZApp/';

// ---------------------------------------------------------------- 实体解码

const ENT = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  mdash: '—', ndash: '–', hellip: '…', times: '×', middot: '·', divide: '÷',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»',
  copy: '©', reg: '®', trade: '™', deg: '°', plusmn: '±', frac12: '½',
  bull: '•', dagger: '†', permil: '‰', sup2: '²', sup3: '³',
  ne: '≠', le: '≤', ge: '≥', minus: '−', infin: '∞', radic: '√',
  sum: '∑', prod: '∏', rarr: '→', larr: '←', uarr: '↑', darr: '↓',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', eta: 'η',
  theta: 'θ', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ',
  omicron: 'ο', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ',
  phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ',
  Omega: 'Ω', Pi: 'Π', emsp: ' ', ensp: ' ', thinsp: ' ', zwnj: '', zwj: ''
};

function decode(str) {
  return String(str).replace(/&(#[xX][0-9a-fA-F]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]*);/g, (m, e) => {
    if (e.charAt(0) === '#') {
      const code = e.charAt(1).toLowerCase() === 'x'
        ? parseInt(e.slice(2), 16)
        : parseInt(e.slice(1), 10);
      if (!isNaN(code) && code > 0 && code <= 0x10ffff) {
        try { return String.fromCodePoint(code); } catch (err) { return m; }
      }
      return m;
    }
    return Object.prototype.hasOwnProperty.call(ENT, e) ? ENT[e] : m;
  });
}

// ---------------------------------------------------------------- 解析器

const VOID = {
  area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1,
  link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1,
  path: 1, circle: 1, rect: 1, ellipse: 1, line: 1, polygon: 1, polyline: 1,
  stop: 1, use: 1, animate: 1, animatetransform: 1, animatemotion: 1,
  fegaussianblur: 1, feoffset: 1, femerge: 1, femergenode: 1, fefunca: 1,
  fefuncr: 1, fefuncg: 1, fefuncb: 1, feblend: 1, fecolormatrix: 1
};

const RAW_TEXT = { script: 1, style: 1 };

function findTagEnd(html, from) {
  let quote = '';
  for (let i = from; i < html.length; i++) {
    const c = html.charAt(i);
    if (quote) {
      if (c === quote) quote = '';
      continue;
    }
    if (c === '"' || c === "'") { quote = c; continue; }
    if (c === '>') return i;
  }
  return -1;
}

function parseAttrs(str) {
  const out = {};
  const re = /([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  for (const m of str.matchAll(re)) {
    const name = m[1].toLowerCase();
    const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ''));
    out[name] = decode(val);
  }
  return out;
}

function textOf(node) {
  if (!node) return '';
  if (node.tag === '#text') return node.text;
  let s = '';
  for (const ch of node.children) s += textOf(ch);
  return s;
}

function parse(html) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  let i = 0;

  const pushText = (t) => {
    if (!t) return;
    const parent = stack[stack.length - 1];
    parent.children.push({ tag: '#text', text: decode(t), attrs: {}, children: [] });
  };

  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { pushText(html.slice(i)); break; }
    if (lt > i) pushText(html.slice(i, lt));

    if (html.startsWith('<!--', lt)) {
      const ce = html.indexOf('-->', lt);
      i = ce < 0 ? html.length : ce + 3;
      continue;
    }
    if (html.startsWith('<!', lt)) {
      const de = html.indexOf('>', lt);
      i = de < 0 ? html.length : de + 1;
      continue;
    }

    const gt = findTagEnd(html, lt);
    if (gt < 0) { pushText(html.slice(lt)); break; }

    let raw = html.slice(lt + 1, gt);
    i = gt + 1;

    if (raw.charAt(0) === '/') {
      const name = raw.slice(1).trim().toLowerCase();
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === name) { stack.length = k; break; }
      }
      continue;
    }

    const selfClose = /\/\s*$/.test(raw);
    if (selfClose) raw = raw.replace(/\/\s*$/, '');

    const m = raw.match(/^([a-zA-Z][\w:-]*)([\s\S]*)$/);
    if (!m) { pushText('<' + raw + '>'); continue; }

    const tag = m[1].toLowerCase();
    const attrs = parseAttrs(m[2] || '');
    const node = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);

    if (tag === 'svg') {
      // 整个 SVG 子树都不要：跳过到匹配的 </svg>
      const end = html.toLowerCase().indexOf('</svg>', i);
      i = end < 0 ? html.length : end + 6;
      continue;
    }
    if (RAW_TEXT[tag]) {
      const end = html.toLowerCase().indexOf('</' + tag, i);
      const stop = end < 0 ? html.length : end;
      node.children.push({ tag: '#text', text: html.slice(i, stop), attrs: {}, children: [] });
      const closeGt = end < 0 ? -1 : html.indexOf('>', end);
      i = closeGt < 0 ? html.length : closeGt + 1;
      continue;
    }
    if (!selfClose && !VOID[tag]) stack.push(node);
  }

  return root;
}

function classes(node) {
  return (node.attrs && node.attrs.class) ? node.attrs.class.split(/\s+/) : [];
}

function hasClass(node, name) {
  return classes(node).indexOf(name) >= 0;
}

// ---------------------------------------------------------------- 行内渲染

function collapse(str) {
  return str.replace(/\s+/g, ' ');
}

function inline(nodes) {
  let out = '';
  for (const n of nodes) {
    if (n.tag === '#text') { out += collapse(n.text); continue; }
    switch (n.tag) {
      case 'strong':
      case 'b': {
        const inner = collapse(inline(n.children)).trim();
        if (inner) out += '**' + inner + '**';
        break;
      }
      case 'em':
      case 'i': {
        const inner = collapse(inline(n.children)).trim();
        if (inner) out += '*' + inner + '*';
        break;
      }
      case 'code': {
        const t = textOf(n);
        out += t.indexOf('`') >= 0 ? '`` ' + t + ' ``' : '`' + t + '`';
        break;
      }
      case 'a': {
        const href = n.attrs.href || '';
        const text = collapse(inline(n.children)).trim() || href;
        if (!href || href.charAt(0) === '#') out += text;
        else out += '[' + text + '](' + absUrl(href) + ')';
        break;
      }
      case 'img':
        out += n.attrs.src ? '![' + (n.attrs.alt || '') + '](' + absUrl(n.attrs.src) + ')' : '';
        break;
      case 'br':
        out += '  \n';
        break;
      case 'del':
      case 's':
        out += '~~' + collapse(inline(n.children)).trim() + '~~';
        break;
      case 'span':
      case 'sup':
      case 'sub':
      case 'small':
      case 'mark':
      case 'u':
      case 'figure':
      case 'figcaption':
      case 'p':
      case 'div':
        out += inline(n.children);
        break;
      default:
        out += inline(n.children);
    }
  }
  return out;
}

function cleanInline(str) {
  return str.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
}

// ---------------------------------------------------------------- 链接与图片

function absUrl(url) {
  if (!url) return '';
  if (/^(https?:|mailto:|tel:|data:)/i.test(url)) return url;
  if (url.charAt(0) === '#') return url;
  return SITE + url.replace(/^\.?\//, '');
}

// ---------------------------------------------------------------- 块级渲染

function tableToMd(node) {
  const rows = [];
  (function walk(n) {
    for (const c of n.children) {
      if (c.tag === 'tr') rows.push(c);
      else walk(c);
    }
  })(node);

  if (!rows.length) return '';

  const grid = [];
  rows.forEach((tr, ri) => {
    const cells = tr.children.filter((c) => c.tag === 'td' || c.tag === 'th');
    if (!grid[ri]) grid[ri] = [];
    let col = 0;
    for (const cell of cells) {
      while (grid[ri][col] !== undefined) col++;
      const cs = Math.max(1, parseInt(cell.attrs.colspan, 10) || 1);
      const rs = Math.max(1, parseInt(cell.attrs.rowspan, 10) || 1);
      const txt = cleanInline(inline(cell.children)).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
      for (let r = 0; r < rs; r++) {
        if (!grid[ri + r]) grid[ri + r] = [];
        for (let c = 0; c < cs; c++) grid[ri + r][col + c] = txt;
      }
      col += cs;
    }
  });

  const width = grid.reduce((w, r) => Math.max(w, r.length), 0);
  if (!width) return '';
  const cell = (v) => (v === undefined || v === '' ? ' ' : String(v));

  const lines = [];
  const head = grid[0] || [];
  lines.push('| ' + Array.from({ length: width }, (_, i) => cell(head[i])).join(' | ') + ' |');
  lines.push('| ' + Array.from({ length: width }, () => '---').join(' | ') + ' |');
  for (let r = 1; r < grid.length; r++) {
    const row = grid[r] || [];
    lines.push('| ' + Array.from({ length: width }, (_, i) => cell(row[i])).join(' | ') + ' |');
  }
  return lines.join('\n');
}

function listToMd(node, depth) {
  const ordered = node.tag === 'ol';
  const items = node.children.filter((c) => c.tag === 'li');
  const out = [];
  items.forEach((li, idx) => {
    const marker = ordered ? (idx + 1) + '. ' : '- ';
    const inner = [];
    const nested = [];
    for (const c of li.children) {
      if (c.tag === 'ul' || c.tag === 'ol') nested.push(c);
      else inner.push(c);
    }
    const text = cleanInline(inline(inner));
    const pad = '  '.repeat(depth);
    if (text) out.push(pad + marker + text);
    for (const sub of nested) {
      const nestedMd = listToMd(sub, depth + 1);
      if (nestedMd) out.push(nestedMd);
    }
  });
  return out.join('\n');
}

function codeToMd(node) {
  let lang = '';
  let codeNode = null;
  for (const c of node.children) {
    if (c.tag === 'code') { codeNode = c; break; }
  }
  const target = codeNode || node;
  if (target.attrs && target.attrs.class) {
    const m = target.attrs.class.match(/language-([\w+#-]+)/);
    if (m) lang = m[1];
  }
  let code = textOf(target);
  code = code.replace(/^\n+/, '').replace(/\s+$/, '');
  if (!code) return '';
  const fence = code.indexOf('```') >= 0 ? '````' : '```';
  return fence + lang + '\n' + code + '\n' + fence;
}

function figureToMd(node) {
  const parts = [];
  const caps = [];

  (function walk(n, depth) {
    for (const c of n.children) {
      if (c.tag === 'img') {
        parts.push('![' + (c.attrs.alt || '') + '](' + absUrl(c.attrs.src || '') + ')');
      } else if (c.tag === 'video') {
        parts.push('▶ [视频演示](' + absUrl(c.attrs.src || '') + ')');
      } else if (c.tag === 'figcaption') {
        const t = cleanInline(inline(c.children));
        if (t) caps.push('*' + t + '*');
      } else if (c.tag === 'svg') {
        // 已在解析阶段丢弃
      } else if (depth < 3) {
        walk(c, depth + 1);
      }
    }
  })(node, 0);

  return parts.concat(caps).filter(Boolean).join('\n\n');
}

function repoCardsToMd(node) {
  const items = [];
  for (const a of node.children) {
    if (a.tag !== 'a') continue;
    const href = a.attrs.href || '';
    let name = '';
    let desc = '';
    (function walk(n) {
      for (const c of n.children) {
        if (c.tag === 'div' && hasClass(c, 'repo-name')) name = cleanInline(inline(c.children));
        else if (c.tag === 'div' && hasClass(c, 'repo-desc')) desc = cleanInline(inline(c.children));
        else walk(c);
      }
    })(a);
    if (!name) name = cleanInline(inline(a.children));
    items.push('- **[' + name + '](' + absUrl(href) + ')**' + (desc ? ' — ' + desc : ''));
  }
  return items.join('\n');
}

function linkListToMd(node) {
  const items = [];
  for (const a of node.children) {
    if (a.tag !== 'a') continue;
    const text = cleanInline(inline(a.children));
    if (text) items.push('- [' + text + '](' + absUrl(a.attrs.href || '') + ')');
  }
  return items.join('\n');
}

function blocks(nodes, ctx) {
  const out = [];
  for (const n of nodes) {
    const s = block(n, ctx);
    if (s && s.trim()) out.push(s.trim());
  }
  return out;
}

function block(n, ctx) {
  if (n.tag === '#text') {
    const t = collapse(n.text).trim();
    return t ? t : '';
  }

  switch (n.tag) {
    case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': {
      const level = Number(n.tag.slice(1));
      const text = cleanInline(inline(n.children));
      return text ? '#'.repeat(Math.min(6, level + (ctx.hShift || 0))) + ' ' + text : '';
    }
    case 'p': {
      return cleanInline(inline(n.children));
    }
    case 'hr':
      return '---';
    case 'pre':
      return codeToMd(n);
    case 'blockquote': {
      const inner = blocks(n.children, ctx).join('\n\n');
      if (!inner) return '';
      return inner.split('\n').map((l) => (l ? '> ' + l : '>')).join('\n');
    }
    case 'ul': case 'ol':
      return listToMd(n, 0);
    case 'table':
      return tableToMd(n);
    case 'figure':
      return figureToMd(n);
    case 'img':
      return n.attrs.src ? '![' + (n.attrs.alt || '') + '](' + absUrl(n.attrs.src) + ')' : '';
    case 'video':
      return n.attrs.src ? '▶ [视频演示](' + absUrl(n.attrs.src) + ')' : '';
    case 'svg':
      return '';
    case 'div': {
      if (hasClass(n, 'repo-cards')) return repoCardsToMd(n);
      if (hasClass(n, 'pi-links') || hasClass(n, 'pc-links')) return linkListToMd(n);
      if (hasClass(n, 'article-end') || hasClass(n, 'back-home')) return '';
      if (hasClass(n, 'pi-tip')) {
        const t = cleanInline(inline(n.children));
        return t ? '> 💡 ' + t : '';
      }
      if (hasClass(n, 'pi-pit')) {
        const t = cleanInline(inline(n.children));
        return t ? '> ⚠️ ' + t : '';
      }
      if (hasClass(n, 'pi-table') || hasClass(n, 'pc-table')) {
        const hasTr = (function find(x) {
          for (const c of x.children) { if (c.tag === 'tr') return true; if (find(c)) return true; }
          return false;
        })(n);
        if (hasTr) return tableToMd(n);
      }
      if (hasClass(n, 'pc-svgbox') || hasClass(n, 'pi-svgbox')) {
        const cap = (function findCap(x) {
          for (const c of x.children) {
            if (c.tag === 'figcaption') return cleanInline(inline(c.children));
            const inner = findCap(c);
            if (inner) return inner;
          }
          return '';
        })(n);
        return cap ? '*' + cap + '*' : '';
      }
      // 通用容器：递归，若含块级子元素则按块处理，否则当段落
      return blocks(n.children, ctx).join('\n\n');
    }
    case 'section': case 'article': case 'main': case 'header': case 'footer':
      return blocks(n.children, ctx).join('\n\n');
    case 'span': case 'a': case 'strong': case 'em': case 'code':
    case 'small': case 'mark': case 'sup': case 'sub': {
      return cleanInline(inline(n.children));
    }
    default:
      return blocks(n.children, ctx).join('\n\n');
  }
}

// ---------------------------------------------------------------- 文章解析

function findFirst(node, pred) {
  for (const c of node.children) {
    if (pred(c)) return c;
    const inner = findFirst(c, pred);
    if (inner) return inner;
  }
  return null;
}

function parseHead(html) {
  const out = {};
  const desc = html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i);
  if (desc) out.description = decode(desc[1]);
  const title = html.match(/<title>([\s\S]*?)<\/title>/i);
  if (title) out.docTitle = decode(title[1]).trim();
  return out;
}

function loadPost(absFile) {
  const html = fs.readFileSync(absFile, 'utf8');
  const file = path.basename(absFile);
  const slug = file.replace(/^blog-/, '').replace(/\.html$/, '');
  const head = parseHead(html);

  const bodyStart = html.search(/<body[^>]*>/i);
  const bodyEnd = html.toLowerCase().lastIndexOf('</body>');
  const bodyHtml = bodyStart >= 0
    ? html.slice(bodyStart, bodyEnd > 0 ? bodyEnd : html.length)
    : html;

  const tree = parse(bodyHtml);
  const wrap = findFirst(tree, (n) => n.tag === 'div' && hasClass(n, 'article-wrap')) || tree;

  let titleNode = null;
  let metaNode = null;
  let dateNode = null;
  let endNode = null;

  const walk = (n) => {
    for (const c of n.children) {
      if (c.tag === 'h1' && hasClass(c, 'article-title') && !titleNode) titleNode = c;
      else if (c.tag === 'div' && hasClass(c, 'article-meta') && !metaNode) metaNode = c;
      else if (c.tag === 'div' && hasClass(c, 'article-date') && !dateNode) dateNode = c;
      else if (c.tag === 'div' && hasClass(c, 'article-end') && !endNode) endNode = c;
      else walk(c);
    }
  };
  walk(wrap);

  const title = titleNode ? cleanInline(inline(titleNode.children)) : '';
  let tags = [];
  if (metaNode) {
    tags = metaNode.children
      .filter((c) => c.tag === 'span' && hasClass(c, 'tag'))
      .map((c) => cleanInline(inline(c.children)))
      .filter(Boolean);
  }

  const dateText = dateNode ? cleanInline(inline(dateNode.children)) : '';
  const dm = dateText.match(/(\d{4})\s*[.·/-]\s*(\d{1,2})/);
  const dateLabel = dm ? dm[1] + '.' + String(dm[2]).padStart(2, '0') : '';

  // 正文 = article-wrap 的直接子节点里，date 之后、article-end 之前的块
  const bodyNodes = [];
  let started = false;
  for (const c of wrap.children) {
    if (!started) {
      if (c === dateNode) started = true;
      continue;
    }
    if (c === endNode) break;
    if (c.tag === '#text' && !c.text.trim()) continue;
    bodyNodes.push(c);
  }

  const warnings = [];
  const markdown = blocks(bodyNodes, { hShift: 0 })
    .filter(Boolean)
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // 图片存在性校验
  const assets = [];
  const imgRe = /!\[[^\]]*\]\(([^)]+)\)/g;
  for (const im of markdown.matchAll(imgRe)) {
    const url = im[1];
    if (!/^https?:/i.test(url)) continue;
    const rel = url.replace(SITE, '');
    const abs = path.join(REPO, rel);
    const exists = fs.existsSync(abs);
    assets.push({ url, rel, exists });
    if (!exists) warnings.push('图片缺失：' + rel);
  }

  if (/<svg/i.test(bodyHtml)) warnings.push('含内联 SVG，已降级为文字');
  if (/<video/i.test(bodyHtml)) warnings.push('含 video，已降级为链接');
  if (/rowspan=|colspan=/i.test(bodyHtml)) warnings.push('含合并单元格表格，已展开为普通表');

  return {
    file,
    slug,
    title,
    tags,
    dateLabel,
    description: head.description || '',
    docTitle: head.docTitle || '',
    markdown,
    warnings,
    assets,
    absFile
  };
}

// ---------------------------------------------------------------- 摘要

function makeBrief(post) {
  let brief = (post.description || '').replace(/\s+/g, ' ').trim();
  if (brief.length < 50) {
    const first = post.markdown
      .replace(/^#.*$/gm, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[#>*`_\-|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (first && first !== brief) brief = (brief ? brief + ' ' : '') + first;
  }
  brief = brief.replace(/\s+/g, ' ').trim();
  if (brief.length > 100) brief = brief.slice(0, 97) + '…';
  return brief;
}

// ---------------------------------------------------------------- 敏感扫描

const SENSITIVE = [
  { name: '私有网段 IP', re: /\b(?:10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d{1,3}\.\d{1,3}(?::\d+)?\b/g },
  { name: '内网域名', re: /\b[a-z0-9-]+\.(?:woa|oa|internal|local|corp)\.[a-z.]+\b/gi },
  {
    // 只拦真实下载短链；蒲公英的 /apiv2/ 是公开接口文档，不算敏感
    name: '蒲公英/短链',
    re: /\b(?:https?:\/\/)?(?:www\.)?(?:pgyer\.com|dwz\.cn|t\.cn)\/[A-Za-z0-9_/-]+/gi,
    ignore: (m) => /\/apiv2\b/i.test(m) || /\/xxxx\b/i.test(m)
  },
  { name: '疑似密钥赋值', re: /\b(?:api[_-]?key|secret|token|password|passwd|pwd)\s*[:=]\s*['"]?[A-Za-z0-9_\-]{12,}/gi },
  { name: '手机号', re: /(?<!\d)1[3-9]\d{9}(?!\d)/g },
  { name: '邮箱', re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { name: '内部标记', re: /(?:勿外传|仅内部|内部资料|机密|保密协议|禁止外传)/g }
];

function scanSensitive(text) {
  const hits = [];
  for (const rule of SENSITIVE) {
    for (const m of text.matchAll(rule.re)) {
      if (rule.ignore && rule.ignore(m[0])) continue;
      const idx = m.index;
      hits.push({
        rule: rule.name,
        match: m[0],
        context: text.slice(Math.max(0, idx - 40), idx + m[0].length + 40).replace(/\s+/g, ' ')
      });
      if (hits.length > 200) return hits;
    }
  }
  return hits;
}

module.exports = {
  REPO,
  SITE,
  loadPost,
  makeBrief,
  scanSensitive,
  absUrl,
  // 供测试使用
  _parse: parse,
  _inline: inline,
  _blocks: blocks
};
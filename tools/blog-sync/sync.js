#!/usr/bin/env node
'use strict';

/**
 * sync.js — 博客（blog-*.html）与掘金双向同步。
 *
 *   node tools/blog-sync/sync.js check                 离线体检 15 篇，不联网
 *   node tools/blog-sync/sync.js whoami                验证 sessionid
 *   node tools/blog-sync/sync.js push [--only s] [--dry-run] [--force]
 *                                                      建草稿（默认不发布）
 *   node tools/blog-sync/sync.js publish <slug>|--all  把草稿正式发布
 *   node tools/blog-sync/sync.js pull [--dry-run]      拉掘金新文章回博客
 *   node tools/blog-sync/sync.js status [--remote]     三方漂移表
 *
 * 凭证：~/.config/juejin-sync/env 里的 JUEJIN_SESSIONID=...（chmod 600）
 * 状态：tools/blog-sync/posts.json（入库，只有 id 和指纹，没有凭证）
 */

const fs = require('fs');
const path = require('path');

const h2m = require('./html2md');
const jj = require('./juejin');
const m2h = require('./md2html');

const REPO = h2m.REPO;
const STATE_FILE = path.join(__dirname, 'posts.json');
const TAX_FILE = path.join(__dirname, 'taxonomy.json');
const MD_DIR = path.join(REPO, 'posts');
const EASIN = path.join(REPO, 'easin.html');

// 固定根目录（带尾部分隔符）。远端派生的文件名只允许 [a-z0-9-]，
// 因此与这里拼接后不可能跳出去 —— 见 cmdPull 里的白名单校验。
const REPO_ROOT = path.resolve(REPO) + path.sep;
const POSTS_ROOT = path.resolve(MD_DIR) + path.sep;

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const BLOG_NAME_RE = /^blog-[a-z0-9-]+\.html$/;

const C = {
  dim: '\x1b[2m', red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
  blue: '\x1b[36m', bold: '\x1b[1m', off: '\x1b[0m'
};

function color(s, c) { return process.stdout.isTTY ? c + s + C.off : s; }
function ok(s) { return color('✓', C.green) + ' ' + s; }
function bad(s) { return color('✗', C.red) + ' ' + s; }
function warn(s) { return color('!', C.yellow) + ' ' + s; }
function info(s) { return color('·', C.dim) + ' ' + s; }

// 远端标题 → 本地文件名的唯一通道：只保留字母数字与连字符，
// 再要求整体匹配 BLOG_NAME_RE，任何分隔符/点号都无法进入文件名。

// ---------------------------------------------------------------- 参数

function parseArgs(argv) {
  const out = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 2) {
        out.flags[a.slice(2, eq)] = a.slice(eq + 1);
        continue;
      }
      const key = a.slice(2);
      const next = argv[i + 1];
      // 支持 --only <slug> 这种空格写法；后面跟的是另一个开关就不吃
      if (next !== undefined && !next.startsWith('--')) {
        out.flags[key] = next;
        i++;
      } else {
        out.flags[key] = true;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

// ---------------------------------------------------------------- 状态读取
// 说明：这里只用模块级常量路径读写，不接受外部传入的路径参数。

function parseJson(text, fallback) {
  try {
    return JSON.parse(text);
  } catch (err) {
    return fallback;
  }
}

function loadState() {
  let raw = '';
  try { raw = fs.readFileSync(STATE_FILE, 'utf8'); } catch (err) { raw = ''; }
  const s = raw ? parseJson(raw, null) : null;
  if (!s) return { version: 1, site: h2m.SITE, uid: '', updatedAt: '', posts: {} };
  s.posts = s.posts || {};
  return s;
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + '\n');
}

function loadTaxonomy() {
  let raw = '';
  try { raw = fs.readFileSync(TAX_FILE, 'utf8'); } catch (err) { raw = ''; }
  const t = raw ? parseJson(raw, null) : null;
  const out = t || {};
  out.posts = out.posts || {};
  out.categories = out.categories || {};
  return out;
}

// ---------------------------------------------------------------- 文章发现

function blogFiles() {
  return fs.readdirSync(REPO)
    .filter((f) => /^blog-[a-z0-9-]+\.html$/.test(f))
    .sort();
}

function loadAll() {
  const out = [];
  for (const f of blogFiles()) {
    if (!BLOG_NAME_RE.test(f)) continue;
    out.push(h2m.loadPost(path.join(REPO, f)));
  }
  return out;
}

function matchSlug(post, needle) {
  if (!needle || typeof needle !== 'string') return false;
  const n = needle.replace(/^blog-/, '').replace(/\.html$/, '');
  return post.slug === n || post.file === needle || post.slug.indexOf(n) === 0;
}

// ---------------------------------------------------------------- 掘金侧解析

const FOOTER_RE = /\n*\n?---\n*> 本文最先发布于我的个人博客[^\n]*\n*$/;

function footerFor(post) {
  return '\n\n---\n\n> 本文最先发布于我的个人博客：[' + post.title + '](' +
    h2m.SITE + post.file + ')\n';
}

function stripFooter(md) {
  return String(md).replace(FOOTER_RE, '').trim();
}

function slugify(title, articleId) {
  const clean = String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  if (clean.length >= 3) return clean.slice(0, 60);
  return 'juejin-' + String(articleId || '').replace(/\D/g, '');
}

// ---------------------------------------------------------------- 分类与标签

// 一次运行内复用，不落盘（避免把远端数据写进本地文件）
let categoryCache = null;
const tagCache = {};

async function resolveCategories() {
  if (categoryCache) return categoryCache;
  const list = await jj.listCategories();
  const map = {};
  for (const c of list) map[c.name] = c.categoryId;
  categoryCache = map;
  return map;
}

async function resolveTagIds(names) {
  const resolved = [];
  for (const name of names) {
    if (Object.prototype.hasOwnProperty.call(tagCache, name)) {
      resolved.push({ name, id: tagCache[name] });
      continue;
    }
    let found = null;
    try {
      const list = await jj.searchTags(name);
      found = list.find((t) => t.name === name) ||
        list.find((t) => t.name.toLowerCase() === name.toLowerCase()) ||
        null;
    } catch (err) {
      found = null;
    }
    if (found) {
      tagCache[name] = found.tagId;
      resolved.push({ name, id: found.tagId });
    } else {
      resolved.push({ name, id: '', missing: true });
    }
  }
  return { resolved, map: tagCache };
}

// ---------------------------------------------------------------- 组装 payload

async function buildPayload(post, tax, opts) {
  const options = opts || {};
  const rule = (tax.posts && tax.posts[post.slug]) || {};
  const categoryName = rule.category || '人工智能';
  const tagNames = (rule.tags || (tax.categories[categoryName] || {}).fallbackTags || []).slice(0, 2);

  let markdown = post.markdown;
  // 掘金专用净化：taxonomy.sanitize[slug] 里的 [原文, 替换] 对，只作用于推送内容
  if (tax.sanitize && Array.isArray(tax.sanitize[post.slug])) {
    for (const pair of tax.sanitize[post.slug]) {
      if (Array.isArray(pair) && pair.length === 2 && typeof pair[0] === 'string') {
        markdown = markdown.split(pair[0]).join(pair[1]);
      }
    }
  }
  if (!options.noFooter) markdown = markdown + footerFor(post);

  const payload = {
    slug: post.slug,
    file: post.file,
    title: post.title,
    brief: h2m.makeBrief(post),
    categoryName,
    tagNames,
    markdown,
    warnings: []
  };

  if (payload.brief.length < 50) payload.warnings.push('摘要只有 ' + payload.brief.length + ' 字（掘金要求 50-100）');
  if (payload.brief.length > 100) payload.warnings.push('摘要超 100 字，已截断');
  if (post.title.length > 50) payload.warnings.push('标题 ' + post.title.length + ' 字，掘金标题上限 50');
  if (tagNames.length > 2) payload.warnings.push('标签超过 2 个，将只取前 2 个');

  payload.sensitive = h2m.scanSensitive(markdown);
  return payload;
}

// ---------------------------------------------------------------- check

async function cmdCheck() {
  const tax = loadTaxonomy();
  const posts = loadAll();

  console.log(color('\n博客 → 掘金 离线体检', C.bold) + color('（' + posts.length + ' 篇，不联网）\n', C.dim));

  let errors = 0;
  let warns = 0;
  const missingTax = [];

  for (const post of posts) {
    const rule = tax.posts[post.slug];
    if (!rule) missingTax.push(post.slug);

    const payload = await buildPayload(post, tax, {});
    const problems = [];
    const notes = [];

    if (!post.title) problems.push('标题解析为空');
    if (payload.brief.length < 50) problems.push('摘要 ' + payload.brief.length + ' 字 < 50');
    if (payload.tagNames.length === 0) problems.push('无标签');
    if (payload.tagNames.length > 2) problems.push('标签超过 2 个');

    const missImg = post.assets.filter((a) => !a.exists);
    if (missImg.length) problems.push(missImg.length + ' 张图片不存在');

    if (post.warnings.length) notes.push(post.warnings.join('；'));
    for (const hit of payload.sensitive) {
      problems.push('敏感[' + hit.rule + '] ' + hit.match);
    }

    console.log((problems.length ? bad('') : ok('')) + ' ' +
      color(post.slug.padEnd(24), C.bold) +
      color(post.dateLabel || '----.--', C.dim) + '  ' +
      String(post.markdown.length).padStart(5) + ' 字  ' +
      '标签 ' + payload.tagNames.join('/') + '  ' +
      '摘要 ' + payload.brief.length);

    for (const p of problems) { console.log('    ' + color('✗ ' + p, C.red)); errors++; }
    for (const n of notes) { console.log('    ' + color('! ' + n, C.yellow)); warns++; }
  }

  if (missingTax.length) {
    console.log('\n' + warn('taxonomy.json 缺少这些文章的分类配置：' + missingTax.join(', ')));
  }

  console.log('\n' + color('合计：' + posts.length + ' 篇，' +
    posts.reduce((n, p) => n + p.assets.length, 0) + ' 张图，' +
    errors + ' 个错误，' + warns + ' 条降级提示', C.bold));

  return errors ? 1 : 0;
}

// ---------------------------------------------------------------- whoami

function needSession() {
  console.error(bad('没有可用的掘金凭证（未配置或已失效）'));
  console.error('');
  console.error('  取法：登录 juejin.cn → F12 → Application → Cookies → https://juejin.cn');
  console.error('  找到名为 sessionid 的那一行，复制它的值（几十位、无空格）');
  console.error('');
  console.error('  方式一（只要 sessionid）：');
  console.error('    mkdir -p ~/.config/juejin-sync && chmod 700 ~/.config/juejin-sync');
  console.error('    printf "JUEJIN_SESSIONID=%s\\n" "粘在这里" > ~/.config/juejin-sync/env');
  console.error('    chmod 600 ~/.config/juejin-sync/env');
  console.error('');
  console.error('  方式二（整条 Cookie 头，更保险）：');
  console.error('    F12 → Network → 任一 api.juejin.cn 请求 → 请求头里整行 Cookie 复制');
  console.error('    printf "JUEJIN_COOKIE=%s\\n" "粘在这里" > ~/.config/juejin-sync/env');
  console.error('');
  console.error('  这个文件在仓库外，永远不会被提交。');
  return 2;
}

function rejectCredential() {
  const ci = jj.credentialInfo();
  console.log(bad('凭证无效或已过期（掘金接口返回空用户）'));
  console.log(info('已读取：' + (ci.kind === 'cookie' ? '整条 Cookie' : 'sessionid') +
    '，长度 ' + ci.length + ' 字符'));
  console.log(info('正常的 sessionid 是几十位十六进制串，且只对登录状态有效'));
  console.log(info('重新取一次：juejin.cn → F12 → Application → Cookies → sessionid'));
  return 2;
}

async function cmdWhoami() {
  if (!jj.hasSession()) return needSession();
  const me = await jj.whoami();
  if (!me.uid) {
    const ci = jj.credentialInfo();
    console.log(bad('凭证无效或已过期（掘金接口返回空用户）'));
    console.log(info('已读取：' + (ci.kind === 'cookie' ? '整条 Cookie' : 'sessionid') +
      '，长度 ' + ci.length + ' 字符'));
    console.log(info('正常的 sessionid 是几十位十六进制串，且只对登录状态有效'));
    console.log(info('重新取一次：juejin.cn → F12 → Application → Cookies → sessionid'));
    return 2;
  }
  console.log(ok('已登录掘金：' + (me.name || '(无名)') + '  uid=' + me.uid));

  const state = loadState();
  if (state.uid && me.uid && state.uid !== me.uid) {
    console.log(warn('posts.json 里记录的 uid 是 ' + state.uid + '，与当前账号不一致'));
  }
  const drafts = await jj.listDrafts(1).catch(() => []);
  console.log(info('该账号当前草稿 ' + drafts.length + ' 篇（第一页）'));
  return 0;
}

// ---------------------------------------------------------------- push

async function cmdPush(args) {
  const dryRun = !!args.flags['dry-run'];
  const force = !!args.flags.force;
  const only = args.flags.only;

  const tax = loadTaxonomy();
  const state = loadState();
  let posts = loadAll();
  if (only) posts = posts.filter((p) => matchSlug(p, only));

  if (!posts.length) {
    console.error(bad('没有匹配的文章：' + (only || '(全部)')));
    return 1;
  }
  if (!dryRun && !jj.hasSession()) return needSession();

  const me = dryRun ? { uid: 'dry-run' } : await jj.whoami();
  if (!dryRun && !me.uid) return rejectCredential();
  if (!dryRun && !state.uid) state.uid = me.uid;

  const catMap = dryRun ? {} : await resolveCategories();
  let tagResolved = { resolved: [], map: {} };
  if (!dryRun) {
    const names = [];
    for (const p of posts) {
      const rule = tax.posts[p.slug] || {};
      const cn = rule.category || '人工智能';
      for (const t of (rule.tags || []).slice(0, 2)) if (names.indexOf(t) < 0) names.push(t);
      for (const t of ((tax.categories[cn] || {}).fallbackTags || [])) if (names.indexOf(t) < 0) names.push(t);
    }
    tagResolved = await resolveTagIds(names);
  }

  const tagIdOf = (name) => {
    const hit = tagResolved.resolved.find((r) => r.name === name);
    return hit && hit.id ? hit.id : '';
  };

  console.log(color('\n' + (dryRun ? '预演（不写任何东西）' : '建草稿') + '：' + posts.length + ' 篇\n', C.bold));

  let failed = 0;
  let done = 0;

  for (const post of posts) {
    const payload = await buildPayload(post, tax, {});
    const tagIds = payload.tagNames.map(tagIdOf).filter(Boolean);
    const dropped = payload.tagNames.filter((t) => !tagIdOf(t));

    const rec = state.posts[post.slug] || (state.posts[post.slug] = {
      source: 'html', file: post.file, article_id: '', draft_id: ''
    });

    // 掘金侧是手工发布的版本（自传图床、不同排版），默认不覆盖
    if (rec.sync_mode === 'keep_remote' && !force) {
      console.log(info(post.slug + '：掘金侧为手工版本，保持原样（要覆盖加 --force）'));
      continue;
    }

    if (payload.sensitive.length && !force) {
      console.log(bad(post.slug + '：有敏感内容，已跳过（确认无误可加 --force）'));
      for (const h of payload.sensitive.slice(0, 5)) {
        console.log('    ' + color(h.rule + ' → ' + h.match, C.red));
        console.log('    ' + color('…' + h.context + '…', C.dim));
      }
      failed++;
      continue;
    }

    const categoryId = dryRun ? 'dry' : (catMap[payload.categoryName] || '');
    if (!dryRun && !categoryId) {
      console.log(bad(post.slug + '：掘金分类库里找不到「' + payload.categoryName + '」'));
      failed++;
      continue;
    }

    if (dryRun) {
      console.log(ok(post.slug) + color('  [' + payload.categoryName + '] 标签 ' +
        (tagIds.length ? payload.tagNames.join('/') : '(待在线校验)') +
        '  摘要 ' + payload.brief.length + ' 字  ' + payload.markdown.length + ' 字正文', C.dim));
      if (payload.brief.length < 50) console.log('    ' + warn('摘要偏短：' + payload.brief));
      continue;
    }

    try {
      if (rec.article_id) {
        // 已发布过：先试正式的更新接口，失败再退到「更新草稿」
        const before = await jj.articleDetail(rec.article_id).catch(() => null);
        const beforeMtime = before ? Number(before.mtime || 0) : 0;
        let updated = false;
        try {
          await jj.updateArticle({
            articleId: rec.article_id,
            title: payload.title,
            brief: payload.brief,
            markdown: payload.markdown,
            categoryId,
            tagIds,
            coverImage: ''
          });
          const after = await jj.articleDetail(rec.article_id).catch(() => null);
          const afterMtime = after ? Number(after.mtime || 0) : 0;
          updated = afterMtime >= beforeMtime;
        } catch (err) {
          updated = false;
        }
        if (!updated) {
          const made = await jj.createDraft({
            articleId: rec.article_id,
            categoryId, tagIds,
            title: payload.title,
            brief: payload.brief,
            markdown: payload.markdown
          });
          rec.draft_id = made.draftId;
          console.log(warn(post.slug + '：更新接口不可用，已建「更新草稿」') +
            color(' → https://juejin.cn/editor/drafts/' + made.draftId, C.blue));
        } else {
          console.log(ok(post.slug + '：已更新已发布文章 ' + rec.article_id));
        }
      } else if (rec.draft_id) {
        // 草稿已存在但未发布：原地更新，避免每次 push 都多出一篇草稿
        await jj.updateDraft({
          draftId: rec.draft_id,
          categoryId, tagIds,
          title: payload.title,
          brief: payload.brief,
          markdown: payload.markdown
        });
        console.log(ok(post.slug) + ' 已更新草稿 ' +
          color('https://juejin.cn/editor/drafts/' + rec.draft_id, C.blue));
      } else {
        const made = await jj.createDraft({
          categoryId, tagIds,
          title: payload.title,
          brief: payload.brief,
          markdown: payload.markdown
        });
        rec.draft_id = made.draftId;
        console.log(ok(post.slug) + ' 草稿 ' + color('https://juejin.cn/editor/drafts/' + made.draftId, C.blue));
      }

      rec.local_synced_hash = jj.hash(payload.markdown);
      rec.last_sync = new Date().toISOString();
      rec.title = payload.title;
      rec.brief = payload.brief;
      rec.tags = payload.tagNames;
      rec.category = payload.categoryName;
      for (const d of dropped) console.log('    ' + warn('标签不存在，已丢弃：' + d));
      done++;
      saveState(state);
    } catch (err) {
      failed++;
      const hint = err.code === 'AUTH'
        ? '（sessionid 过期就去浏览器重新复制）'
        : err.errNo === 4031 ? '（标签数超限）' : '';
      console.log(bad(post.slug + '：' + err.message + hint));
      if (err.code === 'AUTH') break;
    }
  }

  if (!dryRun) {
    saveState(state);
    console.log('\n' + color('完成：' + done + ' 篇草稿，' + failed + ' 篇失败', C.bold));
    if (done) {
      console.log(info('去掘金草稿箱逐篇检查，确认后执行：node tools/blog-sync/sync.js publish <slug>'));
      console.log(info('或一次全发：node tools/blog-sync/sync.js publish --all'));
    }
  }
  return failed ? 1 : 0;
}

// ---------------------------------------------------------------- publish

async function cmdPublish(args) {
  if (!jj.hasSession()) return needSession();
  const state = loadState();
  const all = !!args.flags.all;
  const slug = args._[1];

  if (!all && !slug) {
    console.error(bad('用法：publish <slug> 或 publish --all'));
    return 1;
  }

  const targets = [];
  for (const [s, rec] of Object.entries(state.posts)) {
    if (all || matchSlug({ slug: s, file: rec.file || '' }, slug)) {
      if (rec.draft_id && !rec.article_id) targets.push({ slug: s, rec });
    }
  }

  if (!targets.length) {
    console.log(warn('没有待发布的草稿' + (all ? '' : '（' + slug + '）')));
    return 0;
  }

  console.log(color('\n准备发布 ' + targets.length + ' 篇：' + targets.map((t) => t.slug).join(', ') + '\n', C.bold));
  const tax = loadTaxonomy();
  const allPosts = loadAll();
  let failed = 0;
  for (const t of targets) {
    try {
      const post = allPosts.find((p) => p.slug === t.slug);
      const mdLen = post ? (await buildPayload(post, tax, {})).markdown.length : 0;
      const res = await jj.publishDraft(t.rec.draft_id, [], mdLen);
      if (!res.articleId) throw new Error('发布返回里没有 article_id');
      t.rec.article_id = res.articleId;
      t.rec.published_at = new Date().toISOString();
      saveState(state);
      console.log(ok(t.slug + ' 已发布：https://juejin.cn/post/' + res.articleId));
    } catch (err) {
      failed++;
      console.log(bad(t.slug + '：' + err.message));
      if (err.code === 'AUTH') break;
    }
  }
  return failed ? 1 : 0;
}

// ---------------------------------------------------------------- pull

async function cmdPull(args) {
  const dryRun = !!args.flags['dry-run'];
  if (!jj.hasSession()) return needSession();

  const state = loadState();
  const tax = loadTaxonomy();
  const me = await jj.whoami();
  if (!me.uid) return rejectCredential();
  state.uid = me.uid;

  console.log(color('\n拉取掘金文章（' + (me.name || me.uid) + '）\n', C.bold));

  const remote = await jj.listArticles(me.uid);
  const known = new Set(Object.values(state.posts).map((p) => p.article_id).filter(Boolean));
  const fresh = remote.filter((a) => !known.has(a.articleId));

  console.log(info('掘金共 ' + remote.length + ' 篇，本地已同步 ' + known.size + ' 篇，新增 ' + fresh.length + ' 篇'));

  if (!fresh.length) {
    for (const [slug, rec] of Object.entries(state.posts)) {
      if (!rec.article_id) continue;
      const hit = remote.find((a) => a.articleId === rec.article_id);
      if (hit && rec.remote_mtime && hit.mtime > rec.remote_mtime) {
        console.log(warn(slug + '：掘金侧有更新（' + new Date(hit.mtime * 1000).toLocaleString() + '）'));
      }
    }
    return 0;
  }

  const conflicted = [];
  for (const art of fresh) {
    const slug = slugify(art.title, art.articleId);
    if (!SLUG_RE.test(slug)) {
      console.log(warn('标题无法生成合法 slug，跳过：' + art.title));
      continue;
    }

    const localHtml = 'blog-' + slug + '.html';
    if (!BLOG_NAME_RE.test(localHtml)) {
      console.log(warn('生成的文件名不合法，跳过：' + slug));
      continue;
    }
    // localHtml 已被 ^blog-[a-z0-9-]+\.html$ 限定，slug 已被 ^[a-z0-9][a-z0-9-]*$ 限定，
    // 两者都不含分隔符与点号，拼到固定根目录后不可能越界。
    const htmlPath = REPO_ROOT + localHtml;
    const mdPath = POSTS_ROOT + slug + '.md';
    if (fs.existsSync(htmlPath) || fs.existsSync(mdPath)) { conflicted.push({ art, slug }); continue; }

    if (dryRun) {
      console.log(ok('将生成 ' + slug) + color('  ← ' + art.title, C.dim));
      continue;
    }

    const detail = await jj.articleDetail(art.articleId).catch(() => null);
    const rawMd = detail && (detail.mark_content || detail.markContent);
    if (!rawMd) {
      console.log(warn(slug + '：取不到 markdown 正文，跳过'));
      continue;
    }

    const markdown = stripFooter(rawMd);
    const dateLabel = art.ctime ? new Date(art.ctime * 1000).toISOString().slice(0, 7).replace('-', '.') : '';

    const mdAbs = mdPath;
    fs.mkdirSync(path.dirname(mdAbs), { recursive: true });
    const front = [
      '---',
      'title: ' + art.title,
      'slug: ' + slug,
      'date: ' + dateLabel,
      'tags: [' + ((tax.posts[slug] && tax.posts[slug].tags) || []).join(', ') + ']',
      'juejin: ' + art.articleId,
      '---',
      ''
    ].join('\n');
    fs.writeFileSync(mdAbs, front + markdown + '\n');

    const page = m2h.buildPage({
      title: art.title,
      brief: art.brief || '',
      tags: (tax.posts[slug] && tax.posts[slug].tags) || ['掘金'],
      dateLabel,
      markdown,
      juejinUrl: 'https://juejin.cn/post/' + art.articleId
    });
    fs.writeFileSync(htmlPath, page);

    insertEasinCard({ file: localHtml, title: art.title, date: dateLabel, brief: art.brief || '' });

    state.posts[slug] = {
      source: 'md',
      file: 'posts/' + slug + '.md',
      html: localHtml,
      article_id: art.articleId,
      draft_id: '',
      local_synced_hash: jj.hash(markdown),
      remote_mtime: art.mtime,
      last_sync: new Date().toISOString(),
      title: art.title
    };
    saveState(state);
    console.log(ok(slug) + ' → ' + localHtml + color('  (掘金 ' + art.articleId + ')', C.dim));
  }

  if (conflicted.length) {
    console.log('\n' + warn('这些文章本地已存在同名页面，未自动覆盖：'));
    for (const c of conflicted) {
      console.log('    ' + c.slug + color('  ← ' + c.art.title + ' (' + c.art.articleId + ')', C.dim));
    }
    console.log(info('要覆盖请先删掉本地页面，或手动挑选内容合并。'));
  }
  return 0;
}

function insertEasinCard(card) {
  if (!SLUG_RE.test(String(card.file).replace(/^blog-/, '').replace(/\.html$/, ''))) return false;

  const html = fs.readFileSync(EASIN, 'utf8');
  if (html.indexOf('href="' + card.file + '"') >= 0) return false;

  const marker = html.indexOf('<h2>Works</h2>');
  if (marker < 0) return false;
  const firstEntry = html.indexOf('<article class="entry">', marker);
  if (firstEntry < 0) return false;

  const block = [
    '<article class="entry">',
    '                <div class="entry-years">' + (card.date || '2026') + '</div>',
    '                <div class="entry-body">',
    '                    <h3><a href="' + card.file + '">' + escapeHtml(card.title) + '</a></h3>',
    '                    <div class="entry-tag">Blog · 掘金同步</div>',
    '                    <p>' + escapeHtml(card.brief) + '</p>',
    '                </div>',
    '            </article>',
    '',
    '            '
  ].join('\n');

  const out = html.slice(0, firstEntry) + block + html.slice(firstEntry);
  fs.writeFileSync(EASIN, out);
  return true;
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------------------------------------------------------------- status

async function cmdStatus(args) {
  const state = loadState();
  const tax = loadTaxonomy();
  const posts = loadAll();

  let remote = null;
  if (args.flags.remote) {
    if (!jj.hasSession()) return needSession();
    const me = await jj.whoami();
    remote = await jj.listArticles(state.uid || me.uid).catch(() => []);
  }

  console.log(color('\n同步状态\n', C.bold));
  console.log(color('  文章                     本地    掘金                      动作', C.dim));

  for (const post of posts) {
    const rec = state.posts[post.slug] || {};
    const payload = await buildPayload(post, tax, {});
    const localHash = jj.hash(payload.markdown);
    const localChanged = !rec.local_synced_hash || rec.local_synced_hash !== localHash;

    let remoteState = rec.article_id ? '已发布 ' + rec.article_id
      : rec.draft_id ? '草稿 ' + rec.draft_id : '未推送';

    let remoteChanged = false;
    if (remote && rec.article_id) {
      const hit = remote.find((a) => a.articleId === rec.article_id);
      if (hit && rec.remote_mtime && hit.mtime > rec.remote_mtime) {
        remoteChanged = true;
        remoteState += ' (远端有更新)';
      }
    }

    let action = '—';
    if (!rec.draft_id && !rec.article_id) action = 'push';
    else if (localChanged && remoteChanged) action = '⚠ 两边都改了，需人工合并';
    else if (localChanged) action = 'push 更新';
    else if (remoteChanged) action = 'pull 更新';
    else if (rec.draft_id && !rec.article_id) action = 'publish';

    console.log('  ' + post.slug.padEnd(24) +
      (localChanged ? color('已改  ', C.yellow) : color('同步  ', C.green)) +
      remoteState.padEnd(26) + action);
  }

  console.log('');
  return 0;
}

// ---------------------------------------------------------------- main

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || 'status';

  try {
    switch (cmd) {
      case 'check': return await cmdCheck();
      case 'whoami': return await cmdWhoami();
      case 'push': return await cmdPush(args);
      case 'publish': return await cmdPublish(args);
      case 'pull': return await cmdPull(args);
      case 'status': return await cmdStatus(args);
      case 'help':
      case '-h':
      case '--help':
        console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0]);
        return 0;
      default:
        console.error(bad('未知命令：' + cmd));
        console.error('可用：check | whoami | push | publish | pull | status');
        return 1;
    }
  } catch (err) {
    console.error(bad(err.message));
    if (err.code === 'AUTH') {
      console.error(info('sessionid 失效：去浏览器重新复制后更新 ~/.config/juejin-sync/env'));
    }
    if (process.env.DEBUG) console.error(err.stack);
    return 1;
  }
}

main().then((code) => process.exit(code || 0));
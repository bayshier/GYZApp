'use strict';

/**
 * juejin.js — 掘金（juejin.cn）内容接口客户端。
 *
 * 掘金没有公开的发布 API，这里用的是 Web 编辑器自身在用的接口（社区逆向，长期稳定）：
 *   建草稿  POST /content_api/v1/article_draft/create
 *   改草稿  POST /content_api/v1/article_draft/update
 *   发布    POST /content_api/v1/article/publish        { draft_id }
 *   草稿列  POST /content_api/v1/article_draft/list_by_user
 *   文章列  POST /content_api/v1/article/query_list
 *   文章详  POST /content_api/v1/article/detail
 *   当前我  GET  /user_api/v1/user/get
 *   查标签  POST /tag_api/v1/query_tag_list
 *
 * 认证只需要 Cookie 里的 sessionid（无 csrf）。凭证从环境变量或
 * ~/.config/juejin-sync/env 读取，永不落库、永不打印。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const API = 'https://api.juejin.cn';
const AID = '2608';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CACHE_DIR = path.join(__dirname, '.cache');
const ENV_FILE = path.join(os.homedir(), '.config', 'juejin-sync', 'env');

const GAP_MS = 2500;
let lastCall = 0;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readCredential() {
  if (process.env.JUEJIN_COOKIE) {
    return { header: process.env.JUEJIN_COOKIE.trim(), kind: 'cookie' };
  }
  if (process.env.JUEJIN_SESSIONID) {
    return { header: 'sessionid=' + process.env.JUEJIN_SESSIONID.trim(), kind: 'session' };
  }
  let txt = '';
  try {
    txt = fs.readFileSync(ENV_FILE, 'utf8');
  } catch (err) {
    return { header: '', kind: 'none' };
  }
  const full = txt.match(/^\s*JUEJIN_COOKIE\s*=\s*(.+)$/m);
  if (full) return { header: full[1].trim().replace(/^["']|["']$/g, ''), kind: 'cookie' };

  const sid = txt.match(/^\s*JUEJIN_SESSIONID\s*=\s*(.+)$/m);
  if (sid) {
    return { header: 'sessionid=' + sid[1].trim().replace(/^["']|["']$/g, ''), kind: 'session' };
  }
  return { header: '', kind: 'none' };
}

function hasSession() {
  return !!readCredential().header;
}

// 只回报来源和长度，不回报内容，方便排查「值贴错了」
function credentialInfo() {
  const c = readCredential();
  return { kind: c.kind, length: c.header.length };
}

function deviceUuid() {
  const file = path.join(CACHE_DIR, 'device.json');
  try {
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (j.uuid && /^\d{19}$/.test(j.uuid)) return j.uuid;
  } catch (err) {
    // 首次运行，生成一个
  }
  let uuid = '';
  while (uuid.length < 19) uuid += String(Math.floor(Math.random() * 10));
  uuid = uuid.slice(0, 19);
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ uuid }, null, 2) + '\n');
  } catch (err) {
    // 写不了缓存也不影响本次请求
  }
  return uuid;
}

function buildUrl(pathname) {
  const sep = pathname.indexOf('?') >= 0 ? '&' : '?';
  return API + pathname + sep + 'aid=' + AID + '&uuid=' + deviceUuid();
}

async function rawRequest(pathname, payload, opts) {
  const options = opts || {};
  const method = payload === undefined || payload === null ? 'GET' : 'POST';
  const headers = {
    'User-Agent': UA,
    Referer: 'https://juejin.cn/',
    Origin: 'https://juejin.cn',
    Cookie: readCredential().header
  };
  if (method === 'POST') headers['Content-Type'] = 'application/json';

  const res = await fetch(buildUrl(pathname), {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(options.timeout || 25000)
  });

  if (res.status === 401 || res.status === 403) {
    const err = new Error('掘金返回 ' + res.status + '：sessionid 失效或被风控拦截');
    err.code = 'AUTH';
    err.status = res.status;
    throw err;
  }
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch (err) {
    const bad = new Error('响应不是 JSON（HTTP ' + res.status + '）：' + text.slice(0, 120));
    bad.code = 'PARSE';
    throw bad;
  }
  return json;
}

async function call(pathname, payload, opts) {
  const options = opts || {};
  const attempts = options.attempts || 3;
  let lastErr = null;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    const wait = GAP_MS - (Date.now() - lastCall);
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();

    try {
      const json = await rawRequest(pathname, payload, options);
      const errNo = json.err_no !== undefined ? json.err_no : json.errno;
      if (errNo !== undefined && errNo !== 0) {
        const msg = json.err_msg || json.errmsg || ('err_no=' + errNo);
        const e = new Error(msg);
        e.code = 'API';
        e.errNo = errNo;
        e.data = json.data;
        // 40001 之类是参数或额度问题，重试无意义
        throw e;
      }
      return options.raw ? json : (json.data !== undefined ? json.data : json);
    } catch (err) {
      lastErr = err;
      const retryable = err.code === 'PARSE' ||
        err.name === 'TimeoutError' ||
        err.name === 'AbortError' ||
        /ECONN|ENOTFOUND|EAI_AGAIN|socket|network/i.test(err.message || '');
      if (!retryable || attempt === attempts) break;
      await sleep(3000 * attempt);
    }
  }
  throw lastErr;
}

// ---------------------------------------------------------------- 业务方法

async function whoami() {
  const data = await call('/user_api/v1/user/get', null);
  const u = (data && data.user) || data || {};
  return {
    uid: String(u.user_id || u.uid || ''),
    name: u.user_name || u.userName || '',
    level: u.level !== undefined ? u.level : '',
    avatar: u.avatar_large || u.avatar || ''
  };
}

async function listDrafts(pageNo) {
  const data = await call('/content_api/v1/article_draft/list_by_user', {
    keyword: '',
    page_size: 20,
    page_no: pageNo || 1
  });
  // call() 已解掉外层 data，这里本身就是草稿数组
  return Array.isArray(data) ? data : ((data && (data.data || data.drafts)) || []);
}

async function getDraft(draftId) {
  const data = await call('/content_api/v1/article_draft/detail', { draft_id: draftId });
  // 返回 { draft_id, article_draft: {...}, category, tags, ... }
  return (data && (data.article_draft || data)) || null;
}

async function createDraft(draft) {
  const payload = {
    category_id: String(draft.categoryId),
    tag_ids: (draft.tagIds || []).map(String),
    title: draft.title,
    brief_content: draft.brief,
    edit_type: 10,
    mark_content: draft.markdown,
    cover_image: draft.coverImage || '',
    html_content: 'deprecated',
    link_url: '',
    theme_ids: []
  };
  if (draft.articleId) payload.article_id = String(draft.articleId);
  const data = await call('/content_api/v1/article_draft/create', payload);
  return {
    draftId: String((data && (data.id || data.draft_id)) || ''),
    articleId: String((data && data.article_id) || '0')
  };
}

async function deleteDraft(draftId) {
  const id = String(draftId);
  try {
    return await call('/content_api/v1/article_draft/delete', { draft_id: id });
  } catch (err) {
    if (err.code !== 'API' || err.errNo === 403) throw err;
    // 老的网关路由名，部分账号仍走这条
    return await call('/content_api/v1/article_draft/remove', { draft_id: id });
  }
}

async function deleteArticle(articleId) {
  return await call('/content_api/v1/article/delete', { article_id: String(articleId) });
}

async function updateDraft(draft) {
  const payload = {
    id: String(draft.draftId),
    draft_id: String(draft.draftId),
    category_id: String(draft.categoryId),
    tag_ids: (draft.tagIds || []).map(String),
    title: draft.title,
    brief_content: draft.brief,
    edit_type: 10,
    mark_content: draft.markdown,
    cover_image: draft.coverImage || '',
    html_content: 'deprecated',
    link_url: '',
    theme_ids: []
  };
  if (draft.articleId) {
    payload.article_id = String(draft.articleId);
    payload.draft_id = String(draft.draftId);
  }
  const data = await call('/content_api/v1/article_draft/update', payload);
  return data;
}

async function publishDraft(draftId, columnIds, wordCount) {
  const wc = Number(wordCount) || 0;
  const data = await call('/content_api/v1/article/publish', {
    draft_id: String(draftId),
    sync_to_org: false,
    column_ids: columnIds || [],
    theme_ids: [],
    // 缺这两个字段时掘金会建出一篇空壳文章（实测：category 0、content 空、页面 404）
    origin_word_count: wc,
    encrypted_word_count: wc
  });
  return {
    articleId: String((data && (data.article_id || data.id)) || '')
  };
}

async function updateArticle(draft) {
  const payload = {
    article_id: String(draft.articleId),
    title: draft.title,
    brief_content: draft.brief,
    mark_content: draft.markdown,
    category_id: String(draft.categoryId),
    tag_ids: (draft.tagIds || []).map(String),
    cover_image: draft.coverImage || '',
    edit_type: 10,
    is_original: true,
    link_url: '',
    theme_ids: []
  };
  const data = await call('/content_api/v1/article/update', payload);
  return data;
}

async function articleDetail(articleId) {
  // forbid_count 必须显式为 true，否则接口回 err_no=2 参数错误
  const data = await call('/content_api/v1/article/detail', {
    article_id: String(articleId),
    forbid_count: true
  });
  return (data && data.article_info) || data || null;
}

async function listArticles(uid, sortType) {
  const out = [];
  let cursor = '0';
  for (let page = 0; page < 20; page++) {
    const json = await call('/content_api/v1/article/query_list', {
      user_id: String(uid),
      cursor: String(cursor),
      sort_type: sortType === undefined ? 2 : sortType
    }, { raw: true });
    // 这里 data 通常是裸数组，游标在响应根上
    const list = Array.isArray(json.data) ? json.data
      : ((json.data && (json.data.data || json.data.article_list)) || []);
    if (!list.length) break;
    for (const item of list) {
      const info = item.article_info || item;
      out.push({
        articleId: String(info.article_id || ''),
        title: info.title || '',
        brief: info.brief_content || '',
        ctime: Number(info.ctime || 0),
        mtime: Number(info.mtime || info.ctime || 0),
        draftId: String(info.draft_id || ''),
        category: info.category_name || '',
        status: info.status,
        auditStatus: info.audit_status
      });
    }
    const next = json.cursor !== undefined ? json.cursor : (json.data && json.data.cursor);
    const hasMore = json.has_more !== undefined ? json.has_more : (json.data && json.data.has_more);
    if (hasMore === false || next === undefined || String(next) === '0' || String(next) === String(cursor)) break;
    cursor = next;
  }
  return out;
}

async function searchTags(keyword) {
  const data = await call('/tag_api/v1/query_tag_list', {
    key_word: keyword,
    page_no: 1,
    page_size: 10
  });
  // call() 已解掉最外层 data：这里 data 本身就是数组
  const list = Array.isArray(data) ? data : ((data && (data.data || data.tag_list)) || []);
  // 返回结构是 [{ tag_id, tag: { tag_name, ... } }]，兼容扁平返回
  return list.map((item) => {
    const t = item.tag || item;
    return {
      tagId: String(t.tag_id || item.tag_id || ''),
      name: t.tag_name || '',
      posts: Number(t.post_article_count || item.post_article_count || 0)
    };
  }).filter((t) => t.tagId && t.name);
}

async function listCategories() {
  const data = await call('/tag_api/v1/query_category_briefs?aid=' + AID, null);
  const list = (data && (Array.isArray(data) ? data : data.data)) || [];
  return list.map((c) => ({
    categoryId: String(c.category_id || ''),
    name: c.category_name || ''
  })).filter((c) => c.categoryId);
}

function hash(str) {
  // 只做内容指纹（判断「本地改过没有」），不承担任何安全职责
  return crypto.createHash('sha256').update(str).digest('hex').slice(0, 16);
}

module.exports = {
  API,
  ENV_FILE,
  hasSession,
  credentialInfo,
  whoami,
  listDrafts,
  getDraft,
  createDraft,
  updateDraft,
  deleteDraft,
  deleteArticle,
  publishDraft,
  updateArticle,
  articleDetail,
  listArticles,
  searchTags,
  listCategories,
  hash,
  sleep
};
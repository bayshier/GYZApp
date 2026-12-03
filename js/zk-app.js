/* ============================================================
   自考 080901 学习系统 — 路由 / 仪表盘 / 笔记 / 练习
   复用 quiz.css 组件体系（浅色知识库主题）
   ============================================================ */
(function () {
    'use strict';

    var D = window.ZK_DATA || { courses: [], notes: [], bank: [], examDates: {} };
    var COURSES = D.courses.map(function (c, i) {
        return { idx: i, code: c[0], name: c[1], type: c[2], status: c[3], score: c[4], date: c[5], term: c[6], note: c[7] };
    });
    var NOTES = D.notes || [];
    var BANK = D.bank || [];
    var MEMO = D.memo || [];
    var EXAM_DATES = D.examDates || {};

    function byCode(code) { return COURSES.filter(function (c) { return c.code === code; })[0]; }
    function notesOf(code) { return NOTES.map(function (n, i) { n.i = i; return n; }).filter(function (n) { return n.course === code; }); }
    function bankOf(code) { return BANK.map(function (q, i) { q.id = i; return q; }).filter(function (q) { return q.course === code; }); }
    function memoOf(code) { return MEMO.map(function (m, i) { m.i = i; return m; }).filter(function (m) { return m.course === code; }); }

    /* ---------- localStorage ---------- */
    var KEY = 'zk-080901-v1';
    var store;
    try { store = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { store = {}; }
    store.done = store.done || {};
    store.wrong = store.wrong || {};
    store.passedOverride = store.passedOverride || {};
    store.memo = store.memo || {};   // { course: { 卡片下标: 1 } }
    function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }

    function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

    var view = document.getElementById('zk-view');
    var cdTimer = null;

    /* ---------- 路由 ---------- */
    function route() {
        if (cdTimer) { clearInterval(cdTimer); cdTimer = null; }
        var parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
        if (parts[0] === 'course' && parts[1]) renderCourse(parts[1]);
        else if (parts[0] === 'read' && parts[1]) renderReader(+parts[1]);
        else if (parts[0] === 'practice' && parts[1]) renderPractice(parts[1]);
        else if (parts[0] === 'memo') renderMemo(parts[1] || '');
        else renderHome();
    }
    window.addEventListener('hashchange', route);

    /* ---------- 有效通过态（线上记录 + 本地标记） ---------- */
    function isPassed(c) { return c.status === 'passed' || store.passedOverride[c.code]; }
    function passedCount() { return COURSES.filter(isPassed).length; }

    /* ============================================================
       首页：倒计时 + 概览 + 按考期分组
       ============================================================ */
    var STATUS_TXT = { passed: '已通过', planned: '本期报考', retake: '重考', todo: '待考', practice: '实践', thesis: '论文' };

    function renderHome() {
        var nTotal = COURSES.length;
        var nPassed = passedCount();
        var remain = nTotal - nPassed;
        var nextTerm = '2027.04';
        var nextDate = EXAM_DATES[nextTerm] || '2027-04-11';
        var plan = D.plan202704 || { slots: [] };
        var planCourses = COURSES.filter(function (c) { return !isPassed(c) && c.term === nextTerm; });

        var html = '<div class="zk-countdown" id="zk-cd">'
            + '<div><div class="zkc-label">⏳ 距 2027.04 考期还有</div>'
            + '<div class="zkc-days" id="zk-cd-days">--<i>天</i></div>'
            + '<div class="zkc-date">' + nextDate.replace(/-/g, '.') + ' （预计，以官方日程为准）</div></div>'
            + '<div class="zkc-next">下期报考 <b>' + plan.slots.length + '</b> 门（2 门重考 + 1 门新课）<br>'
            + plan.slots.map(function (s) { var c = byCode(s.code); return s.code + ' ' + (c ? c.name : ''); }).join('<br>')
            + '</div>'
            + '</div>'
            + '<div class="zk-overview">'
            + '<div class="zko ok"><b>' + nPassed + '</b><i>已通过</i></div>'
            + '<div class="zko"><b>' + remain + '</b><i>待完成</i></div>'
            + '<div class="zko"><b>' + Math.round(nPassed / nTotal * 100) + '%</b><i>总进度</i></div>'
            + '<div class="zko"><b>' + BANK.length + '</b><i>真题入库</i></div>'
            + '<div class="zko gold"><b>' + MEMO.length + '</b><i>速记卡片</i></div>'
            + '</div>';

        /* 最近成绩：2026.10 实考 */
        var hist = (D.examHistory || []).slice(-1)[0];
        if (hist) {
            var fails = hist.items.filter(function (i) { return !i.pass; }).length;
            html += '<div class="zk-sched"><div class="zk-sched-head"><h3>📊 ' + esc(hist.month) + ' 成绩单</h3>'
                + '<span>' + hist.items.length + ' 科 · ' + (fails ? fails + ' 科未过' : '全部通过') + '</span></div>';
            hist.items.forEach(function (it) {
                var gap = 60 - it.score;
                html += '<div class="zk-score-row">'
                    + '<span class="zk-sr-code">' + esc(it.code) + '</span>'
                    + '<span class="zk-sr-name">' + esc(it.name) + '</span>'
                    + '<span class="zk-sr-num' + (it.pass ? ' pass' : ' fail') + '">' + it.score + '</span>'
                    + '<span class="zk-sr-gap">' + (it.pass ? '✓ 及格' : '差 ' + gap + ' 分') + '</span>'
                    + '</div>';
            });
            html += '<div class="zk-sched-note">及格线 60 分。' + esc(hist.note || '')
                + '<br>📌 复盘：连续两期满额报考（4 门 / 3 门），每科准备时间被摊薄 → 本期改为「2 门重考 + 1 门轻松新课」，宁少勿滥。</div></div>';
        }

        /* 2027.04 报考计划 */
        if (plan.slots && plan.slots.length) {
            html += '<div class="zk-sched"><div class="zk-sched-head"><h3>🎯 2027.04 报考计划</h3>'
                + '<span>' + (plan.official ? '官方日程' : '时段为推定，待官方日程公布后核对') + '</span></div>';
            plan.slots.forEach(function (s) {
                var c = byCode(s.code);
                html += '<div class="zk-sess"><div class="zk-sess-time"><b>' + esc(s.d) + '</b><i>' + esc(s.t) + '</i></div>'
                    + '<div class="zk-sess-items">'
                    + '<span class="zk-sitem pick">✓ ' + esc(s.tag) + ' ' + esc(s.code) + ' ' + esc(c ? c.name : '')
                    + (s.score ? '（上次 ' + s.score + ' 分）' : '') + '</span></div></div>';
            });
            if (plan.deferred && plan.deferred.length) {
                plan.deferred.forEach(function (df) {
                    var c = byCode(df.code);
                    html += '<div class="zk-sess off"><div class="zk-sess-time"><b>⏳ 顺延</b><i>' + esc(df.to) + '</i></div>'
                        + '<div class="zk-sess-items"><span class="zk-sitem defer">' + esc(df.code) + ' ' + esc(c ? c.name : '')
                        + ' —— ' + esc(df.why) + '</span></div></div>';
                });
            }
            html += '<div class="zk-sched-note">'
                + (plan.notes || []).map(function (n) { return '· ' + esc(n); }).join('<br>')
                + '</div></div>';
        }

        var terms = [['已通过', ''], ['2027.04', '重考 2 门 + 新课 1 门'], ['2027.10', '操作系统重考 + 数学/英语'], ['2028.04', '实践收尾'], ['最后', '毕业环节']];
        terms.forEach(function (tp) {
            var key = tp[0];
            var list = COURSES.filter(function (c) { return key === '已通过' ? isPassed(c) : (!isPassed(c) && c.term === key); });
            if (!list.length) return;
            var dateTxt = EXAM_DATES[key] ? '预计 ' + EXAM_DATES[key].replace(/-/g, '.') : (key === '已通过' ? nPassed + ' 门在手' : '');
            html += '<div class="zk-term"><div class="zk-term-head"><h3>'
                + (key === '已通过' ? '✅ ' : key === '最后' ? '🎓 ' : '📅 ') + esc(key) + '</h3><span>' + esc(tp[1]) + '</span>'
                + '<span class="zk-term-date">' + esc(dateTxt) + '</span></div><div class="zk-courses">';
            list.forEach(function (c) {
                html += '<div class="zk-course" data-code="' + c.code + '">'
                    + '<span class="zkc-code">' + c.code + '</span>'
                    + '<div class="zkc-info"><div class="zkc-name">' + esc(c.name) + '</div>'
                    + '<div class="zkc-sub">' + esc(c.type) + (c.note ? ' · ' + esc(c.note) : '') + '</div></div>'
                    + (isPassed(c) ? '<span class="zkc-score">' + (c.score || store.passedOverride[c.code] || '✓') + '</span>' : '')
                    + '<span class="zkc-status st-' + (isPassed(c) ? 'passed' : c.status) + '">' + (isPassed(c) ? '已通过' : STATUS_TXT[c.status]) + '</span>'
                    + '</div>';
            });
            html += '</div></div>';
        });

        html += '<div class="zk-mini-note">💡 考前冲刺：每门课都整理了「高频考点速记卡」（⚡ 课程页进入，翻卡背诵、标记会/不会）；碎片时间优先刷 3 星必背卡。数据说明：通过状态按成绩单预置，考后可在课程页标记（本地保存）。</div>';
        view.innerHTML = html;

        document.querySelectorAll('.zk-course').forEach(function (el) {
            el.addEventListener('click', function () { location.hash = '#/course/' + el.dataset.code; });
        });
        startCountdown(nextDate);
    }

    function startCountdown(dateStr) {
        var el = document.getElementById('zk-cd-days');
        if (!el) return;
        function tick() {
            var diff = new Date(dateStr + 'T09:00:00') - Date.now();
            if (diff < 0) diff = 0;
            var days = Math.floor(diff / 86400000);
            var hrs = Math.floor(diff % 86400000 / 3600000);
            el.innerHTML = days + '<i>天</i> ' + (hrs < 10 ? '0' : '') + hrs + '<i>时</i>';
        }
        tick();
        cdTimer = setInterval(tick, 60000);
    }

    /* ============================================================
       课程详情
       ============================================================ */
    function renderCourse(code) {
        var c = byCode(code);
        if (!c) { location.hash = '#/'; return; }
        var passed = isPassed(c);
        var notes = notesOf(code);
        var qs = bankOf(code);
        var memo = memoOf(code);

        var html = '<div class="q-topbar"><a class="btn ghost" href="#/">← 返回</a>'
            + '<span class="q-meta">课程详情</span><span class="q-progress-text">' + esc(c.code) + '</span></div>'
            + '<div class="zk-course-head">'
            + '<div class="zkc-title-row"><h2>' + esc(c.name) + '</h2>'
            + '<span class="zkc-status st-' + (passed ? 'passed' : c.status) + '">' + (passed ? '已通过' : STATUS_TXT[c.status]) + '</span></div>'
            + '<div class="zkc-meta">'
            + '<span>类型 <b>' + esc(c.type) + '</b></span>'
            + (passed ? '<span>成绩 <b>' + esc(c.score || store.passedOverride[c.code]) + '</b></span><span>通过 <b>' + esc(c.date || '本期') + '</b></span>' : '<span>计划考期 <b>' + esc(c.term) + '</b></span>')
            + (c.note ? '<span>备注 <b>' + esc(c.note) + '</b></span>' : '')
            + '</div>'
            + '<div class="zk-course-actions">'
            + (memo.length ? '<a class="btn gold" href="#/memo/' + code + '">⚡ 高频速记（' + memo.length + ' 张）</a>' : '')
            + (qs.length ? '<a class="btn primary" href="#/practice/' + code + '">📝 真题练习（' + qs.length + ' 题）</a>' : '<span class="btn" style="opacity:.5;cursor:default">📝 真题收集中</span>')
            + (!passed
                ? '<button class="btn" id="zk-mark">✓ 标记已通过</button>'
                : (store.passedOverride[code]
                    ? '<span class="zk-mini-note" style="margin:0">本地标记 · </span><button class="btn ghost" id="zk-unmark">↩ 取消通过标记</button>'
                    : ''))
            + '</div></div>';

        if (notes.length) {
            html += '<div class="q-learn-cat"><h3>📖 学习资料（' + notes.length + '）</h3>';
            notes.forEach(function (n) {
                html += '<a class="q-doc-card" href="#/read/' + n.i + '">'
                    + '<div class="qd-main"><div class="qd-title">' + esc(n.title) + '</div>'
                    + '<div class="qd-meta">' + n.sections.length + ' 节 · ' + (n.chars / 10000).toFixed(1) + ' 万字</div></div>'
                    + '<span class="qd-arrow">→</span></a>';
            });
            html += '</div>';
        } else {
            html += '<div class="zk-mini-note">📦 该课程资料尚未收集——当前来源以开源笔记为主，建议先用官方教材 + 刷题 App 复习，后续有资料会自动入库。</div>';
        }
        view.innerHTML = html;

        var mark = document.getElementById('zk-mark');
        if (mark) {
            mark.addEventListener('click', function () {
                store.passedOverride[code] = prompt('输入成绩（可留空）') || '✓';
                save();
                renderCourse(code);
            });
        }
        var unmark = document.getElementById('zk-unmark');
        if (unmark) {
            unmark.addEventListener('click', function () {
                delete store.passedOverride[code];
                save();
                renderCourse(code);
            });
        }
    }

    /* ============================================================
       笔记阅读（复用 q-reader 样式）
       ============================================================ */
    function renderReader(idx) {
        var n = NOTES[idx];
        if (!n) { location.hash = '#/'; return; }
        var LIMIT = 80;
        var secs = n.sections.length > LIMIT ? n.sections.slice(0, LIMIT) : n.sections;
        var html = '<div class="q-topbar zk-reader-bar">'
            + '<a class="btn ghost" href="#/course/' + n.course + '">← 课程</a>'
            + '<select class="zk-toc-sel" id="zk-toc" aria-label="跳转章节">';
        secs.forEach(function (s, i) { html += '<option value="' + i + '">' + esc(s[0]) + '</option>'; });
        html += '</select>'
            + '<span class="q-progress-text">' + n.sections.length + ' 节</span></div>'
            + '<article class="q-reader"><h1>' + esc(n.title) + '</h1><div class="q-reader-body">';
        secs.forEach(function (s, i) {
            html += '<section class="q-sec" id="zsec-' + i + '"><h3>' + esc(s[0]) + '</h3>';
            s[1].split('\n').forEach(function (p) {
                if (p.trim()) html += '<p>' + esc(p) + '</p>';
            });
            html += '</section>';
        });
        html += '</div></article>';
        view.innerHTML = html;
        document.getElementById('zk-toc').addEventListener('change', function () {
            var el = document.getElementById('zsec-' + this.value);
            if (el) el.scrollIntoView({ behavior: 'smooth' });
        });
    }

    /* ============================================================
       真题练习（单题即时反馈 + 错题本）
       ============================================================ */
    function renderPractice(code) {
        var qs = bankOf(code);
        var c = byCode(code);
        if (!qs.length || !c) { location.hash = '#/course/' + code; return; }
        var i = 0, picks = {}, reveals = {};
        var PEEK_KEY = 'zk-peek-mode';
        var peek = false;
        try { peek = localStorage.getItem(PEEK_KEY) === '1'; } catch (e) {}
        function setPeek(v) {
            peek = !!v;
            try { localStorage.setItem(PEEK_KEY, peek ? '1' : '0'); } catch (e) {}
        }

        function draw() {
            var q = qs[i];
            var pick = picks[q.id];
            var peeked = !pick && (peek || reveals[q.id]);
            var shown = !!pick || peeked;
            var letters = ['A', 'B', 'C', 'D'];
            var html = '<div class="q-topbar"><a class="btn ghost" href="#/course/' + esc(code) + '">← 课程</a>'
                + '<span class="q-meta">' + esc(c.name) + ' · 真题练习</span>'
                + '<span class="q-progress-text">' + (i + 1) + ' / ' + qs.length + '</span></div>'
                + '<div class="q-progress"><i style="width:' + ((i + 1) / qs.length * 100) + '%"></i></div>'
                + '<div class="q-peek-bar">'
                + '<button class="q-peek-toggle' + (peek ? ' on' : '') + '" id="zk-peek-toggle">'
                + (peek ? '👁 背题模式：开' : '👁 背题模式：关') + '</button>'
                + '<span class="q-peek-hint">' + (peek ? '每题直接显示答案与解析，不记入错题本' : '开启后可直接看答案刷题') + '</span>'
                + '</div>'
                + '<article class="q-card">'
                + '<div class="q-stem"><b>' + (i + 1) + '.</b> ' + esc(q.q) + '</div><div class="q-options">';
            q.options.forEach(function (opt, j) {
                var L = letters[j];
                var cls = 'q-opt';
                if (shown) {
                    if (L === q.answer) cls += ' correct';
                    else if (pick && L === pick) cls += ' wrong';
                }
                html += '<button class="' + cls + '" data-l="' + L + '"' + (shown ? ' disabled' : '') + '>'
                    + '<i>' + L + '</i><span>' + esc(opt) + '</span></button>';
            });
            html += '</div>';
            if (!shown) {
                html += '<button class="q-peek-one" id="zk-peek-one">👁 直接看答案</button>';
            }
            if (shown) {
                var right = !!pick && pick === q.answer;
                html += '<div class="q-feedback ' + (pick ? (right ? 'ok' : 'no') : 'peek') + '">'
                    + (pick ? (right ? '✓ 正确' : '✗ 错误 · 答案 ' + q.answer)
                            : '👁 正确答案 ' + q.answer + ' · 背题模式，本题不计入错题')
                    + ' · ' + esc(q.source || '') + '</div>';
            }
            html += '</article><div class="q-nav">'
                + '<button class="btn" id="zk-prev"' + (i === 0 ? ' disabled' : '') + '>← 上一题</button>'
                + '<span class="q-nav-jump"></span>'
                + '<button class="btn primary" id="zk-next">' + (i === qs.length - 1 ? '完成 ✓' : '下一题 →') + '</button></div>';
            view.innerHTML = html;

            view.querySelectorAll('.q-opt').forEach(function (b) {
                b.addEventListener('click', function () {
                    if (shown) return;
                    var L = b.dataset.l;
                    picks[q.id] = L;
                    var ok = L === q.answer;
                    store.done[q.id] = { pick: L, right: ok };
                    if (ok) delete store.wrong[q.id]; else store.wrong[q.id] = 1;
                    save();
                    draw();
                });
            });
            var tk = document.getElementById('zk-peek-toggle');
            if (tk) tk.addEventListener('click', function () { setPeek(!peek); draw(); });
            var po = document.getElementById('zk-peek-one');
            if (po) po.addEventListener('click', function () { reveals[q.id] = 1; draw(); });
            document.getElementById('zk-prev').addEventListener('click', function () { if (i > 0) { i--; window.scrollTo(0, 0); draw(); } });
            document.getElementById('zk-next').addEventListener('click', function () {
                if (i < qs.length - 1) { i++; window.scrollTo(0, 0); draw(); } else location.hash = '#/course/' + code;
            });
        }
        draw();
    }

    /* ============================================================
       高频考点速记（问题+答案直出，关键词高亮）
       ============================================================ */
    var STAR_TXT = { 3: '★★★ 必背', 2: '★★ 常考', 1: '★ 了解' };
    var MEMO_KEYS = D.memoKeys || {};

    function regEsc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
    function hlMemo(course, text) {
        var keys = (MEMO_KEYS[course] || []).slice().sort(function (a, b) { return b.length - a.length; });
        if (!keys.length) return esc(text);
        var re = new RegExp('(' + keys.map(regEsc).join('|') + ')', 'g');
        return esc(text).replace(re, '<i class="zm-k">$1</i>');
    }

    function renderMemo(code) {
        if (!code) { renderMemoHome(); return; }
        var c = byCode(code);
        var cards = memoOf(code);
        if (!c || !cards.length) { location.hash = '#/'; return; }
        var known = store.memo[code] = store.memo[code] || {};

        var filter = 'all';           // all | weak | s3
        var queue = [];               // 本轮卡片队列（下标）
        var pos = 0, roundKnown = 0, roundWeak = 0;

        function buildQueue() {
            queue = [];
            cards.forEach(function (m) {
                if (filter === 's3' && m.star !== 3) return;
                if (filter === 'weak' && known[m.i]) return;
                queue.push(m.i);
            });
            pos = 0; roundKnown = 0; roundWeak = 0;
        }

        function knownCount() { return cards.filter(function (m) { return known[m.i]; }).length; }

        function draw() {
            if (pos >= queue.length) { drawDone(); return; }
            var m = MEMO[queue[pos]];
            var knownTotal = knownCount();
            var html = '<div class="q-topbar"><a class="btn ghost" href="#/course/' + esc(code) + '">← 课程</a>'
                + '<span class="q-meta">' + esc(c.name) + ' · 高频速记</span>'
                + '<span class="q-progress-text">' + (pos + 1) + ' / ' + queue.length + ' · 已掌握 ' + knownTotal + '/' + cards.length + '</span></div>'
                + '<div class="zk-memo-filters">'
                + '<button class="zm-chip' + (filter === 'all' ? ' on' : '') + '" data-f="all">全部 ' + cards.length + '</button>'
                + '<button class="zm-chip' + (filter === 'weak' ? ' on' : '') + '" data-f="weak">只看未掌握 ' + (cards.length - knownTotal) + '</button>'
                + '<button class="zm-chip zm-s3' + (filter === 's3' ? ' on' : '') + '" data-f="s3">⭐ 必背 ' + cards.filter(function (x) { return x.star === 3; }).length + '</button>'
                + '</div>'
                + '<div class="q-progress"><i style="width:' + (queue.length ? (pos / queue.length * 100) : 0) + '%"></i></div>'
                + '<article class="zk-memo-card">'
                + '<div class="zm-tags"><span class="zm-star s' + m.star + '">' + STAR_TXT[m.star] + '</span><span class="zm-tag">' + esc(m.tag) + '</span></div>'
                + '<div class="zm-q">' + esc(m.front) + '</div>'
                + '<div class="zm-sep">答案</div>'
                + '<div class="zm-a">' + hlMemo(code, m.back) + '</div>'
                + '</article>'
                + '<div class="q-nav">'
                + '<button class="btn ghost" id="zk-memo-weak">😵 还不会</button>'
                + '<span class="q-nav-jump"></span>'
                + '<button class="btn primary" id="zk-memo-know">😊 会了，下一张</button>'
                + '<button class="btn" id="zk-memo-skip">跳过 →</button>'
                + '</div>';
            view.innerHTML = html;

            view.querySelectorAll('.zm-chip').forEach(function (b) {
                b.addEventListener('click', function () { filter = b.dataset.f; buildQueue(); draw(); });
            });
            document.getElementById('zk-memo-know').addEventListener('click', function () {
                known[queue[pos]] = 1; roundKnown++; save(); pos++; draw();
            });
            document.getElementById('zk-memo-weak').addEventListener('click', function () {
                delete known[queue[pos]]; roundWeak++; save(); pos++; draw();
            });
            document.getElementById('zk-memo-skip').addEventListener('click', function () { pos++; draw(); });
        }

        function drawDone() {
            var knownTotal = knownCount();
            var html = '<div class="q-topbar"><a class="btn ghost" href="#/course/' + esc(code) + '">← 课程</a>'
                + '<span class="q-meta">' + esc(c.name) + ' · 速记完成</span></div>'
                + '<article class="q-card" style="text-align:center">'
                + '<div style="font-size:44px">🎉</div>'
                + '<h3 style="margin:10px 0 6px">本轮完成</h3>'
                + '<p class="q-meta">本轮标记：会了 ' + roundKnown + ' 张 · 还不会 ' + roundWeak + ' 张</p>'
                + '<p class="q-meta">总掌握：<b>' + knownTotal + ' / ' + cards.length + '</b>（'
                + Math.round(knownTotal / cards.length * 100) + '%）</p>'
                + '<div class="zk-course-actions" style="justify-content:center;margin-top:16px">'
                + '<button class="btn primary" id="zk-memo-again">🔄 再来一轮（只看未掌握）</button>'
                + '<a class="btn" href="#/course/' + code + '">返回课程</a>'
                + '</div></article>';
            view.innerHTML = html;
            document.getElementById('zk-memo-again').addEventListener('click', function () {
                filter = 'weak'; buildQueue();
                if (!queue.length) filter = 'all', buildQueue();
                draw();
            });
        }

        buildQueue();
        if (!queue.length) { filter = 'all'; buildQueue(); }
        draw();
    }

    function renderMemoHome() {
        var html = '<div class="q-topbar"><a class="btn ghost" href="#/">← 返回</a>'
            + '<span class="q-meta">高频考点速记</span>'
            + '<span class="q-progress-text">' + MEMO.length + ' 张</span></div>'
            + '<div class="q-learn-cat"><h3>⚡ 选择课程开始背诵</h3>';
        COURSES.forEach(function (c) {
            if (isPassed(c)) return;
            var cards = memoOf(c.code);
            if (!cards.length) return;
            var kn = cards.filter(function (m) { return (store.memo[c.code] || {})[m.i]; }).length;
            html += '<a class="q-doc-card" href="#/memo/' + c.code + '">'
                + '<div class="qd-main"><div class="qd-title">' + esc(c.name) + '</div>'
                + '<div class="qd-meta">⚡ ' + cards.length + ' 张 · 已掌握 ' + kn + '</div></div>'
                + '<span class="qd-arrow">→</span></a>';
        });
        html += '</div>';
        view.innerHTML = html;
    }

    if (!COURSES.length) {
        view.innerHTML = '<div class="q-empty"><div class="icon">📦</div><p>数据加载失败</p></div>';
        return;
    }
    route();
})();

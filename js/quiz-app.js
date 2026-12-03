/* ============================================================
   证券从业考试学习系统 — 路由 / 学习 / 模拟考试 / 错题本
   纯 vanilla JS · localStorage 持久化
   ============================================================ */
(function () {
    'use strict';

    /* ---------- 题库索引 ---------- */
    // QUIZ_BANK 条目: [subject, source, q, [A,B,C,D], answer, explain]
    var BANK = (window.QUIZ_BANK || []).map(function (row, i) {
        return {
            id: i,
            subject: row[0],   // 'law' | 'basics'
            source: row[1],
            q: row[2],
            options: row[3],
            answer: row[4],    // 'A'-'D'
            explain: row[5] || ''
        };
    });

    var SUBJECTS = {
        law:     { name: '证券市场基本法律法规', short: '法律法规' },
        basics:  { name: '金融市场基础知识',     short: '基础知识' },
        advisor: { name: '证券投资顾问业务',     short: '证券投顾' }
    };

    /* ---------- 多选题支持 ----------
       题库中答案为多字母（如 "ABD"）的是多选题：
       练习模式点击选项=勾选/取消，提交后判分；考试模式勾选即记录 */
    function isMulti(q) { return q.answer.length > 1; }
    function normPick(arr) { return arr.slice().sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; }).join(''); }

    /* ---------- 题目纠错（每道题页面的醒目反馈入口，邮件直达） ---------- */
    function feedbackMail() { return window.QUIZ_FEEDBACK_MAIL || 'lanchenyixin@cncfzx.com'; }
    var QFIX_TYPES = ['答案错误', '解析有误', '题干/选项有误', '其他'];

    function closeQFix() {
        var m = document.getElementById('qfix-mask');
        if (m && m.parentNode) m.parentNode.removeChild(m);
    }

    function openQFix(q) {
        closeQFix();
        var mail = feedbackMail();
        var stem = q.q.length > 60 ? q.q.slice(0, 60) + '…' : q.q;
        var mask = document.createElement('div');
        mask.className = 'qfb-mask on';
        mask.id = 'qfix-mask';
        mask.innerHTML = '<div class="qfb-modal" role="dialog" aria-label="题目纠错">'
            + '<h3>🚩 题目纠错</h3>'
            + '<div class="qfb-sub">发现题目或答案有误？选择错误类型、写下正确内容，一键发邮件给我们</div>'
            + '<div class="qfix-info">'
            + '<b>题目 #' + q.id + '</b> · ' + esc(SUBJECTS[q.subject].name) + ' · ' + esc(q.source)
            + '<p>' + esc(stem) + '</p>'
            + '<i>当前答案：<b>' + q.answer + '</b>' + (isMulti(q) ? '（多选）' : '') + '</i>'
            + '</div>'
            + '<div class="qfb-types">' + QFIX_TYPES.map(function (t, i) {
                return '<span class="qfb-type' + (i === 0 ? ' on' : '') + '" data-t="' + t + '">' + t + '</span>';
            }).join('') + '</div>'
            + '<input class="qfix-input" id="qfix-ans" placeholder="我认为正确的答案/内容（如：应为 ABD）" />'
            + '<textarea id="qfix-note" placeholder="补充说明（可选）：判断依据、资料出处等"></textarea>'
            + '<div class="qfb-mail">📮 纠错邮箱 <b>' + mail + '</b></div>'
            + '<div class="qfb-actions">'
            + '<button class="btn" id="qfix-cancel">取消</button>'
            + '<button class="btn" id="qfix-copy">复制内容</button>'
            + '<button class="btn primary" id="qfix-send">📧 发送邮件</button>'
            + '</div>'
            + '<div class="qfix-tip">点击「发送邮件」会打开系统邮件应用：收件人与纠错模板已自动填好，补上你认为正确的答案后直接发送即可</div>'
            + '</div>';
        document.body.appendChild(mask);

        var picked = QFIX_TYPES[0];
        mask.querySelectorAll('.qfb-type').forEach(function (el) {
            el.addEventListener('click', function () {
                picked = el.dataset.t;
                mask.querySelectorAll('.qfb-type').forEach(function (x) { x.classList.remove('on'); });
                el.classList.add('on');
            });
        });

        function tmpl() {
            var ans = (document.getElementById('qfix-ans').value || '').trim();
            var note = (document.getElementById('qfix-note').value || '').trim();
            return '【题目纠错】\n'
                + '题目编号：#' + q.id + '\n'
                + '科目：' + SUBJECTS[q.subject].name + '\n'
                + '来源：' + q.source + '\n'
                + '当前答案：' + q.answer + (isMulti(q) ? '（多选）' : '') + '\n'
                + '题干摘要：' + stem + '\n\n'
                + '── 我的反馈 ──\n'
                + '错误类型：' + picked + '\n'
                + '我认为正确：' + (ans || '（待填写）') + '\n'
                + '补充说明：' + (note || '无') + '\n\n'
                + '──\n页面：' + location.href + '\n'
                + '时间：' + new Date().toLocaleString();
        }

        document.getElementById('qfix-cancel').addEventListener('click', closeQFix);
        document.getElementById('qfix-copy').addEventListener('click', function () {
            var self = this;
            function ok() { self.textContent = '已复制 ✓'; setTimeout(function () { self.textContent = '复制内容'; }, 1600); }
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(tmpl()).then(ok, function () {});
            }
        });
        document.getElementById('qfix-send').addEventListener('click', function () {
            location.href = 'mailto:' + mail
                + '?subject=' + encodeURIComponent('[题目纠错] #' + q.id + ' ' + SUBJECTS[q.subject].short)
                + '&body=' + encodeURIComponent(tmpl());
            closeQFix();
        });
    }

    /* 纠错入口按钮（题目卡片底部，醒目） */
    function qFixBtn(attr) {
        return '<div class="q-fixrow"><button class="q-fixlink"' + (attr || '') + '>🚩 题目有错？点此纠错</button></div>';
    }

    /* 知识点库统计（数据懒加载，首页用静态摘要） */
    /* 题目模块分类：法律法规按关键词，基础知识按章 */
    var LAW_MODULES = [
        ['期货交易管理条例', ['期货']],
        ['基金法', ['基金', '私募', '募集', '托管']],
        ['证券公司监督管理', ['证券公司', '自营', '经纪', '资产管理', '融资融券', '两融', 'IB', '保荐', '承销', '合规']],
        ['从业资格与执业行为', ['从业', '执业', '诚信', '职业道德', '从业人员', '胜任能力', '后续培训']],
        ['公司法', ['股东', '董事', '监事', '有限责任', '股份有限', '注册资本', '清算', '破产', '合伙', '公司债券', '股东大会', '公司治理']],
        ['证券法', ['证券发行', '上市', '交易', '信息披露', '内幕', '操纵市场', '虚假陈述', '收购', '退市', '注册制', '欺诈', '证券']]
    ];
    var BAS_MODULE_NAMES = {
        1: '金融市场体系', 2: '金融体系与多层次资本市场', 3: '证券市场主体',
        4: '股票', 5: '债券', 6: '证券投资基金', 7: '金融衍生工具', 8: '金融风险管理'
    };
    function moduleOf(q) {
        if (q.subject === 'basics') {
            return BAS_MODULE_NAMES[q.chapter] || '其他';
        }
        for (var i = 0; i < LAW_MODULES.length; i++) {
            var kws = LAW_MODULES[i][1];
            for (var k = 0; k < kws.length; k++) {
                if (q.q.indexOf(kws[k]) !== -1) return LAW_MODULES[i][0];
            }
        }
        return '法律法规综合';
    }

    /* 模块 → 知识点文档直达 */
    var LAW_MODULE_DOC = {
        '公司法': 'law-2', '证券法': 'law-3', '基金法': 'law-4',
        '期货交易管理条例': 'law-5', '证券公司监督管理': 'law-6',
        '从业资格与执业行为': 'law-7', '法律法规综合': 'law-0'
    };
    function docIdOf(q) {
        if (q.subject === 'basics') return 'basics-' + (q.chapter - 1);
        var m = moduleOf(q);
        return LAW_MODULE_DOC[m] || 'law-0';
    }

    var LEARN_SUMMARY = {
        law:    { docs: 14, sections: 1088, chars: 34.9 },
        basics: { docs: 10, sections: 2068, chars: 55.4 }
    };

    function bySubject(s) { return BANK.filter(function (q) { return q.subject === s; }); }

    /* ---------- localStorage ---------- */
    var STORE_KEY = 'sec-exam-quiz-v1';
    var store;
    try { store = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
    catch (e) { store = {}; }
    store.done   = store.done   || {};  // id -> {pick, right, ts}
    store.wrong  = store.wrong  || {};  // id -> {wrongCount, stage, nextReview}
    store.exams  = store.exams  || [];  // 模拟考试记录

    /* 旧格式迁移：wrong[id] === true → 调度对象（立即到期） */
    Object.keys(store.wrong).forEach(function (id) {
        if (store.wrong[id] === true) {
            store.wrong[id] = { wrongCount: 1, stage: 0, nextReview: 0 };
        }
    });

    function save() {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
    }

    /* 艾宾浩斯间隔：1天 → 3天 → 7天 → 14天 → 移出错题本 */
    var REVIEW_INTERVALS = [1, 3, 7, 14];
    var DAY_MS = 24 * 60 * 60 * 1000;

    function recordResult(q, isRight) {
        store.done[q.id] = { pick: store.done[q.id] && store.done[q.id].pick, right: isRight, ts: Date.now() };
        var w = store.wrong[q.id];
        if (!isRight) {
            var wc = w ? w.wrongCount + 1 : 1;
            // 答错：重置到第一阶段（1 天后复习）
            store.wrong[q.id] = { wrongCount: wc, stage: 0, nextReview: Date.now() + REVIEW_INTERVALS[0] * DAY_MS };
        } else if (w) {
            // 复习答对：进入下一阶段
            if (w.stage + 1 >= REVIEW_INTERVALS.length) {
                delete store.wrong[q.id]; // 四个阶段全过 → 已巩固
            } else {
                store.wrong[q.id] = { wrongCount: w.wrongCount, stage: w.stage + 1, nextReview: Date.now() + REVIEW_INTERVALS[w.stage + 1] * DAY_MS };
            }
        }
        save();
    }

    function dueReviews(subject) {
        var now = Date.now();
        return BANK.filter(function (q) {
            if (q.subject !== subject) return false;
            var w = store.wrong[q.id];
            return w && w.nextReview <= now;
        });
    }

    function stats(subject) {
        var ids = bySubject(subject).map(function (q) { return q.id; });
        var done = 0, right = 0;
        ids.forEach(function (id) {
            var d = store.done[id];
            if (d) { done++; if (d.right) right++; }
        });
        var wrong = ids.filter(function (id) { return store.wrong[id]; }).length;
        return { total: ids.length, done: done, right: right, wrong: wrong };
    }

    function shuffle(arr) {
        var a = arr.slice();
        for (var i = a.length - 1; i > 0; i--) {
            var j = (Math.random() * (i + 1)) | 0;
            var t = a[i]; a[i] = a[j]; a[j] = t;
        }
        return a;
    }

    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    /* 重点高亮：数字考点红显 · 执法术语金底线 · 口诀荧光笔（作用于已转义文本） */
    function hl(escaped) {
        var s = escaped;
        // 数字 + 单位（考试最易丢分的记忆点）
        s = s.replace(/(\d+(?:\.\d+)?(?:%|‰|万元|元|亿|万|个?月|日|周年|年|人|倍|次|个|份|家|只|条|笔|个工作日))/g,
                      '<span class="hl-num">$1</span>');
        // 高频执法/监管术语
        s = s.replace(/(罚款|处以|罚没|取消从业资格|责令改正|责令|警告|暂停.{0,3}业务|吊销|终身.{0,4}禁入|市场禁入|刑事责任|行政监管措施|纪律处分|撤销任职资格)/g,
                      '<span class="hl-term">$1</span>');
        // 口诀整句荧光
        s = s.replace(/(口诀[:：][^　]+)/g, '<span class="hl-kj">$1</span>');
        return s;
    }

    /* ---------- 视图容器 ---------- */
    var view = document.getElementById('q-view');
    var timerEl = document.getElementById('q-timer');

    /* ============================================================
       路由：#/  #/practice/...  #/exam/...  #/learn/{subject}[/{docId}]
       ============================================================ */
    function route() {
        stopTimer();
        timerEl.hidden = true;
        var h = location.hash.replace(/^#\/?/, '');
        var parts = h.split('/').filter(Boolean);
        if (parts[0] === 'practice' && parts[1]) {
            renderPractice(parts[1], parts[2] || 'order');
        } else if (parts[0] === 'exam' && parts[1]) {
            renderExam(parts[1]);
        } else if (parts[0] === 'learn' && parts[1]) {
            renderLearn(parts[1], parts[2] || null);
        } else if (parts[0] === 'papers') {
            renderPapers(parts[1] || null);
        } else if (parts[0] === 'memento') {
            renderMemento();
        } else if (parts[0] === 'review' && parts[1]) {
            renderReview(parts[1]);
        } else if (parts[0] === 'radar' && parts[1]) {
            renderRadar(parts[1]);
        } else if (parts[0] === 'miji') {
            renderMiji();
        } else if (parts[0] === 'focus') {
            renderFocusHome();
        } else if (parts[0] === 'focusrun' && parts[1]) {
            startFocusRun(parts[1]);
        } else if (parts[0] === 'j2026' && parts[1]) {
            render2026Set(parts[1]);
        } else if (parts[0] === 'j2026') {
            render2026Home();
        } else if (parts[0] === 'midterm' && parts[1]) {
            renderMidtermSet(parts[1]);
        } else if (parts[0] === 'midterm') {
            renderMidtermHome();
        } else if (parts[0] === 'predict' && parts[1]) {
            renderPredictSet(parts[1]);
        } else if (parts[0] === 'predict') {
            renderPredictHome();
        } else if (parts[0] === 'multi') {
            /* 多选题合集：全部多选题主练习 */
            practice.list = BANK.filter(isMulti);
            practice.idx = 0; practice.picks = {}; practice.reveal = {}; practice.multiSel = {}; practice.mode = 'order';
            practice.title = '多选题合集 · ' + practice.list.length + ' 题';
            practice.backHash = '#/';
            renderPracticeQuestion();
        } else if (parts[0] === 'drill' && parts[1]) {
            var drillIds = parts[1].split(',').map(Number).filter(function (i) { return BANK[i]; });
            practice.list = drillIds.map(function (i) { return BANK[i]; });
            practice.idx = 0; practice.picks = {}; practice.reveal = {}; practice.multiSel = {}; practice.mode = 'order';
            practice.title = '薄弱专项 · ' + drillIds.length + ' 题';
            practice.backHash = '#/';
            renderPracticeQuestion();
        } else if (parts[0] === 'result' && examState.lastResult) {
            renderResult(examState.lastResult);
        } else {
            renderHome();
        }
    }
    window.addEventListener('hashchange', route);

    /* 兜底：数据缺失或路由无效时的空态页 */
    function renderNotFound() {
        view.innerHTML = '<div class="q-empty-box"><div class="icon">🤔</div>'
            + '<h3>找不到该内容</h3><p>可能数据未加载或链接已失效</p>'
            + '<a class="btn" href="#/">返回首页</a></div>';
    }

    /* ============================================================
       首页
       ============================================================ */
    function renderHome() {
        var nPapers = (window.EXAM_PAPERS || []).length;
        var nPaperQ = (window.EXAM_PAPERS || []).reduce(function (a, p) { return a + p.count; }, 0);
        var nCards = (window.MEMENTO_CARDS || []).length;
        var nMulti = BANK.filter(isMulti).length;
        var PRED = window.PREDICT_202609 || [];
        var nPredQ = PRED.reduce(function (a, s) { return a + s.questions.length; }, 0);
        var MT = window.MIDTERM_202609 || [];
        var nMtQ = MT.reduce(function (a, s) { return a + s.questions.length; }, 0);
        var E26 = window.EXAM_JUN2026 || [];
        var nE26Q = E26.reduce(function (a, s) { return a + s.questions.length; }, 0);
        var html = '<section class="q-promo">'
            + '<div class="promo-badges">'
            +   '<span class="pb pb-fire">🔥 六年真题 2019-2024</span>'
            +   '<span class="pb pb-clock">⏰ 智能间隔复习</span>'
            +   '<span class="pb pb-radar">📊 薄弱雷达定位</span>'
            + '</div>'
            + '<h1 class="promo-title">证券从业考试<span class="pt-hot">一次通过</span></h1>'
            + '<p class="promo-sub">完整备考闭环 · 真题 → 练习 → 复习 → 补强</p>'
            + '<div class="promo-stats">'
            +   '<div class="ps"><b class="count" data-n="' + BANK.length + '">0</b><i>精选题库</i></div>'
            +   '<div class="ps"><b class="count" data-n="' + nPaperQ + '">0</b><i>历年真题</i></div>'
            +   '<div class="ps"><b class="count" data-n="' + nPapers + '">0</b><i>套真题卷</i></div>'
            +   '<div class="ps"><b class="count" data-n="90">0</b><i>万字知识点</i></div>'
            + '</div></section>';

        /* 📕 金融基础过关秘籍（针对 2027.03 重考） */
        if (window.MIJI_BASICS) {
            html += '<a class="q-miji-hero" href="#/miji">'
                + '<span class="qmh-ico">📕</span>'
                + '<span class="qmh-txt"><b>金融基础 · 过关秘籍</b>'
                + '<i>八章骨架 · 数字必背 · 12 组易混对比 · 12 个公式 · 七天冲刺计划</i></span>'
                + '<span class="qmh-go">打开 →</span></a>';
        }

        /* 🔥 考前重点押题（置顶紧急入口：临近考试优先展示） */
        var focus = focusSets();
        if (focus.length) {
            var fq = 0;
            focus.forEach(function (s) { fq += s.questions.length; });
            html += '<a class="q-focus-hero" href="#/focus">'
                + '<span class="qfh-fire">🔥</span>'
                + '<span class="qfh-txt"><b>考前重点押题 · 6 套</b>'
                + '<i>法规三卷 + 金融三卷 · 共 ' + fq + ' 题 · 分科连刷 / 单卷精刷</i></span>'
                + '<span class="qfh-go">立即开刷 →</span></a>';
        }

        /* 醒目的知识点学习入口（含各科知识点/章节统计） */
        html += '<section class="q-learn-strip">'
            + '<div class="qls-head">📖 知识点学习 <span>· PDF 全量收录 24 篇 · 3156 个小节 · 90 万字</span></div>'
            + '<div class="qls-cards">';
        ['law', 'basics'].forEach(function (s) {
            var sum = LEARN_SUMMARY[s];
            html += '<a class="qls-card" href="#/learn/' + s + '">'
                + '<div class="qls-title">' + esc(SUBJECTS[s].name) + '</div>'
                + '<div class="qls-meta"><b>' + sum.docs + '</b> 篇文档 · <b>' + sum.sections + '</b> 个小节 · <b>' + sum.chars + '</b> 万字</div>'
                + '<span class="qls-go">进入学习 →</span></a>';
        });
        html += '</div></section>';

        /* 历年真题 + 重点速记 + 多选题合集 + 9月押题 快捷入口（醒目大卡） */
        html += '<section class="q-quick-strip">'
            + '<a class="qq-card qq-paper" href="#/papers"><span class="qq-ico">📜</span>'
            + '<span class="qq-txt"><b>历年真题</b><i><em>' + nPapers + '</em> 套 · <em>' + nPaperQ + '</em> 题 · 考前必刷</i></span>'
            + '<span class="qq-go">开刷 →</span></a>'
            + '<a class="qq-card qq-memo" href="#/memento"><span class="qq-ico">⚡</span>'
            + '<span class="qq-txt"><b>重点速记</b><i><em>' + nCards + '</em> 张卡片 · 百条/口诀/数字</i></span>'
            + '<span class="qq-go">背诵 →</span></a>'
            + '<a class="qq-card qq-multi" href="#/multi"><span class="qq-ico">☑️</span>'
            + '<span class="qq-txt"><b>多选题合集</b><i><em>' + nMulti + '</em> 道 · 勾选作答 · 逐题判分</i></span>'
            + '<span class="qq-go">开刷 →</span></a>'
            + (PRED.length
                ? '<a class="qq-card qq-pred" href="#/predict"><span class="qq-ico">🔮</span>'
                  + '<span class="qq-txt"><b>9月押题</b><i><em>' + PRED.length + '</em> 套 · <em>' + nPredQ + '</em> 题 · LC终极押题</i></span>'
                  + '<span class="qq-go">开刷 →</span></a>'
                : '')
            + (MT.length
                ? '<a class="qq-card qq-mid qq-wide" href="#/midterm"><span class="qq-ico">🧪</span>'
                  + '<span class="qq-txt"><b>提分密训</b><i><em>' + MT.length + '</em> 套 · <em>' + nMtQ + '</em> 题 · 乐橙密训卷 / 章节母题 / 模拟卷</i></span>'
                  + '<span class="qq-go">开刷 →</span></a>'
                : '')
            + (E26.length
                ? '<a class="qq-card qq-j2026 qq-wide" href="#/j2026"><span class="qq-ico">📚</span>'
                  + '<span class="qq-txt"><b>2026题库</b><i><em>' + E26.length + '</em> 套 · <em>' + nE26Q + '</em> 题 · 6月押题 / 9月300题 / 6月真题汇编</i></span>'
                  + '<span class="qq-go">开刷 →</span></a>'
                : '')
            + '</section>';

        html += '<div class="q-subjects">';

        ['law', 'basics'].forEach(function (s) {
            var st = stats(s);
            var pct = st.total ? Math.round(st.done / st.total * 100) : 0;
            var acc = st.done ? Math.round(st.right / st.done * 100) : 0;
            var due = dueReviews(s).length;
            if (due) {
                html += '<a class="q-review-banner" href="#/review/' + s + '">⏰ '
                    + esc(SUBJECTS[s].short) + '：今日待复习 <b>' + due + '</b> 题'
                    + '<span>按遗忘曲线到期 · 点击开刷 →</span></a>';
            }
            html += '<div class="q-subject-card" data-subject="' + s + '">'
                + '<div class="qsc-head"><h2>' + esc(SUBJECTS[s].name) + '</h2>'
                + '<span class="qsc-count">' + st.total + ' 题</span></div>'
                + '<div class="qsc-stats">'
                +   '<div class="qsc-stat"><b>' + pct + '%</b><i>已练</i></div>'
                +   '<div class="qsc-stat"><b>' + acc + '%</b><i>正确率</i></div>'
                +   '<div class="qsc-stat"><b>' + st.wrong + '</b><i>错题</i></div>'
                + '</div>'
                + '<div class="qsc-bar"><i style="width:' + pct + '%"></i></div>'
                + '<div class="qsc-actions">'
                +   '<a href="#/practice/' + s + '/order">顺序练习</a>'
                +   '<a href="#/practice/' + s + '/random">随机</a>'
                +   '<a href="#/practice/' + s + '/wrong">错题本' + (st.wrong ? ' (' + st.wrong + ')' : '') + '</a>'
                +   '<a href="#/radar/' + s + '">📊 薄弱分析</a>'
                +   '<a class="primary" href="#/exam/' + s + '">模拟考试</a>'
                + '</div></div>';
        });

        html += '</div>';

        if (store.exams.length) {
            html += '<section class="q-history"><h3>考试记录</h3>';
            store.exams.slice(-6).reverse().forEach(function (e) {
                var pass = e.score >= 60;
                html += '<div class="qh-row' + (pass ? ' pass' : ' fail') + '">'
                    + '<span class="qh-sub">' + esc(SUBJECTS[e.subject].short) + '</span>'
                    + '<span class="qh-date">' + esc(e.date) + '</span>'
                    + '<span class="qh-detail">' + e.right + '/' + e.total + ' 题</span>'
                    + '<b class="qh-score">' + e.score + ' 分</b>'
                    + '<i>' + (pass ? '及格 ✓' : '未过 ✗') + '</i></div>';
            });
            html += '</section>';
        }

        view.innerHTML = html;

        document.querySelectorAll('.q-subject-card').forEach(function (card) {
            card.addEventListener('click', function (e) {
                if (e.target.tagName === 'A') return;
                location.hash = '#/practice/' + card.dataset.subject + '/order';
            });
        });

        /* 数字滚动动画 */
        view.querySelectorAll('.count').forEach(function (el) {
            var target = +el.dataset.n, start = null, dur = 1100;
            function step(ts) {
                if (!start) start = ts;
                var p = Math.min(1, (ts - start) / dur);
                var eased = 1 - Math.pow(1 - p, 3);
                el.textContent = Math.round(target * eased).toLocaleString();
                if (p < 1) requestAnimationFrame(step);
            }
            requestAnimationFrame(step);
        });
    }

    /* ============================================================
       刷题模式（即时反馈）
       ============================================================ */
    var practice = { list: [], idx: 0, picks: {}, multiSel: {} };

    function renderPractice(subject, mode) {
        var list;
        if (mode === 'wrong') {
            list = bySubject(subject).filter(function (q) { return store.wrong[q.id]; });
            if (!list.length) {
                view.innerHTML = emptyBox('🎉', '错题本是空的', '先去学习，答错的题会自动收进来', subject);
                return;
            }
        } else {
            list = bySubject(subject);
            if (mode === 'random') list = shuffle(list);
        }
        practice.list = list;
        practice.idx = 0;
        practice.picks = {}; practice.reveal = {};
        practice.multiSel = {};
        practice.mode = mode;
        renderPracticeQuestion();
    }

    function emptyBox(icon, title, desc, subject) {
        return '<div class="q-empty-box"><div class="icon">' + icon + '</div>'
            + '<h3>' + title + '</h3><p>' + desc + '</p>'
            + '<a class="btn" href="#/practice/' + esc(subject) + '/order">开始刷题</a></div>';
    }

    /* ---------- 背题模式（直接显答案，不计入错题） ---------- */
    var PEEK_KEY = 'quiz-peek-mode';
    var peekMode = false;
    try { peekMode = localStorage.getItem(PEEK_KEY) === '1'; } catch (e) {}
    function setPeek(on) {
        peekMode = !!on;
        try { localStorage.setItem(PEEK_KEY, peekMode ? '1' : '0'); } catch (e) {}
    }

    /* scroll: 'top'(默认) 回顶 | 'feedback' 滚到答题反馈 | 'none' 不动 */
    function renderPracticeQuestion(scroll) {
        var q = practice.list[practice.idx];
        if (!q) return;
        var n = practice.idx + 1, total = practice.list.length;
        var pick = practice.picks[q.id];
        practice.reveal = practice.reveal || {};
        var peeked = pick === undefined && (peekMode || practice.reveal[q.id]);
        var shown = pick !== undefined || peeked;   // 是否已显示答案
        var subName = SUBJECTS[q.subject] ? SUBJECTS[q.subject].short : q.subject;
        var typeTag = q.type === '案例' ? (isMulti(q) ? '案例·多选' : '案例题')
            : (isMulti(q) ? '多选题' : (q.type === '判断' ? '判断题' : ''));

        var backH = practice.backHash || '#/';
        var html = '<div class="q-topbar q-sticky-bar">'
            + '<a class="btn ghost" href="' + backH + '">← 退出</a>'
            + '<span class="q-meta">' + (practice.title ? esc(practice.title) : esc(subName) + ' · ' + esc(q.source)) + '</span>'
            + '<span class="q-progress-text">' + n + ' / ' + total + '</span></div>'
            + '<div class="q-progress"><i style="width:' + (n / total * 100) + '%"></i></div>'
            + '<div class="q-peek-bar">'
            + '<button class="q-peek-toggle' + (peekMode ? ' on' : '') + '" id="q-peek-toggle">'
            + (peekMode ? '👁 背题模式：开' : '👁 背题模式：关') + '</button>'
            + '<span class="q-peek-hint">' + (peekMode ? '每题直接显示答案与解析，不记入错题本' : '开启后可直接看答案刷题') + '</span>'
            + '</div>'
            + '<article class="q-card">'
            + '<div class="q-stem"><b>' + n + '.</b> ' + esc(q.q)
            + (typeTag ? ' <span class="q-multitag">' + typeTag + '</span>' : '') + '</div>'
            + '<div class="q-options">';

        var letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        var multiSel = practice.multiSel[q.id] || [];
        q.options.forEach(function (opt, i) {
            var L = letters[i];
            var cls = 'q-opt';
            if (shown) {
                if (q.answer.indexOf(L) > -1) cls += ' correct';
                else if (pick !== undefined && pick.indexOf(L) > -1) cls += ' wrong';
            } else if (isMulti(q) && multiSel.indexOf(L) > -1) {
                cls += ' picked';
            }
            html += '<button class="' + cls + '" data-pick="' + L + '"'
                + (shown ? ' disabled' : '') + '>'
                + '<i>' + L + '</i><span>' + esc(opt) + '</span></button>';
        });

        html += '</div>';

        // 多选题：未作答时显示提交按钮
        if (!shown && isMulti(q)) {
            html += '<button class="btn primary q-multi-ok" id="q-multi-ok"'
                + (multiSel.length ? '' : ' disabled') + '>'
                + (multiSel.length ? '提交答案（已选 ' + multiSel.length + ' 项）' : '请勾选答案后提交')
                + '</button>';
        }

        // 非背题模式下，可单题直接看答案
        if (!shown) {
            html += '<button class="q-peek-one" id="q-peek-one">👁 直接看答案</button>';
        }

        if (shown) {
            var right = pick !== undefined && pick === q.answer;
            var head = pick !== undefined
                ? (right ? '✓ 回答正确' : '✗ 回答错误 · 正确答案 ' + q.answer + (isMulti(q) ? '（多选）' : ''))
                : '👁 正确答案 ' + q.answer + (isMulti(q) ? '（多选）' : '') + ' · 背题模式，本题不计入错题';
            html += '<div class="q-feedback ' + (pick !== undefined ? (right ? 'ok' : 'no') : 'peek') + '">'
                + head + (pick !== undefined ? mode_eraseWrongNote(q) : '') + '</div>';
            if (q.explain) {
                html += '<div class="q-explain"><b>解析</b>' + esc(q.explain) + '</div>';
            }
            html += '<div class="q-knowledge-inline" id="q-ki"></div>';
        }

        html += qFixBtn(' id="q-fixlink"');
        html += '</article><div class="q-nav">'
            + '<button class="btn" id="q-prev"' + (practice.idx === 0 ? ' disabled' : '') + '>← 上一题</button>'
            + '<span class="q-nav-jump"></span>'
            + '<button class="btn primary" id="q-next">'
            + (practice.idx === practice.list.length - 1 ? '完成 ✓' : '下一题 →') + '</button></div>';

        view.innerHTML = html;

        view.querySelectorAll('.q-opt').forEach(function (btn) {
            btn.addEventListener('click', function () {
                if (practice.picks[q.id] !== undefined) return;
                var L = btn.dataset.pick;
                if (isMulti(q)) {
                    // 多选：勾选/取消，不立即判分
                    var sel = practice.multiSel[q.id] = practice.multiSel[q.id] || [];
                    var k = sel.indexOf(L);
                    if (k > -1) { sel.splice(k, 1); } else { sel.push(L); }
                    renderPracticeQuestion('none');
                    return;
                }
                practice.picks[q.id] = L;
                recordResult(q, L === q.answer);
                renderPracticeQuestion('feedback');
            });
        });

        var multiOk = document.getElementById('q-multi-ok');
        if (multiOk) multiOk.addEventListener('click', function () {
            if (practice.picks[q.id] !== undefined) return;
            var sel = practice.multiSel[q.id] || [];
            if (!sel.length) return;
            var p = normPick(sel);
            practice.picks[q.id] = p;
            recordResult(q, p === q.answer);
            renderPracticeQuestion('feedback');
        });

        var fixlink = document.getElementById('q-fixlink');
        if (fixlink) fixlink.addEventListener('click', function () { openQFix(q); });

        var peekToggle = document.getElementById('q-peek-toggle');
        if (peekToggle) peekToggle.addEventListener('click', function () {
            setPeek(!peekMode);
            renderPracticeQuestion('none');
        });

        var peekOne = document.getElementById('q-peek-one');
        if (peekOne) peekOne.addEventListener('click', function () {
            practice.reveal[q.id] = 1;
            renderPracticeQuestion('feedback');
        });

        if (shown) fillKnowledge(q);

        document.getElementById('q-prev').addEventListener('click', function () {
            if (practice.idx > 0) { practice.idx--; renderPracticeQuestion(); }
        });
        document.getElementById('q-next').addEventListener('click', function () {
            if (practice.idx < practice.list.length - 1) {
                practice.idx++; renderPracticeQuestion();
            } else {
                location.hash = practice.backHash || '#/';
            }
        });

        // 滚动控制：答题后滚到反馈/解析；切题/初始进入回顶
        if (scroll === 'feedback') {
            var fb = view.querySelector('.q-feedback');
            if (fb) { fb.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
        }
        if (scroll !== 'none') window.scrollTo(0, 0);
    }

    function mode_eraseWrongNote(q) {
        if (practice.mode === 'wrong' && store.done[q.id] && store.done[q.id].right) {
            return ' · 已从错题本移除';
        }
        return '';
    }

    /* ============================================================
       模拟考试（计时 · 不反馈 · 交卷评分）
       ============================================================ */
    var examState = { active: false, list: [], picks: {}, timer: null, left: 0, lastResult: null };

    function renderExam(subject) {
        var all = bySubject(subject);
        var count = Math.min(50, all.length);
        var list = shuffle(all).slice(0, count);
        var minutes = Math.max(20, Math.round(count * 1.2));

        examState.active = true;
        examState.subject = subject;
        examState.list = list;
        examState.picks = {};
        examState.idx = 0;
        examState.left = minutes * 60;

        timerEl.hidden = false;
        startTimer();

        renderExamQuestion();
    }

    function startTimer() {
        stopTimer();
        examState.timer = setInterval(function () {
            examState.left--;
            paintTimer();
            if (examState.left <= 0) {
                submitExam('时间到，自动交卷');
            }
        }, 1000);
        paintTimer();
    }

    function stopTimer() {
        if (examState.timer) { clearInterval(examState.timer); examState.timer = null; }
    }

    function paintTimer() {
        var m = Math.floor(examState.left / 60), s = examState.left % 60;
        timerEl.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
        timerEl.classList.toggle('urgent', examState.left < 300);
    }

    function renderExamQuestion(scroll) {
        var q = examState.list[examState.idx];
        var n = examState.idx + 1, total = examState.list.length;
        var pick = examState.picks[q.id];

        var html = '<div class="q-topbar exam q-sticky-bar">'
            + '<button class="btn ghost" id="ex-quit">放弃</button>'
            + '<span class="q-meta">模拟考试 · ' + esc(SUBJECTS[examState.subject].name) + '</span>'
            + '<span class="q-progress-text">' + n + ' / ' + total + '</span></div>'
            + '<div class="q-sheet" id="ex-sheet">';

        examState.list.forEach(function (qq, i) {
            var on = i === examState.idx ? ' on' : '';
            var done = examState.picks[qq.id] !== undefined ? ' done' : '';
            html += '<button class="sh-cell' + on + done + '" data-i="' + i + '">' + (i + 1) + '</button>';
        });
        html += '</div>'
            + '<article class="q-card">'
            + '<div class="q-stem"><b>' + n + '.</b> ' + esc(q.q)
            + (isMulti(q) ? ' <span class="q-multitag">多选题</span>' : '') + '</div>'
            + '<div class="q-options">';

        var letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        q.options.forEach(function (opt, i) {
            var L = letters[i];
            var on = pick !== undefined &&
                (isMulti(q) ? pick.indexOf(L) > -1 : pick === L);
            html += '<button class="q-opt' + (on ? ' picked' : '') + '" data-pick="' + L + '">'
                + '<i>' + L + '</i><span>' + esc(opt) + '</span></button>';
        });

        html += '</div>' + qFixBtn(' id="q-fixlink"') + '</article><div class="q-nav">'
            + '<button class="btn" id="ex-prev"' + (examState.idx === 0 ? ' disabled' : '') + '>← 上一题</button>'
            + '<span class="q-nav-jump"></span>'
            + '<button class="btn primary" id="ex-submit">交卷 📝</button></div>';

        view.innerHTML = html;

        view.querySelectorAll('.q-opt').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var L = btn.dataset.pick;
                if (isMulti(q)) {
                    // 多选：勾选/取消，全取消则视为未作答
                    var cur = (examState.picks[q.id] || '').split('').filter(function (x) { return x; });
                    var k = cur.indexOf(L);
                    if (k > -1) { cur.splice(k, 1); } else { cur.push(L); }
                    if (cur.length) { examState.picks[q.id] = normPick(cur); }
                    else { delete examState.picks[q.id]; }
                } else {
                    examState.picks[q.id] = L;
                }
                renderExamQuestion('none');   // 点选项不跳动视口
            });
        });
        view.querySelectorAll('.sh-cell').forEach(function (btn) {
            btn.addEventListener('click', function () {
                examState.idx = +btn.dataset.i;
                renderExamQuestion();
            });
        });
        var exFix = document.getElementById('q-fixlink');
        if (exFix) exFix.addEventListener('click', function () { openQFix(q); });
        document.getElementById('ex-prev').addEventListener('click', function () {
            if (examState.idx > 0) { examState.idx--; renderExamQuestion(); }
        });
        document.getElementById('ex-quit').addEventListener('click', function () {
            if (confirm('确定放弃本次考试？')) {
                stopTimer();
                location.hash = '#/';
            }
        });
        document.getElementById('ex-submit').addEventListener('click', function () {
            var unanswered = examState.list.filter(function (qq) {
                return examState.picks[qq.id] === undefined;
            }).length;
            var msg = unanswered ? '还有 ' + unanswered + ' 题未作答，确定交卷？' : '确定交卷？';
            if (confirm(msg)) submitExam();
        });

        // 切题回顶；点选项（scroll='none'）保持视口不动
        if (scroll !== 'none') window.scrollTo(0, 0);
    }

    function submitExam(note) {
        stopTimer();
        var right = 0, total = examState.list.length;
        var wrongIds = [];
        examState.list.forEach(function (q) {
            var pick = examState.picks[q.id];
            var isRight = pick === q.answer;
            if (pick !== undefined) recordResult(q, isRight);
            if (isRight) { right++; }
            else { wrongIds.push(q.id); }
        });
        var score = Math.round(right / total * 100);
        var d = new Date();
        var rec = {
            subject: examState.subject, date: (d.getMonth() + 1) + '/' + d.getDate(),
            right: right, total: total, score: score
        };
        store.exams.push(rec);
        save();

        examState.lastResult = {
            rec: rec, note: note || '', wrongIds: wrongIds,
            list: examState.list, picks: examState.picks
        };
        location.hash = '#/result';
    }

    /* ---------- 成绩单 ---------- */
    function renderResult(r) {
        var pass = r.rec.score >= 60;
        var html = '<section class="q-result ' + (pass ? 'pass' : 'fail') + '">'
            + '<div class="qr-ring"><b>' + r.rec.score + '</b><i>分</i></div>'
            + '<h2>' + (pass ? '🎉 恭喜及格' : '💪 再接再厉') + '</h2>'
            + '<p>' + esc(SUBJECTS[r.rec.subject].name) + ' · 答对 ' + r.rec.right + ' / ' + r.rec.total + ' 题'
            + (r.note ? ' · ' + esc(r.note) : '') + '</p>'
            + '<div class="qr-actions">'
            + '<a class="btn primary" href="#/practice/' + r.rec.subject + '/wrong">复习错题 (' + r.wrongIds.length + ')</a>'
            + '<a class="btn" href="#/exam/' + r.rec.subject + '">再考一次</a>'
            + '<a class="btn ghost" href="#/">返回首页</a></div></section>';

        if (r.wrongIds.length) {
            html += '<h3 class="q-review-title">错题回顾</h3>';
            r.list.forEach(function (q, i) {
                if (r.wrongIds.indexOf(q.id) === -1) return;
                var pick = r.picks[q.id] || '未作答';
                html += '<article class="q-card review"><div class="q-stem"><b>' + (i + 1) + '.</b> ' + esc(q.q) + '</div><div class="q-options">';
                var letters = ['A', 'B', 'C', 'D', 'E', 'F'];
                q.options.forEach(function (opt, j) {
                    var L = letters[j];
                    var cls = 'q-opt';
                    if (q.answer.indexOf(L) > -1) cls += ' correct';
                    else if (pick && pick.indexOf && pick.indexOf(L) > -1) cls += ' wrong';
                    html += '<div class="' + cls + '"><i>' + L + '</i><span>' + esc(opt) + '</span></div>';
                });
                html += '</div><div class="q-feedback no">你的答案：' + (pick || '—') + ' · 正确答案：' + q.answer + (isMulti(q) ? '（多选）' : '') + '</div>';
                if (q.explain) html += '<div class="q-explain"><b>解析</b>' + esc(q.explain) + '</div>';
                html += qFixBtn(' data-i="' + q.id + '"');
                html += '</article>';
            });
        }

        view.innerHTML = html;
        view.querySelectorAll('.q-fixlink').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var fq = BANK[+btn.dataset.i];
                if (fq) openQFix(fq);
            });
        });
        timerEl.hidden = true;
    }

    /* ============================================================
       今日复习（艾宾浩斯到期错题）
       ============================================================ */
    function renderReview(subject) {
        var due = dueReviews(subject);
        if (!due.length) {
            view.innerHTML = '<div class="q-empty-box"><div class="icon">🎉</div>'
                + '<h3>当前没有到期复习题</h3>'
                + '<p>错题会按 1 / 3 / 7 / 14 天间隔自动安排复习，到点出现在这里</p>'
                + '<a class="btn" href="#/">返回首页</a></div>';
            return;
        }
        practice.list = due;
        practice.idx = 0;
        practice.picks = {}; practice.reveal = {};
        practice.multiSel = {};
        practice.mode = 'review';
        practice.title = '今日复习 · ' + SUBJECTS[subject].short + '（' + due.length + ' 题到期）';
        practice.backHash = '#/';
        renderPracticeQuestion();
    }

    /* ============================================================
       薄弱章节雷达（模块正确率热力条）
       ============================================================ */
    function renderRadar(subject) {
        var mods = {};
        bySubject(subject).forEach(function (q) {
            var m = moduleOf(q);
            mods[m] = mods[m] || { total: 0, done: 0, right: 0, qIds: [] };
            mods[m].total++;
            mods[m].qIds.push(q.id);
            var d = store.done[q.id];
            if (d) { mods[m].done++; if (d.right) mods[m].right++; }
        });
        var arr = Object.keys(mods).map(function (k) {
            var m = mods[k];
            m.name = k;
            m.acc = m.done ? Math.round(m.right / m.done * 100) : -1;
            return m;
        }).sort(function (a, b) { return (a.acc === -1 ? 999 : a.acc) - (b.acc === -1 ? 999 : b.acc); });

        var html = '<div class="q-topbar">'
            + '<a class="btn ghost" href="#/">← 退出</a>'
            + '<span class="q-meta">薄弱分析 · ' + esc(SUBJECTS[subject].name) + '（正确率升序，红=短板）</span>'
            + '<span class="q-progress-text">' + arr.length + ' 个模块</span></div>'
            + '<div class="q-radar">';

        arr.forEach(function (m) {
            var cls = m.acc === -1 ? 'na' : (m.acc >= 80 ? 'good' : (m.acc >= 60 ? 'mid' : 'bad'));
            var accTxt = m.acc === -1 ? '未刷' : m.acc + '%';
            var idsParam = m.qIds.join(',');
            html += '<div class="qr-row ' + cls + '">'
                + '<div class="qr-info"><b>' + esc(m.name) + '</b>'
                + '<span>已练 ' + m.done + ' / ' + m.total + ' 题</span></div>'
                + '<div class="qr-bar"><i style="width:' + (m.acc === -1 ? 0 : m.acc) + '%"></i></div>'
                + '<span class="qr-acc">' + accTxt + '</span>'
                + '<a class="btn ghost" href="#/drill/' + idsParam + '">练这块 →</a>'
                + '</div>';
        });
        html += '</div>'
            + '<div class="q-note">※ 按模块正确率升序排列：<b style="color:var(--up)">红 &lt;60%</b> 为重点补强，<b style="color:var(--accent)">金 60-80%</b> 需巩固，绿 ≥80% 已掌握。练完在对应模块的题目里刷新正确率。</div>';
        view.innerHTML = html;
    }

    /* ============================================================
       历年真题（试卷归档 · 复用练习引擎）
       ============================================================ */
    /* ============================================================
       题集栏目（9月押题 / 提分密训 共用：试卷列表 + 练习复用）
       ============================================================ */
    function predictSets() { return window.PREDICT_202609 || []; }
    function midtermSets() { return window.MIDTERM_202609 || []; }

    function findSet(sets, id) {
        var r = null;
        sets.forEach(function (x) { if (x.id === id) r = x; });
        return r;
    }

    function renderSetList(sets, heading, note, base, icon, byCategory) {
        if (!sets.length) { renderNotFound(); return; }
        var html = '<div class="q-topbar q-sticky-bar">'
            + '<a class="btn ghost" href="#/">← 退出</a>'
            + '<span class="q-meta">' + esc(heading) + '</span>'
            + '<span class="q-progress-text">' + sets.length + ' 套</span></div>'
            + '<div class="pd-note">' + note + '</div>';

        function setCard(s, dispName) {
            var done = 0, wrongN = 0;
            s.questions.forEach(function (q) {
                if (store.done[q.id]) done++;
                if (store.wrong[q.id]) wrongN++;
            });
            var st = s.stats || {};
            var mix = ['单选', '多选', '判断', '案例'].filter(function (k) { return st[k]; })
                .map(function (k) { return st[k] + ' ' + k; }).join(' · ');
            return '<a class="q-doc-card pd-set" href="#/' + base + '/' + s.id + '">'
                + '<div class="qd-main"><div class="qd-title">' + icon + ' ' + esc(dispName) + '</div>'
                + '<div class="qd-meta">' + mix + ' · 共 ' + s.questions.length + ' 题</div>'
                + '<div class="pd-progress"><i style="width:' + (done / s.questions.length * 100) + '%"></i></div>'
                + '<div class="pd-meta2">已练 ' + done + '/' + s.questions.length + (wrongN ? ' · 待消灭错题 ' + wrongN : '') + '</div></div>'
                + '<span class="qd-arrow">' + (done ? '续刷 →' : '开始 →') + '</span></a>';
        }

        var groups = {};
        if (byCategory) {
            // 按类别分组（类别取自套名前缀「XX · YY」），组内显示短名
            sets.forEach(function (s) {
                var parts = String(s.name).split(' · ');
                var cat = parts.length > 1 ? parts[0] : '试卷';
                (groups[cat] = groups[cat] || []).push({ set: s, short: parts.length > 1 ? parts.slice(1).join(' · ') : s.name });
            });
            Object.keys(groups).forEach(function (cat) {
                html += '<div class="q-learn-cat"><h3>' + esc(cat) + '</h3>';
                groups[cat].forEach(function (e) { html += setCard(e.set, e.short); });
                html += '</div>';
            });
        } else {
            sets.forEach(function (s) {
                (groups[s.subject] = groups[s.subject] || []).push(s);
            });
            Object.keys(groups).forEach(function (sub) {
                var name = SUBJECTS[sub] ? SUBJECTS[sub].name : sub;
                html += '<div class="q-learn-cat"><h3>' + esc(name) + '</h3>';
                groups[sub].forEach(function (s) { html += setCard(s, s.name); });
                html += '</div>';
            });
        }
        view.innerHTML = html;
        window.scrollTo(0, 0);
    }

    function startSetPractice(s, title, backHash) {
        practice.list = s.questions;
        practice.idx = 0;
        practice.picks = {}; practice.reveal = {};
        practice.multiSel = {};
        practice.mode = 'order';
        practice.title = title;
        practice.backHash = backHash;
        renderPracticeQuestion();
    }

    function renderPredictHome() {
        renderSetList(predictSets(), '9月押题 · LC终极押题（单选/多选/判断/案例）',
            '🔮 考前冲刺专用：每套均为完整试卷结构，多选题勾选作答、判断题二选一、案例题自带背景资料；做题记录与解析同主题库。',
            'predict', '🔮');
    }

    function renderPredictSet(setId) {
        var s = findSet(predictSets(), setId);
        if (!s) { renderPredictHome(); return; }
        startSetPractice(s, '9月押题 · ' + s.name, '#/predict');
    }

    function renderMidtermHome() {
        renderSetList(midtermSets(), '提分密训 · 乐橙网（密训卷 / 章节母题 / 模拟卷）',
            '🧪 2026 新大纲配套练习：法规两套密训卷 + 金融密训卷 / 模拟密卷 / 全书章节母题；多选勾选、判断二选一、案例题带资料，含逐题解析。',
            'midterm', '🧪');
    }

    function exam2026Sets() { return window.EXAM_JUN2026 || []; }

    function render2026Home() {
        renderSetList(exam2026Sets(), '2026题库 · 6月押题 / 9月300题 / 6月真题汇编',
            '📚 2026 年卷池：6 月 LC 终极押题四套 + 9 月 300 题两套 + 6 月考试真题汇编两套（考生回忆）。真题因原始版式提取率为 95% 左右，缺题卷以实际题数为准。',
            'j2026', '📄', true);
    }

    function render2026Set(setId) {
        var s = findSet(exam2026Sets(), setId);
        if (!s) { render2026Home(); return; }
        startSetPractice(s, '2026题库 · ' + s.name, '#/j2026');
    }

    function renderMidtermSet(setId) {
        var s = findSet(midtermSets(), setId);
        if (!s) { renderMidtermHome(); return; }
        startSetPractice(s, '提分密训 · ' + s.name, '#/midterm');
    }

    /* ============================================================
       考前重点押题（2026.11 LC 最后三套卷：法规×3 + 金融×3）
       聚合页 + 分科连刷
       ============================================================ */
    function focusSets() {
        return (window.EXAM_JUN2026 || []).filter(function (s) {
            return String(s.name).indexOf('重点押题') === 0;
        });
    }

    function focusOfSubject(sub) {
        return focusSets().filter(function (s) { return s.subject === sub; })
            .sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    }

    /* ============================================================
       金融基础 · 过关秘籍（内容见 js/miji-basics.js）
       ============================================================ */
    function renderMiji() {
        var M = window.MIJI_BASICS;
        if (!M) { renderNotFound(); return; }

        function md(text) {   // 极简 markdown：**粗体**
            return esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
        }
        function sec(id, title, inner) {
            return '<section class="mj-sec" id="mj-' + id + '">'
                + '<h2 class="mj-h2">' + title + '</h2>' + inner + '</section>';
        }

        var toc = [
            ['diag', '① 诊断与策略'], ['weight', '② 分值权重'], ['chap', '③ 八章骨架'],
            ['num', '④ 数字必背'], ['cmp', '⑤ 易混对比'], ['fml', '⑥ 必考公式'],
            ['plan', '⑦ 冲刺计划'], ['drill', '⑧ 刷题动线']
        ];

        var html = '<div class="q-topbar q-sticky-bar">'
            + '<a class="btn ghost" href="#/">← 退出</a>'
            + '<span class="q-meta">📕 ' + esc(M.meta.title) + '</span>'
            + '<span class="q-progress-text">' + esc(M.meta.subtitle) + '</span></div>';

        html += '<div class="mj-hero"><div class="mj-hero-t">📕 ' + esc(M.meta.title) + '</div>'
            + '<div class="mj-hero-s">' + esc(M.meta.subtitle) + '</div>'
            + '<div class="mj-hero-b">' + esc(M.meta.baseline) + '</div></div>';

        html += '<nav class="mj-toc">' + toc.map(function (t) {
            return '<a href="#mj-' + t[0] + '">' + t[1] + '</a>';
        }).join('') + '</nav>';

        /* ① 诊断 */
        html += sec('diag', '① 诊断与备考策略',
            '<ul class="mj-list">' + M.diagnosis.map(function (t) {
                return '<li>' + md(t) + '</li>';
            }).join('') + '</ul>');

        /* ② 权重 */
        html += sec('weight', '② 分值权重（按本库 2316 道金融题统计）',
            '<table class="mj-table"><thead><tr><th>章节</th><th>题频</th><th>占比</th><th>怎么打</th></tr></thead><tbody>'
            + M.weights.map(function (w) {
                return '<tr><td>' + esc(w.ch) + '</td><td class="mj-num">' + w.hits + '</td>'
                    + '<td class="mj-num">' + w.pct + '%</td><td>' + esc(w.advice) + '</td></tr>';
            }).join('') + '</tbody></table>');

        /* ③ 八章骨架 */
        html += sec('chap', '③ 八章骨架 + 高频陷阱',
            M.chapters.map(function (c) {
                return '<div class="mj-chap"><div class="mj-chap-h">第 ' + c.no + ' 章 · ' + esc(c.title) + '</div>'
                    + '<ul class="mj-list">' + c.core.map(function (x) { return '<li>' + md(x) + '</li>'; }).join('') + '</ul>'
                    + (c.traps && c.traps.length
                        ? '<div class="mj-trap"><b>⚠ 高频陷阱</b><ul>' + c.traps.map(function (x) {
                            return '<li>' + md(x) + '</li>';
                        }).join('') + '</ul></div>'
                        : '')
                    + '</div>';
            }).join(''));

        /* ④ 数字必背 */
        html += sec('num', '④ 数字必背（考前最后一遍就背这个）',
            M.numbers.map(function (g) {
                return '<div class="mj-numgroup"><div class="mj-numgroup-h">🔢 ' + esc(g.group) + '</div>'
                    + '<ul class="mj-list mj-numlist">' + g.items.map(function (t) {
                        return '<li>' + md(t) + '</li>';
                    }).join('') + '</ul></div>';
            }).join(''));

        /* ⑤ 易混对比 */
        html += sec('cmp', '⑤ 易混对比（选择题主战场）',
            M.compare.map(function (c) {
                return '<div class="mj-cmp"><div class="mj-cmp-h">⚖️ ' + esc(c.head.join(' vs ')) + '</div>'
                    + '<table class="mj-table"><thead><tr>'
                    + c.head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('')
                    + '</tr></thead><tbody>'
                    + c.rows.map(function (r) {
                        return '<tr>' + r.map(function (cell, i) {
                            return '<td' + (i === 0 ? ' class="mj-k"' : '') + '>' + md(cell) + '</td>';
                        }).join('') + '</tr>';
                    }).join('')
                    + '</tbody></table></div>';
            }).join(''));

        /* ⑥ 公式 */
        html += sec('fml', '⑥ 必考公式（动手算一遍）',
            '<div class="mj-fmls">' + M.formulas.map(function (f) {
                return '<div class="mj-fml"><div class="mj-fml-n">' + esc(f.name) + '</div>'
                    + '<div class="mj-fml-e">' + esc(f.expr) + '</div>'
                    + '<div class="mj-fml-t">' + esc(f.note) + '</div></div>';
            }).join('') + '</div>');

        /* ⑦ 计划 */
        html += sec('plan', '⑦ 七天冲刺计划',
            '<table class="mj-table"><thead><tr><th>时间</th><th>任务</th></tr></thead><tbody>'
            + M.plan.map(function (p) {
                return '<tr><td class="mj-k">' + esc(p.d) + '</td><td>' + esc(p.task) + '</td></tr>';
            }).join('') + '</tbody></table>');

        /* ⑧ 动线 */
        html += sec('drill', '⑧ 刷题动线（点开就练）',
            '<div class="mj-drills">' + M.drills.map(function (d) {
                return '<a class="mj-drill" href="' + d.hash + '"><b>' + esc(d.label) + '</b>'
                    + '<i>' + esc(d.note) + '</i><span>进入 →</span></a>';
            }).join('') + '</div>');

        html += '<div class="mj-foot">📌 数字与规则已与本站 8 章讲义（2068 节）交叉核验；正式考试以官方教材与协会最新口径为准。'
            + '发现内容有误可用每题下方的「题目有错」反馈。</div>';

        view.innerHTML = html;
        window.scrollTo(0, 0);
    }

    function renderFocusHome() {
        var sets = focusSets();
        if (!sets.length) { renderNotFound(); return; }
        var total = 0, done = 0, wrongN = 0;
        sets.forEach(function (s) {
            s.questions.forEach(function (q) {
                total++;
                if (store.done[q.id]) done++;
                if (store.wrong[q.id]) wrongN++;
            });
        });

        var html = '<div class="q-topbar q-sticky-bar">'
            + '<a class="btn ghost" href="#/">← 退出</a>'
            + '<span class="q-meta">🔥 考前重点押题</span>'
            + '<span class="q-progress-text">' + sets.length + ' 套</span></div>'
            + '<div class="qfh-panel">'
            + '<div class="qfh-panel-title">🔥 考前重点押题 · 2026.11</div>'
            + '<div class="qfh-panel-sub">法规三卷 + 金融三卷 · 共 ' + total + ' 题 · 每套含单选/多选/判断/案例与逐题解析</div>'
            + '<div class="qfh-stats">'
            + '<span>已练 <b>' + done + '</b> / ' + total + '</span>'
            + '<span>待消灭错题 <b>' + wrongN + '</b></span>'
            + '<span>完成率 <b>' + Math.round(done / total * 100) + '%</b></span>'
            + '</div>'
            + '<div class="qfh-runs">'
            + '<a class="qfh-run" href="#/focusrun/law">📜 法规三卷连刷</a>'
            + '<a class="qfh-run basics" href="#/focusrun/basics">📈 金融三卷连刷</a>'
            + '</div></div>';

        [['law', '📜', '证券市场基本法律法规'], ['basics', '📈', '金融市场基础知识']].forEach(function (sp) {
            var list = focusOfSubject(sp[0]);
            if (!list.length) return;
            html += '<div class="q-learn-cat"><h3>' + sp[1] + ' ' + esc(sp[2]) + '</h3>';
            list.forEach(function (s) {
                var d = 0, w = 0;
                s.questions.forEach(function (q) {
                    if (store.done[q.id]) d++;
                    if (store.wrong[q.id]) w++;
                });
                var st = s.stats || {};
                var mix = ['单选', '多选', '判断', '案例'].filter(function (k) { return st[k]; })
                    .map(function (k) { return st[k] + ' ' + k; }).join(' · ');
                html += '<a class="q-doc-card pd-set" href="#/j2026/' + s.id + '">'
                    + '<div class="qd-main"><div class="qd-title">🔥 ' + esc(String(s.name).replace('重点押题 · ', '')) + '</div>'
                    + '<div class="qd-meta">' + mix + ' · 共 ' + s.questions.length + ' 题</div>'
                    + '<div class="pd-progress"><i style="width:' + (d / s.questions.length * 100) + '%"></i></div>'
                    + '<div class="pd-meta2">已练 ' + d + '/' + s.questions.length + (w ? ' · 待消灭错题 ' + w : '') + '</div></div>'
                    + '<span class="qd-arrow">' + (d ? '续刷 →' : '开始 →') + '</span></a>';
            });
            html += '</div>';
        });

        html += '<div class="pd-note" style="margin-top:8px;">💡 连刷会把本科三卷合成一条队列（题号连续、进度与错题照常记录）；想按整套模拟就点上面的单卷。</div>';
        view.innerHTML = html;
        window.scrollTo(0, 0);
    }

    function startFocusRun(sub) {
        var list = focusOfSubject(sub);
        if (!list.length) { renderFocusHome(); return; }
        var qs = [];
        list.forEach(function (s) {
            s.questions.forEach(function (q) {
                qs.push({ id: q.id, subject: q.subject, source: q.source, type: q.type,
                          q: q.q, options: q.options, answer: q.answer, explain: q.explain,
                          set: s.name });
            });
        });
        var name = sub === 'law' ? '法规' : '金融';
        practice.list = qs;
        practice.idx = 0;
        practice.picks = {}; practice.reveal = {};
        practice.multiSel = {};
        practice.mode = 'order';
        practice.title = '考前重点押题 · ' + name + '三卷连刷（' + qs.length + ' 题）';
        practice.backHash = '#/focus';
        renderPracticeQuestion();
    }

    function renderPapers(pid) {
        var PAPERS = window.EXAM_PAPERS || [];
        if (pid) {
            var p = null;
            PAPERS.forEach(function (x) { if (x.id === pid) p = x; });
            if (!p) { renderPapers(null); return; }
            practice.list = p.qIds.map(function (i) { return BANK[i]; });
            practice.idx = 0;
            practice.picks = {}; practice.reveal = {};
            practice.multiSel = {};
            practice.mode = 'order';
            practice.title = '历年真题 · ' + p.name;
            practice.backHash = '#/papers';
            renderPracticeQuestion();
            return;
        }
        var types = [['真题', '📜'], ['冲刺卷', '⚡']];
        var html = '<div class="q-topbar">'
            + '<a class="btn ghost" href="#/">← 退出</a>'
            + '<span class="q-meta">历年真题归档 · 按套练习</span>'
            + '<span class="q-progress-text">' + PAPERS.length + ' 套</span></div>';
        types.forEach(function (tp) {
            var list = PAPERS.filter(function (p) { return p.type === tp[0]; });
            if (!list.length) return;
            html += '<div class="q-learn-cat"><h3>' + tp[1] + ' ' + tp[0] + '</h3>';
            list.forEach(function (p) {
                html += '<a class="q-doc-card" href="#/papers/' + p.id + '">'
                    + '<div class="qd-main"><div class="qd-title">' + esc(p.name) + '</div>'
                    + '<div class="qd-meta">' + esc(SUBJECTS[p.subject].short) + ' · ' + p.count + ' 题 · 即时对错反馈</div></div>'
                    + '<span class="qd-arrow">→</span></a>';
            });
            html += '</div>';
        });
        html += '<div class="q-note">※ 2021.12 两场机考真题原文归档；冲刺卷为考前精选套题。后续拿到新真题 PDF，放入「证券从业考试」文件夹即可自动入库。</div>';
        view.innerHTML = html;
    }

    /* ============================================================
       重点速记（考点卡片墙）
       ============================================================ */
    var memoFilter = { subject: 'law', cat: 'all' };

    function renderMemento() {
        var CARDS = window.MEMENTO_CARDS || [];
        var cats = [];
        CARDS.forEach(function (c) {
            if (cats.indexOf(c.cat) === -1) cats.push(c.cat);
        });
        var order = ['百条考点', '记忆口诀', '数字考点·罚款金额', '数字考点·时间期限', '数字考点·比例阈值', '数字考点·数字规定'];
        cats = order.filter(function (c) { return cats.indexOf(c) !== -1; });

        var list = CARDS.filter(function (c) {
            return (memoFilter.subject === 'all' || c.subject === memoFilter.subject)
                && (memoFilter.cat === 'all' || c.cat === memoFilter.cat);
        });

        var html = '<div class="q-topbar">'
            + '<a class="btn ghost" href="#/">← 退出</a>'
            + '<span class="q-meta">重点速记 · 备考100条 + 口诀 + 数字考点</span>'
            + '<span class="q-progress-text">' + list.length + ' 张</span></div>'
            + '<div class="q-sub-tabs">'
            + '<button class="q-sub-tab' + (memoFilter.subject === 'law' ? ' on' : '') + '" data-sub="law">📜 证券市场基本法律法规</button>'
            + '<button class="q-sub-tab' + (memoFilter.subject === 'basics' ? ' on' : '') + '" data-sub="basics">📈 金融市场基础知识</button>'
            + '</div>'
            + '<div class="q-memo-filters">'
            + '<select id="mf-cat"><option value="all">全部类型</option>';
        cats.forEach(function (c) {
            html += '<option value="' + esc(c) + '"' + (memoFilter.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
        });
        html += '</select></div>'
            + '<div class="q-hl-legend"><span class="hl-num">数字考点</span>必背数值 · '
            + '<span class="hl-term">执法术语</span>高频考点 · '
            + '<span class="hl-kj">口诀</span>速记锚点</div>'
            + '<div class="q-memo-grid">';

        list.slice(0, 400).forEach(function (c) {
            // title 是 content 的原文/截断前缀时不再重复展示（数字考点卡多为这种自动截断标题）
            var showTitle = c.cat !== '百条考点' && c.title && c.content.indexOf(c.title) !== 0;
            html += '<div class="q-memo-card cat-' + (c.cat.indexOf('数字') === 0 ? 'num' : (c.cat === '百条考点' ? 'bai' : 'kou')) + '">'
                + '<div class="qm-tag">' + esc(c.cat) + ' · ' + (c.subject === 'law' ? '法规' : '基础') + '</div>'
                + (showTitle ? '<div class="qm-title">' + hl(esc(c.title)) + '</div>' : '')
                + '<div class="qm-body">' + hl(esc(c.content)) + '</div>'
                + '</div>';
        });
        html += '</div>';
        view.innerHTML = html;

        view.querySelectorAll('.q-sub-tab').forEach(function (btn) {
            btn.addEventListener('click', function () {
                if (memoFilter.subject === btn.dataset.sub) return;
                memoFilter.subject = btn.dataset.sub;
                memoFilter.cat = 'all'; // 切科目时重置类型，避免选项不存在
                renderMemento();
            });
        });
        document.getElementById('mf-cat').addEventListener('change', function () {
            memoFilter.cat = this.value; renderMemento();
        });
    }

    /* ============================================================
       知识点学习（懒加载 js/learn-data-{subject}.js）
       ============================================================ */
    var LEARN = { law: null, basics: null };

    function loadLearn(subject, cb, silent) {
        if (LEARN[subject]) { cb(LEARN[subject]); return; }
        var varName = subject === 'law' ? 'LEARN_DATA_LAW' : 'LEARN_DATA_BASICS';
        if (window[varName]) {
            LEARN[subject] = window[varName];
            cb(LEARN[subject]);
            return;
        }
        if (!silent) {
            view.innerHTML = '<div class="q-empty"><div class="icon">⏳</div><p>知识点库加载中...</p></div>';
        }
        var s = document.createElement('script');
        s.src = 'js/learn-data-' + subject + '.js?v=20260914';
        s.onload = function () {
            LEARN[subject] = window[varName] || [];
            cb(LEARN[subject]);
        };
        s.onerror = function () {
            if (!silent) {
                view.innerHTML = '<div class="q-empty"><div class="icon">📦</div><p>知识点库加载失败，请刷新重试</p></div>';
            }
        };
        document.head.appendChild(s);
    }

    /* 按题干 2-gram 关键词匹配最相关小节（内联知识点展示） */
    function relevantSection(doc, q) {
        var stem = q.q + q.options.join('');
        var grams = {};
        for (var i = 0; i + 2 <= stem.length; i++) {
            var g = stem.substr(i, 2);
            if (/^[\u4e00-\u9fa5]{2}$/.test(g)) grams[g] = 1;
        }
        var keys = Object.keys(grams);
        var best = null, bestScore = 0;
        doc.sections.forEach(function (sArr) {
            var text = sArr[0] + sArr[1];
            var score = 0;
            keys.forEach(function (g) { if (text.indexOf(g) !== -1) score++; });
            if (score > bestScore) { bestScore = score; best = sArr; }
        });
        return bestScore >= 3 ? best : null;
    }

    /* 异步填充内联知识点块 */
    function fillKnowledge(q) {
        var box = document.getElementById('q-ki');
        if (!box) return;
        if (!LEARN_SUMMARY[q.subject]) return; // 押题·投顾科目暂无知识点库
        loadLearn(q.subject, function (docs) {
            var el = document.getElementById('q-ki');
            if (!el) return;
            var docId = docIdOf(q);
            var doc = null;
            docs.forEach(function (d) { if (d.id === docId) doc = d; });
            if (!doc) return;
            var sec = relevantSection(doc, q);
            var body = sec ? sec[1] : (doc.sections[0] && doc.sections[0][1] || '');
            if (!body) return;
            var text = body.slice(0, 700);
            el.innerHTML = '<div class="qki-head">📖 相关知识点 · ' + esc(doc.title)
                + (sec ? ' / ' + esc(sec[0]) : '') + '</div>'
                + '<div class="qki-body">' + esc(text) + (body.length > 700 ? ' ……' : '') + '</div>'
                + '<a class="qki-more" href="#/learn/' + esc(q.subject) + '/' + esc(docId) + '">查看全文 →</a>';
        }, true);
    }

    var LEARN_CAT_ORDER = ['章节讲义', '考点精讲', '考点速记', '应试笔记', '对照表', '大纲'];

    function renderLearn(subject, docId) {
        if (!SUBJECTS[subject]) { location.hash = '#/'; return; }
        loadLearn(subject, function (docs) {
            if (docId) renderReader(subject, docs, docId);
            else renderDocList(subject, docs);
        });
    }

    function renderDocList(subject, docs) {
        var byCat = {};
        docs.forEach(function (d) { (byCat[d.cat] = byCat[d.cat] || []).push(d); });

        var html = '<div class="q-topbar">'
            + '<a class="btn ghost" href="#/">← 退出</a>'
            + '<span class="q-meta">知识点学习 · ' + esc(SUBJECTS[subject].name) + '</span>'
            + '<span class="q-progress-text">' + docs.length + ' 篇</span></div>';

        LEARN_CAT_ORDER.forEach(function (cat) {
            var list = byCat[cat];
            if (!list) return;
            html += '<div class="q-learn-cat"><h3>' + esc(cat) + '</h3>';
            list.forEach(function (d) {
                html += '<a class="q-doc-card" href="#/learn/' + subject + '/' + d.id + '">'
                    + '<div class="qd-main"><div class="qd-title">' + esc(d.title) + '</div>'
                    + '<div class="qd-meta">' + d.sections.length + ' 节 · ' + (d.chars / 10000).toFixed(1) + ' 万字</div></div>'
                    + '<span class="qd-arrow">→</span></a>';
            });
            html += '</div>';
        });
        view.innerHTML = html;
    }

    function renderReader(subject, docs, docId) {
        var doc = null, idx = -1;
        docs.forEach(function (d, i) { if (d.id === docId) { doc = d; idx = i; } });
        if (!doc) { renderDocList(subject, docs); return; }

        var prev = docs[idx - 1], next = docs[idx + 1];
        var LIMIT = 80; // 超长文档先渲染前 80 节
        var shown = doc.sections.length > LIMIT;
        var secs = shown ? doc.sections.slice(0, LIMIT) : doc.sections;

        var html = '<div class="q-topbar q-sticky-bar">'
            + '<a class="btn ghost" href="#/learn/' + subject + '">← 目录</a>'
            + '<select class="qtoc-sel" id="q-toc-sel" aria-label="跳转章节">';
        secs.forEach(function (sArr, i) {
            html += '<option value="' + i + '">' + esc(sArr[0]) + '</option>';
        });
        html += '</select>'
            + '<span class="q-progress-text">' + doc.sections.length + ' 节</span></div>'
            + '<article class="q-reader"><h1>' + esc(doc.title) + '</h1><div class="q-reader-body">';

        secs.forEach(function (sArr, i) {
            var paras = sArr[1].split('\n').filter(function (l) { return l.trim(); });
            html += '<section class="q-sec" id="sec-' + i + '"><h3>' + esc(sArr[0]) + '</h3>';
            paras.forEach(function (p) {
                html += '<p>' + esc(p) + '</p>';
            });
            html += '</section>';
        });

        if (shown) {
            html += '<div class="q-more" id="q-more"><button class="btn primary">显示全部 ' + doc.sections.length + ' 节 ↓</button></div>';
        }

        html += '</div></article><div class="q-nav">'
            + (prev ? '<a class="btn" href="#/learn/' + subject + '/' + prev.id + '">← ' + esc(prev.title.slice(0, 12)) + '</a>' : '<span></span>')
            + (next ? '<a class="btn" href="#/learn/' + subject + '/' + next.id + '">' + esc(next.title.slice(0, 12)) + ' →</a>' : '<span></span>')
            + '</div>';

        view.innerHTML = html;

        var tocSel = document.getElementById('q-toc-sel');
        tocSel.addEventListener('change', function () {
            var el = document.getElementById('sec-' + tocSel.value);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        var more = document.getElementById('q-more');
        if (more) {
            more.querySelector('button').addEventListener('click', function () {
                renderReaderFull(subject, doc);
            });
        }
    }

    function renderReaderFull(subject, doc) {
        var html = '<div class="q-topbar q-sticky-bar">'
            + '<a class="btn ghost" href="#/learn/' + subject + '">← 目录</a>'
            + '<select class="qtoc-sel" id="q-toc-sel-full" aria-label="跳转章节">';
        doc.sections.forEach(function (sArr, i) {
            html += '<option value="' + i + '">' + esc(sArr[0]) + '</option>';
        });
        html += '</select>'
            + '<span class="q-progress-text">' + doc.sections.length + ' 节</span></div>'
            + '<article class="q-reader"><h1>' + esc(doc.title) + '</h1><div class="q-reader-body">';
        doc.sections.forEach(function (sArr, i) {
            var paras = sArr[1].split('\n').filter(function (l) { return l.trim(); });
            html += '<section class="q-sec" id="fsec-' + i + '"><h3>' + esc(sArr[0]) + '</h3>';
            paras.forEach(function (p) { html += '<p>' + esc(p) + '</p>'; });
            html += '</section>';
        });
        html += '</div></article>';
        view.innerHTML = html;

        var tocFull = document.getElementById('q-toc-sel-full');
        if (tocFull) tocFull.addEventListener('change', function () {
            var el = document.getElementById('fsec-' + tocFull.value);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }

    /* ---------- 启动 ---------- */
    if (!BANK.length) {
        view.innerHTML = '<div class="q-empty"><div class="icon">📦</div><p>题库为空</p></div>';
        return;
    }
    route();
})();

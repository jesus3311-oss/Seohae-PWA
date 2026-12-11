/* 서해중앙교회 성경찬송 PWA v1.0 (Starbucks Green · Offline-First) */
(() => {
  'use strict';

  const DEFAULT_SHEET_URL =
    'https://script.google.com/macros/s/AKfycbxJoqyqD6UnCVOTmx9obZgEUhYdv8JvgmXFHNetugGeHVUflp8DyMROFLa634gE3krm0g/exec';
  const CHANNEL_URL = 'https://www.youtube.com/channel/UCTXup8oE73ICKW1hV_RMf-w';

  // 66 Bible Books matching bible_gae.json keys
  const BOOKS = [
    ['창','창세기',50,0],['출','출애굽기',40,0],['레','레위기',27,0],['민','민수기',36,0],['신','신명기',34,0],
    ['수','여호수아',24,0],['삿','사사기',21,0],['룻','룻기',4,0],['삼상','사무엘상',31,0],['삼하','사무엘하',24,0],
    ['왕상','열왕기상',22,0],['왕하','열왕기하',25,0],['대상','역대상',29,0],['대하','역대하',36,0],['스','에스라',10,0],
    ['느','느헤미야',13,0],['에','에스더',10,0],['욥','욥기',42,0],['시','시편',150,0],['잠','잠언',31,0],
    ['전','전도서',12,0],['아','아가',8,0],['사','이사야',66,0],['렘','예레미야',52,0],['애','예레미야애가',5,0],
    ['겔','에스겔',48,0],['단','다니엘',12,0],['호','호세아',14,0],['욜','요엘',3,0],['암','아모스',9,0],
    ['옵','오바댜',1,0],['욘','요나',4,0],['미','미가',7,0],['나','나훔',3,0],['합','하박국',3,0],
    ['습','스바냐',3,0],['학','학개',2,0],['슥','스가랴',14,0],['말','말라기',4,0],
    ['마','마태복음',28,1],['막','마가복음',16,1],['눅','누가복음',24,1],['요','요한복음',21,1],['행','사도행전',28,1],
    ['롬','로마서',16,1],['고전','고린도전서',16,1],['고후','고린도후서',13,1],['갈','갈라디아서',6,1],['엡','에베소서',6,1],
    ['빌','빌립보서',4,1],['골','골로새서',4,1],['살전','데살로니가전서',5,1],['살후','데살로니가후서',3,1],['딤전','디모데전서',6,1],
    ['딤후','디모데후서',4,1],['딛','디도서',3,1],['몬','빌레몬서',1,1],['히','히브리서',13,1],['약','야고보서',5,1],
    ['벧전','베드로전서',5,1],['벧후','베드로후서',3,1],['요일','요한일서',5,1],['요이','요한이서',1,1],['요삼','요한삼서',1,1],
    ['유','유다서',1,1],['계','요한계시록',22,1]
  ];
  const BOOK_MAP = Object.fromEntries(BOOKS.map((b, i) => [b[0], { abbr: b[0], name: b[1], chapters: b[2], nt: b[3], idx: i }]));

  // LocalStorage persistence
  const STORE_KEY = 'seohae_bible_pwa_state_v1';
  const defaultPrefs = {
    fontSize: 18,
    uiScalePercent: 100,
    fontBold: false,
    darkMode: false,
    youtubeEnabled: true,
    memberName: '',
    sheetUrl: DEFAULT_SHEET_URL,
    lastSyncLabel: '',
    lastBook: '창',
    lastChapter: 1,
    completedDays: {},   // { "01-01": true }
    pendingSync: {},     // { "01-01": true/false }
    highlights: {},      // { "창_1:1": "yellow"|"mint"|"pink" }
    memos: {}            // { "창_1:1": "메모 내용" }
  };

  let prefs = loadPrefs();
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? { ...defaultPrefs, ...JSON.parse(raw) } : { ...defaultPrefs };
    } catch {
      return { ...defaultPrefs };
    }
  }
  function savePrefs() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(prefs));
    } catch (e) {
      console.warn('Storage save error:', e);
    }
  }

  // Runtime Data & UI State
  const data = {
    bible: null,
    readingPlan: null,
    hymns: null,
    gyodok: null,
    sermons: null
  };

  const today = new Date();
  const todayMd = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  const ui = {
    tab: 'reading', // Default boot to 통독 tab
    readingMd: todayMd,
    readingChapIdx: 0,
    readingShowYt: false,
    bibleBook: prefs.lastBook || '창',
    bibleChap: prefs.lastChapter || 1,
    selectedVerses: new Set(),
    hymnSubTab: 'hymn', // 'hymn' | 'gyodok'
    hymnQuery: '',
    selectedHymn: null,
    selectedGyodok: null,
    sermonSubTab: 'shorts', // 'shorts' | 'sermon'
    playingVideoId: null
  };

  // DOM refs
  const elTopbar = document.getElementById('topbar');
  const elMain = document.getElementById('main-content');
  const elDock = document.getElementById('bottom-dock');
  const elFab = document.getElementById('dock-fab');
  const elVerseBar = document.getElementById('verse-action-bar');
  const elSheetBg = document.getElementById('sheet-backdrop');
  const elSheetBody = document.getElementById('sheet-body');
  const elToast = document.getElementById('toast');
  const elSplash = document.getElementById('splash');

  // SVG Icons
  const SVG = {
    bible: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm2 4v6l2.5-1.5L13 12V6H8z"/></svg>`,
    reading: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
    music: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/></svg>`,
    sermon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/><path d="M19.5 6.5a5 5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    settings: `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94a7.43 7.43 0 0 0 .05-.94 7.43 7.43 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.28 7.28 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.49-.42h-3.84a.5.5 0 0 0-.49.42l-.36 2.54a7.28 7.28 0 0 0-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58a7.43 7.43 0 0 0-.05.94 7.43 7.43 0 0 0 .05.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96c.5.39 1.05.71 1.63.94l.36 2.54a.5.5 0 0 0 .49.42h3.84a.5.5 0 0 0 .49-.42l.36-2.54c.58-.23 1.13-.55 1.63-.94l2.39.96a.5.5 0 0 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/></svg>`,
    sliders: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>`,
    refresh: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>`,
    search: `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    help: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    play: `<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
    cal: `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`
  };

  let toastTimer = null;
  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elToast.classList.remove('show'), 2200);
  }

  function applyThemeAndScale() {
    document.documentElement.classList.toggle('dark', !!prefs.darkMode);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', prefs.darkMode ? '#0E1412' : '#00754A');
    document.documentElement.style.setProperty('--body-font-size', `${prefs.fontSize}px`);
    document.documentElement.style.setProperty('--body-font-weight', prefs.fontBold ? '500' : '300');
    document.documentElement.style.setProperty('--ui-scale', String((prefs.uiScalePercent || 100) / 100));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Google Sheets Sync (no-cors text/plain avoids browser preflight while Apps Script parses JSON identically)
  async function syncCheckToSheet(md, dateLabel, checked) {
    const name = (prefs.memberName || '').trim();
    const url = (prefs.sheetUrl || DEFAULT_SHEET_URL).trim();
    if (!name || !url) return false;

    const payload = {
      action: 'check',
      year: new Date().getFullYear(),
      name,
      md,
      dateLabel,
      checked
    };

    if (!navigator.onLine) {
      prefs.pendingSync[md] = checked;
      savePrefs();
      return false;
    }

    try {
      await fetch(url, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      delete prefs.pendingSync[md];
      const now = new Date();
      prefs.lastSyncLabel = `${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      savePrefs();
      return true;
    } catch {
      prefs.pendingSync[md] = checked;
      savePrefs();
      return false;
    }
  }

  async function flushPendingSync() {
    const keys = Object.keys(prefs.pendingSync || {});
    if (!keys.length || !navigator.onLine || !(prefs.memberName || '').trim()) return;
    let synced = 0;
    for (const md of keys) {
      const checked = !!prefs.pendingSync[md];
      const [m, d] = md.split('-').map(Number);
      const ok = await syncCheckToSheet(md, `${m}월 ${d}일`, checked);
      if (ok) synced++;
    }
    if (synced > 0) showToast(`미전송 통독 기록 ${synced}건 동기화 완료`);
  }

  // Data Loaders
  async function loadJson(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function ensureBible() {
    if (!data.bible) data.bible = await loadJson('./data/bible_gae.json');
    return data.bible;
  }
  async function ensureReadingPlan() {
    if (!data.readingPlan) data.readingPlan = await loadJson('./data/reading_plan_365.json');
    return data.readingPlan;
  }
  async function ensureHymns() {
    if (!data.hymns) data.hymns = await loadJson('./data/newhymn_645.json');
    return data.hymns;
  }
  async function ensureGyodok() {
    if (!data.gyodok) data.gyodok = await loadJson('./data/gyodok_137.json');
    return data.gyodok;
  }
  async function ensureSermons(force = false) {
    if (!data.sermons || force) {
      try {
        data.sermons = await loadJson(`./data/sermons.json${force ? '?t=' + Date.now() : ''}`);
      } catch {
        data.sermons = { items: [], channelUrl: CHANNEL_URL };
      }
    }
    return data.sermons;
  }

  // Bottom Dock Render
  function renderDock() {
    const tabs = [
      { id: 'bible', label: '성경', icon: SVG.bible },
      { id: 'reading', label: '통독', icon: SVG.reading },
      { id: 'hymn', label: '찬송', icon: SVG.music },
      ...(prefs.youtubeEnabled ? [{ id: 'sermon', label: '설교', icon: SVG.sermon }] : []),
      { id: 'settings', label: '설정', icon: SVG.settings }
    ];
    if (!prefs.youtubeEnabled && ui.tab === 'sermon') ui.tab = 'reading';

    elDock.innerHTML = tabs
      .map(
        (t) => `
      <button class="dock-tab ${ui.tab === t.id ? 'active' : ''}" data-tab="${t.id}">
        ${t.icon}
        <span class="tab-label">${t.label}</span>
      </button>`
      )
      .join('');

    elDock.querySelectorAll('.dock-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.tab = btn.dataset.tab;
        ui.selectedVerses.clear();
        updateVerseActionBar();
        renderAll();
      });
    });

    // Right circle FAB: refresh on sermon tab, quick display settings elsewhere
    if (ui.tab === 'sermon') {
      elFab.innerHTML = SVG.refresh;
      elFab.setAttribute('aria-label', '설교 목록 새로고침');
      elFab.onclick = async () => {
        showToast('최신 설교 목록을 불러오는 중...');
        await ensureSermons(true);
        renderAll();
        showToast('설교 목록을 업데이트했습니다');
      };
    } else {
      elFab.innerHTML = SVG.sliders;
      elFab.setAttribute('aria-label', '화면·읽기 설정');
      elFab.onclick = () => openQuickDisplaySheet();
    }
  }

  // Filter verses by optional verseRange (e.g. "1-20" or "21-40")
  function filterVersesByRange(verses, rangeStr) {
    if (!rangeStr || !verses) return verses || [];
    const m = String(rangeStr).match(/(\d+)\s*[-~]\s*(\d+)/);
    if (!m) return verses;
    const s = Number(m[1]);
    const e = Number(m[2]);
    return verses.filter((v) => v[0] >= s && v[0] <= e);
  }

  // Render Verses HTML
  function renderVersesHtml(chapterKey, verses, selectable = true) {
    if (!verses || !verses.length) {
      return `<div class="card" style="text-align:center;color:var(--text-muted)">본문을 불러올 수 없습니다.</div>`;
    }
    return verses
      .map((v) => {
        const [num, text, heading] = v;
        const vKey = `${chapterKey}:${num}`;
        const hl = prefs.highlights[vKey] || '';
        const memo = prefs.memos[vKey] || '';
        const sel = selectable && ui.selectedVerses.has(vKey);
        return `
          ${heading ? `<div class="verse-heading">${escapeHtml(heading)}</div>` : ''}
          <div class="verse-row ${hl ? 'hl-' + hl : ''} ${sel ? 'selected' : ''}" data-vkey="${vKey}">
            <span class="verse-num">${num}</span>
            <div class="verse-text">
              ${escapeHtml(text)}
              ${memo ? `<span class="verse-memo-badge">📝 ${escapeHtml(memo)}</span>` : ''}
            </div>
          </div>`;
      })
      .join('');
  }

  function bindVerseClicks(container) {
    container.querySelectorAll('.verse-row').forEach((row) => {
      row.addEventListener('click', () => {
        const k = row.dataset.vkey;
        if (ui.selectedVerses.has(k)) ui.selectedVerses.delete(k);
        else ui.selectedVerses.add(k);
        row.classList.toggle('selected', ui.selectedVerses.has(k));
        updateVerseActionBar();
      });
    });
  }

  function updateVerseActionBar() {
    if (ui.selectedVerses.size === 0) {
      elVerseBar.classList.add('hidden');
      return;
    }
    elVerseBar.classList.remove('hidden');
    elVerseBar.innerHTML = `
      <span style="font-size:12px;font-weight:700;color:var(--brand);padding-left:4px">${ui.selectedVerses.size}절</span>
      <div style="display:flex;gap:5px;flex-wrap:wrap">
        <button class="vact-btn" data-act="hl-yellow" style="background:#FFF2A6;color:#4A3B00">노랑</button>
        <button class="vact-btn" data-act="hl-mint" style="background:#C8F0DF;color:#004D30">민트</button>
        <button class="vact-btn" data-act="hl-clear">지움</button>
        <button class="vact-btn" data-act="memo">메모</button>
        <button class="vact-btn" data-act="copy">복사</button>
        <button class="vact-btn" data-act="close">✕</button>
      </div>`;

    elVerseBar.querySelectorAll('.vact-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.act;
        const keys = Array.from(ui.selectedVerses);
        if (act === 'hl-yellow' || act === 'hl-mint') {
          const color = act.replace('hl-', '');
          keys.forEach((k) => (prefs.highlights[k] = color));
          savePrefs();
          ui.selectedVerses.clear();
          updateVerseActionBar();
          renderAll();
          showToast('형광펜이 저장되었습니다');
        } else if (act === 'hl-clear') {
          keys.forEach((k) => delete prefs.highlights[k]);
          savePrefs();
          ui.selectedVerses.clear();
          updateVerseActionBar();
          renderAll();
          showToast('형광펜을 지웠습니다');
        } else if (act === 'memo') {
          const firstKey = keys[0];
          const cur = prefs.memos[firstKey] || '';
          const txt = prompt('말씀 메모를 입력하세요 (비우면 삭제):', cur);
          if (txt !== null) {
            if (txt.trim()) prefs.memos[firstKey] = txt.trim();
            else delete prefs.memos[firstKey];
            savePrefs();
            ui.selectedVerses.clear();
            updateVerseActionBar();
            renderAll();
            showToast(txt.trim() ? '메모가 저장되었습니다' : '메모를 삭제했습니다');
          }
        } else if (act === 'copy') {
          const lines = keys.map((k) => {
            const [chapKey, vNum] = k.split(':');
            const [bk, ch] = chapKey.split('_');
            const bName = BOOK_MAP[bk]?.name || bk;
            const vObj = (data.bible?.[chapKey] || []).find((x) => x[0] === Number(vNum));
            return vObj ? `${bName} ${ch}:${vNum} ${vObj[1]}` : '';
          }).filter(Boolean);
          const text = lines.join('\n');
          if (navigator.clipboard) navigator.clipboard.writeText(text);
          ui.selectedVerses.clear();
          updateVerseActionBar();
          renderAll();
          showToast('선택한 말씀을 복사했습니다');
        } else if (act === 'close') {
          ui.selectedVerses.clear();
          updateVerseActionBar();
          renderAll();
        }
      });
    });
  }

  // ==================== TAB 1: 통독 ====================
  async function renderReadingTab() {
    elTopbar.innerHTML = `
      <div class="topbar-inner">
        <div class="topbar-title">365일 성경통독</div>
        <div class="topbar-actions">
          ${prefs.youtubeEnabled ? `<button class="topbar-pill ${ui.readingShowYt ? 'active' : ''}" id="btn-reading-yt">${ui.readingShowYt ? '영상 숨기기' : '▶ 말씀 듣기'}</button>` : ''}
          <button class="topbar-pill" id="btn-reading-cal">${SVG.cal} 달력</button>
        </div>
      </div>`;

    const [plan, bible] = await Promise.all([ensureReadingPlan(), ensureBible()]);
    const days = plan.days || [];
    let dayIdx = days.findIndex((d) => d.md === ui.readingMd);
    if (dayIdx < 0) dayIdx = 0;
    const dayObj = days[dayIdx];
    const doneCount = Object.values(prefs.completedDays || {}).filter(Boolean).length;
    const pct = ((doneCount / Math.max(days.length, 1)) * 100).toFixed(1);
    const isChecked = !!prefs.completedDays[dayObj.md];
    const chaps = dayObj.chapters || [];
    if (ui.readingChapIdx >= chaps.length) ui.readingChapIdx = 0;
    const curChap = chaps[ui.readingChapIdx];
    const rawVerses = curChap ? bible[curChap.key] || [] : [];
    const verses = curChap ? filterVersesByRange(rawVerses, curChap.verseRange) : [];

    elMain.innerHTML = `
      <div class="reading-hero">
        <div class="reading-date-row">
          <div class="reading-date-nav">
            <button class="circle-nav-btn" id="btn-day-prev" aria-label="이전 날짜">‹</button>
            <span class="reading-date-label" id="lbl-day-cal">${escapeHtml(dayObj.dateLabel)}</span>
            <button class="circle-nav-btn" id="btn-day-next" aria-label="다음 날짜">›</button>
          </div>
          ${dayObj.md !== todayMd ? `<button class="soft-pill-btn" id="btn-go-today" style="height:28px;font-size:12px">오늘</button>` : `<span style="font-size:12px;font-weight:700;color:var(--brand)">오늘</span>`}
        </div>
        <div class="reading-range">${escapeHtml(dayObj.rangeLabel)}</div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        <div class="progress-meta">
          <span>전체 통독 진행률</span>
          <strong>${doneCount} / ${days.length}일 (${pct}%)</strong>
        </div>
      </div>

      ${prefs.youtubeEnabled && ui.readingShowYt && dayObj.youtubeId ? `
        <div class="yt-embed-wrap">
          <iframe src="https://www.youtube.com/embed/${escapeHtml(dayObj.youtubeId)}?playsinline=1&rel=0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen></iframe>
        </div>` : ''}

      <div class="chip-row">
        ${chaps.map((c, i) => `<button class="chip ${i === ui.readingChapIdx ? 'active' : ''}" data-cidx="${i}">${escapeHtml(c.label)}${c.verseRange ? ' (' + escapeHtml(c.verseRange) + ')' : ''}</button>`).join('')}
      </div>

      <div class="card" style="padding:12px 10px">
        <div class="chapter-banner">
          <span>${escapeHtml(curChap ? curChap.full : '')}</span>
          <span style="font-size:12px;opacity:0.8">개역개정</span>
        </div>
        <div id="reading-verses">${renderVersesHtml(curChap ? curChap.key : '', verses, true)}</div>
        <button class="check-complete-btn ${isChecked ? 'checked' : ''}" id="btn-check-day">
          ${isChecked ? '✓ 오늘 통독 완료됨 (눌러서 취소)' : '✓ 이 날짜 통독 완료 체크'}
        </button>
      </div>`;

    bindVerseClicks(elMain);

    document.getElementById('btn-reading-yt')?.addEventListener('click', () => {
      ui.readingShowYt = !ui.readingShowYt;
      renderReadingTab();
    });
    document.getElementById('btn-reading-cal')?.addEventListener('click', () => openCalendarSheet(days));
    document.getElementById('lbl-day-cal')?.addEventListener('click', () => openCalendarSheet(days));
    document.getElementById('btn-day-prev')?.addEventListener('click', () => {
      const prev = (dayIdx - 1 + days.length) % days.length;
      ui.readingMd = days[prev].md;
      ui.readingChapIdx = 0;
      renderReadingTab();
      elMain.scrollTop = 0;
    });
    document.getElementById('btn-day-next')?.addEventListener('click', () => {
      const next = (dayIdx + 1) % days.length;
      ui.readingMd = days[next].md;
      ui.readingChapIdx = 0;
      renderReadingTab();
      elMain.scrollTop = 0;
    });
    document.getElementById('btn-go-today')?.addEventListener('click', () => {
      ui.readingMd = todayMd;
      ui.readingChapIdx = 0;
      renderReadingTab();
      elMain.scrollTop = 0;
    });
    elMain.querySelectorAll('.chip').forEach((ch) => {
      ch.addEventListener('click', () => {
        ui.readingChapIdx = Number(ch.dataset.cidx);
        renderReadingTab();
        elMain.scrollTop = 0;
      });
    });
    document.getElementById('btn-check-day')?.addEventListener('click', async () => {
      const nextVal = !prefs.completedDays[dayObj.md];
      if (nextVal) prefs.completedDays[dayObj.md] = true;
      else delete prefs.completedDays[dayObj.md];
      savePrefs();
      renderReadingTab();
      if ((prefs.memberName || '').trim()) {
        const ok = await syncCheckToSheet(dayObj.md, dayObj.dateLabel, nextVal);
        showToast(nextVal
          ? (ok ? `${dayObj.dateLabel} 통독 완료 · 교회 출석표 전송됨` : `${dayObj.dateLabel} 완료 (오프라인 저장 · 연결 시 자동 전송)`)
          : `${dayObj.dateLabel} 체크 해제됨`);
      } else {
        showToast(nextVal ? `${dayObj.dateLabel} 통독 완료!` : `${dayObj.dateLabel} 체크 해제됨`);
      }
    });
  }

  // ==================== TAB 2: 성경 ====================
  async function renderBibleTab() {
    const book = BOOK_MAP[ui.bibleBook] || BOOK_MAP['창'];
    const chKey = `${book.abbr}_${ui.bibleChap}`;

    elTopbar.innerHTML = `
      <div class="topbar-inner">
        <div style="display:flex;align-items:center;gap:6px;min-width:0">
          <span class="topbar-pill mint" style="cursor:default">개역개정</span>
          <button class="topbar-pill active" id="btn-pick-book">${escapeHtml(book.name)} ${ui.bibleChap}장 ▾</button>
        </div>
        <div class="topbar-actions">
          <button class="topbar-icon-btn" id="btn-bible-search" aria-label="성경 검색">${SVG.search}</button>
        </div>
      </div>`;

    const bible = await ensureBible();
    const verses = bible[chKey] || [];

    elMain.innerHTML = `
      <div class="card" style="padding:12px 10px">
        <div class="chapter-banner">
          <span>${escapeHtml(book.name)} ${ui.bibleChap}장</span>
          <span style="font-size:12px;opacity:0.8">${verses.length}절</span>
        </div>
        <div>${renderVersesHtml(chKey, verses, true)}</div>
        <div class="chapter-nav-bar">
          <button class="nav-btn" id="btn-ch-prev" ${book.idx === 0 && ui.bibleChap === 1 ? 'disabled' : ''}>‹ 이전 장</button>
          <button class="nav-btn" id="btn-ch-next" ${book.idx === BOOKS.length - 1 && ui.bibleChap === book.chapters ? 'disabled' : ''}>다음 장 ›</button>
        </div>
      </div>`;

    bindVerseClicks(elMain);

    document.getElementById('btn-pick-book')?.addEventListener('click', () => openBookPickerSheet());
    document.getElementById('btn-bible-search')?.addEventListener('click', () => openBibleSearchSheet());
    document.getElementById('btn-ch-prev')?.addEventListener('click', () => {
      if (ui.bibleChap > 1) {
        ui.bibleChap--;
      } else if (book.idx > 0) {
        const pb = BOOKS[book.idx - 1];
        ui.bibleBook = pb[0];
        ui.bibleChap = pb[2];
      }
      prefs.lastBook = ui.bibleBook;
      prefs.lastChapter = ui.bibleChap;
      savePrefs();
      ui.selectedVerses.clear();
      updateVerseActionBar();
      renderBibleTab();
      elMain.scrollTop = 0;
    });
    document.getElementById('btn-ch-next')?.addEventListener('click', () => {
      if (ui.bibleChap < book.chapters) {
        ui.bibleChap++;
      } else if (book.idx < BOOKS.length - 1) {
        const nb = BOOKS[book.idx + 1];
        ui.bibleBook = nb[0];
        ui.bibleChap = 1;
      }
      prefs.lastBook = ui.bibleBook;
      prefs.lastChapter = ui.bibleChap;
      savePrefs();
      ui.selectedVerses.clear();
      updateVerseActionBar();
      renderBibleTab();
      elMain.scrollTop = 0;
    });
  }

  // ==================== TAB 3: 찬송 + 교독 ====================
  function formatHymnLyrics(raw) {
    const text = String(raw || '').trim();
    // Split chorus (후렴) if present so it renders cleanly at the bottom
    const chorusMatch = text.match(/(후렴[\s\S]*)$/);
    let body = chorusMatch ? text.slice(0, chorusMatch.index).trim() : text;
    let chorus = chorusMatch ? chorusMatch[1].replace(/^후렴\s*[:.)]?\s*/, '').trim() : '';
    // Put line breaks before stanza numbers like "2.", "3.", "4."
    body = body.replace(/\s+(?=[2-9]\.)/g, '\n\n');
    return { body, chorus };
  }

  async function renderHymnTab() {
    const isDetail = (ui.hymnSubTab === 'hymn' && ui.selectedHymn) || (ui.hymnSubTab === 'gyodok' && ui.selectedGyodok);

    elTopbar.innerHTML = `
      <div class="topbar-inner">
        <div class="topbar-title">${isDetail ? `<span id="btn-back-list" style="cursor:pointer">‹ 목록</span>` : '찬송 · 교독'}</div>
        <div class="topbar-actions">
          <button class="topbar-pill ${ui.hymnSubTab === 'hymn' ? 'active' : ''}" id="btn-sub-hymn">새찬송가</button>
          <button class="topbar-pill ${ui.hymnSubTab === 'gyodok' ? 'active' : ''}" id="btn-sub-gyodok">교독문</button>
        </div>
      </div>`;

    document.getElementById('btn-sub-hymn')?.addEventListener('click', () => {
      ui.hymnSubTab = 'hymn';
      ui.selectedGyodok = null;
      renderHymnTab();
    });
    document.getElementById('btn-sub-gyodok')?.addEventListener('click', () => {
      ui.hymnSubTab = 'gyodok';
      ui.selectedHymn = null;
      renderHymnTab();
    });
    document.getElementById('btn-back-list')?.addEventListener('click', () => {
      ui.selectedHymn = null;
      ui.selectedGyodok = null;
      renderHymnTab();
    });

    if (ui.hymnSubTab === 'hymn') {
      const hymns = await ensureHymns();
      if (ui.selectedHymn) {
        const h = ui.selectedHymn;
        const { body, chorus } = formatHymnLyrics(h.l);
        elMain.innerHTML = `
          <div class="card">
            <div class="chapter-banner" style="margin-top:0">
              <span>${h.n}장. ${escapeHtml(h.t)}</span>
            </div>
            <div class="hymn-stanza">${escapeHtml(body)}</div>
            ${chorus ? `<div class="hymn-chorus"><div class="hymn-chorus-label">후렴</div><div class="hymn-stanza" style="margin-bottom:0">${escapeHtml(chorus)}</div></div>` : ''}
            <div class="chapter-nav-bar">
              <button class="nav-btn" id="btn-hymn-prev" ${h.n <= 1 ? 'disabled' : ''}>‹ ${h.n - 1}장</button>
              <button class="nav-btn" id="btn-hymn-next" ${h.n >= hymns.length ? 'disabled' : ''}>${h.n + 1}장 ›</button>
            </div>
          </div>`;
        document.getElementById('btn-hymn-prev')?.addEventListener('click', () => {
          ui.selectedHymn = hymns.find((x) => x.n === h.n - 1) || h;
          renderHymnTab();
          elMain.scrollTop = 0;
        });
        document.getElementById('btn-hymn-next')?.addEventListener('click', () => {
          ui.selectedHymn = hymns.find((x) => x.n === h.n + 1) || h;
          renderHymnTab();
          elMain.scrollTop = 0;
        });
        return;
      }

      const q = ui.hymnQuery.trim().toLowerCase();
      const filtered = q
        ? hymns.filter((h) => String(h.n) === q || h.t.toLowerCase().includes(q) || h.l.toLowerCase().includes(q)).slice(0, 80)
        : hymns.slice(0, 80);

      elMain.innerHTML = `
        <div class="search-box">
          ${SVG.search}
          <input id="hymn-search-input" type="search" placeholder="찬송가 장수, 제목, 가사 검색 (1~645)" value="${escapeHtml(ui.hymnQuery)}" />
        </div>
        <div id="hymn-list">
          ${filtered.map((h) => `<div class="list-item" data-hnum="${h.n}"><span class="list-num">${h.n}장</span><span class="list-title">${escapeHtml(h.t)}</span></div>`).join('')}
          ${!q ? `<div class="footer-credit">총 645장 수록 · 장수나 제목을 검색해 바로 찾아보세요</div>` : ''}
        </div>`;

      const inp = document.getElementById('hymn-search-input');
      inp?.addEventListener('input', (e) => {
        ui.hymnQuery = e.target.value;
        const nq = ui.hymnQuery.trim().toLowerCase();
        const res = nq
          ? hymns.filter((h) => String(h.n) === nq || h.t.toLowerCase().includes(nq) || h.l.toLowerCase().includes(nq)).slice(0, 80)
          : hymns.slice(0, 80);
        const listEl = document.getElementById('hymn-list');
        listEl.innerHTML = res.map((h) => `<div class="list-item" data-hnum="${h.n}"><span class="list-num">${h.n}장</span><span class="list-title">${escapeHtml(h.t)}</span></div>`).join('');
        listEl.querySelectorAll('.list-item').forEach((it) => {
          it.addEventListener('click', () => {
            ui.selectedHymn = hymns.find((x) => x.n === Number(it.dataset.hnum));
            renderHymnTab();
            elMain.scrollTop = 0;
          });
        });
      });
      elMain.querySelectorAll('.list-item').forEach((it) => {
        it.addEventListener('click', () => {
          ui.selectedHymn = hymns.find((x) => x.n === Number(it.dataset.hnum));
          renderHymnTab();
          elMain.scrollTop = 0;
        });
      });
    } else {
      const gyodok = await ensureGyodok();
      if (ui.selectedGyodok) {
        const g = ui.selectedGyodok;
        elMain.innerHTML = `
          <div class="card">
            <div class="chapter-banner" style="margin-top:0">
              <span>${g.n}번. ${escapeHtml(g.t)}</span>
            </div>
            ${g.ls.map(([role, text]) => {
              const cls = role.includes('회중') ? 'role-cong' : role.includes('다같이') ? 'role-all' : '';
              return `<div class="gyodok-line ${cls}"><span class="gyodok-role">${escapeHtml(role)}</span><div class="gyodok-text">${escapeHtml(text)}</div></div>`;
            }).join('')}
            <div class="chapter-nav-bar">
              <button class="nav-btn" id="btn-gyo-prev" ${g.n <= 1 ? 'disabled' : ''}>‹ ${g.n - 1}번</button>
              <button class="nav-btn" id="btn-gyo-next" ${g.n >= gyodok.length ? 'disabled' : ''}>${g.n + 1}번 ›</button>
            </div>
          </div>`;
        document.getElementById('btn-gyo-prev')?.addEventListener('click', () => {
          ui.selectedGyodok = gyodok.find((x) => x.n === g.n - 1) || g;
          renderHymnTab();
          elMain.scrollTop = 0;
        });
        document.getElementById('btn-gyo-next')?.addEventListener('click', () => {
          ui.selectedGyodok = gyodok.find((x) => x.n === g.n + 1) || g;
          renderHymnTab();
          elMain.scrollTop = 0;
        });
        return;
      }

      const q = ui.hymnQuery.trim().toLowerCase();
      const filtered = q
        ? gyodok.filter((g) => String(g.n) === q || g.t.toLowerCase().includes(q))
        : gyodok;

      elMain.innerHTML = `
        <div class="search-box">
          ${SVG.search}
          <input id="gyo-search-input" type="search" placeholder="교독문 번호, 제목 검색 (1~137)" value="${escapeHtml(ui.hymnQuery)}" />
        </div>
        <div id="gyo-list">
          ${filtered.map((g) => `<div class="list-item" data-gnum="${g.n}"><span class="list-num">${g.n}번</span><span class="list-title">${escapeHtml(g.t)}</span></div>`).join('')}
        </div>`;

      const inp = document.getElementById('gyo-search-input');
      inp?.addEventListener('input', (e) => {
        ui.hymnQuery = e.target.value;
        const nq = ui.hymnQuery.trim().toLowerCase();
        const res = nq ? gyodok.filter((g) => String(g.n) === nq || g.t.toLowerCase().includes(nq)) : gyodok;
        const listEl = document.getElementById('gyo-list');
        listEl.innerHTML = res.map((g) => `<div class="list-item" data-gnum="${g.n}"><span class="list-num">${g.n}번</span><span class="list-title">${escapeHtml(g.t)}</span></div>`).join('');
        listEl.querySelectorAll('.list-item').forEach((it) => {
          it.addEventListener('click', () => {
            ui.selectedGyodok = gyodok.find((x) => x.n === Number(it.dataset.gnum));
            renderHymnTab();
            elMain.scrollTop = 0;
          });
        });
      });
      elMain.querySelectorAll('.list-item').forEach((it) => {
        it.addEventListener('click', () => {
          ui.selectedGyodok = gyodok.find((x) => x.n === Number(it.dataset.gnum));
          renderHymnTab();
          elMain.scrollTop = 0;
        });
      });
    }
  }

  // ==================== TAB 4: 설교 (서해중앙교회) ====================
  async function renderSermonTab() {
    elTopbar.innerHTML = `
      <div class="topbar-inner">
        <div class="topbar-title">서해중앙교회</div>
        <div class="topbar-actions">
          <button class="topbar-pill ${ui.sermonSubTab === 'shorts' ? 'active' : ''}" id="btn-sermon-shorts">1분 말씀</button>
          <button class="topbar-pill ${ui.sermonSubTab === 'sermon' ? 'active' : ''}" id="btn-sermon-full">설교</button>
        </div>
      </div>`;

    document.getElementById('btn-sermon-shorts')?.addEventListener('click', () => {
      ui.sermonSubTab = 'shorts';
      ui.playingVideoId = null;
      renderSermonTab();
    });
    document.getElementById('btn-sermon-full')?.addEventListener('click', () => {
      ui.sermonSubTab = 'sermon';
      ui.playingVideoId = null;
      renderSermonTab();
    });

    const feed = await ensureSermons();
    const allItems = feed.items || [];
    const list = ui.sermonSubTab === 'shorts'
      ? allItems.filter((x) => x.isShort)
      : allItems.filter((x) => !x.isShort);

    if (!list.length) {
      elMain.innerHTML = `
        <div class="card" style="text-align:center;padding:28px 16px">
          <p style="margin:0 0 14px;color:var(--text-sub)">표시할 영상이 없습니다.</p>
          <a href="${CHANNEL_URL}" target="_blank" rel="noopener" class="check-complete-btn" style="text-decoration:none">서해중앙교회 유튜브 바로가기</a>
        </div>`;
      return;
    }

    if (ui.sermonSubTab === 'shorts') {
      elMain.innerHTML = list.map((v, idx) => {
        if (ui.playingVideoId === v.videoId) {
          return `
            <div class="shorts-card">
              <iframe src="https://www.youtube.com/embed/${escapeHtml(v.videoId)}?autoplay=1&playsinline=1&rel=0"
                style="width:100%;height:100%;border:0" allow="autoplay; encrypted-media" allowfullscreen></iframe>
            </div>`;
        }
        return `
          <div class="shorts-card" data-vid="${escapeHtml(v.videoId)}">
            <img src="${escapeHtml(v.thumbnailUrl)}" alt="${escapeHtml(v.title)}" loading="lazy" />
            <div class="shorts-overlay">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="shorts-badge">1분 말씀</span>
                <span style="font-size:12px;color:#fff;background:rgba(0,0,0,0.45);padding:3px 9px;border-radius:999px">${idx + 1} / ${list.length}</span>
              </div>
              <button class="play-circle" aria-label="재생">${SVG.play}</button>
              <div>
                <div style="color:#fff;font-size:16px;font-weight:700;line-height:1.35;margin-bottom:4px">${escapeHtml(v.title)}</div>
                <div style="color:rgba(255,255,255,0.8);font-size:12px">서해중앙교회 · ${escapeHtml(v.publishedDate)}</div>
              </div>
            </div>
          </div>`;
      }).join('');
    } else {
      elMain.innerHTML = list.map((v) => {
        if (ui.playingVideoId === v.videoId) {
          return `
            <div class="sermon-card">
              <div class="sermon-thumb">
                <iframe src="https://www.youtube.com/embed/${escapeHtml(v.videoId)}?autoplay=1&playsinline=1&rel=0"
                  style="width:100%;height:100%;border:0" allow="autoplay; encrypted-media" allowfullscreen></iframe>
              </div>
              <div class="sermon-info">
                <div class="sermon-title">${escapeHtml(v.title)}</div>
                <div class="sermon-meta">서해중앙교회 · ${escapeHtml(v.publishedDate)}</div>
              </div>
            </div>`;
        }
        return `
          <div class="sermon-card" data-vid="${escapeHtml(v.videoId)}">
            <div class="sermon-thumb">
              <img src="${escapeHtml(v.thumbnailUrl)}" alt="${escapeHtml(v.title)}" loading="lazy" />
              <button class="play-circle" style="width:52px;height:52px" aria-label="재생">${SVG.play}</button>
            </div>
            <div class="sermon-info">
              <div class="sermon-title">${escapeHtml(v.title)}</div>
              <div class="sermon-meta">서해중앙교회 · ${escapeHtml(v.publishedDate)}</div>
            </div>
          </div>`;
      }).join('');
    }

    elMain.querySelectorAll('[data-vid]').forEach((card) => {
      card.addEventListener('click', () => {
        ui.playingVideoId = card.dataset.vid;
        renderSermonTab();
      });
    });
  }

  // ==================== SHARED DISPLAY SETTINGS HTML ====================
  function buildDisplaySettingsHtml(prefix) {
    const sizeLabel = prefs.fontSize <= 16 ? '작게' : prefs.fontSize <= 20 ? '보통' : prefs.fontSize <= 24 ? '크게' : '아주 크게';
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <div>
          <div class="setting-label">본문 글자 크기 (노약자 확대 지원)</div>
          <div class="setting-sub">${sizeLabel} (${prefs.fontSize}pt)</div>
        </div>
        <div class="pill-btn-group">
          <button class="soft-pill-btn" id="${prefix}-fs-minus">Aa −</button>
          <button class="soft-pill-btn" id="${prefix}-fs-plus">Aa +</button>
        </div>
      </div>
      <input type="range" class="range-slider" id="${prefix}-fs-slider" min="14" max="32" step="2" value="${prefs.fontSize}" />
      <div class="preview-verse">태초에 하나님이 천지를 창조하시니라</div>

      <div class="setting-row">
        <div>
          <div class="setting-label">화면 배율</div>
          <div class="setting-sub">${prefs.uiScalePercent}% ${prefs.uiScalePercent === 100 ? '(기본)' : ''}</div>
        </div>
        <div class="pill-btn-group">
          <button class="soft-pill-btn" id="${prefix}-sc-minus">−</button>
          <button class="soft-pill-btn value-pill" id="${prefix}-sc-reset">${prefs.uiScalePercent}%</button>
          <button class="soft-pill-btn" id="${prefix}-sc-plus">+</button>
        </div>
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-label">Pretendard 글자 굵기</div>
          <div class="setting-sub">${prefs.fontBold ? 'Pretendard Medium (굵게)' : 'Pretendard Light (보통)'}</div>
        </div>
        <button class="pill-switch ${prefs.fontBold ? 'on' : ''}" id="${prefix}-bold-toggle" aria-label="글자 굵기 전환">
          <span class="knob">${prefs.fontBold ? 'M' : 'L'}</span>
        </button>
      </div>

      <div class="setting-row">
        <div>
          <div class="setting-label">다크 모드</div>
          <div class="setting-sub">${prefs.darkMode ? '켜짐' : '꺼짐'}</div>
        </div>
        <button class="pill-switch ${prefs.darkMode ? 'on' : ''}" id="${prefix}-dark-toggle" aria-label="다크 모드 전환">
          <span class="knob">${prefs.darkMode ? '☾' : '☀'}</span>
        </button>
      </div>`;
  }

  function bindDisplaySettings(prefix, onChange) {
    const updateFs = (v) => {
      prefs.fontSize = Math.max(14, Math.min(32, v));
      savePrefs();
      applyThemeAndScale();
      onChange();
    };
    const updateSc = (v) => {
      prefs.uiScalePercent = Math.max(90, Math.min(130, v));
      savePrefs();
      applyThemeAndScale();
      onChange();
    };

    document.getElementById(`${prefix}-fs-minus`)?.addEventListener('click', () => updateFs(prefs.fontSize - 2));
    document.getElementById(`${prefix}-fs-plus`)?.addEventListener('click', () => updateFs(prefs.fontSize + 2));
    document.getElementById(`${prefix}-fs-slider`)?.addEventListener('input', (e) => updateFs(Number(e.target.value)));

    document.getElementById(`${prefix}-sc-minus`)?.addEventListener('click', () => updateSc(prefs.uiScalePercent - 5));
    document.getElementById(`${prefix}-sc-plus`)?.addEventListener('click', () => updateSc(prefs.uiScalePercent + 5));
    document.getElementById(`${prefix}-sc-reset`)?.addEventListener('click', () => updateSc(100));

    document.getElementById(`${prefix}-bold-toggle`)?.addEventListener('click', () => {
      prefs.fontBold = !prefs.fontBold;
      savePrefs();
      applyThemeAndScale();
      onChange();
    });
    document.getElementById(`${prefix}-dark-toggle`)?.addEventListener('click', () => {
      prefs.darkMode = !prefs.darkMode;
      savePrefs();
      applyThemeAndScale();
      onChange();
    });
  }

  // ==================== TAB 5: 설정 ====================
  function renderSettingsTab() {
    elTopbar.innerHTML = `
      <div class="topbar-inner">
        <div class="topbar-title">설정</div>
        <div class="topbar-actions">
          <button class="topbar-icon-btn" id="btn-help" aria-label="홈 화면 추가 및 도움말">${SVG.help}</button>
        </div>
      </div>`;

    const pendingCount = Object.keys(prefs.pendingSync || {}).length;

    elMain.innerHTML = `
      <div class="card">
        <h3 class="card-title">화면 · 읽기 설정</h3>
        ${buildDisplaySettingsHtml('set')}
      </div>

      <div class="card">
        <h3 class="card-title">유튜브 기능 설정</h3>
        <div class="setting-row">
          <div>
            <div class="setting-label">유튜브 기능 사용</div>
            <div class="setting-desc">끄면 하단 '설교' 탭과 통독 화면의 유튜브 버튼이 숨겨집니다.</div>
          </div>
          <button class="pill-switch ${prefs.youtubeEnabled ? 'on' : ''}" id="btn-yt-master">
            <span class="knob">${prefs.youtubeEnabled ? '▶' : '✕'}</span>
          </button>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">교회 통독 출석표 자동 보고</h3>
        <div class="setting-desc" style="margin-bottom:8px">성도 이름을 입력해 두면 통독 완료 체크 시 서해중앙교회 출석표(구글 시트)에 자동 기록됩니다.</div>
        <input type="text" class="text-input" id="inp-member-name" placeholder="성도 이름 입력 (예: 홍길동)" value="${escapeHtml(prefs.memberName)}" />
        <div style="display:flex;gap:8px;margin-top:6px">
          <button class="soft-pill-btn" id="btn-save-name" style="flex:1;background:var(--brand);color:#fff;border-color:var(--brand)">이름 저장</button>
          <button class="soft-pill-btn" id="btn-retry-sync" style="flex:1">미전송 동기화 (${pendingCount})</button>
        </div>
        ${prefs.lastSyncLabel ? `<div class="setting-sub" style="margin-top:8px">마지막 동기화: ${escapeHtml(prefs.lastSyncLabel)}</div>` : ''}
      </div>

      <div class="card">
        <h3 class="card-title">통독 기록 백업 · 복원</h3>
        <div class="setting-desc" style="margin-bottom:10px">아이폰 Safari 캐시 초기화에 대비해 통독 체크·형광펜·메모를 파일로 보관할 수 있습니다.</div>
        <div style="display:flex;gap:8px">
          <button class="soft-pill-btn" id="btn-export-json" style="flex:1">백업 내보내기</button>
          <button class="soft-pill-btn" id="btn-import-json" style="flex:1">백업 불러오기</button>
          <input type="file" id="inp-import-file" accept=".json,application/json" style="display:none" />
        </div>
      </div>

      <div class="footer-credit">Crafted by Moonpard · PWA v1.0</div>`;

    bindDisplaySettings('set', () => renderSettingsTab());

    document.getElementById('btn-help')?.addEventListener('click', () => openHelpSheet());
    document.getElementById('btn-yt-master')?.addEventListener('click', () => {
      prefs.youtubeEnabled = !prefs.youtubeEnabled;
      savePrefs();
      renderDock();
      renderSettingsTab();
    });
    document.getElementById('btn-save-name')?.addEventListener('click', () => {
      prefs.memberName = document.getElementById('inp-member-name').value.trim();
      savePrefs();
      showToast(prefs.memberName ? `${prefs.memberName}님으로 저장되었습니다` : '이름을 비웠습니다');
      flushPendingSync();
    });
    document.getElementById('btn-retry-sync')?.addEventListener('click', async () => {
      if (!pendingCount) {
        showToast('미전송된 기록이 없습니다');
        return;
      }
      await flushPendingSync();
      renderSettingsTab();
    });
    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(prefs, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `seohae_bible_backup_${todayMd}.json`;
      a.click();
      showToast('백업 파일을 저장했습니다');
    });
    document.getElementById('btn-import-json')?.addEventListener('click', () => {
      document.getElementById('inp-import-file')?.click();
    });
    document.getElementById('inp-import-file')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          prefs = { ...defaultPrefs, ...parsed };
          savePrefs();
          applyThemeAndScale();
          renderAll();
          showToast('백업을 복원했습니다');
        } catch {
          showToast('올바른 백업 파일이 아닙니다');
        }
      };
      reader.readAsText(file);
    });
  }

  // ==================== BOTTOM SHEETS ====================
  function openSheet(html) {
    elSheetBody.innerHTML = `<div class="sheet-handle"></div>${html}`;
    elSheetBg.classList.remove('hidden');
  }
  function closeSheet() {
    elSheetBg.classList.add('hidden');
  }
  elSheetBg.addEventListener('click', (e) => {
    if (e.target === elSheetBg) closeSheet();
  });

  function openQuickDisplaySheet() {
    openSheet(`
      <div class="sheet-header">
        <span class="sheet-title">화면 · 읽기 설정</span>
        <button class="soft-pill-btn" id="sheet-close" style="height:30px">닫기</button>
      </div>
      ${buildDisplaySettingsHtml('qds')}`);
    document.getElementById('sheet-close')?.addEventListener('click', closeSheet);
    bindDisplaySettings('qds', () => {
      openQuickDisplaySheet();
      if (ui.tab === 'settings') renderSettingsTab();
    });
  }

  function openBookPickerSheet() {
    let testament = BOOK_MAP[ui.bibleBook]?.nt || 0;
    let pickingChapFor = null;

    const draw = () => {
      if (pickingChapFor) {
        const b = BOOK_MAP[pickingChapFor];
        openSheet(`
          <div class="sheet-header">
            <span class="sheet-title">${escapeHtml(b.name)} 장 선택</span>
            <button class="soft-pill-btn" id="bp-back" style="height:30px">책 목록</button>
          </div>
          <div class="picker-grid cols-5">
            ${Array.from({ length: b.chapters }, (_, i) => i + 1)
              .map((c) => `<button class="picker-cell ${b.abbr === ui.bibleBook && c === ui.bibleChap ? 'active' : ''}" data-c="${c}">${c}</button>`)
              .join('')}
          </div>`);
        document.getElementById('bp-back')?.addEventListener('click', () => {
          pickingChapFor = null;
          draw();
        });
        elSheetBody.querySelectorAll('[data-c]').forEach((btn) => {
          btn.addEventListener('click', () => {
            ui.bibleBook = b.abbr;
            ui.bibleChap = Number(btn.dataset.c);
            prefs.lastBook = ui.bibleBook;
            prefs.lastChapter = ui.bibleChap;
            savePrefs();
            closeSheet();
            renderBibleTab();
            elMain.scrollTop = 0;
          });
        });
        return;
      }

      const list = BOOKS.filter((b) => b[3] === testament);
      openSheet(`
        <div class="sheet-header">
          <div class="pill-btn-group">
            <button class="soft-pill-btn ${testament === 0 ? 'value-pill' : ''}" id="bp-ot">구약 (39)</button>
            <button class="soft-pill-btn ${testament === 1 ? 'value-pill' : ''}" id="bp-nt">신약 (27)</button>
          </div>
          <button class="soft-pill-btn" id="sheet-close" style="height:30px">닫기</button>
        </div>
        <div class="picker-grid">
          ${list.map((b) => `<button class="picker-cell ${b[0] === ui.bibleBook ? 'active' : ''}" data-bk="${b[0]}">${escapeHtml(b[1])}</button>`).join('')}
        </div>`);
      document.getElementById('sheet-close')?.addEventListener('click', closeSheet);
      document.getElementById('bp-ot')?.addEventListener('click', () => { testament = 0; draw(); });
      document.getElementById('bp-nt')?.addEventListener('click', () => { testament = 1; draw(); });
      elSheetBody.querySelectorAll('[data-bk]').forEach((btn) => {
        btn.addEventListener('click', () => {
          pickingChapFor = btn.dataset.bk;
          draw();
        });
      });
    };
    draw();
  }

  function openBibleSearchSheet() {
    openSheet(`
      <div class="sheet-header">
        <span class="sheet-title">성경 본문 검색 (개역개정)</span>
        <button class="soft-pill-btn" id="sheet-close" style="height:30px">닫기</button>
      </div>
      <div class="search-box">
        ${SVG.search}
        <input id="bs-input" type="search" placeholder="단어 입력 (2글자 이상, 예: 사랑, 여호와)" />
      </div>
      <div id="bs-results" style="max-height:52vh;overflow-y:auto"></div>`);

    document.getElementById('sheet-close')?.addEventListener('click', closeSheet);
    const inp = document.getElementById('bs-input');
    const out = document.getElementById('bs-results');
    inp?.focus();
    inp?.addEventListener('input', async (e) => {
      const q = e.target.value.trim();
      if (q.length < 2) {
        out.innerHTML = `<div style="text-align:center;color:var(--text-muted);padding:16px">2글자 이상 입력해 주세요.</div>`;
        return;
      }
      const bible = await ensureBible();
      const hits = [];
      for (const [chKey, verses] of Object.entries(bible)) {
        for (const v of verses) {
          if (v[1].includes(q)) {
            hits.push({ chKey, num: v[0], text: v[1] });
            if (hits.length >= 60) break;
          }
        }
        if (hits.length >= 60) break;
      }
      if (!hits.length) {
        out.innerHTML = `<div style="text-align:center;color:var(--text-muted);padding:16px">검색 결과가 없습니다.</div>`;
        return;
      }
      out.innerHTML = hits.map((h) => {
        const [bk, ch] = h.chKey.split('_');
        const bName = BOOK_MAP[bk]?.name || bk;
        return `
          <div class="list-item" data-bk="${bk}" data-ch="${ch}" style="flex-direction:column;align-items:flex-start;gap:4px">
            <strong style="font-size:13px;color:var(--brand)">${escapeHtml(bName)} ${ch}:${h.num}</strong>
            <span style="font-size:13.5px;color:var(--text);line-height:1.5">${escapeHtml(h.text)}</span>
          </div>`;
      }).join('');
      out.querySelectorAll('.list-item').forEach((it) => {
        it.addEventListener('click', () => {
          ui.bibleBook = it.dataset.bk;
          ui.bibleChap = Number(it.dataset.ch);
          prefs.lastBook = ui.bibleBook;
          prefs.lastChapter = ui.bibleChap;
          savePrefs();
          closeSheet();
          renderBibleTab();
          elMain.scrollTop = 0;
        });
      });
    });
  }

  function openCalendarSheet(days) {
    let curMonth = Number(ui.readingMd.split('-')[0]) || 1;
    const draw = () => {
      const mDays = days.filter((d) => d.month === curMonth);
      openSheet(`
        <div class="sheet-header">
          <div class="reading-date-nav">
            <button class="circle-nav-btn" id="cal-prev">‹</button>
            <span class="sheet-title">${curMonth}월 통독 달력</span>
            <button class="circle-nav-btn" id="cal-next">›</button>
          </div>
          <button class="soft-pill-btn" id="sheet-close" style="height:30px">닫기</button>
        </div>
        <div class="picker-grid cols-7">
          ${mDays.map((d) => {
            const isSel = d.md === ui.readingMd;
            const isDone = !!prefs.completedDays[d.md];
            return `<button class="picker-cell ${isSel ? 'active' : isDone ? 'done' : ''}" data-md="${d.md}">${d.day}${isDone ? '✓' : ''}</button>`;
          }).join('')}
        </div>`);
      document.getElementById('sheet-close')?.addEventListener('click', closeSheet);
      document.getElementById('cal-prev')?.addEventListener('click', () => { curMonth = curMonth === 1 ? 12 : curMonth - 1; draw(); });
      document.getElementById('cal-next')?.addEventListener('click', () => { curMonth = curMonth === 12 ? 1 : curMonth + 1; draw(); });
      elSheetBody.querySelectorAll('[data-md]').forEach((btn) => {
        btn.addEventListener('click', () => {
          ui.readingMd = btn.dataset.md;
          ui.readingChapIdx = 0;
          closeSheet();
          renderReadingTab();
          elMain.scrollTop = 0;
        });
      });
    };
    draw();
  }

  function openHelpSheet() {
    openSheet(`
      <div class="sheet-header">
        <span class="sheet-title">아이폰 · 맥북 설치 및 사용 안내</span>
        <button class="soft-pill-btn" id="sheet-close" style="height:30px">닫기</button>
      </div>
      <div style="font-size:14px;line-height:1.65;color:var(--text-sub)">
        <p><strong style="color:var(--text)">1. 아이폰 홈 화면에 앱처럼 추가</strong><br/>Safari 하단 <strong>공유 버튼(□↑)</strong> → <strong>홈 화면에 추가</strong>를 누르면 스타벅스 그린 아이콘으로 설치되어 전체 화면으로 실행됩니다.</p>
        <p><strong style="color:var(--text)">2. 맥북에서 앱처럼 쓰기</strong><br/>Safari 상단 메뉴 <strong>파일 → Dock에 추가</strong>를 누르면 독립된 맥 앱 창으로 바로 열 수 있습니다.</p>
        <p><strong style="color:var(--text)">3. 오프라인 지원</strong><br/>최초 1회 접속 후 개역개정 성경, 새찬송가 645장, 교독문 137편, 365일 통독표가 모두 오프라인으로 동작합니다.</p>
      </div>`);
    document.getElementById('sheet-close')?.addEventListener('click', closeSheet);
  }

  // Main Dispatcher
  async function renderAll() {
    applyThemeAndScale();
    renderDock();
    if (ui.tab === 'reading') await renderReadingTab();
    else if (ui.tab === 'bible') await renderBibleTab();
    else if (ui.tab === 'hymn') await renderHymnTab();
    else if (ui.tab === 'sermon') await renderSermonTab();
    else if (ui.tab === 'settings') renderSettingsTab();
  }

  // Service Worker registration
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  window.addEventListener('online', flushPendingSync);

  // Boot
  (async () => {
    applyThemeAndScale();
    try {
      await renderAll();
      flushPendingSync();
    } catch (err) {
      console.error(err);
      elMain.innerHTML = `<div class="card">데이터 로딩 오류: 로컬 서버(http://localhost:8080) 또는 GitHub Pages 주소로 접속해 주세요.</div>`;
    } finally {
      setTimeout(() => elSplash.classList.add('hidden'), 650);
    }
  })();
})();

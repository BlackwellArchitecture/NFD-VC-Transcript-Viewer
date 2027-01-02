// NFD VC Transcript Viewer - Application Logic
(function () {
  'use strict';

  const { parseTranscript } = window.TranscriptParser;
  const { getUserColor, getAvatarDataUri } = window.DiscordAvatar;

  const SOURCE_INFO = {
    nightfall: {
      label: 'Mr. Nightfall',
      icon: 'assets/mr-nightfall.webp',
      cls: 'source-nightfall'
    },
    quark: {
      label: 'Quark',
      icon: 'assets/quark.webp',
      cls: 'source-quark'
    },
    modmail: {
      label: 'ModMail',
      icon: 'assets/modmail.webp',
      cls: 'source-modmail'
    }
  };

  const VC_SPEAKER_SVG_20 = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M11.383 3.07904C11.009 2.92504 10.579 3.01004 10.293 3.29604L6 8.00204H3C2.45 8.00204 2 8.45304 2 9.00204V15.002C2 15.552 2.45 16.002 3 16.002H6L10.293 20.71C10.579 20.996 11.009 21.082 11.383 20.927C11.757 20.772 12 20.407 12 20.002V4.00204C12 3.59904 11.757 3.23204 11.383 3.07904ZM14 5.00195V7.00195C16.757 7.00195 19 9.24595 19 12.002C19 14.759 16.757 17.002 14 17.002V19.002C17.86 19.002 21 15.863 21 12.002C21 8.14295 17.86 5.00195 14 5.00195ZM14 9.00195C15.654 9.00195 17 10.349 17 12.002C17 13.657 15.654 15.002 14 15.002V13.002C14.551 13.002 15 12.553 15 12.002C15 11.451 14.551 11.002 14 11.002V9.00195Z"/></svg>`;
  const MODMAIL_ENVELOPE_SVG_20 = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>`;
  const MODMAIL_ENVELOPE_SVG_16 = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>`;
  const GHOST_COMMENT_AVATAR_SVG = `<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><rect width="40" height="40" rx="20" fill="#2b2d31"/><path d="M12 14.5C12 12.567 13.567 11 15.5 11h9C26.433 11 28 12.567 28 14.5v6c0 1.933-1.567 3.5-3.5 3.5h-6.2l-3.8 3.2c-.5.42-1.25.06-1.25-.6V24h-.25C12.75 24 12 22.6 12 20.5v-6z" fill="#6d747e" opacity="0.9"/><circle cx="16.2" cy="17.5" r="1.35" fill="#2b2d31"/><circle cx="20" cy="17.5" r="1.35" fill="#2b2d31"/><circle cx="23.8" cy="17.5" r="1.35" fill="#2b2d31"/></svg>`;

  function getSourceInfo(source) {
    return SOURCE_INFO[source] || SOURCE_INFO.nightfall;
  }

  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const TIMEZONE_OPTIONS = [
    { value: 'LOCAL', label: `Local (${detectedTz})` },
    { value: 'UTC', label: 'UTC (Original)' },
    { value: 'America/New_York', label: 'US Eastern (ET)' },
    { value: 'America/Chicago', label: 'US Central (CT)' },
    { value: 'America/Denver', label: 'US Mountain (MT)' },
    { value: 'America/Los_Angeles', label: 'US Pacific (PT)' },
    { value: 'America/Sao_Paulo', label: 'São Paulo (BRT)' },
    { value: 'Europe/London', label: 'London (GMT/BST)' },
    { value: 'Europe/Berlin', label: 'Central Europe (CET)' },
    { value: 'Asia/Dubai', label: 'Dubai (GST)' },
    { value: 'Asia/Kolkata', label: 'India (IST)' },
    { value: 'Asia/Singapore', label: 'Singapore / Manila (UTC+8)' },
    { value: 'Asia/Tokyo', label: 'Tokyo / Seoul (JST/KST)' },
    { value: 'Australia/Sydney', label: 'Sydney (AEST)' }
  ];

  // State
  const state = {
    transcripts: [], // [{ id, fileName, data, blobMap: Map<relPath, objectUrl> }]
    activeId: null,
    timezone: localStorage.getItem('nfd_tz') || 'LOCAL',
    hour12: localStorage.getItem('nfd_hour12') !== 'false',
    detailedTimestamps: localStorage.getItem('nfd_detailed_ts') === 'true',
    pfpStyle: localStorage.getItem('nfd_pfp_style') || 'shapes',
    showSystem: true,
    showDeleted: true,
    showComments: true,
    showMembers: true,
    searchQuery: '',
    filterUserId: null
  };

  // DOM refs
  const el = {
    sidebarLeft: document.getElementById('sidebarLeft'),
    transcriptList: document.getElementById('transcriptList'),
    loadedCount: document.getElementById('loadedCount'),
    fileInput: document.getElementById('fileInput'),
    btnAddFile: document.getElementById('btnAddFile'),
    btnOpenPicker: document.getElementById('btnOpenPicker'),
    btnHeroOpen: document.getElementById('btnHeroOpen'),
    btnToggleLeft: document.getElementById('btnToggleLeft'),
    channelHeaderIcon: document.getElementById('channelHeaderIcon'),
    channelTitle: document.getElementById('channelTitle'),
    channelSourceBadge: document.getElementById('channelSourceBadge'),
    channelTypeBadge: document.getElementById('channelTypeBadge'),
    channelMetaDivider: document.getElementById('channelMetaDivider'),
    channelMetaText: document.getElementById('channelMetaText'),
    timezoneSelect: document.getElementById('timezoneSelect'),
    btnClockFormat: document.getElementById('btnClockFormat'),
    btnDetailedTime: document.getElementById('btnDetailedTime'),
    pfpStyleSelect: document.getElementById('pfpStyleSelect'),
    btnToggleComments: document.getElementById('btnToggleComments'),
    btnToggleSystem: document.getElementById('btnToggleSystem'),
    btnToggleDeleted: document.getElementById('btnToggleDeleted'),
    btnOverview: document.getElementById('btnOverview'),
    overviewModalTitle: document.getElementById('overviewModalTitle'),
    btnToggleMembers: document.getElementById('btnToggleMembers'),
    overviewModal: document.getElementById('overviewModal'),
    overviewSubtitle: document.getElementById('overviewSubtitle'),
    overviewBody: document.getElementById('overviewBody'),
    btnCloseOverview: document.getElementById('btnCloseOverview'),
    searchInput: document.getElementById('searchInput'),
    btnClearSearch: document.getElementById('btnClearSearch'),
    filterBanner: document.getElementById('filterBanner'),
    filterBannerText: document.getElementById('filterBannerText'),
    btnClearFilters: document.getElementById('btnClearFilters'),
    chatScroll: document.getElementById('chatScroll'),
    emptyState: document.getElementById('emptyState'),
    transcriptContent: document.getElementById('transcriptContent'),
    channelWelcome: document.getElementById('channelWelcome'),
    messagesList: document.getElementById('messagesList'),
    memberSidebar: document.getElementById('memberSidebar'),
    memberList: document.getElementById('memberList'),
    dragOverlay: document.getElementById('dragOverlay'),
    lightbox: document.getElementById('lightbox'),
    lightboxImg: document.getElementById('lightboxImg'),
    lightboxCaption: document.getElementById('lightboxCaption'),
    lightboxClose: document.getElementById('lightboxClose'),
    mobileBackdrop: document.getElementById('mobileBackdrop'),
    demoIdInput: document.getElementById('demoIdInput'),
    btnDemoRandom: document.getElementById('btnDemoRandom'),
    demoAvatar: document.getElementById('demoAvatar'),
    demoName: document.getElementById('demoName'),
    demoColorSwatch: document.getElementById('demoColorSwatch'),
    demoColorCode: document.getElementById('demoColorCode')
  };

  let activeRenderToken = 0;
  let activeRenderRaf = 0;

  const DEMO_EXAMPLES = [
    { id: '766109578655170573', name: 'afie ★' },
    { id: '358579667583631360', name: '🌠NORTHSTAR' },
    { id: '261432482925248512', name: 'GamerXAnime' },
    { id: '802768529891917854', name: 'purple' },
    { id: '1026907232140537996', name: 'RoslyaCore' },
    { id: '1450541914897121320', name: 'Mr. Nightfall' }
  ];
  let demoCursor = 0;

  function renderIdDemo() {
    if (!el.demoIdInput || !el.demoAvatar) return;
    const rawId = el.demoIdInput.value.trim() || '766109578655170573';
    const matched = DEMO_EXAMPLES.find((ex) => ex.id === rawId);
    const displayName = matched ? matched.name : `User #${rawId.slice(-4)}`;
    const color = getUserColor(rawId);
    const avatarUri = getAvatarDataUri(rawId, displayName, state.pfpStyle);

    el.demoAvatar.src = avatarUri;
    el.demoName.textContent = displayName;
    el.demoName.style.color = color;
    el.demoColorSwatch.style.background = color;
    el.demoColorCode.textContent = `${color} · ID ${rawId}`;
  }

  // Formatting helpers (cached Intl.DateTimeFormat instances for 100x faster rendering)
  function getEffectiveTimezone() {
    return state.timezone === 'LOCAL' ? detectedTz : state.timezone;
  }

  let fmtCacheKey = '';
  let fmtCache = null;

  function getFormatters() {
    const tz = getEffectiveTimezone();
    const key = `${tz}|${state.hour12}`;
    if (fmtCache && fmtCacheKey === key) return fmtCache;
    fmtCacheKey = key;
    try {
      fmtCache = {
        short: new Intl.DateTimeFormat(undefined, {
          timeZone: tz,
          hour: 'numeric',
          minute: '2-digit',
          hour12: state.hour12
        }),
        full: new Intl.DateTimeFormat(undefined, {
          timeZone: tz,
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
          hour12: state.hour12,
          timeZoneName: 'short'
        }),
        dateKey: new Intl.DateTimeFormat('en-CA', {
          timeZone: tz,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        }),
        dateDivider: new Intl.DateTimeFormat(undefined, {
          timeZone: tz,
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        }),
        detailedDate: new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          weekday: 'long',
          month: 'long',
          day: 'numeric',
          year: 'numeric'
        })
      };
    } catch {
      fmtCache = null;
    }
    return fmtCache;
  }

  function formatTimeShort(date) {
    if (!date) return '';
    const f = getFormatters();
    return f ? f.short.format(date) : date.toISOString().slice(11, 16);
  }

  function formatTimeDetailed(date) {
    if (!date) return '';
    const f = getFormatters();
    if (!f) return date.toISOString();
    return `${f.detailedDate.format(date)} at ${f.short.format(date)}`;
  }

  function formatMessageTimestamp(date) {
    return state.detailedTimestamps ? formatTimeDetailed(date) : formatTimeShort(date);
  }

  function formatDurationMs(ms) {
    const totalSec = Math.max(0, Math.round(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) return `${hrs}h ${mins}m`;
    if (mins > 0) return `${mins}m ${secs}s`;
    return `${secs}s`;
  }

  function formatTimeFull(date) {
    if (!date) return '';
    const f = getFormatters();
    return f ? f.full.format(date) : date.toISOString();
  }

  function formatDateKey(date) {
    if (!date) return '';
    const f = getFormatters();
    return f ? f.dateKey.format(date) : date.toISOString().slice(0, 10);
  }

  function formatDateDivider(date) {
    if (!date) return '';
    const f = getFormatters();
    return f ? f.dateDivider.format(date) : date.toDateString();
  }

  function formatDuration(start, end) {
    if (!start || !end) return '';
    const diffSec = Math.max(0, Math.floor((end - start) / 1000));
    const hrs = Math.floor(diffSec / 3600);
    const mins = Math.floor((diffSec % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Precompile one combined regex for known multi-word @mentions per transcript
  function buildMentionRegex(peopleById) {
    if (!peopleById || peopleById.size === 0) return null;
    const names = Array.from(peopleById.values())
      .map((p) => p.name)
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map((n) => escapeRegExp(escapeHtml(n)));
    if (!names.length) return null;
    return new RegExp(`(^|\\s)(@(?:${names.join('|')}))(?=[\\s.,!?;:)'"\\]]|$)`, 'g');
  }

  // Format Discord inline text safely
  function formatDiscordText(text, peopleById, searchRegex, mentionRegex) {
    if (!text) return '';

    const lines = text.split('\n');
    const formattedLines = lines.map((rawLine) => {
      const isQuote = rawLine.startsWith('> ');
      const lineBody = isQuote ? rawLine.slice(2) : rawLine;

      // Tokenize URLs, <@id> mentions, inline code, and custom emojis before escaping
      const tokens = [];
      const pushToken = (html) => {
        const key = `\u0000T${tokens.length}\u0000`;
        tokens.push(html);
        return key;
      };

      let work = lineBody;

      // 1. Inline code `...`
      if (work.indexOf('`') !== -1) {
        work = work.replace(/`([^`\n]+)`/g, (_, code) => {
          return pushToken(`<code class="inline-code">${escapeHtml(code)}</code>`);
        });
      }

      // 2. URLs
      if (work.indexOf('http') !== -1) {
        work = work.replace(/(https?:\/\/[^\s<>]+)/g, (url) => {
          const safeUrl = escapeHtml(url);
          return pushToken(`<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeUrl}</a>`);
        });
      }

      // 3. Raw Discord ID mentions <@1234567890>, <@!1234567890>, role <@&1234567890>, channel <#1234567890>
      if (work.indexOf('<@') !== -1) {
        work = work.replace(/<@&(\d{15,22})>/g, (_, rid) => {
          return pushToken(`<span class="mention-pill role-mention" title="Role ID: ${escapeHtml(rid)}">@role-${escapeHtml(rid.slice(-4))}</span>`);
        });
        work = work.replace(/<@!?(\d{15,22})>/g, (_, uid) => {
          const person = peopleById && peopleById.get(uid);
          const label = person ? `@${person.name}` : `@${uid}`;
          return pushToken(`<span class="mention-pill" title="User ID: ${escapeHtml(uid)}">${escapeHtml(label)}</span>`);
        });
      }

      if (work.indexOf('<#') !== -1) {
        work = work.replace(/<#(\d{15,22})>/g, (_, cid) => {
          return pushToken(`<span class="mention-pill channel-mention" title="Channel ID: ${escapeHtml(cid)}">#channel-${escapeHtml(cid.slice(-4))}</span>`);
        });
      }

      // 3b. Discord timestamps <t:1796828400:t>
      if (work.indexOf('<t:') !== -1) {
        work = work.replace(/<t:(\d{9,12})(?::([tTdDfFR]))?>/g, (_, unixStr, style) => {
          const dt = new Date(Number(unixStr) * 1000);
          if (isNaN(dt.getTime())) return _;
          const label = (style === 't' || style === 'T') ? formatTimeShort(dt) : formatTimeFull(dt);
          return pushToken(`<span class="discord-ts" title="${escapeHtml(formatTimeFull(dt))}">${escapeHtml(label)}</span>`);
        });
      }

      // 4. Raw Discord custom emojis <:name:id> or <a:name:id>
      if (work.indexOf('<:') !== -1 || work.indexOf('<a:') !== -1) {
        work = work.replace(/<(a?):([a-zA-Z0-9_]{2,32}):(\d{15,22})>/g, (_, anim, name, eid) => {
          const ext = anim ? 'gif' : 'webp';
          const safeName = escapeHtml(name);
          const url = `https://cdn.discordapp.com/emojis/${eid}.${ext}?size=48`;
          return pushToken(`<img class="custom-emoji-img" src="${url}" alt=":${safeName}:" title=":${safeName}:" loading="lazy" onerror="this.outerHTML='<span class=\\'custom-emoji\\'>:${safeName}:</span>'" />`);
        });
      }

      // 4b. Custom emojis :name:
      if (work.indexOf(':') !== -1) {
        work = work.replace(/:([a-zA-Z0-9_]{2,32}):/g, (_, name) => {
          return pushToken(`<span class="custom-emoji" title="Custom emoji :${escapeHtml(name)}:">:${escapeHtml(name)}:</span>`);
        });
      }

      // Escape remaining plain text
      let html = escapeHtml(work);

      // 5. @Username mentions (single precompiled regex, skipped if no '@')
      if (html.indexOf('@') !== -1) {
        if (mentionRegex) {
          mentionRegex.lastIndex = 0;
          html = html.replace(mentionRegex, (m, lead, mention) => `${lead}${pushToken(`<span class="mention-pill">${mention}</span>`)}`);
        }
        html = html.replace(/(^|\s)(@[^\s@<,;!?.]{2,32})/g, (match, lead, mention) => {
          return `${lead}<span class="mention-pill">${mention}</span>`;
        });
      }

      // 6. Bold **text**
      if (html.indexOf('**') !== -1) {
        html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      }

      // 7. Search highlight (outside HTML tags and token placeholders)
      if (searchRegex) {
        html = html.replace(/(<[^>]+>|\u0000T\d+\u0000)|([^<\u0000]+)/g, (m, tagOrTok, plain) => {
          if (tagOrTok) return tagOrTok;
          return plain.replace(searchRegex, '<mark class="search-hit">$1</mark>');
        });
      }

      // Restore tokens
      if (tokens.length > 0) {
        html = html.replace(/\u0000T(\d+)\u0000/g, (_, idx) => tokens[Number(idx)]);
      }

      return isQuote ? `<span class="quote-line">${html}</span>` : html;
    });

    return formattedLines.join('\n');
  }

  // File & ZIP Loading
  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    let firstLoadedId = null;

    for (const file of files) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.zip')) {
        const loadedIds = await loadZipFile(file);
        if (!firstLoadedId && loadedIds.length) firstLoadedId = loadedIds[0];
      } else if (lower.endsWith('.txt') || file.type.startsWith('text/')) {
        const text = await file.text();
        const id = addTranscript(file.name, text, new Map());
        if (!firstLoadedId) firstLoadedId = id;
      }
    }

    if (firstLoadedId) {
      selectTranscript(firstLoadedId);
    }
  }

  async function loadZipFile(file) {
    if (typeof window.JSZip === 'undefined') {
      alert('JSZip failed to load (offline?). Extract the .txt from the .zip and load the .txt directly.');
      return [];
    }
    const loadedIds = [];
    try {
      const zip = await window.JSZip.loadAsync(file);
      const txtEntries = [];
      const assetMap = new Map();

      const entries = Object.values(zip.files);
      for (const zEntry of entries) {
        if (zEntry.dir) continue;
        const normPath = zEntry.name.replace(/\\/g, '/');
        if (normPath.toLowerCase().endsWith('.txt')) {
          txtEntries.push(zEntry);
        } else {
          const blob = await zEntry.async('blob');
          const url = URL.createObjectURL(blob);
          assetMap.set(normPath.toLowerCase(), url);
          // Also index by relative path starting at "attachments/"
          const attIdx = normPath.toLowerCase().indexOf('attachments/');
          if (attIdx !== -1) {
            assetMap.set(normPath.slice(attIdx).toLowerCase(), url);
          }
          // And by basename as fallback
          const base = normPath.split('/').pop().toLowerCase();
          if (base && !assetMap.has(base)) {
            assetMap.set(base, url);
          }
        }
      }

      if (txtEntries.length === 0) {
        alert(`No .txt transcript found inside "${file.name}".`);
        return [];
      }

      for (const zTxt of txtEntries) {
        const text = await zTxt.async('string');
        const shortName = zTxt.name.split('/').pop() || file.name;
        const id = addTranscript(shortName, text, assetMap);
        loadedIds.push(id);
      }
    } catch (err) {
      console.error('Failed to read zip:', err);
      alert(`Could not open ZIP file "${file.name}": ${err.message}`);
    }
    return loadedIds;
  }

  function addTranscript(fileName, rawText, blobMap) {
    const data = parseTranscript(rawText, fileName);
    const id = 'tr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    state.transcripts.push({
      id,
      fileName,
      data,
      mentionRegex: buildMentionRegex(data.peopleById),
      blobMap: blobMap || new Map()
    });
    renderTranscriptList();
    return id;
  }

  function removeTranscript(id) {
    const idx = state.transcripts.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const [removed] = state.transcripts.splice(idx, 1);
    if (removed && removed.blobMap) {
      const seen = new Set();
      for (const url of removed.blobMap.values()) {
        if (!seen.has(url)) {
          URL.revokeObjectURL(url);
          seen.add(url);
        }
      }
    }
    if (state.activeId === id) {
      state.activeId = state.transcripts.length ? state.transcripts[0].id : null;
      state.filterUserId = null;
    }
    renderTranscriptList();
    renderActiveTranscript();
  }

  function selectTranscript(id) {
    state.activeId = id;
    state.filterUserId = null;
    el.sidebarLeft.classList.remove('open');
    if (el.mobileBackdrop) el.mobileBackdrop.classList.add('hidden');
    renderTranscriptList();
    renderActiveTranscript();
  }

  function getActiveTranscript() {
    return state.transcripts.find((t) => t.id === state.activeId) || null;
  }

  // Rendering: Left Sidebar
  function renderTranscriptList() {
    el.loadedCount.textContent = String(state.transcripts.length);
    if (!state.transcripts.length) {
      el.transcriptList.innerHTML = `<div class="transcript-list-empty">No transcripts loaded yet. Drop a <code>.txt</code> or <code>.zip</code> file anywhere.</div>`;
      return;
    }

    el.transcriptList.innerHTML = '';
    for (const item of state.transcripts) {
      const div = document.createElement('div');
      div.className = 'transcript-item' + (item.id === state.activeId ? ' active' : '');
      const msgCount = item.data.stats.messageCount;
      const typeStr = item.data.meta.type ? `${item.data.meta.type} · ` : '';
      const srcInfo = getSourceInfo(item.data.meta.source);
      const isModMail = item.data.meta.source === 'modmail';
      const itemIconSvg = isModMail
        ? MODMAIL_ENVELOPE_SVG_16
        : `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M11.383 3.07904C11.009 2.92504 10.579 3.01004 10.293 3.29604L6 8.00204H3C2.45 8.00204 2 8.45304 2 9.00204V15.002C2 15.552 2.45 16.002 3 16.002H6L10.293 20.71C10.579 20.996 11.009 21.082 11.383 20.927C11.757 20.772 12 20.407 12 20.002V4.00204C12 3.59904 11.757 3.23204 11.383 3.07904ZM14 5.00195V7.00195C16.757 7.00195 19 9.24595 19 12.002C19 14.759 16.757 17.002 14 17.002V19.002C17.86 19.002 21 15.863 21 12.002C21 8.14295 17.86 5.00195 14 5.00195Z"/></svg>`;

      div.innerHTML = `
        <span class="vc-icon">
          ${itemIconSvg}
        </span>
        <div class="transcript-item-info">
          <div class="transcript-item-title">${escapeHtml(item.data.meta.title)}</div>
          <div class="transcript-item-sub">
            <img class="transcript-source-icon" src="${srcInfo.icon}" alt="${escapeHtml(srcInfo.label)}" title="Logged by ${escapeHtml(srcInfo.label)}" width="13" height="13" />
            <span>${escapeHtml(srcInfo.label)} · ${escapeHtml(typeStr)}${msgCount} msgs</span>
          </div>
        </div>
        <button class="transcript-item-close" title="Close transcript">&times;</button>
      `;

      div.addEventListener('click', (e) => {
        if (e.target.closest('.transcript-item-close')) {
          e.stopPropagation();
          removeTranscript(item.id);
          return;
        }
        selectTranscript(item.id);
      });
      el.transcriptList.appendChild(div);
    }
  }

  // Rendering: Active Transcript
  function renderActiveTranscript() {
    const active = getActiveTranscript();

    if (!active) {
      el.emptyState.classList.remove('hidden');
      el.transcriptContent.classList.add('hidden');
      el.channelTitle.textContent = 'Select a Transcript';
      if (el.channelHeaderIcon) {
        el.channelHeaderIcon.innerHTML = VC_SPEAKER_SVG_20;
        el.channelHeaderIcon.title = 'Voice Channel Text';
      }
      if (el.channelSourceBadge) {
        el.channelSourceBadge.classList.add('hidden');
        el.channelSourceBadge.innerHTML = '';
      }
      el.channelTypeBadge.classList.add('hidden');
      el.channelMetaDivider.classList.add('hidden');
      el.channelMetaText.textContent = '';
      el.filterBanner.classList.add('hidden');
      if (el.btnOverview) el.btnOverview.classList.add('hidden');
      if (el.btnToggleComments) el.btnToggleComments.classList.add('hidden');
      if (el.btnToggleSystem) el.btnToggleSystem.classList.remove('hidden');
      if (el.btnToggleDeleted) el.btnToggleDeleted.classList.remove('hidden');
      closeOverview();
      el.memberList.innerHTML = '<div class="member-empty">Load a transcript to see participants.</div>';
      return;
    }

    const { meta, entries, people, peopleById, stats } = active.data;
    const srcInfo = getSourceInfo(meta.source);
    const isModMail = meta.source === 'modmail';

    el.emptyState.classList.add('hidden');
    el.transcriptContent.classList.remove('hidden');
    if (el.btnOverview) {
      el.btnOverview.classList.remove('hidden');
      el.btnOverview.title = isModMail ? 'ModMail Ticket Overview & Statistics' : 'VC Chat Overview & Statistics';
    }
    if (el.btnToggleComments) el.btnToggleComments.classList.toggle('hidden', !isModMail);
    if (el.btnToggleSystem) el.btnToggleSystem.classList.toggle('hidden', isModMail);
    if (el.btnToggleDeleted) el.btnToggleDeleted.classList.toggle('hidden', isModMail);

    // Header
    if (el.channelHeaderIcon) {
      el.channelHeaderIcon.innerHTML = isModMail ? MODMAIL_ENVELOPE_SVG_20 : VC_SPEAKER_SVG_20;
      el.channelHeaderIcon.title = isModMail ? 'ModMail Ticket' : 'Voice Channel Text';
    }
    el.channelTitle.textContent = meta.title;
    if (el.channelSourceBadge) {
      el.channelSourceBadge.className = `source-badge ${srcInfo.cls}`;
      el.channelSourceBadge.title = `Detected ${srcInfo.label} log format`;
      el.channelSourceBadge.innerHTML = `
        <img class="bot-inline-icon" src="${srcInfo.icon}" alt="${escapeHtml(srcInfo.label)}" width="14" height="14" />
        <span>${escapeHtml(srcInfo.label)}</span>
      `;
    }
    if (meta.type) {
      el.channelTypeBadge.textContent = meta.type;
      el.channelTypeBadge.className = 'type-badge' + (isModMail ? (meta.ticketClosed ? ' type-badge-closed' : ' type-badge-open') : '');
    } else {
      el.channelTypeBadge.className = 'type-badge hidden';
    }

    const duration = formatDuration(meta.startDate, meta.endDate);
    const metaPieces = [];
    if (isModMail) {
      if (duration) metaPieces.push(duration);
      metaPieces.push(`${stats.userMessageCount || 0} user`);
      metaPieces.push(`${stats.staffReplyCount || 0} staff`);
      if (stats.commentCount) metaPieces.push(`${stats.commentCount} comments`);
      if (stats.attachmentCount > 0) metaPieces.push(`${stats.attachmentCount} files`);
    } else {
      if (meta.ownerName) metaPieces.push(`Owner: ${meta.ownerName}`);
      if (duration) metaPieces.push(duration);
      metaPieces.push(`${stats.messageCount} messages`);
      if (stats.attachmentCount > 0) metaPieces.push(`${stats.attachmentCount} files`);
    }
    el.channelMetaText.textContent = metaPieces.join(' · ');
    el.channelMetaDivider.classList.remove('hidden');

    // Welcome card
    renderWelcomeCard(meta, stats);

    // Filter banner
    updateFilterBanner(peopleById);

    // Messages
    renderMessages(active);

    // Members
    renderMemberSidebar(people, meta.source);
  }

  function renderWelcomeCard(meta, stats) {
    const startStr = meta.startDate ? formatTimeFull(meta.startDate) : (meta.startUtc || 'Unknown');
    const endStr = meta.endDate ? formatTimeFull(meta.endDate) : (meta.endUtc || 'Unknown');
    const durStr = formatDuration(meta.startDate, meta.endDate);
    const ownerColor = meta.ownerId ? getUserColor(meta.ownerId) : 'var(--text-strong)';
    const srcInfo = getSourceInfo(meta.source);
    const isModMail = meta.source === 'modmail';

    if (isModMail) {
      const altUsers = (meta.ticketUsers || []).slice(1);
      el.channelWelcome.className = 'channel-welcome welcome-modmail';
      el.channelWelcome.innerHTML = `
        <div class="welcome-top">
          <div class="welcome-icon welcome-icon-modmail">
            <img src="${srcInfo.icon}" alt="ModMail" width="48" height="48" />
          </div>
          <div>
            <h2 class="welcome-title">${escapeHtml(meta.title)}</h2>
            <p class="welcome-sub">
              ModMail Ticket Transcript · Logged by
              <span class="inline-bot-ref"><img class="bot-inline-icon" src="${srcInfo.icon}" alt="ModMail" width="15" height="15" /><strong>ModMail</strong></span>${meta.ownerName ? ` · Opened by <strong style="color:${ownerColor}">${escapeHtml(meta.ownerName)}</strong>` : ''}${altUsers.length ? ` <span class="welcome-aka">(also ${escapeHtml(altUsers.join(', '))})</span>` : ''}
            </p>
          </div>
          <button type="button" class="welcome-overview-btn" data-open-overview="1" title="Open ModMail Ticket Overview & Statistics">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="20" x2="18" y2="10"></line>
              <line x1="12" y1="20" x2="12" y2="4"></line>
              <line x1="6" y1="20" x2="6" y2="14"></line>
            </svg>
            <span>Ticket Overview</span>
          </button>
        </div>
        <div class="welcome-grid">
          <span><strong>Opened:</strong> ${escapeHtml(startStr)}</span>
          <span><strong>Last Activity:</strong> ${escapeHtml(endStr)}${durStr ? ` (${escapeHtml(durStr)})` : ''}</span>
          ${meta.channelId ? `<span><strong>Ticket ID:</strong> <code>${escapeHtml(meta.channelId)}</code></span>` : ''}
          <span><strong>User Messages:</strong> ${stats.userMessageCount || 0}</span>
          <span><strong>Staff Replies:</strong> ${stats.staffReplyCount || 0}</span>
          <span><strong>Internal Comments:</strong> ${stats.commentCount || 0}</span>
          ${stats.attachmentCount ? `<span><strong>Attachments:</strong> ${stats.attachmentCount}</span>` : ''}
        </div>
      `;
      return;
    }

    el.channelWelcome.className = 'channel-welcome';
    el.channelWelcome.innerHTML = `
      <div class="welcome-top">
        <div class="welcome-icon">
          <svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor">
            <path d="M11.383 3.07904C11.009 2.92504 10.579 3.01004 10.293 3.29604L6 8.00204H3C2.45 8.00204 2 8.45304 2 9.00204V15.002C2 15.552 2.45 16.002 3 16.002H6L10.293 20.71C10.579 20.996 11.009 21.082 11.383 20.927C11.757 20.772 12 20.407 12 20.002V4.00204C12 3.59904 11.757 3.23204 11.383 3.07904ZM14 5.00195V7.00195C16.757 7.00195 19 9.24595 19 12.002C19 14.759 16.757 17.002 14 17.002V19.002C17.86 19.002 21 15.863 21 12.002C21 8.14295 17.86 5.00195 14 5.00195Z"/>
          </svg>
        </div>
        <div>
          <h2 class="welcome-title">${escapeHtml(meta.title)}</h2>
          <p class="welcome-sub">
            Voice Channel Transcript · Logged by
            <span class="inline-bot-ref"><img class="bot-inline-icon" src="${srcInfo.icon}" alt="${escapeHtml(srcInfo.label)}" width="15" height="15" /><strong>${escapeHtml(srcInfo.label)}</strong></span>${meta.ownerName ? ` · Hosted by <strong style="color:${ownerColor}">${escapeHtml(meta.ownerName)}</strong>` : ''}
          </p>
        </div>
        <button type="button" class="welcome-overview-btn" data-open-overview="1" title="Open VC Chat Overview & Statistics">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="20" x2="18" y2="10"></line>
            <line x1="12" y1="20" x2="12" y2="4"></line>
            <line x1="6" y1="20" x2="6" y2="14"></line>
          </svg>
          <span>VC Overview</span>
        </button>
      </div>
      <div class="welcome-grid">
        <span><strong>Start:</strong> ${escapeHtml(startStr)}</span>
        <span><strong>End:</strong> ${escapeHtml(endStr)}${durStr ? ` (${escapeHtml(durStr)})` : ''}</span>
        ${meta.channelId ? `<span><strong>Channel ID:</strong> <code>${escapeHtml(meta.channelId)}</code></span>` : ''}
        <span><strong>Participants:</strong> ${stats.peopleCount}</span>
        <span><strong>Messages:</strong> ${stats.messageCount}</span>
        ${stats.attachmentCount ? `<span><strong>Attachments:</strong> ${stats.attachmentCount}</span>` : ''}
      </div>
    `;
  }

  function updateFilterBanner(peopleById) {
    const parts = [];
    if (state.filterUserId) {
      const p = peopleById.get(state.filterUserId);
      const isPseudo = String(state.filterUserId).startsWith('mm:');
      parts.push(isPseudo ? `User: ${p ? p.name : state.filterUserId}` : `User: ${p ? p.name : state.filterUserId} (${state.filterUserId})`);
    }
    if (state.searchQuery.trim()) {
      parts.push(`Search: "${state.searchQuery.trim()}"`);
    }
    if (parts.length) {
      el.filterBannerText.textContent = `Filtering by ${parts.join(' · ')}`;
      el.filterBanner.classList.remove('hidden');
    } else {
      el.filterBanner.classList.add('hidden');
    }
  }

  function resolveAttachmentUrl(fileObj, blobMap) {
    if (!blobMap || blobMap.size === 0) return null;
    const norm = (fileObj.path || '').replace(/\\/g, '/').toLowerCase();
    if (blobMap.has(norm)) return blobMap.get(norm);
    const base = norm.split('/').pop();
    if (base && blobMap.has(base)) return blobMap.get(base);
    if (fileObj.name && blobMap.has(fileObj.name.toLowerCase())) {
      return blobMap.get(fileObj.name.toLowerCase());
    }
    return null;
  }

  function renderMessages(active) {
    if (activeRenderRaf) {
      cancelAnimationFrame(activeRenderRaf);
      activeRenderRaf = 0;
    }
    const token = ++activeRenderToken;

    const { entries, peopleById } = active.data;
    const blobMap = active.blobMap;
    const mentionRegex = active.mentionRegex;
    const query = state.searchQuery.trim();
    const queryLower = query.toLowerCase();
    const searchRegex = query ? new RegExp(`(${escapeRegExp(query)})`, 'gi') : null;

    // Pre-filter entries quickly
    const visible = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.kind === 'system') {
        if (!state.showSystem) continue;
        if (state.filterUserId && entry.userId !== state.filterUserId) continue;
        if (queryLower) {
          const hay = `${entry.userName || ''} ${entry.oldName || ''} ${entry.newName || ''} ${entry.text || ''}`.toLowerCase();
          if (!hay.includes(queryLower)) continue;
        }
      } else {
        if (!state.showDeleted && entry.deletedAtUtc) continue;
        if (!state.showComments && entry.modmailRole === 'comment') continue;
        if (state.filterUserId && entry.authorId !== state.filterUserId && entry.staffId !== state.filterUserId) continue;
        if (queryLower) {
          const embedText = (entry.embeds || []).map((e) => `${e.title} ${e.body} ${e.footer}`).join(' ');
          const fileText = (entry.files || []).map((f) => f.name).join(' ');
          const stickerText = (entry.stickers || []).map((s) => s.name).join(' ');
          const hay = `${entry.authorName} ${entry.staffName || ''} ${entry.authorId} ${entry.content} ${embedText} ${fileText} ${stickerText}`.toLowerCase();
          if (!hay.includes(queryLower)) continue;
        }
      }
      visible.push(entry);
    }

    el.messagesList.innerHTML = '';
    if (visible.length === 0) {
      el.messagesList.innerHTML = `<div style="padding:36px 24px;text-align:center;color:var(--text-muted);">No matching messages found.</div>`;
      return;
    }

    // Progressive chunked rendering to prevent FPS drops on large transcripts
    const FIRST_CHUNK = 90;
    const NEXT_CHUNK = 140;
    let cursor = 0;
    let lastDateKey = '';
    let lastGroupAuthorId = null;
    let lastGroupModmailRole = null;
    let lastGroupTime = null;

    function renderBatch(limit) {
      if (token !== activeRenderToken) return;
      const frag = document.createDocumentFragment();
      const end = Math.min(visible.length, cursor + limit);

      for (; cursor < end; cursor++) {
        const entry = visible[cursor];

        // Date divider
        const dateKey = formatDateKey(entry.timestamp);
        if (dateKey && dateKey !== lastDateKey) {
          const divider = document.createElement('div');
          divider.className = 'date-divider';
          divider.innerHTML = `<span>${escapeHtml(formatDateDivider(entry.timestamp))}</span>`;
          frag.appendChild(divider);
          lastDateKey = dateKey;
          lastGroupAuthorId = null;
          lastGroupModmailRole = null;
          lastGroupTime = null;
        }

        if (entry.kind === 'system') {
          lastGroupAuthorId = null;
          lastGroupModmailRole = null;
          lastGroupTime = null;
          frag.appendChild(buildSystemRow(entry));
          continue;
        }

        // Determine if message can be grouped with previous message
        const withinWindow =
          lastGroupTime &&
          entry.timestamp &&
          entry.timestamp - lastGroupTime <= 5 * 60 * 1000;
        const sameModmailRole = (lastGroupModmailRole || null) === (entry.modmailRole || null);
        const canGroup =
          lastGroupAuthorId === entry.authorId &&
          sameModmailRole &&
          withinWindow &&
          !entry.reply &&
          !entry.deletedAtUtc &&
          entry.modmailRole !== 'close' &&
          (!entry.isBot || entry.modmailRole === 'staff');

        frag.appendChild(buildMessageRow(entry, !canGroup, peopleById, blobMap, searchRegex, mentionRegex));
        lastGroupAuthorId = entry.authorId;
        lastGroupModmailRole = entry.modmailRole || null;
        lastGroupTime = entry.timestamp;
      }

      el.messagesList.appendChild(frag);

      if (cursor < visible.length) {
        activeRenderRaf = requestAnimationFrame(() => renderBatch(NEXT_CHUNK));
      } else {
        activeRenderRaf = 0;
      }
    }

    renderBatch(FIRST_CHUNK);
  }

  function buildSystemRow(entry) {
    const row = document.createElement('div');
    row.className = 'system-row';
    row.dataset.entryIndex = String(entry.index);

    const timeDisplay = formatMessageTimestamp(entry.timestamp);
    const timeFull = formatTimeFull(entry.timestamp);

    if (entry.eventType === 'join') {
      const color = getUserColor(entry.userId);
      row.innerHTML = `
        <span class="system-icon join" title="Joined VC">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <line x1="5" y1="12" x2="19" y2="12"></line>
            <polyline points="12 5 19 12 12 19"></polyline>
          </svg>
        </span>
        <span class="system-text">
          <span class="system-user" data-uid="${escapeHtml(entry.userId)}" style="color:${color}" title="Discord ID: ${escapeHtml(entry.userId)}">${escapeHtml(entry.userName)}</span>
          joined the VC.
          <span class="system-time" title="${escapeHtml(timeFull)}">${escapeHtml(timeDisplay)}</span>
        </span>
      `;
    } else if (entry.eventType === 'leave') {
      const color = getUserColor(entry.userId);
      row.innerHTML = `
        <span class="system-icon leave" title="Left VC">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
            <line x1="19" y1="12" x2="5" y2="12"></line>
            <polyline points="12 19 5 12 12 5"></polyline>
          </svg>
        </span>
        <span class="system-text">
          <span class="system-user" data-uid="${escapeHtml(entry.userId)}" style="color:${color}" title="Discord ID: ${escapeHtml(entry.userId)}">${escapeHtml(entry.userName)}</span>
          left the VC.
          <span class="system-time" title="${escapeHtml(timeFull)}">${escapeHtml(timeDisplay)}</span>
        </span>
      `;
    } else if (entry.eventType === 'rename') {
      row.innerHTML = `
        <span class="system-icon rename" title="Channel Renamed">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20h9"></path>
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
          </svg>
        </span>
        <span class="system-text">
          Renamed channel from <strong>${escapeHtml(entry.oldName)}</strong> to <strong>${escapeHtml(entry.newName)}</strong>.
          <span class="system-time" title="${escapeHtml(timeFull)}">${escapeHtml(timeDisplay)}</span>
        </span>
      `;
    } else {
      row.innerHTML = `
        <span class="system-icon">&bull;</span>
        <span class="system-text">
          ${escapeHtml(entry.text)}
          <span class="system-time" title="${escapeHtml(timeFull)}">${escapeHtml(timeDisplay)}</span>
        </span>
      `;
    }

    return row;
  }

  function buildMessageRow(entry, isGroupStart, peopleById, blobMap, searchRegex, mentionRegex) {
    const row = document.createElement('div');
    const isModMailComment = entry.modmailRole === 'comment';
    const isModMailBot = entry.modmailRole === 'staff' || entry.modmailRole === 'close';
    row.className = 'msg-row';
    if (isGroupStart) row.classList.add('group-start');
    if (entry.reply) row.classList.add('has-reply');
    if (entry.deletedAtUtc) row.classList.add('is-deleted');
    if (isModMailComment) row.classList.add('is-modmail-comment');
    if (isModMailBot) row.classList.add('is-modmail-bot');
    row.dataset.entryIndex = String(entry.index);
    row.id = `msg-${entry.index}`;

    const color = getUserColor(entry.authorId, entry.isBot);
    const timeShort = formatTimeShort(entry.timestamp);
    const timeDisplay = formatMessageTimestamp(entry.timestamp);
    const timeFull = formatTimeFull(entry.timestamp);

    let html = '';

    // Reply Preview
    if (entry.reply) {
      if (entry.reply.targetMessage) {
        const target = entry.reply.targetMessage;
        const targetColor = getUserColor(target.authorId, target.isBot);
        const targetAvatar = getAvatarDataUri(target.authorId, target.authorName, state.pfpStyle);
        let snippet = target.content || '';
        if (!snippet && target.files && target.files.length) snippet = `📎 ${target.files[0].name}`;
        if (!snippet && target.stickers && target.stickers.length) snippet = `Sticker: ${target.stickers[0].name}`;
        if (!snippet && target.embeds && target.embeds.length) snippet = target.embeds[0].title || '[Embed]';
        snippet = snippet.replace(/\s+/g, ' ').trim();
        if (snippet.length > 90) snippet = snippet.slice(0, 90) + '…';

        html += `
          <div class="msg-reply" data-jump-index="${target.index}" title="Jump to original message">
            <img class="reply-avatar" src="${targetAvatar}" alt="" />
            <span class="reply-author" style="color:${targetColor}">@${escapeHtml(target.authorName)}</span>
            <span class="reply-snippet">${escapeHtml(snippet || '(empty message)')}</span>
          </div>
        `;
      } else if (entry.reply.type === 'user') {
        html += `
          <div class="msg-reply">
            <span class="reply-author">@${escapeHtml(entry.reply.authorName)}</span>
            <span class="reply-snippet">Original message (${escapeHtml(entry.reply.timestampUtc)} UTC)</span>
          </div>
        `;
      } else {
        html += `
          <div class="msg-reply">
            <span class="reply-snippet"><em>Original message unavailable (ID: ${escapeHtml(entry.reply.messageId)})</em></span>
          </div>
        `;
      }
    }

    // Avatar + Header OR Gutter Time
    if (isGroupStart) {
      if (isModMailComment) {
        html += `
          <div class="msg-avatar modmail-comment-avatar" data-uid="${escapeHtml(entry.authorId)}" title="${escapeHtml(entry.authorName)} — Internal Staff Comment (click to filter)">
            ${GHOST_COMMENT_AVATAR_SVG}
          </div>
          <div class="msg-header">
            <span class="msg-author modmail-comment-author" data-uid="${escapeHtml(entry.authorId)}" title="Internal staff comment by ${escapeHtml(entry.authorName)} (click to filter)">${escapeHtml(entry.authorName)}</span>
            <span class="modmail-comment-badge" title="Internal staff comment — not visible to the user">Comment</span>
            <span class="msg-timestamp" title="${escapeHtml(timeFull)}">${escapeHtml(timeDisplay)}</span>
          </div>
        `;
      } else if (isModMailBot) {
        html += `
          <div class="msg-avatar modmail-bot-avatar" title="ModMail">
            <img src="assets/modmail.webp" alt="ModMail" />
          </div>
          <div class="msg-header">
            <span class="msg-author modmail-bot-author">ModMail</span>
            <span class="bot-badge bot-badge-verified" title="Verified App"><svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="3.5 8.5 6.5 11.5 12.5 4.5"></polyline></svg>APP</span>
            <span class="msg-timestamp" title="${escapeHtml(timeFull)}">${escapeHtml(timeDisplay)}</span>
          </div>
        `;
      } else {
        const avatarUri = getAvatarDataUri(entry.authorId, entry.authorName, state.pfpStyle);
        const isPseudoId = String(entry.authorId || '').startsWith('mm:');
        const idTitle = isPseudoId ? entry.authorName : `Discord ID: ${entry.authorId}`;
        const avatarTitle = isPseudoId ? `${entry.authorName} (Ticket User)` : `${entry.authorName} (${entry.authorId})`;
        html += `
          <div class="msg-avatar" data-uid="${escapeHtml(entry.authorId)}" title="${escapeHtml(avatarTitle)}">
            <img src="${avatarUri}" alt="" />
          </div>
          <div class="msg-header">
            <span class="msg-author" data-uid="${escapeHtml(entry.authorId)}" style="color:${color}" title="${escapeHtml(idTitle)}">${escapeHtml(entry.authorName)}</span>
            ${entry.isBot ? '<span class="bot-badge">APP</span>' : ''}
            <span class="msg-timestamp" title="${escapeHtml(timeFull)}">${escapeHtml(timeDisplay)}</span>
            ${entry.deletedAt ? `<span class="deleted-badge" title="Deleted at ${escapeHtml(formatTimeFull(entry.deletedAt))}">Deleted ${escapeHtml(formatTimeShort(entry.deletedAt))}</span>` : ''}
          </div>
        `;
      }
    } else {
      html += `<span class="msg-gutter-time" title="${escapeHtml(timeFull)}">${escapeHtml(timeShort)}</span>`;
    }

    // Message Content (or Forwarded)
    if (entry.content) {
      const formatted = formatDiscordText(entry.content, peopleById, searchRegex, mentionRegex);
      const editedTag = entry.isEdited
        ? `<span class="edited-tag" data-toggle-edit="1" title="${entry.editHistory.length ? 'Click to view edit history' : 'Edited'}">(edited)</span>`
        : '';

      if (entry.isForwarded) {
        html += `
          <div class="forwarded-box">
            <div class="forwarded-label">↪ Forwarded</div>
            <div class="msg-content">${formatted}${editedTag}</div>
          </div>
        `;
      } else {
        html += `<div class="msg-content">${formatted}${editedTag}</div>`;
      }
    } else if (entry.isEdited) {
      html += `<div class="msg-content"><span class="edited-tag" data-toggle-edit="1">(edited)</span></div>`;
    }

    // Edit History (hidden by default, toggled via "(edited)")
    if (entry.editHistory && entry.editHistory.length > 0) {
      const itemsHtml = entry.editHistory.map((h) => {
        const t = h.timestamp ? formatTimeFull(h.timestamp) : h.timestampUtc;
        return `
          <div class="edit-history-item">
            <div class="edit-history-meta">Before edit at ${escapeHtml(t)}</div>
            <div class="edit-history-body">${escapeHtml(h.text || '(empty)')}</div>
          </div>
        `;
      }).join('');
      html += `<div class="edit-history hidden">${itemsHtml}</div>`;
    }

    // Embeds
    if (entry.embeds && entry.embeds.length > 0) {
      for (const emb of entry.embeds) {
        const bodyHtml = formatDiscordText(emb.body, peopleById, searchRegex, mentionRegex);
        const placeholderCls = emb.isPlaceholder ? ' embed-placeholder' : '';
        const mmCls = emb.modmailEmbedType ? ` embed-modmail embed-modmail-${emb.modmailEmbedType}` : '';
        let footerHtml = '';
        if (emb.modmailEmbedType) {
          const staffColor = emb.staffId ? getUserColor(emb.staffId) : 'var(--text-normal)';
          const attrPrefix = emb.modmailEmbedType === 'close' ? 'Closed by' : 'Staff:';
          footerHtml = `
            <div class="embed-footer embed-footer-modmail">
              <img class="embed-footer-icon" src="assets/mr-nightfall.webp" alt="" />
              <span>URBANSHADE: NIGHTFALL DIVISION</span>
              ${emb.staffName ? `<span class="embed-footer-sep">•</span><span class="embed-staff-attr" data-uid="${escapeHtml(emb.staffId || '')}" style="color:${staffColor}" title="Click to filter by ${escapeHtml(emb.staffName)}">${attrPrefix} ${escapeHtml(emb.staffName)}</span>` : ''}
              <span class="embed-footer-sep">•</span>
              <span title="${escapeHtml(timeFull)}">${escapeHtml(timeDisplay)}</span>
            </div>
          `;
        } else if (emb.footer) {
          footerHtml = `<div class="embed-footer">${escapeHtml(emb.footer)}</div>`;
        }
        html += `
          <div class="embed-card${placeholderCls}${mmCls}" style="border-left-color:${escapeHtml(emb.color)}">
            ${emb.title ? `<div class="embed-title">${escapeHtml(emb.title)}</div>` : ''}
            ${emb.body ? `<div class="embed-body">${bodyHtml}</div>` : ''}
            ${footerHtml}
          </div>
        `;
      }
    }

    // Stickers
    if (entry.stickers && entry.stickers.length > 0) {
      for (const st of entry.stickers) {
        html += `
          <div class="sticker-chip">
            <span class="sticker-label">Sticker</span>
            <span>${escapeHtml(st.name)}</span>
          </div>
        `;
      }
    }

    // Files / Attachments
    if (entry.files && entry.files.length > 0) {
      html += '<div class="attachments-wrap">';
      for (const f of entry.files) {
        const url = f.url || resolveAttachmentUrl(f, blobMap);
        const isExternal = Boolean(f.url);
        const lowerName = (f.name || '').toLowerCase();
        const isImg = /\.(png|jpe?g|gif|webp|bmp|svg)$/.test(lowerName);
        const isVid = /\.(mp4|webm|mov|mkv)$/.test(lowerName);
        const isAudio = /\.(mp3|wav|ogg|m4a|flac)$/.test(lowerName);

        if (url && isImg) {
          const safeUrl = escapeHtml(url);
          const safeName = escapeHtml(f.name);
          html += `<img class="attachment-media-img" src="${safeUrl}" alt="${safeName}" data-lightbox-caption="${safeName}${f.size ? ` (${escapeHtml(f.size)})` : ''}" onerror="this.outerHTML='<div class=\\'attachment-card\\'><div class=\\'attachment-info\\'><div class=\\'attachment-name\\'><a href=\\'${safeUrl}\\' target=\\'_blank\\' rel=\\'noopener noreferrer\\'>${safeName}</a></div><div class=\\'attachment-meta\\'>External attachment (preview unavailable or link expired)</div></div></div>'" />`;
        } else if (url && isVid) {
          html += `<video class="attachment-media-video" controls src="${escapeHtml(url)}"></video>`;
        } else if (url && isAudio) {
          html += `
            <div class="attachment-audio-wrap">
              <audio controls src="${escapeHtml(url)}"></audio>
              ${isExternal ? `<a class="attachment-audio-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.name)}</a>` : ''}
            </div>
          `;
        } else {
          const metaLine = f.size ? `${f.size} · ${f.path}` : (isExternal ? 'External attachment link' : 'Attachment (not bundled)');
          const linkAttrs = isExternal ? `target="_blank" rel="noopener noreferrer"` : `download="${escapeHtml(f.name)}"`;
          html += `
            <div class="attachment-card">
              <span class="attachment-icon">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"></path>
                  <polyline points="13 2 13 9 20 9"></polyline>
                </svg>
              </span>
              <div class="attachment-info">
                <div class="attachment-name">${url ? `<a href="${escapeHtml(url)}" ${linkAttrs}>${escapeHtml(f.name)}</a>` : escapeHtml(f.name)}</div>
                <div class="attachment-meta">${escapeHtml(metaLine)}</div>
              </div>
            </div>
          `;
        }
      }
      html += '</div>';
    }

    // Reactions (e.g. from Quark logs)
    if (entry.reactions && entry.reactions.length > 0) {
      html += '<div class="msg-reactions">';
      for (const r of entry.reactions) {
        let tip = r.isCustom ? `:${r.emoji}:` : r.emoji;
        if (r.initialReactorId) {
          const reactor = peopleById && peopleById.get(r.initialReactorId);
          const reactorLabel = reactor ? `${reactor.name} (${r.initialReactorId})` : r.initialReactorId;
          tip += ` · Initial reactor: ${reactorLabel}`;
        }
        if (r.isCustom && r.url) {
          html += `
            <span class="reaction-pill" title="${escapeHtml(tip)}">
              <img class="reaction-emoji-img" src="${escapeHtml(r.url)}" alt=":${escapeHtml(r.emoji)}:" loading="lazy" />
              <span class="reaction-name">${escapeHtml(r.emoji)}</span>
            </span>
          `;
        } else {
          html += `
            <span class="reaction-pill" title="${escapeHtml(tip)}">
              <span class="reaction-emoji">${escapeHtml(r.emoji)}</span>
            </span>
          `;
        }
      }
      html += '</div>';
    }

    row.innerHTML = html;
    return row;
  }

  // Rendering: Right Member Sidebar
  function renderMemberSidebar(people, source) {
    if (!people || !people.length) {
      el.memberList.innerHTML = '<div class="member-empty">No participants found.</div>';
      return;
    }

    const isModMail = source === 'modmail';
    const frag = document.createDocumentFragment();

    const appendGroup = (title, list) => {
      if (!list.length) return;
      const h = document.createElement('div');
      h.className = 'member-group-title';
      h.textContent = `${title} — ${list.length}`;
      frag.appendChild(h);

      for (const p of list) {
        const item = document.createElement('div');
        item.className = 'member-item' + (state.filterUserId === p.id ? ' selected' : '');
        const color = getUserColor(p.id, p.isBot);
        const avatar = getAvatarDataUri(p.id, p.name, state.pfpStyle);
        let subText = p.id;
        let tipText = `Click to filter by ${p.name}\nDiscord ID: ${p.id}`;
        if (isModMail) {
          if (p.isTicketUser) {
            subText = `${p.userMessageCount || p.messageCount} user msg${(p.userMessageCount || p.messageCount) === 1 ? '' : 's'}`;
            tipText = `Click to filter by ${p.name} (Ticket User)`;
          } else {
            const parts = [];
            if (p.staffReplyCount) parts.push(`${p.staffReplyCount} sent`);
            if (p.commentCount) parts.push(`${p.commentCount} comment${p.commentCount === 1 ? '' : 's'}`);
            subText = parts.join(' · ') || 'Staff';
            tipText = `Click to filter by ${p.name} (${subText})`;
          }
        }
        item.title = tipText;

        item.innerHTML = `
          <img class="member-avatar" src="${avatar}" alt="" />
          <div class="member-info">
            <div class="member-name-row">
              <span class="member-name" style="color:${color}">${escapeHtml(p.name)}</span>
              ${!isModMail && p.isOwner ? '<span class="owner-crown" title="VC Owner">👑</span>' : ''}
              ${p.isBot ? '<span class="bot-badge">APP</span>' : ''}
            </div>
            <div class="member-sub">${escapeHtml(subText)}</div>
          </div>
          ${p.messageCount > 0 ? `<span class="member-count" title="${p.messageCount} messages">${p.messageCount}</span>` : ''}
        `;

        item.addEventListener('click', () => toggleUserFilter(p.id));
        frag.appendChild(item);
      }
    };

    if (isModMail) {
      const ticketUsers = people.filter((p) => p.isTicketUser);
      const staff = people.filter((p) => !p.isTicketUser);
      appendGroup('Ticket User', ticketUsers);
      appendGroup('Staff', staff);
    } else {
      const owners = people.filter((p) => p.isOwner);
      const bots = people.filter((p) => p.isBot && !p.isOwner);
      const members = people.filter((p) => !p.isOwner && !p.isBot);
      appendGroup('VC Owner', owners);
      appendGroup('Bots', bots);
      appendGroup('Participants', members);
    }

    el.memberList.innerHTML = '';
    el.memberList.appendChild(frag);
  }

  function toggleUserFilter(uid) {
    if (!uid) return;
    state.filterUserId = state.filterUserId === uid ? null : uid;
    renderActiveTranscript();
  }

  function openLightbox(src, caption) {
    el.lightboxImg.src = src;
    el.lightboxCaption.textContent = caption;
    el.lightbox.classList.remove('hidden');
  }

  function closeLightbox() {
    el.lightbox.classList.add('hidden');
    el.lightboxImg.src = '';
  }

  // VC Chat Overview Analytics
  function computeTranscriptOverview(data) {
    const { meta, entries, people, peopleById, stats } = data;

    let firstTs = meta.startDate ? meta.startDate.getTime() : null;
    let lastTs = meta.endDate ? meta.endDate.getTime() : null;
    for (const e of entries) {
      if (!e.timestamp) continue;
      const t = e.timestamp.getTime();
      if (firstTs === null || t < firstTs) firstTs = t;
      if (lastTs === null || t > lastTs) lastTs = t;
    }
    const sessionStartMs = firstTs || 0;
    const sessionEndMs = lastTs || sessionStartMs;
    const sessionDurationMs = Math.max(0, sessionEndMs - sessionStartMs);

    let humanMessages = 0;
    let botMessages = 0;
    let replyCount = 0;
    let editedCount = 0;
    let deletedCount = 0;
    let embedCount = 0;
    let stickerCount = 0;
    let reactionCount = 0;
    let joinEvents = 0;
    let leaveEvents = 0;
    let renameEvents = 0;

    const reactionMap = new Map(); // key -> { emoji, url, isCustom, count }

    // VC connected duration tracking (for logs with join/leave events)
    const activeSince = new Map(); // uid -> ms
    const voiceStats = new Map(); // uid -> { id, name, totalMs, joins, leaves }
    const concurrencyPoints = []; // [{ t, count }]
    let peakConcurrent = 0;

    const getVoiceRec = (uid, name) => {
      let r = voiceStats.get(uid);
      if (!r) {
        const p = peopleById.get(uid);
        r = {
          id: uid,
          name: (p && p.name) || name || uid,
          totalMs: 0,
          joins: 0,
          leaves: 0,
          firstJoinMs: null,
          intervals: []
        };
        voiceStats.set(uid, r);
      }
      return r;
    };

    for (const e of entries) {
      const t = e.timestamp ? e.timestamp.getTime() : sessionStartMs;
      if (e.kind === 'system') {
        if (e.eventType === 'join') {
          joinEvents++;
          const rec = getVoiceRec(e.userId, e.userName);
          rec.joins++;
          if (rec.firstJoinMs === null || t < rec.firstJoinMs) {
            rec.firstJoinMs = t;
          }
          if (!activeSince.has(e.userId)) {
            activeSince.set(e.userId, t);
          }
          const c = activeSince.size;
          if (c > peakConcurrent) peakConcurrent = c;
          concurrencyPoints.push({ t, count: c });
        } else if (e.eventType === 'leave') {
          leaveEvents++;
          const rec = getVoiceRec(e.userId, e.userName);
          rec.leaves++;
          const inferredStart = !activeSince.has(e.userId);
          const start = inferredStart ? sessionStartMs : activeSince.get(e.userId);
          if (rec.firstJoinMs === null || start < rec.firstJoinMs) {
            rec.firstJoinMs = start;
          }
          rec.totalMs += Math.max(0, t - start);
          rec.intervals.push({ start, end: t, inferredStart, inferredEnd: false });
          activeSince.delete(e.userId);
          concurrencyPoints.push({ t, count: activeSince.size });
        } else if (e.eventType === 'rename') {
          renameEvents++;
        }
      } else if (e.kind === 'message') {
        if (e.isBot) botMessages++;
        else humanMessages++;
        if (e.reply) replyCount++;
        if (e.isEdited) editedCount++;
        if (e.deletedAtUtc) deletedCount++;
        if (e.embeds) embedCount += e.embeds.length;
        if (e.stickers) stickerCount += e.stickers.length;
        if (e.reactions && e.reactions.length) {
          for (const r of e.reactions) {
            reactionCount++;
            const key = r.isCustom ? `c:${r.emoji}:${r.url}` : `u:${r.emoji}`;
            let agg = reactionMap.get(key);
            if (!agg) {
              agg = { emoji: r.emoji, url: r.url, isCustom: r.isCustom, count: 0 };
              reactionMap.set(key, agg);
            }
            agg.count++;
          }
        }
      }
    }

    // Close any users still connected at sessionEndMs
    for (const [uid, start] of activeSince.entries()) {
      const rec = getVoiceRec(uid, '');
      rec.totalMs += Math.max(0, sessionEndMs - start);
      rec.intervals.push({ start, end: sessionEndMs, inferredStart: false, inferredEnd: true });
    }

    const hasVoiceDuration = joinEvents > 0 || leaveEvents > 0;
    const voiceLeaderboard = Array.from(voiceStats.values())
      .filter((r) => r.totalMs > 0 || r.joins > 0)
      .sort((a, b) => b.totalMs - a.totalMs || b.joins - a.joins);

    // Activity over time buckets (auto-scaled between 8 and 24 buckets)
    const candidateMinutes = [1, 2, 5, 10, 15, 20, 30, 60, 120];
    const durMin = Math.max(1, sessionDurationMs / 60000);
    let bucketMin = candidateMinutes[candidateMinutes.length - 1];
    for (const m of candidateMinutes) {
      if (durMin / m <= 24) {
        bucketMin = m;
        break;
      }
    }
    const bucketMs = bucketMin * 60000;
    const numBuckets = Math.max(1, Math.ceil((sessionDurationMs + 1) / bucketMs));
    const buckets = Array.from({ length: numBuckets }, (_, i) => ({
      startMs: sessionStartMs + i * bucketMs,
      endMs: sessionStartMs + (i + 1) * bucketMs,
      human: 0,
      bot: 0,
      total: 0
    }));

    for (const e of entries) {
      if (e.kind !== 'message' || !e.timestamp) continue;
      const idx = Math.min(numBuckets - 1, Math.max(0, Math.floor((e.timestamp.getTime() - sessionStartMs) / bucketMs)));
      if (e.isBot) buckets[idx].bot++;
      else buckets[idx].human++;
      buckets[idx].total++;
    }

    const topChatters = people
      .filter((p) => p.messageCount > 0)
      .slice()
      .sort((a, b) => b.messageCount - a.messageCount);

    const topReactions = Array.from(reactionMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const msgsPerMin = sessionDurationMs >= 60000
      ? (stats.messageCount / (sessionDurationMs / 60000)).toFixed(1)
      : String(stats.messageCount);

    return {
      sessionStartMs,
      sessionEndMs,
      sessionDurationMs,
      humanMessages,
      botMessages,
      replyCount,
      editedCount,
      deletedCount,
      embedCount,
      stickerCount,
      reactionCount,
      joinEvents,
      leaveEvents,
      renameEvents,
      hasVoiceDuration,
      peakConcurrent,
      concurrencyPoints,
      voiceLeaderboard,
      bucketMin,
      buckets,
      topChatters,
      topReactions,
      msgsPerMin
    };
  }

  function buildActivityChartSvg(buckets) {
    const maxVal = Math.max(1, ...buckets.map((b) => b.total));
    const width = 640;
    const height = 156;
    const padL = 28;
    const padR = 10;
    const padT = 12;
    const padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / buckets.length;
    const barW = Math.max(4, Math.min(28, step - 4));

    let bars = '';
    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      const x = padL + i * step + (step - barW) / 2;
      const totalH = (b.total / maxVal) * plotH;
      const humanH = (b.human / maxVal) * plotH;
      const botH = totalH - humanH;
      const yHuman = padT + plotH - humanH;
      const yBot = yHuman - botH;
      const rangeLabel = `${formatTimeShort(new Date(b.startMs))} – ${formatTimeShort(new Date(b.endMs))}`;
      const tip = `${rangeLabel}: ${b.total} msgs (${b.human} human, ${b.bot} bot)`;

      bars += `<g class="ov-bar-group"><title>${escapeHtml(tip)}</title>`;
      if (botH > 0) {
        bars += `<rect x="${x.toFixed(1)}" y="${yBot.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, botH).toFixed(1)}" rx="2" fill="#4e5058" />`;
      }
      if (humanH > 0) {
        bars += `<rect x="${x.toFixed(1)}" y="${yHuman.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(1, humanH).toFixed(1)}" rx="2" fill="#5865f2" />`;
      }
      bars += `</g>`;
    }

    // X-axis labels (start, middle, end)
    const labelIndices = buckets.length <= 3
      ? buckets.map((_, i) => i)
      : [0, Math.floor((buckets.length - 1) / 2), buckets.length - 1];
    let xLabels = '';
    for (const idx of new Set(labelIndices)) {
      const x = padL + idx * step + step / 2;
      const lbl = formatTimeShort(new Date(buckets[idx].startMs));
      xLabels += `<text x="${x.toFixed(1)}" y="${height - 7}" text-anchor="middle" fill="#949ba4" font-size="10">${escapeHtml(lbl)}</text>`;
    }

    return `
      <svg class="ov-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="Message activity over time">
        <line x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" stroke="rgba(255,255,255,0.06)" />
        <line x1="${padL}" y1="${padT + plotH / 2}" x2="${width - padR}" y2="${padT + plotH / 2}" stroke="rgba(255,255,255,0.06)" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="rgba(255,255,255,0.12)" />
        <text x="${padL - 5}" y="${padT + 4}" text-anchor="end" fill="#6d747e" font-size="10">${maxVal}</text>
        <text x="${padL - 5}" y="${padT + plotH / 2 + 3}" text-anchor="end" fill="#6d747e" font-size="10">${Math.round(maxVal / 2)}</text>
        <text x="${padL - 5}" y="${padT + plotH + 3}" text-anchor="end" fill="#6d747e" font-size="10">0</text>
        ${bars}
        ${xLabels}
      </svg>
    `;
  }

  function openOverview() {
    const active = getActiveTranscript();
    if (!active || !el.overviewModal) return;

    const { meta, stats } = active.data;
    const srcInfo = getSourceInfo(meta.source);
    const isModMail = meta.source === 'modmail';
    if (!active.overviewCache) {
      active.overviewCache = computeTranscriptOverview(active.data);
    }
    const ov = active.overviewCache;

    if (el.overviewModalTitle) {
      el.overviewModalTitle.textContent = isModMail ? 'ModMail Ticket Overview' : 'VC Chat Overview';
    }

    el.overviewSubtitle.innerHTML = `
      <span>${escapeHtml(meta.title)}</span>
      <span>·</span>
      <span class="inline-bot-ref"><img class="bot-inline-icon" src="${srcInfo.icon}" alt="${escapeHtml(srcInfo.label)}" width="14" height="14" /><strong>${escapeHtml(srcInfo.label)}</strong></span>
    `;

    // Summary KPIs
    const kpis = isModMail
      ? [
          { label: 'Duration', value: ov.sessionDurationMs > 0 ? formatDurationMs(ov.sessionDurationMs) : '—' },
          { label: 'User Messages', value: String(stats.userMessageCount || 0) },
          { label: 'Staff Replies', value: String(stats.staffReplyCount || 0), sub: 'sent to user' },
          { label: 'Staff Comments', value: String(stats.commentCount || 0), sub: 'internal only' },
          { label: 'Participants', value: String(stats.peopleCount) }
        ]
      : [
          { label: 'Duration', value: ov.sessionDurationMs > 0 ? formatDurationMs(ov.sessionDurationMs) : '—' },
          { label: 'Messages', value: String(stats.messageCount), sub: `${ov.humanMessages} human · ${ov.botMessages} bot` },
          { label: 'Participants', value: String(stats.peopleCount), sub: `${ov.topChatters.length} chatted` },
          { label: 'Pace', value: `${ov.msgsPerMin}/m`, sub: 'avg messages/min' }
        ];
    if (!isModMail && ov.hasVoiceDuration) {
      kpis.push({ label: 'Peak in VC', value: String(ov.peakConcurrent), sub: `${ov.joinEvents} joins · ${ov.leaveEvents} leaves` });
    } else if (!isModMail && ov.reactionCount > 0) {
      kpis.push({ label: 'Reactions', value: String(ov.reactionCount), sub: `${ov.topReactions.length} unique emojis` });
    }
    if (stats.attachmentCount > 0) {
      kpis.push({ label: 'Attachments', value: String(stats.attachmentCount) });
    }

    const kpiHtml = kpis.map((k) => `
      <div class="ov-kpi">
        <div class="ov-kpi-label">${escapeHtml(k.label)}</div>
        <div class="ov-kpi-value">${escapeHtml(k.value)}</div>
        ${k.sub ? `<div class="ov-kpi-sub">${escapeHtml(k.sub)}</div>` : ''}
      </div>
    `).join('');

    // Top Chatters bars
    const TOP_CHATTERS_LIMIT = 15;
    const maxChatter = Math.max(1, ...(ov.topChatters.map((p) => p.messageCount)));
    const remainingChatters = Math.max(0, ov.topChatters.length - TOP_CHATTERS_LIMIT);
    const topChattersHtml = (ov.topChatters.slice(0, TOP_CHATTERS_LIMIT).map((p) => {
      const pct = Math.round((p.messageCount / Math.max(1, stats.messageCount)) * 100);
      const barPct = Math.max(3, Math.round((p.messageCount / maxChatter) * 100));
      const color = getUserColor(p.id, p.isBot);
      const avatar = getAvatarDataUri(p.id, p.name, state.pfpStyle);
      return `
        <div class="ov-rank-row" data-ov-uid="${escapeHtml(p.id)}" title="Click to filter chat by ${escapeHtml(p.name)}">
          <img class="ov-rank-avatar" src="${avatar}" alt="" />
          <div class="ov-rank-main">
            <div class="ov-rank-top">
              <span class="ov-rank-name" style="color:${color}">${escapeHtml(p.name)}${p.isBot ? ' <span class="bot-badge">APP</span>' : ''}</span>
              <span class="ov-rank-val">${p.messageCount} <span class="ov-rank-pct">(${pct}%)</span></span>
            </div>
            <div class="ov-bar-track"><div class="ov-bar-fill" style="width:${barPct}%;background:${color}"></div></div>
          </div>
        </div>
      `;
    }).join('') + (remainingChatters > 0 ? `<div class="ov-rank-more">and ${remainingChatters} ${remainingChatters === 1 ? 'other' : 'others'}</div>` : '')) || '<div class="ov-empty">No messages in this transcript.</div>';

    // VC Connected Duration section (Mr. Nightfall vs Quark) OR Staff Breakdown (ModMail)
    let voiceDurationHtml = '';
    if (isModMail) {
      const staffList = active.data.people.filter((p) => !p.isTicketUser);
      const maxReplies = Math.max(1, ...staffList.map((p) => (p.staffReplyCount || 0) + (p.commentCount || 0)));
      const staffRows = staffList.map((p) => {
        const total = (p.staffReplyCount || 0) + (p.commentCount || 0);
        const barPct = Math.max(3, Math.round((total / maxReplies) * 100));
        const color = getUserColor(p.id);
        const avatar = getAvatarDataUri(p.id, p.name, state.pfpStyle);
        return `
          <div class="ov-rank-row" data-ov-uid="${escapeHtml(p.id)}" title="Click to filter by ${escapeHtml(p.name)}">
            <img class="ov-rank-avatar" src="${avatar}" alt="" />
            <div class="ov-rank-main">
              <div class="ov-rank-top">
                <span class="ov-rank-name" style="color:${color}">${escapeHtml(p.name)}</span>
                <span class="ov-rank-val">${p.staffReplyCount || 0} sent <span class="ov-rank-pct">· ${p.commentCount || 0} comments</span></span>
              </div>
              <div class="ov-bar-track"><div class="ov-bar-fill" style="width:${barPct}%;background:${color}"></div></div>
            </div>
          </div>
        `;
      }).join('') || '<div class="ov-empty">No staff activity recorded.</div>';

      voiceDurationHtml = `
        <section class="ov-section">
          <div class="ov-section-head">
            <h3>Staff Activity Breakdown</h3>
            <span class="ov-section-note">${staffList.length} staff member${staffList.length === 1 ? '' : 's'}</span>
          </div>
          <div class="ov-rank-list">${staffRows}</div>
        </section>
      `;
    } else if (ov.hasVoiceDuration && ov.voiceLeaderboard.length > 0) {
      const VOICE_LIMIT = 15;
      const maxDur = Math.max(1, ov.voiceLeaderboard[0].totalMs);
      const remainingVoice = Math.max(0, ov.voiceLeaderboard.length - VOICE_LIMIT);
      const rows = ov.voiceLeaderboard.slice(0, VOICE_LIMIT).map((r) => {
        const pct = ov.sessionDurationMs > 0 ? Math.min(100, Math.round((r.totalMs / ov.sessionDurationMs) * 100)) : 0;
        const barPct = Math.max(3, Math.round((r.totalMs / maxDur) * 100));
        const color = getUserColor(r.id);
        const avatar = getAvatarDataUri(r.id, r.name, state.pfpStyle);
        return `
          <div class="ov-rank-row" data-ov-uid="${escapeHtml(r.id)}" title="Click to filter chat by ${escapeHtml(r.name)}">
            <img class="ov-rank-avatar" src="${avatar}" alt="" />
            <div class="ov-rank-main">
              <div class="ov-rank-top">
                <span class="ov-rank-name" style="color:${color}">${escapeHtml(r.name)}</span>
                <span class="ov-rank-val">${escapeHtml(formatDurationMs(r.totalMs))} <span class="ov-rank-pct">(${pct}% · ${r.joins}j/${r.leaves}l)</span></span>
              </div>
              <div class="ov-bar-track"><div class="ov-bar-fill" style="width:${barPct}%;background:${color}"></div></div>
            </div>
          </div>
        `;
      }).join('') + (remainingVoice > 0 ? `<div class="ov-rank-more">and ${remainingVoice} ${remainingVoice === 1 ? 'other' : 'others'}</div>` : '');

      voiceDurationHtml = `
        <section class="ov-section">
          <div class="ov-section-head">
            <h3>Time Connected in Voice Chat</h3>
            <span class="ov-section-note">${ov.voiceLeaderboard.length} members tracked</span>
          </div>
          <div class="ov-rank-list">${rows}</div>
        </section>
      `;
    } else {
      voiceDurationHtml = `
        <section class="ov-section ov-section-muted">
          <div class="ov-section-head">
            <h3>Time Connected in Voice Chat</h3>
          </div>
          <div class="ov-empty">
            Join/leave voice events are not recorded in ${escapeHtml(srcInfo.label)} logs, so connected VC duration is only available for Mr. Nightfall transcripts.
          </div>
        </section>
      `;
    }

    // Extra breakdown chips + Reactions (for Quark)
    const breakdownChips = [
      { label: 'Replies', val: ov.replyCount },
      { label: 'Edited', val: ov.editedCount },
      { label: 'Deleted', val: ov.deletedCount },
      { label: 'Embeds', val: ov.embedCount },
      { label: 'Stickers', val: ov.stickerCount },
      { label: 'Attachments', val: stats.attachmentCount },
      { label: 'Renames', val: ov.renameEvents },
      { label: 'Reactions', val: ov.reactionCount }
    ].filter((c) => c.val > 0);

    const breakdownHtml = breakdownChips.length
      ? `<div class="ov-chip-row">${breakdownChips.map((c) => `<span class="ov-stat-chip"><strong>${c.val}</strong> ${escapeHtml(c.label)}</span>`).join('')}</div>`
      : '';

    const reactionsHtml = ov.topReactions.length
      ? `
        <section class="ov-section">
          <div class="ov-section-head">
            <h3>Top Reactions</h3>
            <span class="ov-section-note">${ov.reactionCount} total</span>
          </div>
          <div class="ov-reactions-grid">
            ${ov.topReactions.map((r) => `
              <span class="reaction-pill" title="${escapeHtml(r.isCustom ? `:${r.emoji}:` : r.emoji)} (${r.count})">
                ${r.isCustom && r.url
                  ? `<img class="reaction-emoji-img" src="${escapeHtml(r.url)}" alt=":${escapeHtml(r.emoji)}:" />`
                  : `<span class="reaction-emoji">${escapeHtml(r.emoji)}</span>`}
                <span class="reaction-name">${r.count}</span>
              </span>
            `).join('')}
          </div>
        </section>
      `
      : '';

    const overlapSectionHtml = ov.hasVoiceDuration && ov.voiceLeaderboard.length > 0
      ? `
        <section class="ov-section" id="ovOverlapSection">
          <div class="ov-section-head ov-overlap-head">
            <div>
              <h3>Member Overlap Graph</h3>
              <span class="ov-section-note">○ Joined ── ○ Left · Hover to inspect overlaps · Click a row to filter</span>
            </div>
            <div class="ov-overlap-controls">
              <button type="button" class="ov-sort-btn active" data-overlap-sort="firstJoin">First Joined</button>
              <button type="button" class="ov-sort-btn" data-overlap-sort="duration">Longest Time</button>
              <button type="button" class="ov-sort-btn ov-fullscreen-btn" id="btnOverlapFullscreen" title="Expand Member Overlap Graph to full screen">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="15 3 21 3 21 9"></polyline>
                  <polyline points="9 21 3 21 3 15"></polyline>
                  <line x1="21" y1="3" x2="14" y2="10"></line>
                  <line x1="3" y1="21" x2="10" y2="14"></line>
                </svg>
                <span>Fullscreen</span>
              </button>
            </div>
          </div>
          <div class="ov-overlap-scroll" id="ovOverlapScroll">
            <canvas id="ovOverlapCanvas" class="ov-overlap-canvas"></canvas>
          </div>
          <div id="ovOverlapTooltip" class="ov-overlap-tooltip hidden"></div>
        </section>
      `
      : '';

    el.overviewBody.innerHTML = `
      <div class="ov-kpi-grid">${kpiHtml}</div>
      ${breakdownHtml}
      ${overlapSectionHtml}
      <section class="ov-section">
        <div class="ov-section-head">
          <h3>Message Activity Over Time</h3>
          <span class="ov-section-note">${ov.bucketMin}m intervals · <span class="ov-dot human"></span>Human <span class="ov-dot bot"></span>Bot</span>
        </div>
        <div class="ov-chart-wrap">${buildActivityChartSvg(ov.buckets)}</div>
      </section>
      <div class="ov-two-col">
        <section class="ov-section">
          <div class="ov-section-head">
            <h3>Top Chatters</h3>
            <span class="ov-section-note">Click a user to filter</span>
          </div>
          <div class="ov-rank-list">${topChattersHtml}</div>
        </section>
        ${voiceDurationHtml}
      </div>
      ${reactionsHtml}
    `;

    el.overviewModal.classList.remove('hidden');

    if (ov.hasVoiceDuration && ov.voiceLeaderboard.length > 0) {
      initMemberOverlapGraph(ov);
    }
  }

  let overlapCleanup = null;

  function initMemberOverlapGraph(ov) {
    if (overlapCleanup) {
      overlapCleanup();
      overlapCleanup = null;
    }

    const sectionEl = document.getElementById('ovOverlapSection');
    const scrollEl = document.getElementById('ovOverlapScroll');
    const canvas = document.getElementById('ovOverlapCanvas');
    const tooltip = document.getElementById('ovOverlapTooltip');
    const btnFullscreen = document.getElementById('btnOverlapFullscreen');
    if (!sectionEl || !scrollEl || !canvas || !tooltip) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let sortMode = 'firstJoin';
    let isFullscreen = false;
    let rows = [];
    const buildRows = () => {
      rows = ov.voiceLeaderboard
        .filter((r) => r.intervals && r.intervals.length > 0)
        .map((r) => ({
          id: r.id,
          name: r.name,
          shortLabel: r.name,
          color: getUserColor(r.id),
          totalMs: r.totalMs,
          firstJoinMs: r.firstJoinMs !== null ? r.firstJoinMs : ov.sessionStartMs,
          intervals: r.intervals
        }));
      if (sortMode === 'firstJoin') {
        rows.sort((a, b) => a.firstJoinMs - b.firstJoinMs || b.totalMs - a.totalMs);
      } else {
        rows.sort((a, b) => b.totalMs - a.totalMs || a.firstJoinMs - b.firstJoinMs);
      }
    };
    buildRows();

    const HEADER_H = 26;
    const ROW_H = 24;
    const PAD_R = 16;
    const PAD_B = 10;
    const spanMs = Math.max(1000, ov.sessionDurationMs);

    let cssW = 680;
    let cssH = HEADER_H + rows.length * ROW_H + PAD_B;
    let labelW = 134;
    let hoverX = null;
    let hoverRow = -1;
    let rafId = 0;

    function timeToX(ms) {
      const plotW = Math.max(40, cssW - labelW - PAD_R);
      return labelW + ((ms - ov.sessionStartMs) / spanMs) * plotW;
    }

    function xToTime(x) {
      const plotW = Math.max(40, cssW - labelW - PAD_R);
      const ratio = Math.min(1, Math.max(0, (x - labelW) / plotW));
      return ov.sessionStartMs + ratio * spanMs;
    }

    function truncateLabel(text, maxPx) {
      if (ctx.measureText(text).width <= maxPx) return text;
      let s = text;
      while (s.length > 1 && ctx.measureText(s + '…').width > maxPx) {
        s = s.slice(0, -1);
      }
      return s + '…';
    }

    function recomputeLabels() {
      ctx.font = '600 11.5px Inter, system-ui, sans-serif';
      const maxPx = labelW - 14;
      for (let i = 0; i < rows.length; i++) {
        rows[i].shortLabel = truncateLabel(rows[i].name, maxPx);
      }
    }

    function resize() {
      const rect = scrollEl.getBoundingClientRect();
      cssW = Math.max(360, Math.floor(rect.width - 2));
      labelW = cssW < 520 ? 94 : (isFullscreen ? 176 : 134);
      cssH = HEADER_H + rows.length * ROW_H + PAD_B;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      recomputeLabels();
      draw();
    }

    function draw() {
      rafId = 0;
      ctx.clearRect(0, 0, cssW, cssH);

      const plotW = Math.max(40, cssW - labelW - PAD_R);
      const scrubbing = hoverX !== null && hoverX >= labelW && hoverX <= cssW - PAD_R;
      const hoverTimeMs = scrubbing ? xToTime(hoverX) : null;

      // Time axis ticks & vertical gridlines
      const ticks = cssW < 520 ? 4 : (isFullscreen ? 9 : 5);
      ctx.font = '500 10.5px Inter, system-ui, sans-serif';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < ticks; i++) {
        const frac = ticks === 1 ? 0 : i / (ticks - 1);
        const x = labelW + frac * plotW;
        const tMs = ov.sessionStartMs + frac * spanMs;

        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, HEADER_H - 2);
        ctx.lineTo(Math.round(x) + 0.5, cssH - PAD_B);
        ctx.stroke();

        ctx.fillStyle = '#949ba4';
        ctx.textAlign = i === 0 ? 'left' : (i === ticks - 1 ? 'right' : 'center');
        ctx.fillText(formatTimeShort(new Date(tMs)), x, 11);
      }

      // Header bottom divider
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath();
      ctx.moveTo(0, HEADER_H - 0.5);
      ctx.lineTo(cssW, HEADER_H - 0.5);
      ctx.stroke();

      // Rows & dumbbell intervals (o─────o)
      const radius = 4;
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const rowTop = HEADER_H + i * ROW_H;
        const cy = rowTop + ROW_H / 2;

        // Check if this user is connected at hoverTimeMs
        let activeAtHover = false;
        if (hoverTimeMs !== null) {
          for (let k = 0; k < r.intervals.length; k++) {
            const seg = r.intervals[k];
            if (hoverTimeMs >= seg.start && hoverTimeMs <= seg.end) {
              activeAtHover = true;
              break;
            }
          }
        }

        // Row background highlight / zebra stripe
        if (i === hoverRow) {
          ctx.fillStyle = 'rgba(88, 101, 242, 0.14)';
          ctx.fillRect(0, rowTop, cssW, ROW_H);
        } else if (i % 2 === 1) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
          ctx.fillRect(0, rowTop, cssW, ROW_H);
        }

        const dimmed = scrubbing && !activeAtHover && i !== hoverRow;
        ctx.save();
        ctx.globalAlpha = dimmed ? 0.28 : 1;

        // User name label (pre-truncated on resize for zero per-frame measureText)
        ctx.font = (i === hoverRow || activeAtHover)
          ? '600 11.5px Inter, system-ui, sans-serif'
          : '500 11.5px Inter, system-ui, sans-serif';
        ctx.fillStyle = r.color;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(r.shortLabel, 6, cy);

        // Draw each [start, end] dumbbell segment
        for (let k = 0; k < r.intervals.length; k++) {
          const seg = r.intervals[k];
          const x1 = timeToX(seg.start);
          const x2 = Math.max(x1 + 2, timeToX(seg.end));

          // Connecting line
          ctx.strokeStyle = r.color;
          ctx.lineWidth = (i === hoverRow || activeAtHover) ? 2.6 : 2;
          ctx.beginPath();
          ctx.moveTo(x1, cy);
          ctx.lineTo(x2, cy);
          ctx.stroke();

          // Left endpoint circle (Joined)
          ctx.fillStyle = '#232428';
          ctx.strokeStyle = r.color;
          ctx.lineWidth = 1.9;
          ctx.beginPath();
          ctx.arc(x1, cy, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Right endpoint circle (Left)
          ctx.beginPath();
          ctx.arc(x2, cy, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Intersection highlight dot on active overlap at scrubber
        if (scrubbing && activeAtHover) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(hoverX, cy, 3, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      // Vertical hover scrubber line
      if (scrubbing) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(Math.round(hoverX) + 0.5, HEADER_H);
        ctx.lineTo(Math.round(hoverX) + 0.5, cssH - PAD_B);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    function updateTooltip(clientX, clientY) {
      const scrubbing = hoverX !== null && hoverX >= labelW && hoverX <= cssW - PAD_R;
      if (!scrubbing && hoverRow < 0) {
        tooltip.classList.add('hidden');
        return;
      }

      const hoverTimeMs = scrubbing ? xToTime(hoverX) : null;
      const lines = [];

      if (hoverTimeMs !== null) {
        let overlapCount = 0;
        for (let i = 0; i < rows.length; i++) {
          const segs = rows[i].intervals;
          for (let k = 0; k < segs.length; k++) {
            if (hoverTimeMs >= segs[k].start && hoverTimeMs <= segs[k].end) {
              overlapCount++;
              break;
            }
          }
        }
        lines.push(`<div class="ov-tt-time">${escapeHtml(formatTimeShort(new Date(hoverTimeMs)))} · <strong>${overlapCount}</strong> in VC</div>`);
      }

      if (hoverRow >= 0 && hoverRow < rows.length) {
        const r = rows[hoverRow];
        lines.push(`<div class="ov-tt-user" style="color:${r.color}">${escapeHtml(r.name)} <span class="ov-tt-dur">(${escapeHtml(formatDurationMs(r.totalMs))} total)</span></div>`);
        // Show hovered segment or first few segments
        let matchedSeg = null;
        if (hoverTimeMs !== null) {
          matchedSeg = r.intervals.find((s) => hoverTimeMs >= s.start && hoverTimeMs <= s.end) || null;
        }
        if (matchedSeg) {
          lines.push(`<div class="ov-tt-seg">Session: ${escapeHtml(formatTimeShort(new Date(matchedSeg.start)))} → ${escapeHtml(formatTimeShort(new Date(matchedSeg.end)))}${matchedSeg.inferredEnd ? ' (VC end)' : ''} · ${escapeHtml(formatDurationMs(matchedSeg.end - matchedSeg.start))}</div>`);
        } else {
          lines.push(`<div class="ov-tt-seg">${r.intervals.length} session${r.intervals.length === 1 ? '' : 's'} · Click row to filter chat</div>`);
        }
      }

      tooltip.innerHTML = lines.join('');
      tooltip.classList.remove('hidden');

      const sectionRect = scrollEl.parentElement.getBoundingClientRect();
      const ttW = tooltip.offsetWidth || 220;
      const ttH = tooltip.offsetHeight || 56;
      let left = clientX - sectionRect.left + 14;
      if (left + ttW > sectionRect.width - 8) {
        left = Math.max(8, clientX - sectionRect.left - ttW - 14);
      }
      let top = clientY - sectionRect.top - ttH - 10;
      if (top < 8) top = clientY - sectionRect.top + 14;
      tooltip.style.left = `${left}px`;
      tooltip.style.top = `${top}px`;
    }

    const onMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      hoverX = x;
      hoverRow = y >= HEADER_H ? Math.floor((y - HEADER_H) / ROW_H) : -1;
      if (hoverRow >= rows.length) hoverRow = -1;
      canvas.style.cursor = hoverRow >= 0 ? 'pointer' : 'crosshair';
      if (!rafId) rafId = requestAnimationFrame(draw);
      updateTooltip(e.clientX, e.clientY);
    };

    const onLeave = () => {
      hoverX = null;
      hoverRow = -1;
      tooltip.classList.add('hidden');
      if (!rafId) rafId = requestAnimationFrame(draw);
    };

    const onClick = () => {
      if (hoverRow >= 0 && hoverRow < rows.length) {
        const uid = rows[hoverRow].id;
        closeOverview();
        toggleUserFilter(uid);
      }
    };

    const setFullscreen = (next) => {
      isFullscreen = Boolean(next);
      sectionEl.classList.toggle('ov-fullscreen', isFullscreen);
      if (btnFullscreen) {
        btnFullscreen.classList.toggle('active', isFullscreen);
        btnFullscreen.innerHTML = isFullscreen
          ? `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 14 10 14 10 20"></polyline><polyline points="20 10 14 10 14 4"></polyline><line x1="14" y1="10" x2="21" y2="3"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg><span>Exit Fullscreen</span>`
          : `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg><span>Fullscreen</span>`;
      }
      requestAnimationFrame(() => resize());
    };

    const onFullscreenClick = () => setFullscreen(!isFullscreen);
    if (btnFullscreen) {
      btnFullscreen.addEventListener('click', onFullscreenClick);
    }

    const sortBtns = sectionEl.querySelectorAll('[data-overlap-sort]');
    const onSortClick = (e) => {
      const btn = e.currentTarget;
      const next = btn.getAttribute('data-overlap-sort');
      if (!next || next === sortMode) return;
      sortMode = next;
      sortBtns.forEach((b) => b.classList.toggle('active', b === btn));
      buildRows();
      resize();
    };
    sortBtns.forEach((b) => b.addEventListener('click', onSortClick));

    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('mouseleave', onLeave);
    canvas.addEventListener('click', onClick);

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => resize());
      ro.observe(scrollEl);
    }
    resize();

    overlapCleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (ro) ro.disconnect();
      sectionEl.classList.remove('ov-fullscreen');
      canvas.removeEventListener('mousemove', onMove);
      canvas.removeEventListener('mouseleave', onLeave);
      canvas.removeEventListener('click', onClick);
      if (btnFullscreen) btnFullscreen.removeEventListener('click', onFullscreenClick);
      sortBtns.forEach((b) => b.removeEventListener('click', onSortClick));
    };
  }

  function closeOverview() {
    if (overlapCleanup) {
      overlapCleanup();
      overlapCleanup = null;
    }
    if (el.overviewModal) {
      el.overviewModal.classList.add('hidden');
    }
  }

  // Initialize controls & events
  function init() {
    // Populate timezones
    for (const tz of TIMEZONE_OPTIONS) {
      const opt = document.createElement('option');
      opt.value = tz.value;
      opt.textContent = tz.label;
      el.timezoneSelect.appendChild(opt);
    }
    el.timezoneSelect.value = TIMEZONE_OPTIONS.some((t) => t.value === state.timezone)
      ? state.timezone
      : 'LOCAL';

    el.btnClockFormat.textContent = state.hour12 ? '12h' : '24h';
    if (el.btnDetailedTime) {
      el.btnDetailedTime.classList.toggle('active', state.detailedTimestamps);
    }
    el.pfpStyleSelect.value = state.pfpStyle;

    // File pickers
    const openPicker = () => {
      el.fileInput.value = '';
      el.fileInput.click();
    };
    el.btnAddFile.addEventListener('click', openPicker);
    el.btnOpenPicker.addEventListener('click', openPicker);
    el.btnHeroOpen.addEventListener('click', openPicker);
    el.fileInput.addEventListener('change', (e) => handleFiles(e.target.files));

    // Drag & Drop
    let dragDepth = 0;
    window.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragDepth++;
      el.dragOverlay.classList.remove('hidden');
    });
    window.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    window.addEventListener('dragleave', (e) => {
      e.preventDefault();
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) el.dragOverlay.classList.add('hidden');
    });
    window.addEventListener('drop', (e) => {
      e.preventDefault();
      dragDepth = 0;
      el.dragOverlay.classList.add('hidden');
      if (e.dataTransfer && e.dataTransfer.files) {
        handleFiles(e.dataTransfer.files);
      }
    });

    // Timezone & Clock
    el.timezoneSelect.addEventListener('change', () => {
      state.timezone = el.timezoneSelect.value;
      localStorage.setItem('nfd_tz', state.timezone);
      renderActiveTranscript();
    });

    el.btnClockFormat.addEventListener('click', () => {
      state.hour12 = !state.hour12;
      localStorage.setItem('nfd_hour12', String(state.hour12));
      el.btnClockFormat.textContent = state.hour12 ? '12h' : '24h';
      renderActiveTranscript();
    });

    if (el.btnDetailedTime) {
      el.btnDetailedTime.addEventListener('click', () => {
        state.detailedTimestamps = !state.detailedTimestamps;
        localStorage.setItem('nfd_detailed_ts', String(state.detailedTimestamps));
        el.btnDetailedTime.classList.toggle('active', state.detailedTimestamps);
        renderActiveTranscript();
      });
    }

    // VC Overview Modal
    if (el.btnOverview) {
      el.btnOverview.addEventListener('click', openOverview);
    }
    if (el.btnCloseOverview) {
      el.btnCloseOverview.addEventListener('click', closeOverview);
    }
    if (el.overviewModal) {
      el.overviewModal.addEventListener('click', (e) => {
        if (e.target === el.overviewModal) {
          closeOverview();
          return;
        }
        const rankRow = e.target.closest('[data-ov-uid]');
        if (rankRow) {
          const uid = rankRow.getAttribute('data-ov-uid');
          closeOverview();
          toggleUserFilter(uid);
        }
      });
    }
    el.channelWelcome.addEventListener('click', (e) => {
      if (e.target.closest('[data-open-overview]')) {
        openOverview();
      }
    });

    // PFP Style
    el.pfpStyleSelect.addEventListener('change', () => {
      state.pfpStyle = el.pfpStyleSelect.value;
      localStorage.setItem('nfd_pfp_style', state.pfpStyle);
      renderIdDemo();
      renderActiveTranscript();
    });

    // Deterministic Discord ID Demo
    if (el.demoIdInput) {
      el.demoIdInput.addEventListener('input', renderIdDemo);
    }
    if (el.btnDemoRandom) {
      el.btnDemoRandom.addEventListener('click', () => {
        demoCursor = (demoCursor + 1) % DEMO_EXAMPLES.length;
        el.demoIdInput.value = DEMO_EXAMPLES[demoCursor].id;
        renderIdDemo();
      });
    }
    renderIdDemo();

    // Toggles
    if (el.btnToggleComments) {
      el.btnToggleComments.addEventListener('click', () => {
        state.showComments = !state.showComments;
        el.btnToggleComments.classList.toggle('active', state.showComments);
        renderActiveTranscript();
      });
    }

    el.btnToggleSystem.addEventListener('click', () => {
      state.showSystem = !state.showSystem;
      el.btnToggleSystem.classList.toggle('active', state.showSystem);
      renderActiveTranscript();
    });

    el.btnToggleDeleted.addEventListener('click', () => {
      state.showDeleted = !state.showDeleted;
      el.btnToggleDeleted.classList.toggle('active', state.showDeleted);
      renderActiveTranscript();
    });

    // Mobile drawer helpers
    const syncBackdrop = () => {
      if (!el.mobileBackdrop) return;
      const anyOpen =
        el.sidebarLeft.classList.contains('open') ||
        el.memberSidebar.classList.contains('force-open');
      el.mobileBackdrop.classList.toggle('hidden', !anyOpen);
    };

    const closeDrawers = () => {
      el.sidebarLeft.classList.remove('open');
      el.memberSidebar.classList.remove('force-open');
      if (window.innerWidth <= 1020) {
        state.showMembers = false;
        el.btnToggleMembers.classList.remove('active');
      }
      syncBackdrop();
    };

    if (window.innerWidth <= 1020) {
      state.showMembers = false;
      el.btnToggleMembers.classList.remove('active');
    }

    if (el.mobileBackdrop) {
      el.mobileBackdrop.addEventListener('click', closeDrawers);
    }

    // Delegated click handler for all messages (zero per-message listeners)
    el.messagesList.addEventListener('click', (e) => {
      const replyEl = e.target.closest('.msg-reply[data-jump-index]');
      if (replyEl) {
        const targetIdx = replyEl.getAttribute('data-jump-index');
        const targetEl = document.getElementById(`msg-${targetIdx}`);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          targetEl.classList.remove('flash-highlight');
          void targetEl.offsetWidth;
          targetEl.classList.add('flash-highlight');
        }
        return;
      }

      const editToggle = e.target.closest('[data-toggle-edit]');
      if (editToggle) {
        const msgRow = editToggle.closest('.msg-row');
        const drawer = msgRow && msgRow.querySelector('.edit-history');
        if (drawer) drawer.classList.toggle('hidden');
        return;
      }

      const imgEl = e.target.closest('.attachment-media-img');
      if (imgEl) {
        openLightbox(imgEl.src, imgEl.getAttribute('data-lightbox-caption') || '');
        return;
      }

      const userNode = e.target.closest('[data-uid]');
      if (userNode) {
        toggleUserFilter(userNode.getAttribute('data-uid'));
      }
    });

    el.btnToggleMembers.addEventListener('click', () => {
      state.showMembers = !state.showMembers;
      el.btnToggleMembers.classList.toggle('active', state.showMembers);
      if (window.innerWidth <= 1020) {
        if (state.showMembers) el.sidebarLeft.classList.remove('open');
        el.memberSidebar.classList.toggle('force-open', state.showMembers);
        syncBackdrop();
      } else {
        el.memberSidebar.classList.toggle('hidden', !state.showMembers);
      }
    });

    el.btnToggleLeft.addEventListener('click', () => {
      const willOpen = !el.sidebarLeft.classList.contains('open');
      if (willOpen) {
        el.memberSidebar.classList.remove('force-open');
        if (window.innerWidth <= 1020) {
          state.showMembers = false;
          el.btnToggleMembers.classList.remove('active');
        }
      }
      el.sidebarLeft.classList.toggle('open', willOpen);
      syncBackdrop();
    });

    // Search (only re-renders filter banner + messages, avoiding sidebar/welcome rebuilds)
    const refreshFilteredMessages = () => {
      const active = getActiveTranscript();
      if (!active) return;
      updateFilterBanner(active.data.peopleById);
      renderMessages(active);
    };

    let searchTimer = null;
    el.searchInput.addEventListener('input', () => {
      state.searchQuery = el.searchInput.value;
      el.btnClearSearch.classList.toggle('hidden', !state.searchQuery);
      clearTimeout(searchTimer);
      searchTimer = setTimeout(refreshFilteredMessages, 120);
    });

    el.btnClearSearch.addEventListener('click', () => {
      state.searchQuery = '';
      el.searchInput.value = '';
      el.btnClearSearch.classList.add('hidden');
      refreshFilteredMessages();
    });

    el.btnClearFilters.addEventListener('click', () => {
      state.filterUserId = null;
      state.searchQuery = '';
      el.searchInput.value = '';
      el.btnClearSearch.classList.add('hidden');
      renderActiveTranscript();
    });

    // Lightbox & Escape
    el.lightboxClose.addEventListener('click', closeLightbox);
    el.lightbox.addEventListener('click', (e) => {
      if (e.target === el.lightbox) closeLightbox();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const fsSection = document.querySelector('#ovOverlapSection.ov-fullscreen');
        if (fsSection) {
          const btn = document.getElementById('btnOverlapFullscreen');
          if (btn) btn.click();
          return;
        }
        closeLightbox();
        closeOverview();
      }
    });
  }

  init();
})();

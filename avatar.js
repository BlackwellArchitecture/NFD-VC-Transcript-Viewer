// Deterministic Discord ID Color & Procedural SVG Avatar Generator
// Every Discord user ID maps to the exact same color and unique SVG across all transcripts.

(function (global) {
  'use strict';

  const MR_NIGHTFALL_ID = '1450541914897121320';

  // FNV-1a 32-bit hash for arbitrary string seeds (handles 64-bit Discord snowflakes cleanly)
  function hashString(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0xdeadbeef;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 = Math.imul(h2 ^ ch, 2654435761);
    }
    h1 ^= h2 >>> 15;
    h1 = Math.imul(h1, 0x85ebca6b);
    h1 ^= h1 >>> 13;
    return h1 >>> 0;
  }

  // Mulberry32 deterministic PRNG
  function createRng(seedStr) {
    let a = hashString(String(seedStr));
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hsl(h, s, l) {
    return `hsl(${Math.round(((h % 360) + 360) % 360)}, ${Math.round(s)}%, ${Math.round(l)}%)`;
  }

  const colorCache = new Map();

  // Returns deterministic color metadata for a Discord ID (cached O(1))
  function getUserColorInfo(userId, isBot) {
    const id = String(userId || '0');
    if (colorCache.has(id)) {
      return colorCache.get(id);
    }
    if (id === MR_NIGHTFALL_ID) {
      const nf = {
        hexOrCss: '#c93b3b',
        hue: 0,
        sat: 58,
        light: 51,
        accent: '#ff6b6b',
        bgDark: '#26090c',
        bgMid: '#591218'
      };
      colorCache.set(id, nf);
      return nf;
    }

    const rng = createRng('color:' + id);
    const hue = Math.floor(rng() * 360);
    // Keep high readability on Discord's #313338 dark background
    const sat = 68 + Math.floor(rng() * 24); // 68..91%
    // Adjust lightness slightly for deep blue/violet vs bright yellow/green
    let baseLight = 66 + Math.floor(rng() * 11); // 66..76%
    if (hue >= 215 && hue <= 275) {
      baseLight = Math.max(baseLight, 72); // lift blues/purples for dark-bg legibility
    } else if (hue >= 45 && hue <= 85) {
      baseLight = Math.min(baseLight, 68); // soften neon yellows
    }

    const accentShift = (rng() > 0.5 ? 1 : -1) * (110 + Math.floor(rng() * 80));
    const accentHue = (hue + accentShift + 360) % 360;

    const info = {
      hexOrCss: hsl(hue, sat, baseLight),
      hue,
      sat,
      light: baseLight,
      accent: hsl(accentHue, Math.min(92, sat + 5), 68),
      accent2: hsl((hue + 42) % 360, sat, 76),
      bgDark: hsl(hue, 32 + Math.floor(rng() * 20), 16 + Math.floor(rng() * 8)),
      bgMid: hsl((hue + 18) % 360, 42 + Math.floor(rng() * 20), 26 + Math.floor(rng() * 10))
    };
    colorCache.set(id, info);
    return info;
  }

  function getUserColor(userId, isBot) {
    return getUserColorInfo(userId, isBot).hexOrCss;
  }

  // Special dark crimson crest SVG for Mr. Nightfall
  function buildMrNightfallSvg() {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <defs>
        <radialGradient id="nf-g" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stop-color="#8b111a"/>
          <stop offset="65%" stop-color="#3a070b"/>
          <stop offset="100%" stop-color="#140305"/>
        </radialGradient>
      </defs>
      <rect width="64" height="64" fill="url(#nf-g)"/>
      <circle cx="32" cy="32" r="24" fill="none" stroke="#c92a2a" stroke-width="2.5" opacity="0.75"/>
      <polygon points="32,12 48,32 32,52 16,32" fill="#1b0406" stroke="#e03131" stroke-width="2"/>
      <path d="M32 19 L36 32 L32 45 L28 32 Z" fill="#ff4d4f" opacity="0.9"/>
      <circle cx="32" cy="24" r="3" fill="#ffd8d8"/>
    </svg>`;
  }

  // Style 1: "Shapes" — Rich, unique multi-layer geometric SVG seeded by Discord ID
  function buildShapesSvg(userId, colorInfo) {
    const rng = createRng('pfp-shapes:' + userId);
    const gid = 'g' + hashString('grad:' + userId).toString(36);
    const angle = Math.floor(rng() * 4) * 45;
    const primary = colorInfo.hexOrCss;
    const accent = colorInfo.accent;
    const accent2 = colorInfo.accent2;
    const bg1 = colorInfo.bgDark;
    const bg2 = colorInfo.bgMid;

    const parts = [];

    // Background gradient
    const x2 = angle === 0 ? '100%' : angle === 90 ? '0%' : '100%';
    const y2 = angle === 0 ? '0%' : '100%';
    parts.push(`<defs><linearGradient id="${gid}" x1="0%" y1="0%" x2="${x2}" y2="${y2}"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs>`);
    parts.push(`<rect width="64" height="64" fill="url(#${gid})"/>`);

    // Backdrop layer (1 of 4 patterns)
    const bgPattern = Math.floor(rng() * 4);
    if (bgPattern === 0) {
      const cx = Math.floor(rng() * 44) + 10;
      const cy = Math.floor(rng() * 44) + 10;
      const r = 22 + Math.floor(rng() * 14);
      parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${primary}" opacity="0.22"/>`);
    } else if (bgPattern === 1) {
      const flip = rng() > 0.5;
      parts.push(`<polygon points="${flip ? '0,0 64,0 0,64' : '64,0 64,64 0,64'}" fill="${accent}" opacity="0.18"/>`);
    } else if (bgPattern === 2) {
      const rot = Math.floor(rng() * 180);
      parts.push(`<g transform="rotate(${rot} 32 32)" opacity="0.16">
        <rect x="-10" y="14" width="84" height="8" fill="${primary}"/>
        <rect x="-10" y="34" width="84" height="12" fill="${accent}"/>
      </g>`);
    } else {
      parts.push(`<circle cx="32" cy="32" r="24" fill="none" stroke="${primary}" stroke-width="6" stroke-dasharray="${8 + Math.floor(rng() * 10)} ${6 + Math.floor(rng() * 8)}" opacity="0.26"/>`);
    }

    // Focal motif (1 of 6 distinct archetypes)
    const motif = Math.floor(rng() * 6);
    const rot = Math.floor(rng() * 8) * 45;

    if (motif === 0) {
      // Layered rings + crescent orb
      const ox = 24 + Math.floor(rng() * 16);
      const oy = 24 + Math.floor(rng() * 16);
      parts.push(`<circle cx="${ox}" cy="${oy}" r="18" fill="${primary}"/>`);
      parts.push(`<circle cx="${64 - ox}" cy="${64 - oy}" r="13" fill="${accent}" opacity="0.88"/>`);
      parts.push(`<circle cx="32" cy="32" r="7" fill="${bg1}"/>`);
      parts.push(`<circle cx="32" cy="32" r="3.5" fill="${accent2}"/>`);
    } else if (motif === 1) {
      // Crystal / Diamond shard
      const w = 14 + Math.floor(rng() * 9);
      const h = 19 + Math.floor(rng() * 8);
      parts.push(`<g transform="rotate(${rot} 32 32)">
        <polygon points="32,${32 - h} ${32 + w},32 32,${32 + h} ${32 - w},32" fill="${primary}"/>
        <polygon points="32,${32 - h} ${32 + w},32 32,32" fill="${accent2}" opacity="0.65"/>
        <polygon points="32,32 ${32 - w},32 32,${32 + h}" fill="${accent}" opacity="0.75"/>
      </g>`);
    } else if (motif === 2) {
      // Bauhaus geometric composition
      const s = 16 + Math.floor(rng() * 8);
      parts.push(`<g transform="rotate(${rot} 32 32)">
        <rect x="12" y="12" width="${s}" height="${s}" rx="${rng() > 0.5 ? 4 : 0}" fill="${primary}"/>
        <circle cx="43" cy="23" r="11" fill="${accent}"/>
        <path d="M 14 48 A 18 18 0 0 1 50 48 Z" fill="${accent2}" opacity="0.9"/>
      </g>`);
    } else if (motif === 3) {
      // Starburst / Polygon emblem
      const sides = 5 + Math.floor(rng() * 4); // 5..8
      const rOut = 22;
      const rIn = 10 + Math.floor(rng() * 6);
      const pts = [];
      for (let i = 0; i < sides * 2; i++) {
        const rad = i % 2 === 0 ? rOut : rIn;
        const a = (i * Math.PI) / sides - Math.PI / 2;
        pts.push(`${(32 + Math.cos(a) * rad).toFixed(1)},${(32 + Math.sin(a) * rad).toFixed(1)}`);
      }
      parts.push(`<g transform="rotate(${rot} 32 32)">
        <polygon points="${pts.join(' ')}" fill="${primary}"/>
        <circle cx="32" cy="32" r="${Math.max(5, rIn - 4)}" fill="${accent}"/>
      </g>`);
    } else if (motif === 4) {
      // Interlocking Orbitals / Twin Arcs
      parts.push(`<g transform="rotate(${rot} 32 32)">
        <circle cx="24" cy="32" r="15" fill="none" stroke="${primary}" stroke-width="6"/>
        <circle cx="40" cy="32" r="15" fill="none" stroke="${accent}" stroke-width="6" opacity="0.9"/>
        <circle cx="32" cy="32" r="5" fill="${accent2}"/>
      </g>`);
    } else {
      // Symmetrical Totem / Chevron
      parts.push(`<g transform="rotate(${rot} 32 32)">
        <polygon points="32,10 52,30 44,38 32,26 20,38 12,30" fill="${primary}"/>
        <polygon points="32,28 50,46 42,54 32,44 22,54 14,46" fill="${accent}"/>
        <circle cx="32" cy="18" r="3.5" fill="${accent2}"/>
      </g>`);
    }

    // Small unique accent dots/bars
    const dotCount = 1 + Math.floor(rng() * 3);
    for (let d = 0; d < dotCount; d++) {
      const dx = 10 + Math.floor(rng() * 44);
      const dy = 10 + Math.floor(rng() * 44);
      const dr = 2 + Math.floor(rng() * 3);
      parts.push(`<circle cx="${dx}" cy="${dy}" r="${dr}" fill="${d % 2 === 0 ? '#ffffff' : accent2}" opacity="${(0.35 + rng() * 0.45).toFixed(2)}"/>`);
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">${parts.join('')}</svg>`;
  }

  // Style 2: "Identicon" — Classic symmetrical 5x5 pixel grid
  function buildIdenticonSvg(userId, colorInfo) {
    const rng = createRng('pfp-identicon:' + userId);
    const primary = colorInfo.hexOrCss;
    const accent = colorInfo.accent;
    const bg = colorInfo.bgDark;

    const cell = 10;
    const pad = 7;
    const rects = [`<rect width="64" height="64" fill="${bg}"/>`];

    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        const v = rng();
        if (v > 0.44) {
          const fill = v > 0.8 ? accent : primary;
          const x1 = pad + col * cell;
          const y = pad + row * cell;
          rects.push(`<rect x="${x1}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${fill}"/>`);
          if (col < 2) {
            const mirrorCol = 4 - col;
            const x2 = pad + mirrorCol * cell;
            rects.push(`<rect x="${x2}" y="${y}" width="${cell}" height="${cell}" rx="2" fill="${fill}"/>`);
          }
        }
      }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">${rects.join('')}</svg>`;
  }

  // Style 3: "Monogram" — Smooth gradient + subtle ring + user initials
  function buildMonogramSvg(userId, displayName, colorInfo) {
    const gid = 'm' + hashString('mono:' + userId).toString(36);
    const cleaned = (displayName || '?').replace(/^[\[\(\{\s★☆🌠🥭🦄!\/]+/, '').trim();
    const chars = Array.from(cleaned || displayName || '?');
    const initials = (chars[0] || '?').toUpperCase() + (chars[1] && /[a-zA-Z0-9]/.test(chars[1]) ? chars[1].toUpperCase() : '');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${colorInfo.bgMid}"/>
          <stop offset="100%" stop-color="${colorInfo.bgDark}"/>
        </linearGradient>
      </defs>
      <rect width="64" height="64" fill="url(#${gid})"/>
      <circle cx="32" cy="32" r="25" fill="none" stroke="${colorInfo.hexOrCss}" stroke-width="2.5" opacity="0.5"/>
      <text x="32" y="39" text-anchor="middle" font-family="Segoe UI, Inter, sans-serif" font-size="22" font-weight="700" fill="${colorInfo.hexOrCss}">${escapeXml(initials)}</text>
    </svg>`;
  }

  function escapeXml(str) {
    return String(str).replace(/[<>&'"]/g, (c) => ({
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      "'": '&apos;',
      '"': '&quot;'
    }[c]));
  }

  const svgCache = new Map();

  function getAvatarDataUri(userId, displayName, style) {
    const mode = style || 'shapes';
    const id = String(userId || '0');
    const cacheKey = mode === 'monogram' ? `${id}|${mode}|${displayName || ''}` : `${id}|${mode}`;
    if (svgCache.has(cacheKey)) {
      return svgCache.get(cacheKey);
    }

    let svg;
    if (id === MR_NIGHTFALL_ID) {
      svg = buildMrNightfallSvg();
    } else {
      const info = getUserColorInfo(id);
      if (mode === 'identicon') {
        svg = buildIdenticonSvg(id, info);
      } else if (mode === 'monogram') {
        svg = buildMonogramSvg(id, displayName, info);
      } else {
        svg = buildShapesSvg(id, info);
      }
    }

    const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    svgCache.set(cacheKey, uri);
    return uri;
  }

  global.DiscordAvatar = {
    getUserColor,
    getUserColorInfo,
    getAvatarDataUri,
    MR_NIGHTFALL_ID
  };
})(window);

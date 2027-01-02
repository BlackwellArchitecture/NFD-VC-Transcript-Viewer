// NFD VC Transcript Parser
// Parses structured Discord VC transcript .txt files logged by Mr. Nightfall or Quark.

(function (global) {
  'use strict';

  const TIMESTAMP_LINE_RE = /^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\]\s+(.*)$/;
  const JOIN_RE = /^\*\s+(.+?)\s+\((\d{15,22})\)\s+joined$/;
  const LEAVE_RE = /^\*\s+(.+?)\s+\((\d{15,22})\)\s+left$/;
  const RENAME_RE = /^\*\s+Renamed from "(.*)" to "(.*)"$/;
  const MSG_HEADER_RE = /^(.+?)\s+\((\d{15,22})\)(?:\s+\[([^\]]+)\])?$/;
  const REPLY_USER_RE = /^\(reply to (.+),\s*(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\)$/;
  const REPLY_ID_RE = /^\(reply to message (\d+)\)$/;
  const BEFORE_EDIT_RE = /^\(before edit at (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\)$/;
  const FILE_RE = /^\[File\]\s+(.+?),\s+([^:]+):\s+(.+)$/;
  const STICKER_RE = /^\[Sticker\]\s+(.+)$/;
  const OWNER_RE = /^(.+?)\s+\((\d{15,22})\)$/;

  // Quark log patterns
  const QUARK_BLOCK_SEP_RE = /^={5,}\s*$/m;
  const QUARK_SECTION_SEP_RE = /^-{5,}\s*$/m;
  const QUARK_HEADER_RE = /^(.+?)\s+\((\d{15,22})\)\s+in\s+#(.+?)\s+\((\d{15,22})\)\s+@\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\s+UTC:\s*$/;
  const QUARK_DELETED_LINE_RE = /^Message Deleted:\s*(\d{15,22})\s*$/;
  const QUARK_EMOJI_CUSTOM_RE = /^Emoji:\s*(.+?)\s+\((https?:\/\/[^\s)]+)\)\s*$/;
  const QUARK_EMOJI_UNICODE_RE = /^Emoji:\s*(.+?)\s*$/;
  const QUARK_REACTOR_RE = /^(\d{15,22})\s+\(initial reactor\)\s*$/i;
  const LEGACY_BOT_TAG_RE = /#\d{4}$/;

  // ModMail log patterns
  const MODMAIL_BOT_ID = '575252669443211264';
  const MODMAIL_LINE_RE = /^\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})\]\s+(.+?)\s+\((User|Staff|Comment)\):\s*(.*)$/;
  const MODMAIL_CLOSED_RE = /^Closed the ticket(?::\s*([\s\S]*))?$/i;
  const MODMAIL_CLOSE_CMD_RE = /^=(?:a?close|sclose)(?:\s+([\s\S]*))?$/i;
  const MODMAIL_ATTACHMENT_RE = /\s*\(Attachment:\s*(https?:\/\/[^\s)]+)\)/g;

  function detectLogFormat(rawText) {
    const normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = normalized.split('\n');
    const scanLimit = Math.min(lines.length, 150);

    let sawQuarkSep = false;
    let sawQuarkHeader = false;
    let sawModMailLine = false;
    let sawNightfallTimestamp = false;
    let sawNightfallHeader = 0;

    for (let i = 0; i < scanLimit; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed) continue;

      if (/^={5,}$/.test(trimmed)) {
        sawQuarkSep = true;
      } else if (QUARK_HEADER_RE.test(trimmed)) {
        sawQuarkHeader = true;
        break;
      } else if (MODMAIL_LINE_RE.test(line)) {
        sawModMailLine = true;
        break;
      } else if (TIMESTAMP_LINE_RE.test(line)) {
        sawNightfallTimestamp = true;
        break;
      } else if (/^(Type|Owner|Start|End|People|Messages|Attachments|Channel ID):/i.test(trimmed)) {
        sawNightfallHeader++;
      }
    }

    if (sawModMailLine) return 'modmail';
    if (sawQuarkHeader) return 'quark';
    if (sawNightfallTimestamp || sawNightfallHeader >= 2) return 'nightfall';
    if (sawQuarkSep && QUARK_HEADER_RE.test(normalized)) return 'quark';
    return 'nightfall';
  }

  function parseUtcString(str) {
    if (!str) return null;
    const cleaned = str.trim().replace(/\s+UTC$/i, '');
    const m = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
    if (!m) return null;
    const ms = Date.UTC(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6])
    );
    return new Date(ms);
  }

  function parsePeopleList(str) {
    const people = [];
    const re = /(.+?)\s+\((\d{15,22})\)(?:,\s*|$)/g;
    let m;
    while ((m = re.exec(str)) !== null) {
      const name = m[1].trim();
      const id = m[2];
      if (name && id) {
        people.push({ name, id });
      }
    }
    return people;
  }

  function parseMessageTags(tagStr) {
    const result = {
      isBot: false,
      isEdited: false,
      deletedAtUtc: null,
      deletedAt: null,
      rawTags: []
    };
    if (!tagStr) return result;
    const parts = tagStr.split(',').map((p) => p.trim()).filter(Boolean);
    result.rawTags = parts;
    for (const part of parts) {
      if (part.toLowerCase() === 'bot') {
        result.isBot = true;
      } else if (part.toLowerCase() === 'edited') {
        result.isEdited = true;
      } else {
        const delMatch = part.match(/^deleted\s+(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})$/i);
        if (delMatch) {
          result.deletedAtUtc = delMatch[1];
          result.deletedAt = parseUtcString(delMatch[1]);
        }
      }
    }
    return result;
  }

  function inferEmbedAccent(title) {
    if (!title) return '#4e5058';
    const t = title.trim();
    if (t.startsWith('✅') || /joined vc/i.test(t)) return '#23a55a';
    if (t.startsWith('📌') || /sticky/i.test(t)) return '#5865f2';
    if (t.startsWith('🔊') || /join request/i.test(t)) return '#00a8fc';
    if (t.startsWith('❌') || /error|denied|failed|left vc/i.test(t)) return '#da373c';
    if (t.startsWith('⚠') || /warn/i.test(t)) return '#f0b232';
    return '#5865f2';
  }

  function finalizeEmbed(lines) {
    // Trim leading/trailing empty lines
    let start = 0;
    let end = lines.length - 1;
    while (start <= end && lines[start].trim() === '') start++;
    while (end >= start && lines[end].trim() === '') end--;
    const trimmed = lines.slice(start, end + 1);
    if (trimmed.length === 0) return null;

    let title = '';
    let footer = '';
    let bodyLines = trimmed.slice();

    if (bodyLines.length >= 2) {
      title = bodyLines.shift();
    } else {
      return {
        title: '',
        body: bodyLines.join('\n'),
        footer: '',
        color: '#5865f2'
      };
    }

    // Check if last line looks like a bot footer (e.g., "Mr. Nightfall" or "Mr. Nightfall - ...")
    if (bodyLines.length >= 2) {
      const last = bodyLines[bodyLines.length - 1].trim();
      if (/^Mr\.\s*Nightfall(\s*[-|•].*)?$/i.test(last)) {
        footer = bodyLines.pop().trim();
      }
    }

    // Trim trailing blank lines from body
    while (bodyLines.length && bodyLines[bodyLines.length - 1].trim() === '') {
      bodyLines.pop();
    }

    return {
      title,
      body: bodyLines.join('\n'),
      footer,
      color: inferEmbedAccent(title)
    };
  }

  function parseMessageBody(rawLines) {
    const contentLines = [];
    const embeds = [];
    const files = [];
    const stickers = [];
    const editHistory = [];
    let reply = null;
    let isForwarded = false;

    let mode = 'content'; // 'content' | 'embed' | 'edit'
    let currentEmbedLines = [];
    let currentEdit = null;

    function flushMode() {
      if (mode === 'embed') {
        const emb = finalizeEmbed(currentEmbedLines);
        if (emb) embeds.push(emb);
        currentEmbedLines = [];
      } else if (mode === 'edit' && currentEdit) {
        currentEdit.text = currentEdit.lines.join('\n').trim();
        delete currentEdit.lines;
        editHistory.push(currentEdit);
        currentEdit = null;
      }
      mode = 'content';
    }

    for (let i = 0; i < rawLines.length; i++) {
      const raw = rawLines[i];
      const isEightSpace = raw.startsWith('        ');
      const isFourSpace = raw.startsWith('    ');
      const line4 = isFourSpace ? raw.slice(4) : raw;

      // Inside an edit snapshot, 8-space indented lines belong to the snapshot
      if (mode === 'edit') {
        if (isEightSpace) {
          currentEdit.lines.push(raw.slice(8));
          continue;
        } else if (raw.trim() === '') {
          currentEdit.lines.push('');
          continue;
        } else {
          flushMode();
        }
      }

      // Check for special 4-space markers
      if (i === 0 && !reply) {
        const ru = line4.match(REPLY_USER_RE);
        if (ru) {
          reply = {
            type: 'user',
            authorName: ru[1].trim(),
            timestampUtc: ru[2],
            targetIndex: -1,
            targetMessage: null
          };
          continue;
        }
        const ri = line4.match(REPLY_ID_RE);
        if (ri) {
          reply = {
            type: 'id',
            messageId: ri[1],
            targetIndex: -1,
            targetMessage: null
          };
          continue;
        }
      }

      const be = line4.match(BEFORE_EDIT_RE);
      if (be) {
        flushMode();
        mode = 'edit';
        currentEdit = {
          timestampUtc: be[1],
          timestamp: parseUtcString(be[1]),
          lines: []
        };
        continue;
      }

      if (line4.trim() === '[Embed]') {
        flushMode();
        mode = 'embed';
        currentEmbedLines = [];
        continue;
      }

      if (line4.trim() === '[Forwarded]') {
        flushMode();
        isForwarded = true;
        continue;
      }

      const fm = line4.match(FILE_RE);
      if (fm) {
        flushMode();
        files.push({
          name: fm[1].trim(),
          size: fm[2].trim(),
          path: fm[3].trim()
        });
        continue;
      }

      const sm = line4.match(STICKER_RE);
      if (sm) {
        flushMode();
        stickers.push({ name: sm[1].trim() });
        continue;
      }

      if (mode === 'embed') {
        currentEmbedLines.push(line4);
      } else {
        contentLines.push(line4);
      }
    }

    flushMode();

    // Trim trailing empty lines from content
    while (contentLines.length && contentLines[contentLines.length - 1].trim() === '') {
      contentLines.pop();
    }

    return {
      content: contentLines.join('\n'),
      embeds,
      files,
      stickers,
      editHistory,
      reply,
      isForwarded
    };
  }

  function parseNightfallTranscript(normalized, fileName) {
    const lines = normalized.split('\n');

    const meta = {
      source: 'nightfall',
      sourceLabel: 'Mr. Nightfall',
      fileName: fileName || 'transcript.txt',
      title: fileName ? fileName.replace(/\.txt$/i, '') : 'VC Transcript',
      type: '',
      ownerName: '',
      ownerId: '',
      startUtc: '',
      startDate: null,
      endUtc: '',
      endDate: null,
      declaredMessages: null,
      declaredAttachments: null,
      channelId: ''
    };

    const peopleMap = new Map(); // id -> { id, name, isBot, isOwner, messageCount, joinedCount }

    function ensurePerson(id, name, opts) {
      if (!id) return null;
      let p = peopleMap.get(id);
      if (!p) {
        p = {
          id,
          name: name || id,
          isBot: false,
          isOwner: false,
          messageCount: 0,
          joinedCount: 0
        };
        peopleMap.set(id, p);
      } else if (name && p.name === id) {
        p.name = name;
      }
      if (opts) {
        if (opts.isBot) p.isBot = true;
        if (opts.isOwner) p.isOwner = true;
      }
      return p;
    }

    // 1. Parse header lines until first timestamp line
    let idx = 0;
    let firstNonEmptySeen = false;
    while (idx < lines.length) {
      const line = lines[idx];
      if (TIMESTAMP_LINE_RE.test(line)) {
        break;
      }
      const trimmed = line.trim();
      if (!trimmed) {
        idx++;
        continue;
      }
      if (!firstNonEmptySeen && !/^(Type|Owner|Start|End|People|Messages|Attachments|Channel ID):/i.test(trimmed)) {
        meta.title = trimmed;
        firstNonEmptySeen = true;
        idx++;
        continue;
      }
      firstNonEmptySeen = true;

      const colonIdx = trimmed.indexOf(':');
      if (colonIdx !== -1) {
        const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
        const val = trimmed.slice(colonIdx + 1).trim();
        if (key === 'type') {
          meta.type = val;
        } else if (key === 'owner') {
          const om = val.match(OWNER_RE);
          if (om) {
            meta.ownerName = om[1].trim();
            meta.ownerId = om[2];
            ensurePerson(meta.ownerId, meta.ownerName, { isOwner: true });
          } else {
            meta.ownerName = val;
          }
        } else if (key === 'start') {
          meta.startUtc = val;
          meta.startDate = parseUtcString(val);
        } else if (key === 'end') {
          meta.endUtc = val;
          meta.endDate = parseUtcString(val);
        } else if (key === 'people') {
          for (const person of parsePeopleList(val)) {
            ensurePerson(person.id, person.name);
          }
        } else if (key === 'messages') {
          meta.declaredMessages = parseInt(val, 10);
        } else if (key === 'attachments') {
          meta.declaredAttachments = parseInt(val, 10);
        } else if (key === 'channel id') {
          meta.channelId = val;
        }
      }
      idx++;
    }

    // 2. Parse timeline entries
    const entries = [];
    let messageLookup = new Map(); // `${authorName}|${timestampUtc}` -> entry index

    while (idx < lines.length) {
      const line = lines[idx];
      const tm = line.match(TIMESTAMP_LINE_RE);
      if (!tm) {
        idx++;
        continue;
      }

      const timestampUtc = tm[1];
      const timestamp = parseUtcString(timestampUtc);
      const rest = tm[2];
      idx++;

      // System event (* ...)
      if (rest.startsWith('* ')) {
        const jm = rest.match(JOIN_RE);
        if (jm) {
          const p = ensurePerson(jm[2], jm[1].trim());
          if (p) p.joinedCount++;
          entries.push({
            index: entries.length,
            kind: 'system',
            eventType: 'join',
            timestampUtc,
            timestamp,
            userName: jm[1].trim(),
            userId: jm[2]
          });
          continue;
        }
        const lm = rest.match(LEAVE_RE);
        if (lm) {
          ensurePerson(lm[2], lm[1].trim());
          entries.push({
            index: entries.length,
            kind: 'system',
            eventType: 'leave',
            timestampUtc,
            timestamp,
            userName: lm[1].trim(),
            userId: lm[2]
          });
          continue;
        }
        const rm = rest.match(RENAME_RE);
        if (rm) {
          entries.push({
            index: entries.length,
            kind: 'system',
            eventType: 'rename',
            timestampUtc,
            timestamp,
            oldName: rm[1],
            newName: rm[2]
          });
          continue;
        }
        entries.push({
          index: entries.length,
          kind: 'system',
          eventType: 'other',
          timestampUtc,
          timestamp,
          text: rest.slice(2).trim()
        });
        continue;
      }

      // Message header
      const mm = rest.match(MSG_HEADER_RE);
      if (mm) {
        const authorName = mm[1].trim();
        const authorId = mm[2];
        const tags = parseMessageTags(mm[3]);

        // Collect all subsequent indented (or blank inside block) lines
        const bodyLines = [];
        while (idx < lines.length) {
          const nextLine = lines[idx];
          if (TIMESTAMP_LINE_RE.test(nextLine)) {
            break;
          }
          bodyLines.push(nextLine);
          idx++;
        }

        const parsedBody = parseMessageBody(bodyLines);
        const person = ensurePerson(authorId, authorName, { isBot: tags.isBot });
        if (person) {
          person.messageCount++;
          if (tags.isBot) person.isBot = true;
        }

        const entry = {
          index: entries.length,
          kind: 'message',
          timestampUtc,
          timestamp,
          authorName,
          authorId,
          isBot: tags.isBot,
          isEdited: tags.isEdited,
          deletedAtUtc: tags.deletedAtUtc,
          deletedAt: tags.deletedAt,
          content: parsedBody.content,
          embeds: parsedBody.embeds,
          files: parsedBody.files,
          stickers: parsedBody.stickers,
          editHistory: parsedBody.editHistory,
          reply: parsedBody.reply,
          isForwarded: parsedBody.isForwarded
        };

        const lookupKey = `${authorName}|${timestampUtc}`;
        if (!messageLookup.has(lookupKey)) {
          messageLookup.set(lookupKey, entry.index);
        }
        entries.push(entry);
      }
    }

    // 3. Resolve replies
    for (const entry of entries) {
      if (entry.kind === 'message' && entry.reply && entry.reply.type === 'user') {
        const key = `${entry.reply.authorName}|${entry.reply.timestampUtc}`;
        if (messageLookup.has(key)) {
          const targetIdx = messageLookup.get(key);
          entry.reply.targetIndex = targetIdx;
          entry.reply.targetMessage = entries[targetIdx];
        } else {
          // Fallback: match by timestamp & case-insensitive name
          const lower = entry.reply.authorName.toLowerCase();
          for (let j = entry.index - 1; j >= 0; j--) {
            const cand = entries[j];
            if (
              cand.kind === 'message' &&
              cand.timestampUtc === entry.reply.timestampUtc &&
              cand.authorName.toLowerCase() === lower
            ) {
              entry.reply.targetIndex = cand.index;
              entry.reply.targetMessage = cand;
              break;
            }
          }
        }
      }
    }

    // Mark owner on peopleMap
    if (meta.ownerId && peopleMap.has(meta.ownerId)) {
      peopleMap.get(meta.ownerId).isOwner = true;
    }

    // Build sorted people array
    const people = Array.from(peopleMap.values()).sort((a, b) => {
      if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
      if (a.isBot !== b.isBot) return a.isBot ? -1 : 1;
      if (b.messageCount !== a.messageCount) return b.messageCount - a.messageCount;
      return a.name.localeCompare(b.name);
    });

    const stats = {
      totalEntries: entries.length,
      messageCount: entries.filter((e) => e.kind === 'message').length,
      systemCount: entries.filter((e) => e.kind === 'system').length,
      attachmentCount: entries.reduce((acc, e) => acc + (e.files ? e.files.length : 0), 0),
      peopleCount: people.length
    };

    return {
      meta,
      entries,
      people,
      peopleById: peopleMap,
      stats
    };
  }

  function parseQuarkReactionsSection(sectionText) {
    const reactions = [];
    const lines = sectionText.split('\n');
    let current = null;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      const customMatch = trimmed.match(QUARK_EMOJI_CUSTOM_RE);
      if (customMatch) {
        current = {
          emoji: customMatch[1].trim(),
          url: customMatch[2].trim(),
          isCustom: true,
          initialReactorId: ''
        };
        reactions.push(current);
        continue;
      }

      const unicodeMatch = trimmed.match(QUARK_EMOJI_UNICODE_RE);
      if (unicodeMatch) {
        current = {
          emoji: unicodeMatch[1].trim(),
          url: '',
          isCustom: false,
          initialReactorId: ''
        };
        reactions.push(current);
        continue;
      }

      const reactorMatch = trimmed.match(QUARK_REACTOR_RE);
      if (reactorMatch && current) {
        current.initialReactorId = reactorMatch[1];
      }
    }

    return reactions;
  }

  function stripQuarkDeletedMarker(lines) {
    let messageId = '';
    const out = lines.slice();
    while (out.length && out[out.length - 1].trim() === '') {
      out.pop();
    }
    if (out.length) {
      const dm = out[out.length - 1].trim().match(QUARK_DELETED_LINE_RE);
      if (dm) {
        messageId = dm[1];
        out.pop();
        while (out.length && out[out.length - 1].trim() === '') {
          out.pop();
        }
      }
    }
    while (out.length && out[0].trim() === '') {
      out.shift();
    }
    return { lines: out, messageId };
  }

  function parseQuarkTranscript(normalized, fileName) {
    const meta = {
      source: 'quark',
      sourceLabel: 'Quark',
      fileName: fileName || 'quark_log.txt',
      title: fileName ? fileName.replace(/\.txt$/i, '') : 'Quark VC Log',
      type: '',
      ownerName: '',
      ownerId: '',
      startUtc: '',
      startDate: null,
      endUtc: '',
      endDate: null,
      declaredMessages: null,
      declaredAttachments: null,
      channelId: ''
    };

    const peopleMap = new Map();

    function ensurePerson(id, name, opts) {
      if (!id) return null;
      let p = peopleMap.get(id);
      if (!p) {
        p = {
          id,
          name: name || id,
          isBot: false,
          isOwner: false,
          messageCount: 0,
          joinedCount: 0
        };
        peopleMap.set(id, p);
      } else if (name && p.name === id) {
        p.name = name;
      }
      if (opts) {
        if (opts.isBot) p.isBot = true;
        if (opts.isOwner) p.isOwner = true;
      }
      return p;
    }

    const rawBlocks = normalized.split(QUARK_BLOCK_SEP_RE);
    const entries = [];

    for (const rawBlock of rawBlocks) {
      if (!rawBlock.trim()) continue;

      const blockLines = rawBlock.split('\n');
      let headerIdx = -1;
      let headerMatch = null;
      for (let i = 0; i < blockLines.length; i++) {
        const trimmed = blockLines[i].trim();
        if (!trimmed) continue;
        headerMatch = trimmed.match(QUARK_HEADER_RE);
        headerIdx = i;
        break;
      }

      if (!headerMatch) continue;

      const rawAuthorName = headerMatch[1].trim();
      const authorId = headerMatch[2];
      const channelName = headerMatch[3].trim();
      const channelId = headerMatch[4];
      const timestampUtc = headerMatch[5];
      const timestamp = parseUtcString(timestampUtc);

      const isBot = LEGACY_BOT_TAG_RE.test(rawAuthorName);
      const authorName = isBot ? rawAuthorName.replace(LEGACY_BOT_TAG_RE, '').trim() : rawAuthorName;

      if (!meta.channelId && channelId) {
        meta.channelId = channelId;
      }
      if (channelName && meta.title === (fileName ? fileName.replace(/\.txt$/i, '') : 'Quark VC Log')) {
        meta.title = channelName;
      }
      if (!meta.startUtc && timestampUtc) {
        meta.startUtc = `${timestampUtc} UTC`;
        meta.startDate = timestamp;
      }
      if (timestampUtc) {
        meta.endUtc = `${timestampUtc} UTC`;
        meta.endDate = timestamp;
      }

      const bodyText = blockLines.slice(headerIdx + 1).join('\n');
      const sections = bodyText.split(QUARK_SECTION_SEP_RE);

      const embeds = [];
      const files = [];
      const stickers = [];
      const reactions = [];
      let messageId = '';

      // Section 0: main message content
      const primary = stripQuarkDeletedMarker((sections[0] || '').split('\n'));
      if (primary.messageId) messageId = primary.messageId;
      let content = primary.lines.join('\n');

      if (content === '[embed]') {
        embeds.push({
          title: 'Embed',
          body: 'Embed details are not captured in Quark logs.',
          footer: '',
          color: '#5865f2',
          isPlaceholder: true
        });
        content = '';
      } else if (content === '[sticker]') {
        stickers.push({ name: 'Sticker (details not captured in Quark logs)' });
        content = '';
      } else if (content === '[file]') {
        content = '';
      }

      // Subsequent sections: attachment filenames or Emoji reactions
      for (let s = 1; s < sections.length; s++) {
        const secText = sections[s];
        if (!secText.trim()) continue;

        if (/^\s*Emoji:/m.test(secText)) {
          const parsedReactions = parseQuarkReactionsSection(secText);
          for (const r of parsedReactions) {
            reactions.push(r);
          }
        } else {
          const cleaned = stripQuarkDeletedMarker(secText.split('\n'));
          if (cleaned.messageId && !messageId) {
            messageId = cleaned.messageId;
          }
          for (const fl of cleaned.lines) {
            const name = fl.trim();
            if (!name) continue;
            files.push({
              name,
              size: '',
              path: name
            });
          }
        }
      }

      const person = ensurePerson(authorId, authorName, { isBot });
      if (person) {
        person.messageCount++;
        if (isBot) person.isBot = true;
      }

      entries.push({
        index: entries.length,
        kind: 'message',
        timestampUtc,
        timestamp,
        authorName,
        authorId,
        isBot,
        isEdited: false,
        deletedAtUtc: null,
        deletedAt: null,
        messageId,
        content,
        embeds,
        files,
        stickers,
        reactions,
        editHistory: [],
        reply: null,
        isForwarded: false
      });
    }

    const people = Array.from(peopleMap.values()).sort((a, b) => {
      if (a.isOwner !== b.isOwner) return a.isOwner ? -1 : 1;
      if (a.isBot !== b.isBot) return a.isBot ? -1 : 1;
      if (b.messageCount !== a.messageCount) return b.messageCount - a.messageCount;
      return a.name.localeCompare(b.name);
    });

    const stats = {
      totalEntries: entries.length,
      messageCount: entries.length,
      systemCount: 0,
      attachmentCount: entries.reduce((acc, e) => acc + (e.files ? e.files.length : 0), 0),
      peopleCount: people.length
    };

    return {
      meta,
      entries,
      people,
      peopleById: peopleMap,
      stats
    };
  }

  function extractFilenameFromUrl(url) {
    try {
      const u = new URL(url);
      const parts = u.pathname.split('/').filter(Boolean);
      const last = parts[parts.length - 1] || 'attachment';
      return decodeURIComponent(last);
    } catch {
      const clean = String(url).split('?')[0];
      return clean.split('/').pop() || 'attachment';
    }
  }

  function parseModMailTranscript(normalized, fileName) {
    const lines = normalized.split('\n');
    const ticketIdMatch = String(fileName || '').match(/(\d{15,22})/);

    const meta = {
      source: 'modmail',
      sourceLabel: 'ModMail',
      fileName: fileName || 'modmail_log.txt',
      title: fileName ? fileName.replace(/\.txt$/i, '') : 'ModMail Ticket',
      type: 'Open',
      ownerName: '',
      ownerId: '',
      ticketUsers: [],
      ticketClosed: false,
      startUtc: '',
      startDate: null,
      endUtc: '',
      endDate: null,
      declaredMessages: null,
      declaredAttachments: null,
      channelId: ticketIdMatch ? ticketIdMatch[1] : ''
    };

    const peopleMap = new Map();

    function ensureModMailPerson(username, role) {
      const cleanName = (username || 'Unknown').trim();
      const id = 'mm:' + cleanName.toLowerCase();
      let p = peopleMap.get(id);
      if (!p) {
        p = {
          id,
          name: cleanName,
          isBot: false,
          isOwner: false,
          isTicketUser: false,
          isStaff: false,
          messageCount: 0,
          userMessageCount: 0,
          staffReplyCount: 0,
          commentCount: 0,
          joinedCount: 0
        };
        peopleMap.set(id, p);
      }
      if (role === 'User') {
        p.isTicketUser = true;
        p.isOwner = true;
      } else {
        p.isStaff = true;
      }
      return p;
    }

    // Pass 1: group lines into raw ModMail records (supporting multiline messages)
    const rawRecords = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const m = line.match(MODMAIL_LINE_RE);
      if (m) {
        rawRecords.push({
          timestampUtc: m[1],
          timestamp: parseUtcString(m[1]),
          username: m[2].trim(),
          role: m[3], // 'User' | 'Staff' | 'Comment'
          lines: [m[4]]
        });
      } else if (rawRecords.length > 0) {
        rawRecords[rawRecords.length - 1].lines.push(line);
      }
    }

    // Pass 2: build structured entries
    const entries = [];
    let userMessageCount = 0;
    let staffReplyCount = 0;
    let commentCount = 0;

    for (let i = 0; i < rawRecords.length; i++) {
      const rec = rawRecords[i];
      const rawContent = rec.lines.join('\n').replace(/\s+$/, '');

      // Extract inline (Attachment: https://...) tokens
      const files = [];
      let content = rawContent.replace(MODMAIL_ATTACHMENT_RE, (_, url) => {
        files.push({
          name: extractFilenameFromUrl(url),
          size: '',
          path: url,
          url
        });
        return '';
      }).trim();

      if (!meta.startUtc && rec.timestampUtc) {
        meta.startUtc = `${rec.timestampUtc} UTC`;
        meta.startDate = rec.timestamp;
      }
      if (rec.timestampUtc) {
        meta.endUtc = `${rec.timestampUtc} UTC`;
        meta.endDate = rec.timestamp;
      }

      const person = ensureModMailPerson(rec.username, rec.role);

      if (rec.role === 'User') {
        person.messageCount++;
        person.userMessageCount++;
        userMessageCount++;
        if (!meta.ticketUsers.includes(person.name)) {
          meta.ticketUsers.push(person.name);
        }
        if (!meta.ownerName) {
          meta.ownerName = person.name;
          meta.ownerId = person.id;
        }
        entries.push({
          index: entries.length,
          kind: 'message',
          modmailRole: 'user',
          timestampUtc: rec.timestampUtc,
          timestamp: rec.timestamp,
          authorName: person.name,
          authorId: person.id,
          isBot: false,
          isEdited: false,
          deletedAtUtc: null,
          deletedAt: null,
          content,
          embeds: [],
          files,
          stickers: [],
          editHistory: [],
          reply: null,
          isForwarded: false
        });
      } else if (rec.role === 'Staff') {
        person.messageCount++;
        person.staffReplyCount++;

        const closedMatch = content.match(MODMAIL_CLOSED_RE);
        if (closedMatch) {
          meta.ticketClosed = true;
          const reason = (closedMatch[1] || '').trim();
          entries.push({
            index: entries.length,
            kind: 'message',
            modmailRole: 'close',
            timestampUtc: rec.timestampUtc,
            timestamp: rec.timestamp,
            authorName: 'ModMail',
            authorId: MODMAIL_BOT_ID,
            staffName: person.name,
            staffId: person.id,
            isBot: true,
            isEdited: false,
            deletedAtUtc: null,
            deletedAt: null,
            content: '',
            embeds: [
              {
                title: 'Ticket Closed',
                body: reason || 'Ticket closed.',
                footer: '',
                color: '#ed4245',
                modmailEmbedType: 'close',
                staffName: person.name,
                staffId: person.id
              }
            ],
            files,
            stickers: [],
            editHistory: [],
            reply: null,
            isForwarded: false
          });
        } else {
          staffReplyCount++;
          entries.push({
            index: entries.length,
            kind: 'message',
            modmailRole: 'staff',
            timestampUtc: rec.timestampUtc,
            timestamp: rec.timestamp,
            authorName: 'ModMail',
            authorId: MODMAIL_BOT_ID,
            staffName: person.name,
            staffId: person.id,
            isBot: true,
            isEdited: false,
            deletedAtUtc: null,
            deletedAt: null,
            content: '',
            embeds: [
              {
                title: 'Message Received',
                body: content,
                footer: '',
                color: '#f26522',
                modmailEmbedType: 'staff',
                staffName: person.name,
                staffId: person.id
              }
            ],
            files,
            stickers: [],
            editHistory: [],
            reply: null,
            isForwarded: false
          });
        }
      } else {
        // Internal Staff Comment
        person.messageCount++;
        person.commentCount++;
        commentCount++;

        const closeCmdMatch = content.match(MODMAIL_CLOSE_CMD_RE);
        entries.push({
          index: entries.length,
          kind: 'message',
          modmailRole: 'comment',
          isCloseCommand: Boolean(closeCmdMatch),
          timestampUtc: rec.timestampUtc,
          timestamp: rec.timestamp,
          authorName: person.name,
          authorId: person.id,
          isBot: false,
          isEdited: false,
          deletedAtUtc: null,
          deletedAt: null,
          content,
          embeds: [],
          files,
          stickers: [],
          editHistory: [],
          reply: null,
          isForwarded: false
        });

        // If staff ran =aclose / =close and no Staff "Closed the ticket" entry follows,
        // synthesize a Ticket Closed card so the ticket closure is always visible.
        if (closeCmdMatch) {
          const nextRec = rawRecords[i + 1];
          const nextIsStaffClose =
            nextRec &&
            nextRec.role === 'Staff' &&
            MODMAIL_CLOSED_RE.test(nextRec.lines.join('\n').trim());
          if (!nextIsStaffClose) {
            meta.ticketClosed = true;
            const reason = (closeCmdMatch[1] || '').trim();
            entries.push({
              index: entries.length,
              kind: 'message',
              modmailRole: 'close',
              isSynthesizedClose: true,
              timestampUtc: rec.timestampUtc,
              timestamp: rec.timestamp,
              authorName: 'ModMail',
              authorId: MODMAIL_BOT_ID,
              staffName: person.name,
              staffId: person.id,
              isBot: true,
              isEdited: false,
              deletedAtUtc: null,
              deletedAt: null,
              content: '',
              embeds: [
                {
                  title: 'Ticket Closed',
                  body: reason || 'No reason provided.',
                  footer: '',
                  color: '#ed4245',
                  modmailEmbedType: 'close',
                  staffName: person.name,
                  staffId: person.id
                }
              ],
              files: [],
              stickers: [],
              editHistory: [],
              reply: null,
              isForwarded: false
            });
          }
        }
      }
    }

    if (meta.ticketUsers.length > 0) {
      meta.title = meta.ticketUsers[0];
    }
    meta.type = meta.ticketClosed ? 'Closed' : 'Open';

    const people = Array.from(peopleMap.values()).sort((a, b) => {
      if (a.isTicketUser !== b.isTicketUser) return a.isTicketUser ? -1 : 1;
      if (b.staffReplyCount !== a.staffReplyCount) return b.staffReplyCount - a.staffReplyCount;
      if (b.messageCount !== a.messageCount) return b.messageCount - a.messageCount;
      return a.name.localeCompare(b.name);
    });

    const stats = {
      totalEntries: entries.length,
      messageCount: entries.length,
      systemCount: 0,
      userMessageCount,
      staffReplyCount,
      commentCount,
      attachmentCount: entries.reduce((acc, e) => acc + (e.files ? e.files.length : 0), 0),
      peopleCount: people.length
    };

    return {
      meta,
      entries,
      people,
      peopleById: peopleMap,
      stats
    };
  }

  function parseTranscript(rawText, fileName) {
    const normalized = String(rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const format = detectLogFormat(normalized);
    if (format === 'modmail') {
      return parseModMailTranscript(normalized, fileName);
    }
    if (format === 'quark') {
      return parseQuarkTranscript(normalized, fileName);
    }
    return parseNightfallTranscript(normalized, fileName);
  }

  global.TranscriptParser = {
    detectLogFormat,
    parseTranscript,
    parseUtcString,
    MODMAIL_BOT_ID
  };
})(window);

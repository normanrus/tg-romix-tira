(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);

  const ui = {
    file: $('file'),
    status: $('status'),
    setup: $('setup'),
    chatInfo: $('chatInfo'),
    rightSel: $('rightSel'),
    leftSel: $('leftSel'),
    rightName: $('rightName'),
    leftName: $('leftName'),
    participants: $('participants'),
    download: $('download')
  };

  const state = { chat: null, participants: [], rightId: null, leftId: null };

  function setStatus(text, kind) {
    ui.status.textContent = text;
    ui.status.className = `status${kind ? ` ${kind}` : ''}`;
  }

  function participantId(message) {
    return String(message.from_id || message.from || 'unknown');
  }

  function textOf(message) {
    const value = message.text;
    if (Array.isArray(value)) {
      return value.map((part) => (typeof part === 'string' ? part : part.text || '')).join('');
    }
    return value || '';
  }

  function entitiesOf(message) {
    const raw = message.text_entities;
    if (!Array.isArray(raw) || !raw.length) return [];
    const result = [];
    let offset = 0;
    for (const entity of raw) {
      if (typeof entity.offset === 'number' && typeof entity.length === 'number') {
        if (entity.type && entity.type !== 'plain') {
          result.push({
            type: entity.type,
            offset: entity.offset,
            length: entity.length,
            ...(entity.href ? { url: entity.href } : {})
          });
        }
        continue;
      }
      const text = entity.text || '';
      if (entity.type && entity.type !== 'plain' && text) {
        result.push({
          type: entity.type,
          offset,
          length: text.length,
          ...(entity.href ? { url: entity.href } : {})
        });
      }
      offset += text.length;
    }
    return result;
  }

  function baseName(path) {
    return String(path || '').split('/').pop();
  }

  function loadExport(data) {
    let chat = null;
    if (Array.isArray(data.messages)) {
      chat = data;
    } else if (data.chats && Array.isArray(data.chats.list)) {
      chat = data.chats.list
        .slice()
        .sort((a, b) => (b.messages || []).length - (a.messages || []).length)[0];
    }
    if (!chat || !Array.isArray(chat.messages)) {
      throw new Error('это не похоже на JSON-экспорт Telegram');
    }

    const counts = new Map();
    for (const message of chat.messages) {
      if (message.type !== 'message') continue;
      const id = participantId(message);
      const entry = counts.get(id) || { id, name: message.from || id, count: 0 };
      entry.count += 1;
      if (message.from) entry.name = message.from;
      counts.set(id, entry);
    }

    const participants = [...counts.values()].sort((a, b) => b.count - a.count);
    if (participants.length < 2) throw new Error('в чате меньше двух участников');

    state.chat = chat;
    state.participants = participants;
    state.rightId = participants[0].id;
    state.leftId = participants[1].id;

    ui.chatInfo.textContent = `Чат: ${chat.name || 'без названия'} · сообщений: ${chat.messages.length}`;
    fillSelect(ui.rightSel, participants);
    fillSelect(ui.leftSel, participants);
    ui.rightSel.value = state.rightId;
    ui.leftSel.value = state.leftId;
    syncNames();

    const tbody = ui.participants;
    tbody.replaceChildren();
    for (const person of participants) {
      const row = document.createElement('tr');
      row.className = 'row';
      const name = document.createElement('td');
      name.className = 'name';
      name.textContent = person.name;
      const count = document.createElement('td');
      count.className = 'num';
      count.textContent = String(person.count);
      const id = document.createElement('td');
      id.textContent = person.id;
      row.append(name, count, id);
      tbody.appendChild(row);
    }

    ui.setup.hidden = false;
    setStatus('Файл прочитан. Выберите двух участников.', 'ok');
  }

  function fillSelect(select, participants) {
    select.replaceChildren();
    for (const person of participants) {
      const option = document.createElement('option');
      option.value = person.id;
      option.textContent = `${person.name} (${person.count})`;
      select.appendChild(option);
    }
  }

  function syncNames() {
    const right = state.participants.find((p) => p.id === ui.rightSel.value);
    const left = state.participants.find((p) => p.id === ui.leftSel.value);
    if (right) ui.rightName.value = right.name;
    if (left) ui.leftName.value = left.name;
  }

  function buildConversation() {
    const rightId = ui.rightSel.value;
    const leftId = ui.leftSel.value;
    if (!rightId || !leftId || rightId === leftId) {
      throw new Error('выберите двух разных участников');
    }

    const selected = state.chat.messages.filter(
      (m) => m.type === 'message' && [rightId, leftId].includes(participantId(m))
    );
    const ids = new Set(selected.map((m) => m.id));

    const messages = selected.map((m) => {
      const text = textOf(m);
      const item = {
        id: m.id,
        from: participantId(m) === rightId ? 'me' : 'them',
        time: m.date
      };

      if (m.photo) {
        item.type = 'photo';
        item.photo = { src: m.photo };
        if (m.width) item.photo.width = m.width;
        if (m.height) item.photo.height = m.height;
      } else if (m.media_type === 'sticker') {
        item.type = 'sticker';
        item.sticker = { src: m.file || '', emoji: m.sticker_emoji || '' };
      } else if (m.media_type === 'voice_message' || m.media_type === 'video_message') {
        item.type = 'voice';
        item.voice = { duration: m.duration_seconds || 0 };
      } else if (m.file) {
        item.type = 'file';
        item.file = {
          name: m.file_name || baseName(m.file),
          size: m.file_size || 0,
          src: m.file
        };
      } else {
        item.type = 'text';
      }

      if (text) {
        item.text = text;
        const entities = entitiesOf(m);
        if (entities.length) item.entities = entities;
      }

      if (m.reply_to_message_id && ids.has(m.reply_to_message_id)) {
        item.replyTo = m.reply_to_message_id;
      }
      if (m.edited) item.edited = true;

      const reactions = (m.reactions || [])
        .filter((r) => r.type === 'emoji' && r.emoji)
        .map((r) => ({ emoji: r.emoji, count: r.count }));
      if (reactions.length) item.reactions = reactions;

      return item;
    });

    messages.sort((a, b) => new Date(a.time) - new Date(b.time));

    return {
      title: `${ui.rightName.value.trim() || 'Я'} и ${ui.leftName.value.trim() || 'Собеседник'}`,
      participants: {
        me: { name: ui.rightName.value.trim() || 'Я', color: '#4f7df3' },
        them: { name: ui.leftName.value.trim() || 'Собеседник', color: '#e0658a' }
      },
      messages
    };
  }

  ui.file.addEventListener('change', async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setStatus('Читаю файл…');
    try {
      const data = JSON.parse(await file.text());
      loadExport(data);
    } catch (error) {
      ui.setup.hidden = true;
      setStatus(`Ошибка: ${error.message}`, 'error');
    }
  });

  ui.rightSel.addEventListener('change', syncNames);
  ui.leftSel.addEventListener('change', syncNames);

  ui.download.addEventListener('click', () => {
    try {
      const conversation = buildConversation();
      const source = `window.CONVERSATION = ${JSON.stringify(conversation, null, 2)};\n`;
      const blob = new Blob([source], { type: 'text/javascript;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'conversation.js';
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
      setStatus(
        `Готово: ${conversation.messages.length} сообщений. Файл conversation.js скачан.`,
        'ok'
      );
    } catch (error) {
      setStatus(`Ошибка: ${error.message}`, 'error');
    }
  });
})();

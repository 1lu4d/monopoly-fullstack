import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CHAT_MAX_LENGTH } from '@monopoly/shared';
import { text } from '../../../lib/i18n.js';
import { useBreakpoint } from '../../../lib/useBreakpoint.js';
import { useGameStore } from '../gameStore.js';

const timeOf = (at) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function InviteLink({ roomId }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/room/${roomId}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const field = document.getElementById('invite-link');
      field?.select();
      document.execCommand?.('copy');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="chat-invite">
      <label htmlFor="invite-link">{text('chat.invite')}</label>
      <div>
        <input id="invite-link" readOnly value={link} onFocus={(event) => event.target.select()} />
        <button type="button" className="secondary-button" onClick={copy}>{copied ? text('chat.copied') : text('chat.copy')}</button>
      </div>
    </div>
  );
}

function Message({ message }) {
  if (message.kind === 'system') {
    return <li className="chat-system">{text(`chat.system.${message.key}`, message.params)}</li>;
  }
  return (
    <li className="chat-message">
      <span className="player-avatar chat-avatar" style={{ backgroundColor: message.color }}>{message.name.slice(0, 1).toUpperCase()}</span>
      <div>
        <header><strong>{message.name}</strong>{message.spectator && <em className="chat-tag">{text('chat.spectator')}</em>}<time>{timeOf(message.at)}</time></header>
        <p>{message.text}</p>
      </div>
    </li>
  );
}

// Invite link + messages + input. Messages arrive through the store (the socket hook).
export function ChatPanel({ roomId, sendChat, onClose }) {
  const messages = useGameStore((state) => state.messages);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState('');
  const list = useRef(null);

  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages.length]);

  async function submit(event) {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    const failure = await sendChat(value);
    setProblem(failure);
    if (!failure) setDraft('');
  }

  return (
    <section className="chat-panel" aria-label={text('chat.title')}>
      <header className="chat-header">
        <h2>{text('chat.title')}</h2>
        {onClose && <button type="button" className="text-button" onClick={onClose} aria-label={text('chat.close')}>✕</button>}
      </header>
      <InviteLink roomId={roomId} />
      <ul className="chat-messages" ref={list}>
        {messages.length === 0 && <li className="chat-empty">{text('chat.empty')}</li>}
        {messages.map((message) => <Message key={message.id} message={message} />)}
      </ul>
      <form className="chat-form" onSubmit={submit}>
        <input
          value={draft}
          maxLength={CHAT_MAX_LENGTH}
          placeholder={text('chat.placeholder')}
          aria-label={text('chat.placeholder')}
          onChange={(event) => { setDraft(event.target.value); setProblem(''); }}
        />
        <button type="submit" className="primary-button" disabled={!draft.trim()}>{text('chat.send')}</button>
      </form>
      {problem && <p className="chat-problem" role="alert">{problem}</p>}
    </section>
  );
}

// Wide screen: the chat is a column on the left. Medium: a round button glued to the bottom
// left corner of the window. Narrow: the same button at the very bottom of the page (you
// scroll down to it). The button opens the chat over the page; a click outside closes it.
export function ChatDock({ roomId, sendChat }) {
  const mode = useBreakpoint();
  const [open, setOpen] = useState(false);
  const unread = useGameStore((state) => state.unread);
  const setChatVisible = useGameStore((state) => state.setChatVisible);
  const visible = mode === 'wide' || open;

  useEffect(() => { setChatVisible(visible); }, [visible, setChatVisible]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (mode === 'wide') {
    return <aside className="chat-column"><ChatPanel roomId={roomId} sendChat={sendChat} /></aside>;
  }
  return (
    <div className={`chat-dock ${mode}`}>
      <button type="button" className="chat-fab" aria-label={text('chat.open')} onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" /></svg>
        {unread > 0 && <span className="chat-badge">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="chat-overlay" onMouseDown={() => setOpen(false)}>
          <div className="chat-sheet" onMouseDown={(event) => event.stopPropagation()}>
            <ChatPanel roomId={roomId} sendChat={sendChat} onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

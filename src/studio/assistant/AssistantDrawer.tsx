import { useState } from 'react';
import { Bot, Send, Trash2, X } from 'lucide-react';
import type {
  ActiveEditorContext,
  AssistantChatMessage,
  ProposalCardPayload,
} from '@shared/types/assistant';
import { studioApi } from '../api/studioClient';
import { ProposalCard } from './ProposalCard';

interface Props {
  open: boolean;
  onClose: () => void;
  messages: AssistantChatMessage[];
  onMessagesChanged: () => Promise<void>;
  editorContext: ActiveEditorContext;
  onLoadProposal: (proposal: ProposalCardPayload) => Promise<void>;
  onToast: (msg: string) => void;
}

const QUICK_PROMPTS = [
  'Draft a Fire Octorok sprite matching our Red Octorok',
  'Generate a 6-room Frost Cavern dungeon layout',
  'Write Elder Rowan dialog mentioning the Ice Rod',
  'Audit my dungeons for soft-locks',
];

export function AssistantDrawer({
  open,
  onClose,
  messages,
  onMessagesChanged,
  editorContext,
  onLoadProposal,
  onToast,
}: Props) {
  const [input, setInput] = useState('');
  const [model, setModel] = useState<'gemini-4-hydrogen' | 'gemini-4-neon'>('gemini-4-hydrogen');
  const [sending, setSending] = useState(false);

  if (!open) return null;

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setInput('');
    try {
      await studioApi.sendAssistantMessage({
        message: trimmed,
        model,
        context: editorContext,
      });
      await onMessagesChanged();
    } catch (err) {
      onToast(`Assistant error: ${(err as Error).message}`);
    } finally {
      setSending(false);
    }
  };

  return (
    <aside className="assistant-drawer" aria-label="Co-Designer Build Assistant">
      <div className="panel-header">
        <div className="row-gap">
          <Bot size={15} color="var(--gold)" />
          <h2 className="panel-title">Co-Designer Drawer</h2>
        </div>
        <div className="row-gap">
          <button
            type="button"
            id="btn-clear-assistant"
            className="btn btn-sm btn-icon"
            title="Clear conversation"
            onClick={() => {
              studioApi.clearChatHistory().then(onMessagesChanged).catch(() => {});
            }}
          >
            <Trash2 size={12} />
          </button>
          <button
            type="button"
            id="btn-close-assistant"
            className="btn btn-sm btn-icon"
            title="Close drawer"
            onClick={onClose}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <div
        style={{
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          background: 'var(--bg-well)',
        }}
      >
        <div className="row-between">
          <span className="field-label">Model</span>
          <select
            id="assistant-model-select"
            className="select"
            style={{ width: 185, padding: '4px 6px', fontSize: 11 }}
            value={model}
            onChange={e => setModel(e.target.value as 'gemini-4-hydrogen' | 'gemini-4-neon')}
          >
            <option value="gemini-4-hydrogen">gemini-4-hydrogen (Fast)</option>
            <option value="gemini-4-neon">gemini-4-neon (Deep Audit)</option>
          </select>
        </div>
        <div className="pill-grid">
          {QUICK_PROMPTS.map((q, idx) => (
            <button
              key={idx}
              type="button"
              id={`btn-quick-prompt-${idx}`}
              className="pill"
              style={{ fontSize: 10 }}
              onClick={() => sendMessage(q)}
            >
              {q.slice(0, 34)}...
            </button>
          ))}
        </div>
      </div>

      <div className="chat-scroll">
        {messages.map(msg => (
          <div key={msg.id} className={`chat-bubble ${msg.role}`}>
            <div>{msg.content}</div>
            {msg.proposals?.map(prop => (
              <ProposalCard
                key={prop.id}
                proposal={prop}
                onLoadProposal={p => {
                  onLoadProposal(p).catch(err => onToast((err as Error).message));
                }}
              />
            ))}
          </div>
        ))}
        {sending && (
          <div className="chat-bubble assistant" style={{ color: 'var(--text-muted)' }}>
            Thinking with World Bible context...
          </div>
        )}
      </div>

      <form
        onSubmit={e => {
          e.preventDefault();
          sendMessage(input);
        }}
        style={{
          padding: 10,
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          gap: 6,
        }}
      >
        <input
          id="assistant-chat-input"
          className="input"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Ask Co-Designer to draft sprites, dungeons, dialog..."
        />
        <button
          type="submit"
          id="btn-send-assistant"
          className="btn btn-gold"
          disabled={sending}
        >
          <Send size={13} />
        </button>
      </form>
    </aside>
  );
}

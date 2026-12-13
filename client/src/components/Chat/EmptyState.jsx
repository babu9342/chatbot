import { Code2, FileText, Globe, PenTool, Sparkles } from 'lucide-react';
import { EMPTY_STATE_SUGGESTIONS } from '../../utils/promptLibrary';

export default function EmptyState({
  onSelectPrompt,
  onOpenWriting,
  onOpenCoding,
  onOpenFiles,
  onEnableWebSearch,
}) {
  return (
    <div className="empty-state">
      <div>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 12px',
            borderRadius: 999,
            background: 'var(--accent-soft)',
            color: 'var(--accent-text)',
            fontSize: 12,
            fontWeight: 600,
            marginBottom: 12,
          }}
        >
          <Sparkles size={14} /> Multi-Model Intelligence (ChatGPT • Gemini • DeepSeek)
        </div>
        <h1>How can NexaAI help you today?</h1>
        <p>
          Ask a question, upload documents or images, search the live web, or switch AI models at any time.
        </p>
      </div>

      <div className="suggestion-grid">
        {EMPTY_STATE_SUGGESTIONS.map((item) => (
          <button
            key={item.title}
            type="button"
            className="suggestion-card"
            onClick={() => onSelectPrompt(item.prompt)}
          >
            <strong>{item.title}</strong>
            <span>{item.description}</span>
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        <button type="button" className="btn" onClick={onOpenWriting}>
          <PenTool size={15} /> Writing Assistant
        </button>
        <button type="button" className="btn" onClick={onOpenCoding}>
          <Code2 size={15} /> Coding Assistant
        </button>
        <button type="button" className="btn" onClick={onOpenFiles}>
          <FileText size={15} /> Document & Image Analyzer
        </button>
        <button type="button" className="btn" onClick={onEnableWebSearch}>
          <Globe size={15} /> Toggle Web Search Mode
        </button>
      </div>
    </div>
  );
}

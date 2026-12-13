import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  FileText,
  Globe,
  Image as ImageIcon,
  Play,
  RefreshCw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import MarkdownRenderer from './MarkdownRenderer';
import { formatFileSize, formatTimestamp, getProviderLabel } from '../../utils/formatters';

export default function ChatMessage({
  message,
  index,
  isLastAssistant,
  isStreaming,
  soundEnabled,
  speakingMessageId,
  onSpeak,
  onStopSpeak,
  onEditUserMessage,
  onRegenerate,
  onContinue,
  onRetry,
  onFeedback,
  onFollowUpClick,
}) {
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(message.content || '');

  const isUser = message.role === 'user';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveEdit = () => {
    if (!editText.trim()) return;
    setIsEditing(false);
    onEditUserMessage(message._id, index, editText.trim());
  };

  return (
    <div className={`message-row ${isUser ? 'user' : 'assistant'}`}>
      <div className="message-meta">
        <strong>{isUser ? 'You' : 'NexaAI'}</strong>
        {!isUser && (message.model || message.provider) && (
          <span className="model-badge">
            {getProviderLabel(message.provider)}
            {message.model ? ` • ${message.model}` : ''}
          </span>
        )}
        {!isUser && message.fallbackInfo?.used && (
          <span className="fallback-badge" title={message.fallbackInfo.reason}>
            <AlertTriangle size={11} />
            Fallback from {getProviderLabel(message.fallbackInfo.originalProvider)}
          </span>
        )}
        <span>{formatTimestamp(message.timestamp)}</span>
      </div>

      <div className={`message-bubble ${isUser ? 'user' : 'assistant'} ${message.isError ? 'error' : ''}`}>
        {message.attachments && message.attachments.length > 0 && (
          <div className="attachments-preview" style={{ marginBottom: 8 }}>
            {message.attachments.map((att, idx) => (
              <span key={`${att.name}-${idx}`} className="attachment-pill">
                {att.isImage ? <ImageIcon size={13} /> : <FileText size={13} />}
                <span>{att.name}</span>
                {att.size ? <span style={{ color: 'var(--text-muted)' }}>({formatFileSize(att.size)})</span> : null}
              </span>
            ))}
          </div>
        )}

        {!isUser && message.webSources && message.webSources.length > 0 && (
          <div className="web-sources-box">
            <div className="web-sources-header">
              <Globe size={13} />
              <span>Web Search Sources (Retrieved Live — Distinct from AI Training Knowledge)</span>
            </div>
            <div className="web-sources-grid">
              {message.webSources.map((src, idx) => (
                <a
                  key={`${src.url}-${idx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="web-source-card"
                >
                  <span className="web-source-title">
                    [{idx + 1}] {src.title}
                  </span>
                  <span className="web-source-snippet">{src.snippet || src.url}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {isEditing ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <textarea
              className="textarea-control"
              rows={3}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setIsEditing(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleSaveEdit}>
                Save & Resubmit
              </button>
            </div>
          </div>
        ) : isUser ? (
          <div style={{ whiteSpace: 'pre-wrap' }}>{message.content}</div>
        ) : message.isStreaming && !message.content ? (
          <div className="typing-indicator" aria-label="Generating response">
            <span className="typing-dot" />
            <span className="typing-dot" />
            <span className="typing-dot" />
          </div>
        ) : (
          <MarkdownRenderer content={message.content} />
        )}
      </div>

      {!message.isStreaming && (
        <div className="message-actions">
          <button type="button" className="action-chip" onClick={handleCopy} title="Copy text">
            {copied ? <Check size={13} /> : <Copy size={13} />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          {isUser && !isStreaming && (
            <button
              type="button"
              className="action-chip"
              onClick={() => {
                setEditText(message.content || '');
                setIsEditing(true);
              }}
              title="Edit message"
            >
              <Edit3 size={13} />
              <span>Edit</span>
            </button>
          )}

          {!isUser && (
            <>
              {soundEnabled && (
                <button
                  type="button"
                  className={`action-chip ${speakingMessageId === message._id ? 'active' : ''}`}
                  onClick={() =>
                    speakingMessageId === message._id
                      ? onStopSpeak()
                      : onSpeak(message.content, message._id)
                  }
                  title={speakingMessageId === message._id ? 'Stop reading' : 'Read aloud'}
                >
                  {speakingMessageId === message._id ? <VolumeX size={13} /> : <Volume2 size={13} />}
                  <span>{speakingMessageId === message._id ? 'Stop Audio' : 'Read Aloud'}</span>
                </button>
              )}

              {!message.isError && (
                <>
                  <button
                    type="button"
                    className={`action-chip ${message.feedback === 'like' ? 'active' : ''}`}
                    onClick={() =>
                      onFeedback(message._id, message.feedback === 'like' ? null : 'like')
                    }
                    title="Helpful response"
                  >
                    <ThumbsUp size={13} />
                  </button>
                  <button
                    type="button"
                    className={`action-chip ${message.feedback === 'dislike' ? 'active' : ''}`}
                    onClick={() =>
                      onFeedback(message._id, message.feedback === 'dislike' ? null : 'dislike')
                    }
                    title="Needs improvement"
                  >
                    <ThumbsDown size={13} />
                  </button>
                </>
              )}

              {!isStreaming && (
                <button
                  type="button"
                  className="action-chip"
                  onClick={() => (message.isError ? onRetry(message._id) : onRegenerate(message._id))}
                  title={message.isError ? 'Retry failed request' : 'Regenerate response'}
                >
                  <RefreshCw size={13} />
                  <span>{message.isError ? 'Retry' : 'Regenerate'}</span>
                </button>
              )}

              {isLastAssistant && !isStreaming && !message.isError && (
                <button
                  type="button"
                  className="action-chip"
                  onClick={onContinue}
                  title="Continue generating"
                >
                  <Play size={13} />
                  <span>Continue</span>
                </button>
              )}
            </>
          )}
        </div>
      )}

      {!isUser &&
        isLastAssistant &&
        !message.isStreaming &&
        message.suggestedFollowUps &&
        message.suggestedFollowUps.length > 0 && (
          <div className="followups-row">
            {message.suggestedFollowUps.map((q) => (
              <button
                key={q}
                type="button"
                className="followup-chip"
                onClick={() => onFollowUpClick(q)}
              >
                {q}
              </button>
            ))}
          </div>
        )}
    </div>
  );
}

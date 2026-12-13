import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { chatService } from '../services/chatService';
import MarkdownRenderer from '../components/Chat/MarkdownRenderer';
import { formatTimestamp, getProviderLabel } from '../utils/formatters';

export default function SharedChatPage() {
  const { shareToken } = useParams();
  const [conversation, setConversation] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    chatService
      .getSharedConversation(shareToken)
      .then((data) => setConversation(data.conversation))
      .catch((err) => setError(err.response?.data?.message || 'Shared conversation unavailable.'))
      .finally(() => setLoading(false));
  }, [shareToken]);

  if (loading) {
    return (
      <div className="auth-page">
        <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>Loading shared conversation...</div>
      </div>
    );
  }

  if (error || !conversation) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <h2 style={{ margin: 0 }}>Unavailable</h2>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>{error}</p>
          <Link to="/" className="btn btn-primary">
            Open NexaAI
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)' }}>
      <header className="topbar">
        <div className="brand-logo">
          <div className="brand-badge">N</div>
          <span>NexaAI Shared Chat</span>
        </div>
        <Link to="/" className="btn btn-primary">
          Try NexaAI
        </Link>
      </header>

      <div className="chat-column" style={{ padding: '24px 16px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>{conversation.title}</h1>
          <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            Read-only snapshot • {conversation.messages.length} messages
          </p>
        </div>

        {conversation.messages.map((msg, idx) => (
          <div key={msg._id || idx} className={`message-row ${msg.role}`}>
            <div className="message-meta">
              <strong>{msg.role === 'user' ? 'User' : 'NexaAI'}</strong>
              {msg.role === 'assistant' && msg.model && (
                <span className="model-badge">
                  {getProviderLabel(msg.provider)} • {msg.model}
                </span>
              )}
              <span>{formatTimestamp(msg.timestamp)}</span>
            </div>
            <div className={`message-bubble ${msg.role}`}>
              {msg.role === 'user' ? (
                <div style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</div>
              ) : (
                <MarkdownRenderer content={msg.content} />
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Check, Copy, Link2, Share2, X } from 'lucide-react';
import { chatService } from '../../services/chatService';

export default function ShareModal({ conversation, onClose }) {
  const [isShared, setIsShared] = useState(Boolean(conversation?.isShared));
  const [shareToken, setShareToken] = useState(conversation?.shareToken || '');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const shareUrl = shareToken ? `${window.location.origin}/shared/${shareToken}` : '';

  const handleToggle = async (enable) => {
    setLoading(true);
    setError('');
    try {
      const data = await chatService.toggleShare(conversation._id, enable);
      setIsShared(data.isShared);
      setShareToken(data.shareToken || '');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update share status.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Share2 size={17} /> Share Conversation
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--text-secondary)' }}>
            Create a secure read-only link for <strong>{conversation?.title}</strong>. Anyone with the link can view this snapshot until you revoke it.
          </p>

          {error && (
            <div style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</div>
          )}

          {isShared && shareUrl ? (
            <>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="input-control" readOnly value={shareUrl} />
                <button type="button" className="btn btn-primary" onClick={handleCopy}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => handleToggle(false)}
                disabled={loading}
              >
                Revoke Share Link
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleToggle(true)}
              disabled={loading}
            >
              <Link2 size={15} />
              <span>{loading ? 'Creating link...' : 'Create Public Read-Only Link'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Copy, Check, PenTool, Sparkles, X } from 'lucide-react';
import { aiService } from '../../services/aiService';
import { useChat } from '../../context/ChatContext';
import MarkdownRenderer from '../Chat/MarkdownRenderer';
import { getProviderLabel } from '../../utils/formatters';

const WRITING_ACTIONS = [
  { id: 'email', label: 'Generate an Email' },
  { id: 'grammar', label: 'Correct Grammar' },
  { id: 'rewrite', label: 'Rewrite Content' },
  { id: 'summarize', label: 'Summarize Paragraphs' },
  { id: 'translate', label: 'Translate Languages' },
  { id: 'description', label: 'Professional Description' },
  { id: 'blog', label: 'Generate Blog Post' },
  { id: 'explain_code', label: 'Programming Explanation' },
];

export default function WritingAssistantModal({ onClose }) {
  const { selectedProvider, selectedModel } = useChat();
  const [action, setAction] = useState('email');
  const [tone, setTone] = useState('professional');
  const [targetLanguage, setTargetLanguage] = useState('Spanish');
  const [prompt, setPrompt] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const handleRun = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    setError('');
    try {
      let data;
      if (action === 'summarize') {
        data = await aiService.summarize({
          text: prompt,
          provider: selectedProvider,
          model: selectedModel,
        });
      } else if (action === 'translate') {
        data = await aiService.translate({
          text: prompt,
          targetLanguage,
          provider: selectedProvider,
          model: selectedModel,
        });
      } else {
        data = await aiService.generate({
          prompt,
          action,
          tone,
          targetLanguage,
          provider: selectedProvider,
          model: selectedModel,
        });
      }
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Writing assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.content) return;
    await navigator.clipboard.writeText(result.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 780 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <PenTool size={17} /> AI Writing Assistant
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <form onSubmit={handleRun} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <div className="form-group">
                <label>Writing Task</label>
                <select className="select-control" value={action} onChange={(e) => setAction(e.target.value)}>
                  {WRITING_ACTIONS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>

              {action === 'translate' ? (
                <div className="form-group">
                  <label>Target Language</label>
                  <input
                    className="input-control"
                    value={targetLanguage}
                    onChange={(e) => setTargetLanguage(e.target.value)}
                    placeholder="e.g. Spanish, French, Hindi, Japanese"
                  />
                </div>
              ) : (
                <div className="form-group">
                  <label>Tone</label>
                  <select className="select-control" value={tone} onChange={(e) => setTone(e.target.value)}>
                    <option value="professional">Professional</option>
                    <option value="friendly">Friendly</option>
                    <option value="concise">Concise & Direct</option>
                    <option value="persuasive">Persuasive</option>
                    <option value="academic">Academic</option>
                  </select>
                </div>
              )}
            </div>

            <div className="form-group">
              <label>Input Text or Instructions</label>
              <textarea
                className="textarea-control"
                rows={5}
                placeholder="Paste text to rewrite, summarize, translate, or describe what you want written..."
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
              />
            </div>

            {error && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={loading || !prompt.trim()}>
                <Sparkles size={15} />
                <span>{loading ? 'Generating...' : 'Run Writing Assistant'}</span>
              </button>
            </div>
          </form>

          {result && (
            <div
              style={{
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                padding: 14,
                background: 'var(--bg-secondary)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="model-badge">
                  {getProviderLabel(result.provider)} • {result.model}
                </span>
                <button type="button" className="btn" onClick={handleCopy} style={{ padding: '4px 10px', fontSize: 12 }}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copied ? 'Copied' : 'Copy Output'}</span>
                </button>
              </div>
              {result.fallbackInfo?.used && (
                <div style={{ fontSize: 12, color: 'var(--warning)', marginBottom: 8 }}>
                  Fallback activated: {getProviderLabel(result.fallbackInfo.originalProvider)} failed ({result.fallbackInfo.reason}). Used {getProviderLabel(result.fallbackInfo.fallbackProvider)}.
                </div>
              )}
              <MarkdownRenderer content={result.content} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

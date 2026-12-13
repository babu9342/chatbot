import { useState } from 'react';
import { Code2, Play, X } from 'lucide-react';
import { aiService } from '../../services/aiService';
import { useChat } from '../../context/ChatContext';
import MarkdownRenderer from '../Chat/MarkdownRenderer';
import { getProviderLabel } from '../../utils/formatters';

const LANGUAGES = ['JavaScript', 'Python', 'Java', 'C', 'C++', 'SQL'];
const MODES = [
  { id: 'generate', label: 'Generate Source Code' },
  { id: 'explain', label: 'Explain Line by Line' },
  { id: 'debug', label: 'Debug Errors' },
  { id: 'optimize', label: 'Suggest Optimized Solution' },
];

export default function CodingAssistantModal({ onClose }) {
  const { selectedProvider, selectedModel } = useChat();
  const [language, setLanguage] = useState('JavaScript');
  const [mode, setMode] = useState('explain');
  const [code, setCode] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await aiService.explainCode({
        code,
        language,
        mode,
        provider: selectedProvider,
        model: selectedModel,
      });
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Coding assistant failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 820 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Code2 size={17} /> Coding Assistant
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <form onSubmit={handleAnalyze} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-group">
                <label>Language</label>
                <select className="select-control" value={language} onChange={(e) => setLanguage(e.target.value)}>
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Action Mode</label>
                <select className="select-control" value={mode} onChange={(e) => setMode(e.target.value)}>
                  {MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>{mode === 'generate' ? 'Describe the code to generate' : 'Paste your code or error trace'}</label>
              <textarea
                className="textarea-control"
                rows={7}
                style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 13 }}
                placeholder={
                  mode === 'generate'
                    ? 'e.g., Implement a thread-safe LRU cache with O(1) get and put...'
                    : 'Paste source code and/or stack trace here...'
                }
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>

            {error && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={loading || !code.trim()}>
                <Play size={14} />
                <span>{loading ? 'Analyzing...' : 'Run Coding Assistant'}</span>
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
              <div style={{ marginBottom: 8 }}>
                <span className="model-badge">
                  {getProviderLabel(result.provider)} • {result.model}
                </span>
              </div>
              {result.fallbackInfo?.used && (
                <div style={{ fontSize: 12, color: 'var(--warning)', marginBottom: 8 }}>
                  Fallback activated: Switched from {getProviderLabel(result.fallbackInfo.originalProvider)} to {getProviderLabel(result.fallbackInfo.fallbackProvider)}.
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

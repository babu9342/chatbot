import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { fileService } from '../../services/fileService';
import { useChat } from '../../context/ChatContext';
import { formatFileSize, getProviderLabel } from '../../utils/formatters';
import MarkdownRenderer from '../Chat/MarkdownRenderer';

export default function FileAnalyzerModal({ onClose }) {
  const { selectedProvider, selectedModel } = useChat();
  const [files, setFiles] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [question, setQuestion] = useState('');
  const [action, setAction] = useState('summarize');
  const [analysis, setAnalysis] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState('');

  const loadFiles = async () => {
    try {
      const data = await fileService.listFiles();
      setFiles(data.files || []);
      if (data.files?.length && !selectedFile) {
        setSelectedFile(data.files[0]);
      }
    } catch {
      // ignore initial list failure
    }
  };

  useEffect(() => {
    loadFiles();
  }, []);

  const handleUpload = async (e) => {
    const picked = e.target.files;
    if (!picked || picked.length === 0) return;
    setUploading(true);
    setError('');
    try {
      const data = await fileService.uploadFiles(picked);
      await loadFiles();
      if (data.files?.[0]) setSelectedFile(data.files[0]);
    } catch (err) {
      setError(err.response?.data?.message || 'Upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id) => {
    try {
      await fileService.deleteFile(id);
      setFiles((prev) => prev.filter((f) => f.id !== id));
      if (selectedFile?.id === id) {
        setSelectedFile(null);
        setAnalysis(null);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Delete failed.');
    }
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;
    setAnalyzing(true);
    setError('');
    try {
      const data = await fileService.analyzeFile({
        fileId: selectedFile.id,
        prompt: question.trim(),
        action,
        provider: selectedProvider,
        model: selectedModel,
      });
      setAnalysis(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 820 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <FileText size={17} /> Document & Image Analyzer
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              Upload PDF, DOCX, TXT, CSV, or images (PNG, JPG, WEBP, GIF up to 10MB).
            </span>
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              <span>{uploading ? 'Uploading...' : 'Upload File(s)'}</span>
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.csv,.png,.jpg,.jpeg,.webp,.gif"
                style={{ display: 'none' }}
                onChange={handleUpload}
                disabled={uploading}
              />
            </label>
          </div>

          {files.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <strong style={{ fontSize: 12.5 }}>Your Uploaded Files</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {files.map((f) => {
                  const active = selectedFile?.id === f.id;
                  return (
                    <div
                      key={f.id}
                      onClick={() => setSelectedFile(f)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 10px',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${active ? 'var(--accent)' : 'var(--border-color)'}`,
                        background: active ? 'var(--accent-soft)' : 'var(--bg-secondary)',
                        cursor: 'pointer',
                        fontSize: 12.5,
                      }}
                    >
                      {f.isImage ? <ImageIcon size={14} /> : <FileText size={14} />}
                      <span>{f.originalName}</span>
                      <span style={{ color: 'var(--text-muted)' }}>({formatFileSize(f.size)})</span>
                      <button
                        type="button"
                        className="mini-icon-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(f.id);
                        }}
                        title="Delete file"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {selectedFile && (
            <form onSubmit={handleAnalyze} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
                <div className="form-group">
                  <label>Quick Action</label>
                  <select className="select-control" value={action} onChange={(e) => setAction(e.target.value)}>
                    <option value="summarize">Summarize Document</option>
                    <option value="analyze">Analyze Contents</option>
                    <option value="extract_text">Extract Text / Data</option>
                    {selectedFile.isImage && <option value="describe">Describe Image</option>}
                  </select>
                </div>
                <div className="form-group">
                  <label>Custom Question (Optional)</label>
                  <input
                    className="input-control"
                    placeholder={`Ask a specific question about ${selectedFile.originalName}...`}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn btn-primary" disabled={analyzing}>
                  <Sparkles size={14} />
                  <span>{analyzing ? 'Analyzing...' : `Analyze ${selectedFile.originalName}`}</span>
                </button>
              </div>
            </form>
          )}

          {error && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</div>}

          {analysis && (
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
                  {getProviderLabel(analysis.provider)} • {analysis.model}
                </span>
              </div>
              <MarkdownRenderer content={analysis.analysis} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

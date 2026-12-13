import { useRef, useState } from 'react';
import {
  BookOpen,
  FileText,
  Globe,
  Image as ImageIcon,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Square,
  X,
} from 'lucide-react';
import { fileService } from '../../services/fileService';
import { formatFileSize } from '../../utils/formatters';

export default function ChatInput({
  input,
  setInput,
  onSend,
  onStop,
  isStreaming,
  webSearchEnabled,
  onToggleWebSearch,
  onOpenPromptLibrary,
  speechRecognitionSupported,
  isListening,
  onToggleVoice,
  onError,
}) {
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);

  const handleFileSelect = async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const data = await fileService.uploadFiles(files);
      setAttachments((prev) => [...prev, ...(data.files || [])]);
    } catch (err) {
      onError?.(err.response?.data?.message || 'File upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const removeAttachment = (id) => {
    setAttachments((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSubmit = () => {
    if (isStreaming || uploading) return;
    if (!input.trim() && attachments.length === 0) return;

    onSend({
      message: input.trim(),
      attachmentIds: attachments.map((a) => a.id),
      attachmentsPreview: attachments.map((a) => ({
        fileId: a.id,
        name: a.originalName,
        mimeType: a.mimeType,
        size: a.size,
        isImage: a.isImage,
      })),
    });

    setInput('');
    setAttachments([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleTextareaChange = (e) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 180)}px`;
  };

  return (
    <div className="composer-wrapper">
      <div className="composer-box">
        {attachments.length > 0 && (
          <div className="attachments-preview">
            {attachments.map((file) => (
              <span key={file.id} className="attachment-pill">
                {file.isImage ? <ImageIcon size={13} /> : <FileText size={13} />}
                <span>{file.originalName}</span>
                <span style={{ color: 'var(--text-muted)' }}>({formatFileSize(file.size)})</span>
                <button
                  type="button"
                  className="mini-icon-btn"
                  onClick={() => removeAttachment(file.id)}
                  title="Remove attachment"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}

        <textarea
          ref={textareaRef}
          className="composer-textarea"
          rows={1}
          placeholder={
            isListening
              ? 'Listening... speak your query'
              : 'Ask NexaAI anything... (Enter to send, Shift+Enter for new line)'
          }
          value={input}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
        />

        <div className="composer-toolbar">
          <div className="composer-tools-left">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.csv,.png,.jpg,.jpeg,.webp,.gif"
              style={{ display: 'none' }}
              onChange={handleFileSelect}
            />
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || isStreaming}
              title="Attach PDF, DOCX, TXT, CSV, or Image"
            >
              <Paperclip size={16} />
            </button>

            {speechRecognitionSupported && (
              <button
                type="button"
                className={`btn btn-ghost btn-icon ${isListening ? 'active' : ''}`}
                style={isListening ? { color: 'var(--danger)', background: 'var(--danger-soft)' } : undefined}
                onClick={onToggleVoice}
                title={isListening ? 'Stop voice input' : 'Voice input (Speech-to-Text)'}
              >
                {isListening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
            )}

            <button
              type="button"
              className={`pill-toggle ${webSearchEnabled ? 'active' : ''}`}
              onClick={onToggleWebSearch}
              title="Toggle Web Search Mode"
            >
              <Globe size={14} />
              <span className="hide-mobile">Web Search</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={onOpenPromptLibrary}
              title="Prompt Library"
            >
              <BookOpen size={16} />
            </button>
          </div>

          <div className="composer-tools-right">
            {uploading && (
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Uploading...</span>
            )}

            {isStreaming ? (
              <button
                type="button"
                className="btn btn-danger"
                onClick={onStop}
                title="Stop generation (Esc)"
              >
                <Square size={14} />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSubmit}
                disabled={uploading || (!input.trim() && attachments.length === 0)}
              >
                <Send size={14} />
                <span>Send</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

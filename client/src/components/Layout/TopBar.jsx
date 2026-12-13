import {
  Download,
  Eraser,
  Menu,
  Moon,
  PanelLeft,
  Share2,
  Sun,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useChat } from '../../context/ChatContext';
import ModelSelector from '../Chat/ModelSelector';
import { chatService } from '../../services/chatService';

export default function TopBar({
  onToggleSidebar,
  onOpenShare,
  onError,
}) {
  const { theme, toggleTheme } = useTheme();
  const {
    activeConversation,
    messages,
    assistants,
    selectedAssistantId,
    setSelectedAssistantId,
    clearCurrentConversation,
  } = useChat();

  const handleExport = async (format) => {
    if (!activeConversation?._id) return;
    try {
      const blob = await chatService.exportConversation(activeConversation._id, format);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (activeConversation.title || 'nexaai-chat').replace(/[^a-zA-Z0-9-_ ]/g, '').trim() || 'nexaai-chat';
      a.download = `${safeName}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      onError?.('Failed to export conversation.');
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={onToggleSidebar}
          title="Toggle Sidebar"
        >
          <span className="hide-mobile">
            <PanelLeft size={18} />
          </span>
          <span className="mobile-only-icon">
            <Menu size={18} />
          </span>
        </button>

        <ModelSelector />

        <select
          className="select-control hide-mobile"
          style={{ width: 'auto', minWidth: 165 }}
          value={selectedAssistantId}
          onChange={(e) => setSelectedAssistantId(e.target.value)}
          aria-label="Select AI Persona"
        >
          <option value="">Default Persona</option>
          {assistants.map((a) => (
            <option key={a._id} value={a._id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      <div className="topbar-right">
        {activeConversation?._id && messages.length > 0 && (
          <>
            <button
              type="button"
              className="btn btn-ghost hide-mobile"
              onClick={clearCurrentConversation}
              title="Clear conversation messages"
            >
              <Eraser size={15} />
              <span>Clear</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost hide-mobile"
              onClick={() => handleExport('txt')}
              title="Download as TXT"
            >
              <Download size={15} />
              <span>TXT</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost hide-mobile"
              onClick={() => handleExport('pdf')}
              title="Download as PDF"
            >
              <Download size={15} />
              <span>PDF</span>
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onOpenShare}
              title="Share conversation link"
            >
              <Share2 size={15} />
              <span className="hide-mobile">Share</span>
            </button>
          </>
        )}

        <button
          type="button"
          className="btn btn-ghost btn-icon"
          onClick={toggleTheme}
          title={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>
      </div>
    </header>
  );
}

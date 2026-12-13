import { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { useSpeech } from '../hooks/useSpeech';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import Sidebar from '../components/Layout/Sidebar';
import TopBar from '../components/Layout/TopBar';
import EmptyState from '../components/Chat/EmptyState';
import ChatMessage from '../components/Chat/ChatMessage';
import ChatInput from '../components/Chat/ChatInput';
import PromptLibraryModal from '../components/Chat/PromptLibraryModal';
import ShareModal from '../components/Chat/ShareModal';
import WritingAssistantModal from '../components/Tools/WritingAssistantModal';
import CodingAssistantModal from '../components/Tools/CodingAssistantModal';
import PersonasModal from '../components/Tools/PersonasModal';
import FileAnalyzerModal from '../components/Tools/FileAnalyzerModal';
import SettingsModal from '../components/Tools/SettingsModal';
import MonitoringModal from '../components/Tools/MonitoringModal';

export default function ChatPage() {
  const { user } = useAuth();
  const {
    activeConversation,
    messages,
    webSearchEnabled,
    setWebSearchEnabled,
    isStreaming,
    fallbackNotice,
    setFallbackNotice,
    errorBanner,
    setErrorBanner,
    startNewChat,
    stopGeneration,
    runStreamRequest,
    submitMessageFeedback,
  } = useChat();

  const [input, setInput] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null);

  const searchInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  const {
    speechRecognitionSupported,
    isListening,
    speakingMessageId,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  } = useSpeech();

  useKeyboardShortcuts({
    onNewChat: startNewChat,
    onFocusSearch: () => {
      setSidebarCollapsed(false);
      setMobileMenuOpen(true);
      setTimeout(() => searchInputRef.current?.focus(), 50);
    },
    onStopGeneration: () => {
      if (isStreaming) stopGeneration();
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleToggleSidebar = () => {
    if (window.innerWidth <= 900) {
      setMobileMenuOpen((prev) => !prev);
    } else {
      setSidebarCollapsed((prev) => !prev);
    }
  };

  const handleToggleVoice = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening(
        (transcript) => setInput(transcript),
        (errMsg) => setErrorBanner(errMsg)
      );
    }
  };

  const handleSend = ({ message, attachmentIds, attachmentsPreview }) => {
    if (isListening) stopListening();
    runStreamRequest({
      message,
      attachmentIds,
      attachmentsPreview,
      action: 'send',
    });
  };

  const handleEditUserMessage = (messageId, index, newContent) => {
    runStreamRequest({
      action: 'edit',
      messageId,
      editIndex: index,
      message: newContent,
    });
  };

  const handleRegenerate = (messageId) => {
    runStreamRequest({
      action: 'regenerate',
      messageId,
    });
  };

  const handleContinue = () => {
    runStreamRequest({
      action: 'continue',
    });
  };

  const lastAssistantIndex = [...messages]
    .map((m, i) => (m.role === 'assistant' ? i : -1))
    .filter((i) => i !== -1)
    .pop();

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        searchInputRef={searchInputRef}
        onOpenTool={(tool) => {
          setActiveModal(tool);
          setMobileMenuOpen(false);
        }}
      />

      <main className="main-area">
        <TopBar
          onToggleSidebar={handleToggleSidebar}
          onOpenShare={() => setActiveModal('share')}
          onError={(msg) => setErrorBanner(msg)}
        />

        {fallbackNotice && (
          <div className="notification-banner warning" role="status">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertTriangle size={16} color="var(--warning)" />
              <span>{fallbackNotice}</span>
            </div>
            <button
              type="button"
              className="mini-icon-btn"
              onClick={() => setFallbackNotice(null)}
              aria-label="Dismiss fallback notification"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {errorBanner && (
          <div className="notification-banner error" role="alert">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={16} color="var(--danger)" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              className="mini-icon-btn"
              onClick={() => setErrorBanner('')}
              aria-label="Dismiss error"
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div className="chat-scroll-container">
          {messages.length === 0 ? (
            <EmptyState
              onSelectPrompt={(promptText) => setInput(promptText)}
              onOpenWriting={() => setActiveModal('writing')}
              onOpenCoding={() => setActiveModal('coding')}
              onOpenFiles={() => setActiveModal('files')}
              onEnableWebSearch={() => setWebSearchEnabled((prev) => !prev)}
            />
          ) : (
            <div className="chat-column">
              {messages.map((msg, idx) => (
                <ChatMessage
                  key={msg._id || idx}
                  message={msg}
                  index={idx}
                  isLastAssistant={idx === lastAssistantIndex}
                  isStreaming={isStreaming}
                  soundEnabled={user?.settings?.soundEnabled ?? true}
                  speakingMessageId={speakingMessageId}
                  onSpeak={speakText}
                  onStopSpeak={stopSpeaking}
                  onEditUserMessage={handleEditUserMessage}
                  onRegenerate={handleRegenerate}
                  onContinue={handleContinue}
                  onRetry={handleRegenerate}
                  onFeedback={submitMessageFeedback}
                  onFollowUpClick={(q) => handleSend({ message: q, attachmentIds: [], attachmentsPreview: [] })}
                />
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <ChatInput
          input={input}
          setInput={setInput}
          onSend={handleSend}
          onStop={stopGeneration}
          isStreaming={isStreaming}
          webSearchEnabled={webSearchEnabled}
          onToggleWebSearch={() => setWebSearchEnabled((prev) => !prev)}
          onOpenPromptLibrary={() => setActiveModal('promptLibrary')}
          speechRecognitionSupported={speechRecognitionSupported}
          isListening={isListening}
          onToggleVoice={handleToggleVoice}
          onError={(msg) => setErrorBanner(msg)}
        />
      </main>

      {activeModal === 'promptLibrary' && (
        <PromptLibraryModal
          onClose={() => setActiveModal(null)}
          onSelectPrompt={(promptText) => setInput(promptText)}
        />
      )}
      {activeModal === 'share' && activeConversation && (
        <ShareModal
          conversation={activeConversation}
          onClose={() => setActiveModal(null)}
        />
      )}
      {activeModal === 'writing' && (
        <WritingAssistantModal onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'coding' && (
        <CodingAssistantModal onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'personas' && (
        <PersonasModal onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'files' && (
        <FileAnalyzerModal onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'settings' && (
        <SettingsModal onClose={() => setActiveModal(null)} />
      )}
      {activeModal === 'monitoring' && (
        <MonitoringModal onClose={() => setActiveModal(null)} />
      )}
    </div>
  );
}

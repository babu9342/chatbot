import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { chatService } from '../services/chatService';
import { aiService } from '../services/aiService';
import { assistantService } from '../services/assistantService';
import { useAuth } from './AuthContext';
import { getProviderLabel } from '../utils/formatters';

const ChatContext = createContext(null);

export function ChatProvider({ children }) {
  const { user, refreshProfile } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [providers, setProviders] = useState([]);
  const [assistants, setAssistants] = useState([]);

  const [selectedProvider, setSelectedProvider] = useState('openai');
  const [selectedModel, setSelectedModel] = useState('gpt-4o-mini');
  const [selectedAssistantId, setSelectedAssistantId] = useState('');
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState(null);
  const [errorBanner, setErrorBanner] = useState('');

  const abortControllerRef = useRef(null);

  const loadModels = useCallback(async () => {
    if (!user) return;
    try {
      const data = await aiService.getModels();
      setProviders(data.providers || []);
    } catch {
      // ignore initial model fetch error
    }
  }, [user]);

  const loadAssistants = useCallback(async () => {
    if (!user) return;
    try {
      const data = await assistantService.getAssistants();
      setAssistants(data.assistants || []);
    } catch {
      // ignore initial assistant fetch error
    }
  }, [user]);

  const loadConversations = useCallback(
    async (page = 1, append = false) => {
      if (!user) return;
      setLoadingConversations(true);
      try {
        const data = await chatService.getConversations({
          page,
          limit: 20,
          search: searchQuery,
          archived: showArchived,
        });
        setConversations((prev) =>
          append ? [...prev, ...(data.conversations || [])] : data.conversations || []
        );
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setErrorBanner(err.response?.data?.message || 'Failed to load conversations.');
      } finally {
        setLoadingConversations(false);
      }
    },
    [user, searchQuery, showArchived]
  );

  useEffect(() => {
    if (user) {
      setSelectedProvider(user.settings?.defaultProvider || 'openai');
      setSelectedModel(user.settings?.defaultModel || 'gpt-4o-mini');
      loadModels();
      loadAssistants();
    } else {
      setConversations([]);
      setActiveConversation(null);
      setMessages([]);
    }
  }, [user, loadModels, loadAssistants]);

  useEffect(() => {
    if (user) {
      loadConversations(1, false);
    }
  }, [user, searchQuery, showArchived, loadConversations]);

  const selectConversation = async (id) => {
    setErrorBanner('');
    setFallbackNotice(null);
    try {
      const data = await chatService.getConversation(id);
      const conv = data.conversation;
      setActiveConversation(conv);
      setMessages(conv.messages || []);
      if (conv.selectedProvider) setSelectedProvider(conv.selectedProvider);
      if (conv.selectedModel) setSelectedModel(conv.selectedModel);
      setSelectedAssistantId(conv.assistantId || '');
    } catch (err) {
      setErrorBanner(err.response?.data?.message || 'Failed to open conversation.');
    }
  };

  const startNewChat = () => {
    if (isStreaming) stopGeneration();
    setActiveConversation(null);
    setMessages([]);
    setFallbackNotice(null);
    setErrorBanner('');
    setSelectedProvider(user?.settings?.defaultProvider || 'openai');
    setSelectedModel(user?.settings?.defaultModel || 'gpt-4o-mini');
  };

  const stopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsStreaming(false);
  };

  const runStreamRequest = async ({
    message = '',
    attachmentIds = [],
    attachmentsPreview = [],
    action = 'send',
    messageId = null,
    editIndex = null,
  }) => {
    if (isStreaming) return;
    setErrorBanner('');
    setFallbackNotice(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const tempAssistantId = `temp-ai-${Date.now()}`;
    const tempUserId = `temp-user-${Date.now()}`;

    if (action === 'send') {
      const userMsg = {
        _id: tempUserId,
        role: 'user',
        content: message || 'Please analyze the attached file(s).',
        attachments: attachmentsPreview,
        timestamp: new Date().toISOString(),
      };
      const placeholderAi = {
        _id: tempAssistantId,
        role: 'assistant',
        content: '',
        model: selectedModel,
        provider: selectedProvider,
        webSources: [],
        timestamp: new Date().toISOString(),
        isStreaming: true,
      };
      setMessages((prev) => [...prev, userMsg, placeholderAi]);
    } else if (action === 'edit' && editIndex !== null) {
      setMessages((prev) => {
        const sliced = prev.slice(0, editIndex + 1);
        sliced[editIndex] = { ...sliced[editIndex], content: message };
        return [
          ...sliced,
          {
            _id: tempAssistantId,
            role: 'assistant',
            content: '',
            model: selectedModel,
            provider: selectedProvider,
            webSources: [],
            timestamp: new Date().toISOString(),
            isStreaming: true,
          },
        ];
      });
    } else if (action === 'regenerate') {
      setMessages((prev) => {
        const idx = messageId ? prev.findIndex((m) => m._id === messageId) : prev.length - 1;
        const base = idx >= 0 ? prev.slice(0, idx) : prev;
        return [
          ...base,
          {
            _id: tempAssistantId,
            role: 'assistant',
            content: '',
            model: selectedModel,
            provider: selectedProvider,
            webSources: [],
            timestamp: new Date().toISOString(),
            isStreaming: true,
          },
        ];
      });
    } else if (action === 'continue') {
      setMessages((prev) =>
        prev.map((m, i) => (i === prev.length - 1 ? { ...m, isStreaming: true } : m))
      );
    }

    let activeConvId = activeConversation?._id || null;

    try {
      await aiService.streamChat(
        {
          conversationId: activeConvId,
          message,
          provider: selectedProvider,
          model: selectedModel,
          assistantId: selectedAssistantId || null,
          webSearch: webSearchEnabled,
          attachmentIds,
          action,
          messageId,
        },
        {
          signal: controller.signal,
          onEvent: (event, data) => {
            if (event === 'meta') {
              activeConvId = data.conversationId;
              if (data.userMessageId) {
                setMessages((prev) =>
                  prev.map((m) => (m._id === tempUserId ? { ...m, _id: data.userMessageId } : m))
                );
              }
            } else if (event === 'web_sources') {
              setMessages((prev) =>
                prev.map((m) =>
                  m._id === tempAssistantId ? { ...m, webSources: data.sources || [] } : m
                )
              );
            } else if (event === 'fallback') {
              const notice = `${getProviderLabel(data.originalProvider)} unavailable (${data.reason}). Switched to ${getProviderLabel(data.fallbackProvider)} (${data.model}).`;
              setFallbackNotice(notice);
              setMessages((prev) =>
                prev.map((m) =>
                  m._id === tempAssistantId
                    ? {
                        ...m,
                        provider: data.fallbackProvider,
                        model: data.model,
                        fallbackInfo: data,
                      }
                    : m
                )
              );
            } else if (event === 'chunk') {
              setMessages((prev) => {
                if (action === 'continue') {
                  const lastIdx = prev.length - 1;
                  return prev.map((m, idx) =>
                    idx === lastIdx ? { ...m, content: `${m.content}${data.text}` } : m
                  );
                }
                return prev.map((m) =>
                  m._id === tempAssistantId ? { ...m, content: `${m.content}${data.text}` } : m
                );
              });
            } else if (event === 'done') {
              if (action === 'continue') {
                setMessages((prev) =>
                  prev.map((m, idx) =>
                    idx === prev.length - 1 ? { ...data.message, isStreaming: false } : m
                  )
                );
              } else {
                setMessages((prev) =>
                  prev.map((m) =>
                    m._id === tempAssistantId ? { ...data.message, isStreaming: false } : m
                  )
                );
              }
              setActiveConversation((prev) => ({
                ...(prev || {}),
                _id: data.conversationId,
                title: data.title,
                selectedProvider,
                selectedModel,
              }));
              loadConversations(1, false);
              refreshProfile().catch(() => {});
            } else if (event === 'error') {
              setErrorBanner(data.message || 'AI generation error.');
              setMessages((prev) =>
                prev.map((m) =>
                  m._id === tempAssistantId
                    ? {
                        ...m,
                        content: data.message || 'Failed to generate AI response.',
                        isError: true,
                        isStreaming: false,
                      }
                    : m
                )
              );
            }
          },
        }
      );
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) => prev.map((m) => ({ ...m, isStreaming: false })));
      } else {
        setErrorBanner(err.message || 'Streaming connection failed.');
        setMessages((prev) =>
          prev.map((m) =>
            m._id === tempAssistantId
              ? {
                  ...m,
                  content: err.message || 'Network or AI provider error occurred.',
                  isError: true,
                  isStreaming: false,
                }
              : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const renameConversation = async (id, title) => {
    const data = await chatService.updateConversation(id, { title });
    setConversations((prev) => prev.map((c) => (c._id === id ? { ...c, title: data.conversation.title } : c)));
    if (activeConversation?._id === id) {
      setActiveConversation((prev) => ({ ...prev, title: data.conversation.title }));
    }
  };

  const togglePinConversation = async (id, isPinned) => {
    await chatService.updateConversation(id, { isPinned: !isPinned });
    loadConversations(1, false);
  };

  const toggleArchiveConversation = async (id, isArchived) => {
    await chatService.updateConversation(id, { isArchived: !isArchived });
    if (activeConversation?._id === id) {
      startNewChat();
    }
    loadConversations(1, false);
  };

  const deleteConversation = async (id) => {
    await chatService.deleteConversation(id);
    if (activeConversation?._id === id) {
      startNewChat();
    }
    setConversations((prev) => prev.filter((c) => c._id !== id));
  };

  const clearCurrentConversation = async () => {
    if (!activeConversation?._id) return;
    await chatService.updateConversation(activeConversation._id, { clearMessages: true });
    setMessages([]);
  };

  const submitMessageFeedback = async (messageId, feedback) => {
    if (!activeConversation?._id) return;
    await chatService.submitFeedback(activeConversation._id, messageId, feedback);
    setMessages((prev) =>
      prev.map((m) => (m._id === messageId ? { ...m, feedback } : m))
    );
  };

  return (
    <ChatContext.Provider
      value={{
        conversations,
        pagination,
        activeConversation,
        messages,
        providers,
        assistants,
        selectedProvider,
        setSelectedProvider,
        selectedModel,
        setSelectedModel,
        selectedAssistantId,
        setSelectedAssistantId,
        webSearchEnabled,
        setWebSearchEnabled,
        searchQuery,
        setSearchQuery,
        showArchived,
        setShowArchived,
        isStreaming,
        loadingConversations,
        fallbackNotice,
        setFallbackNotice,
        errorBanner,
        setErrorBanner,
        loadConversations,
        loadModels,
        loadAssistants,
        selectConversation,
        startNewChat,
        stopGeneration,
        runStreamRequest,
        renameConversation,
        togglePinConversation,
        toggleArchiveConversation,
        deleteConversation,
        clearCurrentConversation,
        submitMessageFeedback,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
}

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat must be used inside ChatProvider');
  return ctx;
}

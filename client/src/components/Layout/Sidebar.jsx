import { useState } from 'react';
import {
  Activity,
  Archive,
  ArchiveRestore,
  Bot,
  Check,
  Code2,
  Edit2,
  FileText,
  LogOut,
  MessageSquarePlus,
  Pin,
  PinOff,
  PenTool,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { getUserInitials } from '../../utils/formatters';

export default function Sidebar({
  collapsed,
  mobileOpen,
  onCloseMobile,
  searchInputRef,
  onOpenTool,
}) {
  const { user, logout } = useAuth();
  const {
    conversations,
    pagination,
    activeConversation,
    searchQuery,
    setSearchQuery,
    showArchived,
    setShowArchived,
    loadingConversations,
    loadConversations,
    selectConversation,
    startNewChat,
    renameConversation,
    togglePinConversation,
    toggleArchiveConversation,
    deleteConversation,
  } = useChat();

  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');

  const pinnedList = conversations.filter((c) => c.isPinned);
  const recentList = conversations.filter((c) => !c.isPinned);

  const handleRenameSubmit = async (id) => {
    if (editingTitle.trim()) {
      await renameConversation(id, editingTitle.trim());
    }
    setEditingId(null);
  };

  const renderConversationItem = (conv) => {
    const isActive = activeConversation?._id === conv._id;
    const isEditing = editingId === conv._id;

    return (
      <div
        key={conv._id}
        className={`conversation-item ${isActive ? 'active' : ''}`}
        onClick={() => {
          if (!isEditing) {
            selectConversation(conv._id);
            onCloseMobile();
          }
        }}
      >
        {isEditing ? (
          <div
            style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}
            onClick={(e) => e.stopPropagation()}
          >
            <input
              className="input-control"
              style={{ padding: '4px 6px', fontSize: 12.5 }}
              value={editingTitle}
              autoFocus
              onChange={(e) => setEditingTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRenameSubmit(conv._id);
                if (e.key === 'Escape') setEditingId(null);
              }}
            />
            <button
              type="button"
              className="mini-icon-btn"
              onClick={() => handleRenameSubmit(conv._id)}
              title="Save"
            >
              <Check size={13} />
            </button>
            <button
              type="button"
              className="mini-icon-btn"
              onClick={() => setEditingId(null)}
              title="Cancel"
            >
              <X size={13} />
            </button>
          </div>
        ) : (
          <>
            <span className="conversation-title" title={conv.title}>
              {conv.title}
            </span>
            <div className="conversation-actions" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="mini-icon-btn"
                title="Rename"
                onClick={() => {
                  setEditingId(conv._id);
                  setEditingTitle(conv.title);
                }}
              >
                <Edit2 size={12} />
              </button>
              <button
                type="button"
                className="mini-icon-btn"
                title={conv.isPinned ? 'Unpin' : 'Pin'}
                onClick={() => togglePinConversation(conv._id, conv.isPinned)}
              >
                {conv.isPinned ? <PinOff size={12} /> : <Pin size={12} />}
              </button>
              <button
                type="button"
                className="mini-icon-btn"
                title={conv.isArchived ? 'Unarchive' : 'Archive'}
                onClick={() => toggleArchiveConversation(conv._id, conv.isArchived)}
              >
                {conv.isArchived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
              </button>
              <button
                type="button"
                className="mini-icon-btn"
                title="Delete"
                onClick={() => deleteConversation(conv._id)}
              >
                <Trash2 size={12} />
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        className={`sidebar-backdrop ${mobileOpen ? 'visible' : ''}`}
        onClick={onCloseMobile}
      />
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-header">
          <div className="brand-row">
            <div className="brand-logo">
              <div className="brand-badge">N</div>
              <span>NexaAI</span>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '6px 10px', fontSize: 12.5 }}
              onClick={() => {
                startNewChat();
                onCloseMobile();
              }}
              title="New Chat (Ctrl+Shift+O)"
            >
              <MessageSquarePlus size={14} />
              <span>New Chat</span>
            </button>
          </div>

          <div className="search-box">
            <Search size={14} />
            <input
              ref={searchInputRef}
              type="text"
              className="input-control"
              placeholder="Search chats... (Ctrl+K)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="sidebar-tabs">
          <button
            type="button"
            className={`sidebar-tab ${!showArchived ? 'active' : ''}`}
            onClick={() => setShowArchived(false)}
          >
            Active Chats
          </button>
          <button
            type="button"
            className={`sidebar-tab ${showArchived ? 'active' : ''}`}
            onClick={() => setShowArchived(true)}
          >
            Archived
          </button>
        </div>

        <div className="conversation-list">
          {pinnedList.length > 0 && (
            <>
              <div className="sidebar-section-label">Pinned</div>
              {pinnedList.map(renderConversationItem)}
            </>
          )}

          {recentList.length > 0 && (
            <>
              <div className="sidebar-section-label">
                {showArchived ? 'Archived' : 'Recent'}
              </div>
              {recentList.map(renderConversationItem)}
            </>
          )}

          {conversations.length === 0 && !loadingConversations && (
            <div style={{ padding: '20px 10px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-muted)' }}>
              {searchQuery ? 'No matching conversations.' : 'No conversations yet. Start a new chat!'}
            </div>
          )}

          {pagination.page < pagination.totalPages && (
            <button
              type="button"
              className="btn"
              style={{ marginTop: 8, width: '100%', fontSize: 12 }}
              onClick={() => loadConversations(pagination.page + 1, true)}
              disabled={loadingConversations}
            >
              {loadingConversations ? 'Loading...' : 'Load older chats'}
            </button>
          )}
        </div>

        <div className="sidebar-tools">
          <button type="button" className="tool-nav-btn" onClick={() => onOpenTool('writing')}>
            <PenTool size={14} /> Writing AI
          </button>
          <button type="button" className="tool-nav-btn" onClick={() => onOpenTool('coding')}>
            <Code2 size={14} /> Coding AI
          </button>
          <button type="button" className="tool-nav-btn" onClick={() => onOpenTool('files')}>
            <FileText size={14} /> File Analyzer
          </button>
          <button type="button" className="tool-nav-btn" onClick={() => onOpenTool('personas')}>
            <Bot size={14} /> Personas
          </button>
          <button type="button" className="tool-nav-btn" onClick={() => onOpenTool('monitoring')}>
            <Activity size={14} /> API Usage
          </button>
          <button type="button" className="tool-nav-btn" onClick={() => onOpenTool('settings')}>
            <Settings size={14} /> Settings
          </button>
        </div>

        <div className="sidebar-footer">
          <div className="user-chip">
            <div className="user-avatar">{getUserInitials(user?.name)}</div>
            <div className="user-meta">
              <div className="user-name">{user?.name}</div>
              <div className="user-email">{user?.email}</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            onClick={logout}
            title="Log out"
          >
            <LogOut size={16} />
          </button>
        </div>
      </aside>
    </>
  );
}

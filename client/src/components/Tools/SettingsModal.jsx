import { useState } from 'react';
import { Settings, Trash2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useChat } from '../../context/ChatContext';
import { authService } from '../../services/authService';
import { chatService } from '../../services/chatService';

export default function SettingsModal({ onClose }) {
  const { user, updateUserProfile, logout } = useAuth();
  const { theme, setSpecificTheme } = useTheme();
  const { providers, loadConversations, loadModels, startNewChat } = useChat();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [defaultProvider, setDefaultProvider] = useState(user?.settings?.defaultProvider || 'openai');
  const [defaultModel, setDefaultModel] = useState(user?.settings?.defaultModel || 'gpt-4o-mini');
  const [language, setLanguage] = useState(user?.settings?.language || 'English');
  const [responseLength, setResponseLength] = useState(user?.settings?.responseLength || 'balanced');
  const [customInstructions, setCustomInstructions] = useState(user?.settings?.customInstructions || '');
  const [soundEnabled, setSoundEnabled] = useState(user?.settings?.soundEnabled ?? true);
  const [disabledProviders, setDisabledProviders] = useState(user?.settings?.disabledProviders || []);
  const [selectedTheme, setSelectedTheme] = useState(theme);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleProvider = (providerId) => {
    setDisabledProviders((prev) =>
      prev.includes(providerId) ? prev.filter((p) => p !== providerId) : [...prev, providerId]
    );
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await updateUserProfile({
        name,
        email,
        settings: {
          defaultProvider,
          defaultModel,
          theme: selectedTheme,
          language,
          responseLength,
          customInstructions,
          soundEnabled,
          disabledProviders,
        },
      });
      setSpecificTheme(selectedTheme);
      await loadModels();
      setStatusMsg('Profile and preferences saved.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setErrorMsg('');
    try {
      await authService.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setStatusMsg('Password updated successfully.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Password change failed.');
    }
  };

  const handleClearHistory = async () => {
    if (!window.confirm('Delete ALL your conversations permanently?')) return;
    try {
      await chatService.clearAllHistory();
      startNewChat();
      await loadConversations(1, false);
      setStatusMsg('All chat history cleared.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to clear history.');
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Permanently delete your account and all data? This cannot be undone.')) return;
    try {
      await authService.deleteAccount(deletePassword);
      logout();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to delete account.');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 740 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Settings size={17} /> User Profile & Settings
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          {statusMsg && (
            <div style={{ padding: 10, borderRadius: 6, background: 'var(--success-soft)', color: 'var(--success)', fontSize: 13 }}>
              {statusMsg}
            </div>
          )}
          {errorMsg && (
            <div style={{ padding: 10, borderRadius: 6, background: 'var(--danger-soft)', color: 'var(--danger)', fontSize: 13 }}>
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-group">
                <label>Full Name</label>
                <input className="input-control" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input className="input-control" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
              <div className="form-group">
                <label>Default AI Provider & Model</label>
                <select
                  className="select-control"
                  value={`${defaultProvider}::${defaultModel}`}
                  onChange={(e) => {
                    const [p, m] = e.target.value.split('::');
                    setDefaultProvider(p);
                    setDefaultModel(m);
                  }}
                >
                  {providers.map((p) =>
                    p.models.map((m) => (
                      <option key={`${p.id}::${m.id}`} value={`${p.id}::${m.id}`}>
                        {p.shortName} • {m.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="form-group">
                <label>Theme</label>
                <select className="select-control" value={selectedTheme} onChange={(e) => setSelectedTheme(e.target.value)}>
                  <option value="light">Light (Default)</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
              <div className="form-group">
                <label>Preferred Language</label>
                <input className="input-control" value={language} onChange={(e) => setLanguage(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Response Length</label>
                <select className="select-control" value={responseLength} onChange={(e) => setResponseLength(e.target.value)}>
                  <option value="concise">Concise</option>
                  <option value="balanced">Balanced</option>
                  <option value="detailed">Detailed</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Custom System Instructions</label>
              <textarea
                className="textarea-control"
                rows={3}
                placeholder="e.g., Always explain trade-offs concisely and use TypeScript/JavaScript ES6 examples."
                value={customInstructions}
                onChange={(e) => setCustomInstructions(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => setSoundEnabled(e.target.checked)}
                />
                Enable Text-to-Speech Voice Playback
              </label>
            </div>

            <div className="form-group">
              <label>Manage AI Provider Availability (for this account)</label>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {['openai', 'gemini', 'deepseek'].map((pid) => (
                  <label key={pid} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={!disabledProviders.includes(pid)}
                      onChange={() => toggleProvider(pid)}
                    />
                    {pid === 'openai' ? 'OpenAI (ChatGPT)' : pid === 'gemini' ? 'Google Gemini' : 'DeepSeek'}
                  </label>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Preferences'}
              </button>
            </div>
          </form>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', width: '100%' }} />

          <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 13 }}>Change Password</strong>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 10 }}>
              <input
                type="password"
                className="input-control"
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
              <input
                type="password"
                className="input-control"
                placeholder="New password (min 6 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
              <button type="submit" className="btn">
                Update Password
              </button>
            </div>
          </form>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', width: '100%' }} />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 13, color: 'var(--danger)' }}>Data & Account Management</strong>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <button type="button" className="btn" onClick={handleClearHistory}>
                <Trash2 size={14} /> Clear All Chat History
              </button>
              <input
                type="password"
                className="input-control"
                style={{ width: 200 }}
                placeholder="Password to delete account"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
              />
              <button type="button" className="btn btn-danger" onClick={handleDeleteAccount}>
                Delete Account
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

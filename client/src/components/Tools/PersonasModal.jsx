import { useState } from 'react';
import { Bot, Check, Plus, Trash2, X } from 'lucide-react';
import { useChat } from '../../context/ChatContext';
import { assistantService } from '../../services/assistantService';

export default function PersonasModal({ onClose }) {
  const {
    assistants,
    selectedAssistantId,
    setSelectedAssistantId,
    loadAssistants,
  } = useChat();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [category, setCategory] = useState('Custom');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || !systemPrompt.trim()) return;
    setSaving(true);
    setError('');
    try {
      const data = await assistantService.createAssistant({
        name: name.trim(),
        description: description.trim(),
        systemPrompt: systemPrompt.trim(),
        category,
      });
      await loadAssistants();
      setSelectedAssistantId(data.assistant._id);
      setName('');
      setDescription('');
      setSystemPrompt('');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create persona.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await assistantService.deleteAssistant(id);
      if (selectedAssistantId === id) setSelectedAssistantId('');
      await loadAssistants();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete persona.');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 760 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <Bot size={17} /> Custom AI Personas
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <strong style={{ fontSize: 13 }}>Saved Personas (click to activate in chat)</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              {assistants.map((a) => {
                const isSelected = selectedAssistantId === a._id;
                return (
                  <div
                    key={a._id}
                    className="suggestion-card"
                    style={{
                      borderColor: isSelected ? 'var(--accent)' : undefined,
                      background: isSelected ? 'var(--accent-soft)' : undefined,
                    }}
                    onClick={() => setSelectedAssistantId(isSelected ? '' : a._id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)' }}>
                        {a.category}
                      </span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {isSelected && <Check size={14} color="var(--accent)" />}
                        {!a.isDefault && (
                          <button
                            type="button"
                            className="mini-icon-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(a._id);
                            }}
                            title="Delete persona"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                    <strong>{a.name}</strong>
                    <span>{a.description || a.systemPrompt.slice(0, 85)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', width: '100%' }} />

          <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 13 }}>Create New Custom Persona</strong>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
              <div className="form-group">
                <label>Persona Name</label>
                <input
                  className="input-control"
                  placeholder="e.g., SQL Database Architect"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label>Category</label>
                <input
                  className="input-control"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Short Description</label>
              <input
                className="input-control"
                placeholder="What this persona specializes in..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label>System Instructions</label>
              <textarea
                className="textarea-control"
                rows={3}
                placeholder="Define the assistant's role, tone, constraints, and expertise..."
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                required
              />
            </div>

            {error && <div style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</div>}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Plus size={15} />
                <span>{saving ? 'Saving...' : 'Create Persona'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

import { BookOpen, X } from 'lucide-react';
import { PROMPT_LIBRARY } from '../../utils/promptLibrary';

export default function PromptLibraryModal({ onClose, onSelectPrompt }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>
            <BookOpen size={17} /> Prompt Library
          </h2>
          <button type="button" className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={17} />
          </button>
        </div>

        <div className="modal-body">
          <div className="suggestion-grid">
            {PROMPT_LIBRARY.map((item) => (
              <button
                key={item.id}
                type="button"
                className="suggestion-card"
                onClick={() => {
                  onSelectPrompt(item.prompt);
                  onClose();
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)' }}>
                  {item.category}
                </span>
                <strong>{item.title}</strong>
                <span>{item.prompt.slice(0, 95)}...</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

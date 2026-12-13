import { describe, expect, test, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MarkdownRenderer from '../components/Chat/MarkdownRenderer';
import ChatMessage from '../components/Chat/ChatMessage';
import ChatInput from '../components/Chat/ChatInput';
import ProtectedRoute from '../components/Auth/ProtectedRoute';

vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: null, loading: false }),
}));

describe('NexaAI Frontend Component & Security Tests', () => {
  test('MarkdownRenderer renders code blocks with copy button and neutralizes javascript: XSS links', () => {
    const md = [
      'Hello **NexaAI**',
      '',
      '[Malicious Link](javascript:alert(1))',
      '[Safe Link](https://example.com)',
      '',
      '```javascript',
      'const sum = (a, b) => a + b;',
      '```',
    ].join('\n');

    render(<MarkdownRenderer content={md} />);

    expect(screen.getByText('NexaAI')).toBeInTheDocument();
    expect(screen.getByText('Copy')).toBeInTheDocument();

    const evilLink = screen.getByText('Malicious Link').closest('a');
    expect(evilLink).toHaveAttribute('href', '#');

    const safeLink = screen.getByText('Safe Link').closest('a');
    expect(safeLink).toHaveAttribute('href', 'https://example.com');
  });

  test('ChatMessage hides provider/fallback badges and renders web search sources and follow-up suggestions', () => {
    const msg = {
      _id: 'm1',
      role: 'assistant',
      content: 'Here is your answer.',
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      fallbackInfo: {
        used: true,
        originalProvider: 'openai',
        fallbackProvider: 'gemini',
        reason: 'Quota exceeded',
      },
      webSources: [
        { title: 'MDN Web Docs', url: 'https://developer.mozilla.org', snippet: 'Official web docs' },
      ],
      suggestedFollowUps: ['Can you give an example?'],
      timestamp: '2026-12-09T12:00:00.000Z',
    };

    const onFollowUp = vi.fn();

    render(
      <ChatMessage
        message={msg}
        index={1}
        isLastAssistant
        isStreaming={false}
        soundEnabled
        speakingMessageId={null}
        onSpeak={vi.fn()}
        onStopSpeak={vi.fn()}
        onEditUserMessage={vi.fn()}
        onRegenerate={vi.fn()}
        onContinue={vi.fn()}
        onRetry={vi.fn()}
        onFeedback={vi.fn()}
        onFollowUpClick={onFollowUp}
      />
    );

    expect(screen.getByText('NexaAI')).toBeInTheDocument();
    expect(screen.queryByText(/Gemini/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/ChatGPT/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Fallback from/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Web Search Sources/)).toBeInTheDocument();
    expect(screen.getByText(/MDN Web Docs/)).toBeInTheDocument();

    const followUpBtn = screen.getByText('Can you give an example?');
    fireEvent.click(followUpBtn);
    expect(onFollowUp).toHaveBeenCalledWith('Can you give an example?');
  });

  test('ChatInput toggles Stop vs Send when streaming and triggers Web Search toggle', () => {
    const onStop = vi.fn();
    const onToggleWeb = vi.fn();

    const { rerender } = render(
      <ChatInput
        input=""
        setInput={vi.fn()}
        onSend={vi.fn()}
        onStop={onStop}
        isStreaming={false}
        webSearchEnabled={false}
        onToggleWebSearch={onToggleWeb}
        onOpenPromptLibrary={vi.fn()}
        speechRecognitionSupported
        isListening={false}
        onToggleVoice={vi.fn()}
        onError={vi.fn()}
      />
    );

    const sendBtn = screen.getByRole('button', { name: /send/i });
    expect(sendBtn).toBeDisabled();

    fireEvent.click(screen.getByTitle('Toggle Web Search Mode'));
    expect(onToggleWeb).toHaveBeenCalledTimes(1);

    rerender(
      <ChatInput
        input="Hello"
        setInput={vi.fn()}
        onSend={vi.fn()}
        onStop={onStop}
        isStreaming
        webSearchEnabled
        onToggleWebSearch={onToggleWeb}
        onOpenPromptLibrary={vi.fn()}
        speechRecognitionSupported
        isListening={false}
        onToggleVoice={vi.fn()}
        onError={vi.fn()}
      />
    );

    const stopBtn = screen.getByRole('button', { name: /stop/i });
    fireEvent.click(stopBtn);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  test('ProtectedRoute redirects unauthenticated users to /login', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <div>Private Chat</div>
              </ProtectedRoute>
            }
          />
          <Route path="/login" element={<div>Login Screen</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Private Chat')).not.toBeInTheDocument();
  });
});

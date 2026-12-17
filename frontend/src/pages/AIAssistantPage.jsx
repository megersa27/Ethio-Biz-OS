import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Bot, Send, Sparkles, User, LoaderCircle, X } from 'lucide-react';
import { sendAIMessage } from '../services/api.js';
import './AIAssistantPage.css';

export default function AIAssistantPage({ token, onClose, compact = false }) {
  const { t } = useTranslation();

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: t('ai.welcome'),
    },
  ]);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  async function handleSend(question = input) {
    const message = question.trim();

    if (!message || loading) return;

    setInput('');
    setError('');

    setMessages((previous) => [
      ...previous,
      { role: 'user', content: message },
    ]);

    setLoading(true);

    try {
      const result = await sendAIMessage(token, message);

      setMessages((previous) => [
        ...previous,
        {
          role: 'assistant',
          content: result.answer || t('ai.noAnswer'),
          intent: result.intent,
          data: result.data,
        },
      ]);
    } catch (err) {
      setError(err.message || t('ai.connectionError'));
    } finally {
      setLoading(false);
    }
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  }

  const suggestedQuestions = [
    t('ai.questionSales'),
    t('ai.questionProfit'),
    t('ai.questionExpenses'),
    t('ai.questionInventory'),
    t('ai.questionOverview'),
  ];

  return (
    <section className={`ai-page${compact ? ' ai-page-compact' : ''}`}>
      <div className="ai-heading">
        <div className="ai-heading-icon">
          <Sparkles size={23} />
        </div>

        <div>
          <p className="ai-eyebrow">{t('ai.eyebrow')}</p>
          <h1>{t('ai.title')}</h1>
          <p>{t('ai.lead')}</p>
        </div>
        {compact && onClose && (
          <button type="button" className="ai-close-button" onClick={onClose} aria-label={t('common.close')}>
            <X size={19} />
          </button>
        )}
      </div>

      <div className="ai-chat-container">
        <div className="ai-chat-header">
          <div className="ai-avatar">
            <Bot size={21} />
          </div>

          <div>
            <h3>{t('ai.chatTitle')}</h3>
            <span>{t('ai.chatSubtitle')}</span>
          </div>

          <span className="ai-status">
            <span className="ai-status-dot" />
            {t('ai.statusReady')}
          </span>
        </div>

        <div className="ai-messages">
          {messages.map((message, index) => (
            <div
              className={`ai-message-row ${message.role}`}
              key={`${index}-${message.role}`}
            >
              <div className="ai-message-avatar">
                {message.role === 'assistant' ? (
                  <Bot size={18} />
                ) : (
                  <User size={18} />
                )}
              </div>

              <div className="ai-message-bubble">
                <div className="ai-message-content">
                  {message.content}
                </div>

                {message.intent && (
                  <span className="ai-intent-label">
                    Report: {message.intent.replaceAll('_', ' ')}
                  </span>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="ai-message-row assistant">
              <div className="ai-message-avatar">
                <Bot size={18} />
              </div>

              <div className="ai-message-bubble ai-thinking">
                <LoaderCircle size={17} className="ai-spinner" />
                {t('ai.analyzing')}
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {messages.length === 1 && (
          <div className="ai-suggestions">
            <p>{t('ai.tryAsking')}</p>

            <div className="ai-suggestion-list">
              {suggestedQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => handleSend(question)}
                  disabled={loading}
                >
                  <Sparkles size={14} />
                  {question}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="ai-error" role="alert">
            {error}
          </div>
        )}

        <form
          className="ai-input-area"
          onSubmit={(event) => {
            event.preventDefault();
            handleSend();
          }}
        >
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('ai.placeholder')}
            rows={1}
            maxLength={2000}
            disabled={loading}
          />

          <button
            type="submit"
            disabled={loading || !input.trim()}
            aria-label={t('ai.send')}
          >
            {loading ? (
              <LoaderCircle size={19} className="ai-spinner" />
            ) : (
              <Send size={19} />
            )}
          </button>
        </form>

        <p className="ai-disclaimer">
          {t('ai.disclaimer')}
        </p>
      </div>
    </section>
  );
}

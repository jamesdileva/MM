import { useState, type FormEvent } from 'react';
import type { AssistantAnswer, TodayBriefing } from '../../shared/assistant';
import { formatMoneyAmount } from '../lib/format';
import styles from './AssistantPanel.module.css';

interface AssistantPanelProps {
  briefing: TodayBriefing | null;
  currency: string;
  disabled: boolean;
  llmEnabled: boolean;
  llmModel: string;
  llmReachable: boolean | null;
  onToggleLlm: (enabled: boolean) => void;
  onAsk: (question: string) => Promise<AssistantAnswer>;
  onAskLlm: (question: string) => Promise<AssistantAnswer>;
  onSelect: (id: string) => void;
}

export default function AssistantPanel({
  briefing,
  currency,
  disabled,
  llmEnabled,
  llmModel,
  llmReachable,
  onToggleLlm,
  onAsk,
  onAskLlm,
  onSelect,
}: AssistantPanelProps) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<AssistantAnswer | null>(null);
  const [asking, setAsking] = useState(false);

  async function handleSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (question.trim() === '' || asking) {
      return;
    }
    setAsking(true);
    try {
      setAnswer(await (llmEnabled ? onAskLlm(question) : onAsk(question)));
    } catch (err) {
      setAnswer({
        intent: 'error',
        answer: err instanceof Error ? err.message : String(err),
        results: [],
      });
    } finally {
      setAsking(false);
    }
  }

  return (
    <section className={styles.panel} aria-label="Assistant">
      <h2 className={styles.title}>Assistant</h2>
      {briefing ? (
        <p className={styles.briefing}>
          Today: {briefing.newLast7Days} new this week · {briefing.expiringSoon7Days} expiring ≤7d
          {briefing.topRecommendationTitle ? ` · Top pick: ${briefing.topRecommendationTitle}` : ''}
          {briefing.incomeThisMonth > 0
            ? ` · Income this month ${formatMoneyAmount(briefing.incomeThisMonth, currency)}`
            : ''}
        </p>
      ) : null}
      <label className={styles.llmToggle}>
        <input
          type="checkbox"
          checked={llmEnabled}
          disabled={disabled}
          onChange={(e) => onToggleLlm(e.target.checked)}
        />
        <span>
          Use local LLM (Ollama · {llmModel}) — sends only a digest of your top items to 127.0.0.1
        </span>
      </label>
      <p className={styles.llmStatus}>
        {llmReachable === null
          ? 'Checking Ollama…'
          : llmReachable
            ? `Ollama reachable · ${llmModel}`
            : 'Ollama not reachable — deterministic answers only'}
      </p>
      <form className={styles.form} aria-label="Ask the assistant" onSubmit={handleSubmit}>
        <label className={styles.field}>
          <span>Ask about your data</span>
          <input
            value={question}
            disabled={disabled || asking}
            placeholder={'Try "expiring this week" or "best cashback"'}
            onChange={(e) => setQuestion(e.target.value)}
          />
        </label>
        <button type="submit" className={styles.askButton} disabled={disabled || asking}>
          {asking ? 'Asking…' : 'Ask'}
        </button>
      </form>
      {answer ? (
        <div className={styles.answerBox}>
          {answer.mode === 'llm' ? (
            <span className={styles.modeBadge}>Ollama · {answer.model}</span>
          ) : null}
          {answer.warning ? <p className={styles.warning}>{answer.warning}</p> : null}
          <p role="status">{answer.answer}</p>
          {answer.results.length > 0 ? (
            <div className={styles.results}>
              {answer.results.map((result) => (
                <button
                  key={result.id}
                  type="button"
                  className={styles.resultChip}
                  onClick={() => onSelect(result.id)}
                >
                  {result.title}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

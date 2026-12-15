/** Local assistant types shared by backend service and renderer. */

export interface AssistantResultRef {
  id: string;
  title: string;
}

export interface AssistantAnswer {
  intent: string;
  answer: string;
  results: AssistantResultRef[];
  /** 'llm' when generated locally by Ollama; 'fallback' when deterministic ran after an LLM failure/off state. */
  mode?: 'llm' | 'fallback';
  model?: string;
  warning?: string;
}

export interface TodayBriefing {
  newLast7Days: number;
  expiringSoon7Days: number;
  topRecommendationTitle: string | null;
  incomeThisMonth: number;
}

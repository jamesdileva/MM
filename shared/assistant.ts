/** Local assistant types shared by backend service and renderer. */

export interface AssistantResultRef {
  id: string;
  title: string;
}

export interface AssistantAnswer {
  intent: string;
  answer: string;
  results: AssistantResultRef[];
}

export interface TodayBriefing {
  newLast7Days: number;
  expiringSoon7Days: number;
  topRecommendationTitle: string | null;
  incomeThisMonth: number;
}

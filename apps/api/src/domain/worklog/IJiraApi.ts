import type { JiraIssue } from '@worksuite/shared-types';
export interface JiraWorklogPayload { issueKey: string; timeSpentSeconds: number; started: string; comment?: string; }
export interface IJiraApi {
  getIssue(key: string): Promise<JiraIssue | null>;
  searchIssues(jql: string): Promise<JiraIssue[]>;
  logWork(payload: JiraWorklogPayload): Promise<{ jiraWorklogId: string }>;
  deleteWorklog(issueKey: string, jiraWorklogId: string): Promise<void>;
}

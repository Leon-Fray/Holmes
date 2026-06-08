export interface JiraTicket {
  key: string;
  summary: string;
  description: string;
  acceptanceCriteria: string;
  technicalRequirements: string;
  userStory: string;
  status: string;
  labels: string[];
  issueType: string;
  priority: string;
  epicKey?: string;
  epicSummary?: string;
}

export interface JiraConfig {
  baseUrl: string;
  email: string;
  apiToken: string;
  acceptanceCriteriaField?: string;
  technicalRequirementsField?: string;
}

export interface JiraIssueResponse {
  key: string;
  fields: {
    summary?: string;
    description?: AdfDocument | string | null;
    status?: { name?: string };
    labels?: string[];
    issuetype?: { name?: string };
    priority?: { name?: string };
    parent?: { key?: string; fields?: { summary?: string } };
    [key: string]: unknown;
  };
}

export interface AdfDocument {
  type: string;
  version?: number;
  content?: AdfNode[];
}

export interface AdfNode {
  type: string;
  text?: string;
  content?: AdfNode[];
  attrs?: Record<string, unknown>;
}

export type Tone = 'journalist' | 'advocate' | 'executive';

export type AnswerLength = 'short' | 'long';

export type BotAttributes = {
  name?: string;
  description?: string;
  tone?: Tone;
  default_language?: string;
  supported_languages?: string[];
};

// Knowledge Service behaviour a hub admin sets; an unset key is off
export type HubTuning = {
  recency_first?: boolean;
  election_guardrails?: boolean;
  required_context?: string[];
  // Unset means the Knowledge Service default of 30 days
  recency_window_days?: number | null;
  // Unset means no content is too old; undated documents are never ignored
  max_content_age_days?: number | null;
  answer_length?: AnswerLength;
};

type CitationData = { citations_count: number; dated_citations_count: number; answers_count: number };

// Why a tuning value is suggested: a code the frontend words, with the numbers behind it
export type TuningSuggestionReason =
  | { code: 'documents_over_threshold' | 'documents_under_threshold'; data: { documents_count: number; threshold: number } }
  | { code: 'not_enough_citations'; data: CitationData & { minimum: number } }
  | { code: 'cited_documents_within_window'; data: CitationData & { window_days: number; percent: number } }
  | { code: 'content_newer_than_windows'; data: { oldest_published_on: string | null; shortest_window_days: number } }
  | { code: 'documents_without_date'; data: { count: number; percent: number } }
  | { code: 'no_dated_citations'; data: CitationData }
  | { code: 'window_longer_than_ages'; data: { window_days: number } }
  | { code: 'cited_documents_within_age'; data: CitationData & { max_age_days: number; percent: number } }
  | { code: 'documents_older_than_age'; data: { max_age_days: number; count: number; percent: number } }
  | { code: 'documents_imported_together'; data: { source_name: string; documents_count: number; imported_on: string } }
  | { code: 'sms_connected' | 'sms_not_connected'; data?: undefined };

type TuningSuggestion<Value> = { value: Value; reasons: TuningSuggestionReason[] };

// Values the hub's data suggests for its tuning, which are never applied on their own
export type TuningSuggestions = {
  // When the API worked them out, which it does on every request
  checked_at: string;
  period_days: number;
  answers_count: number;
  // The numbers the recommendations are worked out with, so the page explains the rules without copying them
  thresholds: {
    minimum_citations: number;
    recency_first_documents: number;
    window_coverage_percent: number;
    max_age_coverage_percent: number;
    max_age_minimum_ignored_percent: number;
  };
  recency_first: TuningSuggestion<boolean>;
  recency_window_days: TuningSuggestion<number | null>;
  max_content_age_days: TuningSuggestion<number | null>;
  answer_length: TuningSuggestion<AnswerLength | null>;
  // Dated documents published, and cited in the period's answers, per month (YYYY-MM); months without documents are left out
  documents_by_month: { month: string; published: number; cited: number }[];
  undated_documents_count: number;
};

export type CanDecision = {
  allowed: boolean;
  reasons?: string[];
};

export type Capabilities = {
  CREATE_SOURCE: CanDecision;
  CREATE_DOCUMENT: CanDecision;
  MANAGE_MESSAGING_INTEGRATION: CanDecision;
  MANAGE_SMS: CanDecision;
  MANAGE_EXTERNAL_USERS: CanDecision;
  MANAGE_EXTERNAL_RESOURCE: CanDecision;
  CREATE_CONTRIBUTION: CanDecision;
  CREATE_MESSAGE: CanDecision;
  CREATE_NOTE: CanDecision;
  CREATE_NOTEBOOK_ITEM: CanDecision;
  CREATE_NOTEBOOK: CanDecision;
  CREATE_CONVERSATION: CanDecision;
  APPROVE_MEMBERSHIP: CanDecision;
  INVITE_MEMBERS: CanDecision;
  MANAGE_ADMINS: CanDecision;
  REMOVE_EDITOR: CanDecision;
  UPDATE_SOURCE: CanDecision;
  REMOVE_SOURCE: CanDecision;
  UPDATE_HUB: CanDecision;
  CREATE_TOPIC: CanDecision;
  IS_ADMIN: CanDecision;
  IS_WRITE_ADMIN: CanDecision;
};

export type JoinableHub = {
  id: number;
  name: string;
  created_at: string;
  users_count: number;
  admin_email: string;
};

export type Hub = {
  id: number;
  name: string;
  profile_picture_url: string | null;
  allowed_features: Record<string, boolean>;
  bot_attributes?: BotAttributes;
  tuning?: HubTuning;
  contribution_code: string;
  contribution_workflow_mode: 'direct' | 'review';
  contribution_audience: 'trusted_end_users' | 'all_end_users';
  plan: 'free' | 'enterprise' | 'free_unrestricted' | 'subsidized' | 'standard' | 'pro';
  trial_active: boolean;
  trial_expired: boolean;
  restricted: boolean;
  active_external_users_count: number;
  external_data_sources_count: number;
  documents_count: number;
  monthly_messages_count: number;
  max_sources_for_plan: number | null;
  max_documents_for_plan: number | null;
  max_messages_for_plan: number | null;
  user_agent: string;
  trial_started_at?: string;
  trial_ends_at?: string;
  onboarding_tasks?: {
    document_synced: boolean;
    source_created: boolean;
    internal_conversation_message_received: boolean;
    messaging_platform_connected: boolean;
    // Same as the two tasks above, but ignoring the preloaded source and its document
    own_source_created: boolean;
    own_document_synced: boolean;
  };
  pending_approvals?: number;
  hub_membership?: {
    id: number | null; // id can be null for super-admin virtual membership
    hub_id: number;
    user_id: number;
    approved: boolean;
    capabilities?: Capabilities;
    onboarding_tasks: {
      profile_filled: boolean;
      internal_conversation_started: boolean;
      multiple_notebooks_created: boolean;
      notebook_published: boolean;
    };
    role: 'admin' | 'editor';
  };
};

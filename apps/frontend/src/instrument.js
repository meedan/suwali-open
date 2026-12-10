import * as Sentry from "@sentry/react";
import Config from './Config';

const apiBaseUrl = Config.get('VITE_API_BASE_URL', 'http://localhost:3000/api');

// Invitation, password reset and email confirmation links carry their secret in the page URL
const SECRET_URL_PARAMS = /([?&](?:token|confirmation_token)=)[^&#]*/g;

const scrubSecrets = value => {
  if (typeof value === 'string') return value.replace(SECRET_URL_PARAMS, '$1[Filtered]');
  if (Array.isArray(value)) return value.map(scrubSecrets);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrubSecrets(item)]));
  }
  return value;
};

Sentry.init({
  dsn: Config.get('VITE_SENTRY_DSN'),
  environment: Config.get('VITE_SENTRY_ENV', 'local'),
  release: Config.get('VITE_SENTRY_RELEASE'),
  sendDefaultPii: false,
  beforeSend: scrubSecrets,
  beforeSendTransaction: scrubSecrets,
  beforeBreadcrumb: scrubSecrets,
  integrations: [
    Sentry.browserTracingIntegration(),
    Sentry.replayIntegration(),
  ],
  enableLogs: true,
  tracesSampleRate: 0.2,
  tracePropagationTargets: [apiBaseUrl],
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
});

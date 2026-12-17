import * as Sentry from "@sentry/react";
import Config from './Config';

const apiBaseUrl = Config.get('VITE_API_BASE_URL', 'http://localhost:3000/api');

// Invitation, password reset and email confirmation links carry their secret in the page URL
const SECRET_URL_PARAMS = /([?&](?:token|confirmation_token)=)[^&#]*/g;

const isPlainObject = value => [Object.prototype, null].includes(Object.getPrototypeOf(value));

// `copies` maps each visited object to its scrubbed copy, so circular references don't recurse forever
const scrub = (value, copies) => {
  if (typeof value === 'string') return value.replace(SECRET_URL_PARAMS, '$1[Filtered]');
  if (!value || typeof value !== 'object') return value;
  if (copies.has(value)) return copies.get(value);
  if (Array.isArray(value)) {
    const copy = [];
    copies.set(value, copy);
    value.forEach(item => copy.push(scrub(item, copies)));
    return copy;
  }
  // DOM nodes, Errors and other class instances are left for Sentry's own normalization
  if (!isPlainObject(value)) return value;
  const copy = {};
  copies.set(value, copy);
  Object.entries(value).forEach(([key, item]) => { copy[key] = scrub(item, copies); });
  return copy;
};

export const scrubSecrets = value => scrub(value, new WeakMap());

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

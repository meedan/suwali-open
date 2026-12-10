import { describe, expect, it } from 'vitest';

import type { AnswerLength } from '@customTypes/hub';

import { buildHub } from '@root/test/fixtures/hub';
import { buildTuningSuggestions } from '@root/test/fixtures/tuningSuggestions';

import { answerLengthState } from './answerLength';

const recommending = (value: AnswerLength | null) => buildTuningSuggestions({
  answer_length: { value, reasons: [{ code: value ? 'sms_connected' : 'sms_not_connected' }] },
});

describe('answerLengthState', () => {
  it('treats an unset setting as the standard length, with nothing recommended before the suggestions load', () => {
    expect(answerLengthState(buildHub())).toEqual({ current: 'long', recommended: undefined, status: 'insufficient', reasons: [] });
  });

  it('recommends nothing when the API suggests no length', () => {
    expect(answerLengthState(buildHub({ tuning: {} }), recommending(null))).toMatchObject({ recommended: undefined, status: 'insufficient' });
    expect(answerLengthState(buildHub({ tuning: { answer_length: 'short' } }), recommending(null)).status).toBe('insufficient');
  });

  it('takes any suggested length as the recommendation, the standard one included', () => {
    expect(answerLengthState(buildHub({ tuning: {} }), recommending('long'))).toMatchObject({ recommended: 'long', status: 'matches' });
    expect(answerLengthState(buildHub({ tuning: {} }), recommending('short'))).toMatchObject({ recommended: 'short', status: 'recommended' });
  });

  it('matches when the setting is the recommended short length', () => {
    expect(answerLengthState(buildHub({ tuning: { answer_length: 'short' } }), recommending('short')).status).toBe('matches');
  });

  it('recommends a change until the admin saves a choice', () => {
    expect(answerLengthState(buildHub({ tuning: {} }), recommending('short')).status).toBe('recommended');
    expect(answerLengthState(buildHub({ tuning: { answer_length: 'long' } }), recommending('short')).status).toBe('overridden');
  });

  it('carries the recommendation and its reasons', () => {
    expect(answerLengthState(buildHub({ tuning: {} }), recommending('short'))).toMatchObject({
      current: 'long',
      recommended: 'short',
      reasons: [{ code: 'sms_connected' }],
    });
  });
});

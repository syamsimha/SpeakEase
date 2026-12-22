import { describe, expect, it } from 'vitest';
import { buildSentenceFromTokens } from '../services/sentence';

describe('buildSentenceFromTokens', () => {
  it('generates "I need water, please." for Water + Please', () => {
    const result = buildSentenceFromTokens(
      [
        { id: '1', label: 'Water', key: 'water' },
        { id: '2', label: 'Please', key: 'please' },
      ],
      'en',
    );
    expect(result).toBe('I need water, please.');
  });

  it('generates "I am feeling pain." for I + Feel + Pain', () => {
    const result = buildSentenceFromTokens(
      [
        { id: '1', label: 'I', key: 'i' },
        { id: '2', label: 'Feel', key: 'feel' },
        { id: '3', label: 'Pain', key: 'pain' },
      ],
      'en',
    );
    expect(result).toBe('I am feeling pain.');
  });

  it('generates "I would like rice." for Rice', () => {
    const result = buildSentenceFromTokens(
      [{ id: '1', label: 'Rice', key: 'rice' }],
      'en',
    );
    expect(result).toBe('I would like rice.');
  });

  it('generates Telugu request for Water + Please', () => {
    const result = buildSentenceFromTokens(
      [
        { id: '1', label: 'Water', labelTe: 'నీళ్ళు', key: 'water' },
        { id: '2', label: 'Please', labelTe: 'దయచేసి', key: 'please' },
      ],
      'te',
    );
    expect(result).toBe('దయచేసి నాకు నీళ్ళు కావాలి.');
  });

  it('generates Telugu feeling template for I + Feel + Pain and I + Feel + Tired', () => {
    expect(
      buildSentenceFromTokens(
        [
          { id: '1', label: 'I', labelTe: 'నేను', key: 'i' },
          { id: '2', label: 'Feel', labelTe: 'అనిపిస్తోంది', key: 'feel' },
          { id: '3', label: 'Pain', labelTe: 'నొప్పి', key: 'pain' },
        ],
        'te',
      ),
    ).toBe('నాకు నొప్పిగా ఉంది.');

    expect(
      buildSentenceFromTokens(
        [
          { id: '1', label: 'I', labelTe: 'నేను', key: 'i' },
          { id: '2', label: 'Feel', labelTe: 'అనిపిస్తోంది', key: 'feel' },
          { id: '3', label: 'Tired', labelTe: 'అలసటగా', key: 'tired' },
        ],
        'te',
      ),
    ).toBe('నాకు అలసటగా ఉంది.');
  });

  it('generates Telugu multi-item need and action sentences', () => {
    expect(
      buildSentenceFromTokens(
        [
          { id: '1', label: 'Water', labelTe: 'నీళ్ళు', key: 'water' },
          { id: '2', label: 'Rice', labelTe: 'అన్నం', key: 'rice' },
        ],
        'te',
      ),
    ).toBe('నాకు నీళ్ళు మరియు అన్నం కావాలి.');

    expect(
      buildSentenceFromTokens(
        [{ id: '1', label: 'Go outside', labelTe: 'బయటకు వెళ్ళాలి', key: 'go outside' }],
        'te',
      ),
    ).toBe('నేను బయటకు వెళ్ళాలి అనుకుంటున్నాను.');
  });

  it('returns empty string for empty tokens', () => {
    expect(buildSentenceFromTokens([], 'en')).toBe('');
  });
});

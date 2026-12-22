import { describe, it, expect } from 'vitest';
// @ts-expect-error plain .mjs helper
import { schemaFor, exclusionReason, holdReason, renderReview, approvedIds, taggedBody, departmentNote } from '../scripts/lib/share.mjs';
import { sensitiveDetail } from '../src/capture-guard.js';

describe('schemaFor', () => {
  it('builds brain_<dept>', () => expect(schemaFor('coop')).toBe('brain_coop'));
  it('reserves org for the shared org reference', () => expect(() => schemaFor('org')).toThrow(/reserved/));
  it('refuses anything that is not a plain slug', () => {
    for (const bad of ['', 'Coop', 'co-op', 'x', 'coop"; drop', '1coop', undefined]) expect(() => schemaFor(bad)).toThrow();
  });
});

describe('exclusionReason', () => {
  it('lets ordinary co-op knowledge through', () => {
    expect(exclusionReason('[ciesc-platform] CDW fee is gross of returns; check min invoice date after every load')).toBeNull();
  });
  it.each([
    ['[adgs-quotes] Supabase paused', 'other project'],
    ['[assessment-analytics] cohort table', 'other project'],
    ['Greenwood i-Ready drop landed', 'student data'],
    ['42 students missing attendance', 'student data'],
    ['salary schedule for the business office', 'personnel'],
    ['rotated the API key for the VPS', 'credential'],
    ['Stripe card-testing again', 'payments'],
  ])('holds back %s', (text, why) => expect(exclusionReason(text)).toBe(why));
});

describe('review file round trip', () => {
  const c = [
    { id: '11111111-1111-1111-1111-111111111111', created_at: '2026-08-14T12:00:00Z', content: 'Edge Public sends one workbook' },
    { id: '22222222-2222-2222-2222-222222222222', created_at: '2026-09-01T12:00:00Z', content: 'x'.repeat(400) },
  ];
  it('renders every candidate ticked, long text cut', () => {
    const md = renderReview('coop', c);
    expect(md).toContain('- [x] 11111111-1111-1111-1111-111111111111 · 2026-08-14 · Edge Public sends one workbook');
    expect(md).toContain('…');
  });
  it('reads back only the lines still ticked', () => {
    const md = renderReview('coop', c).replace('- [x] 2222', '- [ ] 2222');
    expect(approvedIds(md)).toEqual(['11111111-1111-1111-1111-111111111111']);
  });
  it('ignores junk lines', () => expect(approvedIds('- [x] not-a-uuid\n# heading')).toEqual([]));
});

describe('taggedBody', () => {
  it('takes the note from a tag that opens it', () => expect(taggedBody('[share:coop] CDW sent a corrected file', 'coop')).toBe('CDW sent a corrected file'));
  it('ignores case and leading space', () => expect(taggedBody('  [SHARE:coop] Note', 'coop')).toBe('Note'));
  it.each([
    'Agreed rule: plain [share:coop] notes copy nightly',
    '[ciesc-platform] checkpoint mentioning [share:coop] notes',
    'no tag at all',
  ])('leaves alone %s', (t) => expect(taggedBody(t, 'coop')).toBeNull());
  it('another department does not count', () => expect(taggedBody('[share:media] Note', 'coop')).toBeNull());
  it('a tag with nothing after it is no note', () => expect(taggedBody('[share:coop]  ', 'coop')).toBeNull());
});

describe('departmentNote', () => {
  it('says who saved it and when', () =>
    expect(departmentNote('Piazza sends late', 'koneil@ciesc.org', '2026-11-06T18:00:00Z', 'coop'))
      .toBe('[coop-brain] Saved by koneil@ciesc.org on 2026-11-06: Piazza sends late'));
});

describe('holdReason for the Technology brain', () => {
  const tech = (t: string) => holdReason(t, 'tech', sensitiveDetail);
  it.each([
    'The Canvas token expires every 90 days; renew it before the term starts',
    'Student sign-ups sync from Gravity Forms to Stripe overnight',
    'TLS termination happens at Traefik',
  ])('lets a technical note through: %s', (t) => expect(tech(t)).toBeNull());
  it.each([
    ['[adgs-quotes] Supabase paused', 'other project'],
    ['Greenwood i-Ready drop landed', 'student data'],
    ['salary schedule for the office', 'personnel'],
    ['WEBHOOK_SECRET=whsec_a1b2c3d4e5', 'a credential'],
    ['Student ID 4471823 failed to sync', 'a student ID'],
  ])('holds back %s', (t, why) => expect(tech(t)).toBe(why));
  it('refuses to run without the detail check', () => expect(() => holdReason('hello', 'tech')).toThrow(/detail check/));
  it('leaves the co-op word rules as they were', () => expect(holdReason('rotated a token', 'coop', sensitiveDetail)).toBe('credential'));
});

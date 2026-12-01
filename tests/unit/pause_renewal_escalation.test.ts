/**
 * Pause renewal and escalating waits, driven through the real background script against an
 * in-memory stand-in for the extension APIs.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

// Controllable clock, starting at local noon
let clock = new Date(2026, 5, 10, 12, 0, 0).getTime();
Date.now = () => clock;

// Pass expiry timers must not keep the test process alive
const realSetTimeout = globalThis.setTimeout;
(globalThis as any).setTimeout = (fn: () => void, ms?: number) => (realSetTimeout(fn, ms) as any).unref();

function makeCollection(id: string, host: string, pause: Record<string, unknown>) {
  return {
    id,
    name: id,
    color: '#2e7d32',
    icon: 'shield',
    enabled: true,
    createdAt: clock,
    updatedAt: clock,
    dailyLimitMs: null,
    targets: [{ id: `rule_${id}`, pattern: host, type: 'WEBSITE', isException: false, createdAt: clock }],
    boundary: {
      schedule: { enabled: false, intervals: [] },
      limits: { dailyMinutes: null, sessionMinutes: null },
      pause: { requireIntentionText: false, ...pause },
      action: { type: 'BLOCK_PAGE', redirectUrl: null },
      strictMode: false,
    },
  };
}

const { CURRENT_SCHEMA_VERSION, DEFAULT_USER_SETTINGS } = await import('../../dist/chrome/storage/schema.js');

const disk: Record<string, any> = {
  moment_state: {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    settings: DEFAULT_USER_SETTINGS,
    collections: {
      plain: makeCollection('plain', 'plain.test', { type: 'TIMER', durationSeconds: 10 }),
      timer: makeCollection('timer', 'timer.test', { type: 'TIMER', durationSeconds: 60, escalate: true }),
      tabs: makeCollection('tabs', 'tabs.test', { type: 'TIMER', durationSeconds: 10, escalate: true }),
      breathe: makeCollection('breathe', 'breathe.test', { type: 'BREATHE', durationSeconds: 10, escalate: true }),
      intent: makeCollection('intent', 'intent.test', { type: 'TIMER', durationSeconds: 30, escalate: true }),
    },
    usage: {},
    runtime: { pendingInterventions: {}, temporaryAccessGrants: {}, sitePasses: {}, intentPasses: {}, focusSession: null },
  },
};

const listeners: Record<string, Array<(...args: any[]) => void>> = {};
const event = (name: string) => ({
  addListener: (fn: (...args: any[]) => void) => (listeners[name] ??= []).push(fn),
  removeListener: () => {},
});
const emit = (name: string, ...args: unknown[]) => listeners[name].forEach((fn) => fn(...args));
const tabUrls = new Map<number, string>();

(globalThis as any).chrome = {
  runtime: { onMessage: event('message'), getURL: (path: string) => `chrome-extension://moment/${path}` },
  storage: {
    local: {
      get: (key: string, done: (items: any) => void) => done(structuredClone({ [key]: disk[key] })),
      set: (items: any, done: () => void) => {
        Object.assign(disk, structuredClone(items));
        done();
      },
    },
  },
  tabs: {
    get: (id: number, done: (tab: any) => void) => done({ id, url: tabUrls.get(id) }),
    query: (_query: unknown, done: (tabs: any[]) => void) => done([]),
    update: (id: number, props: { url: string }, done: () => void) => {
      tabUrls.set(id, props.url);
      done();
    },
  },
  webNavigation: { onBeforeNavigate: event('beforeNavigate'), onCommitted: event('committed') },
  alarms: { create: () => {}, clear: (_name: string, done: () => void) => done(), onAlarm: event('alarm') },
};

await import('../../dist/chrome/background/index.js');

const settle = () => new Promise((resolve) => realSetTimeout(resolve, 10));

function send(message: object, tabId: number): Promise<any> {
  return new Promise((resolve) => emit('message', message, { tab: { id: tabId } }, resolve));
}

/** Navigates a tab and returns the parameters of the pause page it was sent to (null if allowed). */
async function visit(tabId: number, url: string): Promise<URLSearchParams | null> {
  tabUrls.set(tabId, url);
  emit('beforeNavigate', { tabId, url, frameId: 0 });
  await settle();
  const landed = tabUrls.get(tabId)!;
  return landed.includes('intervene.html') ? new URL(landed).searchParams : null;
}

const open = (pause: URLSearchParams, tabId: number) =>
  send({ type: 'GET_INTERVENTION', tabId, nonce: pause.get('nonce') }, tabId);

const complete = (pause: URLSearchParams, tabId: number) =>
  send(
    { type: 'COMPLETE_INTERVENTION', tabId, nonce: pause.get('nonce'), targetUrl: pause.get('target') },
    tabId
  );

const visitCount = (collectionId: string): number =>
  Object.values<any>(disk.moment_state.usage).filter((r) => r.collectionId === collectionId).at(-1)?.pauseCount ?? 0;

await settle();

describe('Pause renewal', () => {
  it('reports an expired pause as stale and issues one that can be completed', async () => {
    const url = 'https://plain.test/';
    const first = (await visit(1, url))!;
    await open(first, 1);
    clock += 16 * MINUTE;

    assert.equal((await complete(first, 1)).stale, true);
    assert.equal((await open(first, 1)).stale, true);

    const renewed = await send({ type: 'RENEW_INTERVENTION', targetUrl: url }, 1);
    const next = new URL(renewed.data.url).searchParams;
    assert.ok(next.get('nonce') !== first.get('nonce'));
    assert.equal((await open(next, 1)).success, true);
    clock += 10_000;
    assert.equal((await complete(next, 1)).success, true);
  });

  it('treats a pause page copied into another tab as stale and renews it for that tab', async () => {
    const url = 'https://plain.test/copied';
    const original = (await visit(2, url))!;

    const copied = await send({ type: 'GET_INTERVENTION', tabId: 2, nonce: original.get('nonce') }, 3);
    assert.equal(copied.stale, true);

    const renewed = await send({ type: 'RENEW_INTERVENTION', targetUrl: url }, 3);
    assert.equal(new URL(renewed.data.url).searchParams.get('tabId'), '3');
  });

  it('sends the page straight to the destination when it is already allowed', async () => {
    const url = 'https://plain.test/allowed';
    const pause = (await visit(4, url))!;
    await open(pause, 4);
    clock += 10_000;
    await complete(pause, 4);

    const renewed = await send({ type: 'RENEW_INTERVENTION', targetUrl: url }, 4);
    assert.equal(renewed.data.url, url);
  });

  it('counts no visits and keeps the same wait when escalation is off', async () => {
    const pause = (await visit(5, 'https://plain.test/again'))!;
    assert.equal(pause.get('duration'), '10');
    assert.equal((await open(pause, 5)).data.visitNumber, undefined);
    assert.equal(visitCount('plain'), 0);
  });
});

describe('Escalating pause', () => {
  it('doubles the wait per visit, caps it at five minutes and resets the next day', async () => {
    const waits: number[] = [];
    for (let tab = 10; tab < 15; tab++) {
      const pause = (await visit(tab, 'https://timer.test/'))!;
      const seconds = Number(pause.get('duration'));
      waits.push(seconds);
      await open(pause, tab);
      clock += (seconds - 5) * 1000;
      assert.equal((await complete(pause, tab)).success, false, 'must not complete early');
      clock += 5000;
      assert.equal((await complete(pause, tab)).success, true);
    }
    assert.deepEqual(waits, [60, 120, 240, 300, 300]);

    clock += DAY;
    assert.equal((await visit(15, 'https://timer.test/'))!.get('duration'), '60');
  });

  it('does not let pauses opened side by side all get the first wait', async () => {
    const a = (await visit(20, 'https://tabs.test/'))!;
    const b = (await visit(21, 'https://tabs.test/'))!;
    await open(a, 20);
    await open(b, 21);
    clock += 10_000;

    assert.equal((await complete(a, 20)).success, true);
    assert.equal((await open(b, 21)).stale, true);
    assert.equal((await complete(b, 21)).stale, true);

    const renewed = await send({ type: 'RENEW_INTERVENTION', targetUrl: 'https://tabs.test/' }, 21);
    assert.equal(new URL(renewed.data.url).searchParams.get('duration'), '20');
    assert.equal(visitCount('tabs'), 1);
  });

  it('requires the whole breathing duration once it has grown', async () => {
    const first = (await visit(30, 'https://breathe.test/'))!;
    await open(first, 30);
    clock += 10_000;
    await complete(first, 30);

    const second = (await visit(31, 'https://breathe.test/'))!;
    assert.equal(second.get('duration'), '20');
    await open(second, 31);
    clock += 12_000;
    assert.equal((await complete(second, 31)).success, false);
    clock += 8000;
    assert.equal((await complete(second, 31)).success, true);
  });

  it('makes an Intent Pass wait out the pause and counts it as a visit', async () => {
    const pause = (await visit(40, 'https://intent.test/'))!;
    await open(pause, 40);
    const request = () =>
      send({ type: 'REQUEST_INTENT_PASS', durationMs: 15 * MINUTE, intentionText: 'work message' }, 40);

    clock += 10_000;
    assert.equal((await request()).success, false);
    assert.equal(visitCount('intent'), 0);

    clock += 20_000;
    assert.equal((await request()).success, true);
    assert.equal(visitCount('intent'), 1);
  });
});

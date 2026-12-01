import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { appendToTrail, findReturnUrl } from '../../dist/chrome/core/navigation-trail.js';

describe('Go Back tab trail', () => {
  it('keeps newest last, without duplicates, bounded to 20', () => {
    assert.deepEqual(appendToTrail(['https://a.test/', 'https://b.test/'], 'https://a.test/'), [
      'https://b.test/',
      'https://a.test/',
    ]);
    let trail: string[] = [];
    for (let i = 0; i < 30; i++) trail = appendToTrail(trail, `https://a.test/${i}`);
    assert.equal(trail.length, 20);
    assert.equal(trail[19], 'https://a.test/29');
  });

  it('returns the newest allowed page, skipping blocked ones', () => {
    const trail = ['https://ok.test/', 'https://blocked.test/1', 'https://blocked.test/2'];
    assert.equal(findReturnUrl(trail, (url: string) => !url.includes('blocked')), 'https://ok.test/');
  });

  it('returns null when nothing is allowed', () => {
    assert.equal(findReturnUrl([], () => true), null);
    assert.equal(findReturnUrl(['https://blocked.test/'], () => false), null);
  });
});

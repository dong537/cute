import test from 'node:test';
import assert from 'node:assert/strict';
import { robotsAllows } from '../robots.mjs';

test('the most specific matching path rule wins', () => {
  const robots = 'User-agent: *\nDisallow: /article/\nAllow: /article/public/\n';
  assert.equal(robotsAllows(robots, 'PetSourceResearchBot', 'https://example.com/article/private'), false);
  assert.equal(robotsAllows(robots, 'PetSourceResearchBot', 'https://example.com/article/public/1'), true);
});

test('a specific bot group takes precedence over the wildcard group', () => {
  const robots = 'User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /\n';
  assert.equal(robotsAllows(robots, 'PetSourceResearchBot', 'https://example.com/page'), true);
  assert.equal(robotsAllows(robots, 'GPTBot', 'https://example.com/page'), false);
});

test('wildcard disallow covers query-string URLs', () => {
  const robots = 'User-agent: *\nDisallow: /*?*\n';
  assert.equal(robotsAllows(robots, 'PetSourceResearchBot', 'https://example.com/list?page=2'), false);
  assert.equal(robotsAllows(robots, 'PetSourceResearchBot', 'https://example.com/list'), true);
});

test('an empty Disallow does not block a page', () => {
  const robots = 'User-agent: *\nDisallow:\n';
  assert.equal(robotsAllows(robots, 'PetSourceResearchBot', 'https://example.com/page'), true);
});

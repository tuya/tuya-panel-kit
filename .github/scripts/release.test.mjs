import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findPackage, normalizeLock, selectVersion, validateSource, verifyPackedManifest } from './release.mjs';

const metadata = versions => ({ versions: Object.fromEntries(versions.map(v => [v, {}])) });

test('beta starts at zero using the highest numeric stable version', () => {
  assert.deepEqual(selectVersion('beta', '', metadata(['4.9.9', '4.10.4', '5.0.0-rc.1'])),
    { version: '4.10.4-beta.0', tag: 'beta' });
});
test('beta increments the largest existing counter, regardless of registry order', () => {
  assert.equal(selectVersion('beta', '', metadata([
    '4.10.4-beta.10', '4.10.4', '4.10.4-beta.2', '4.10.3-beta.99',
  ])).version, '4.10.4-beta.11');
});
test('explicit beta supports the next release line', () => {
  assert.equal(selectVersion('beta', '4.11.0-beta.0', metadata(['4.10.4'])).tag, 'beta');
});
test('reject duplicate beta and stable versions', () => {
  for (const [channel, version] of [['beta', '4.10.4-beta.0'], ['release', '4.10.4']]) {
    assert.throws(() => selectVersion(channel, version, metadata([version])), /already exists/);
  }
});
test('stable requires an explicit version newer than all published stable versions', () => {
  const data = metadata(['4.10.4', '4.9.0', '4.11.0-beta.0']);
  assert.deepEqual(selectVersion('release', '4.10.5', data), { version: '4.10.5', tag: 'latest' });
  assert.throws(() => selectVersion('release', '', data), /stable X.Y.Z/);
  assert.throws(() => selectVersion('release', '4.8.0', data), /must exceed/);
});
test('reject channel mismatch, noncanonical semver and input injection', () => {
  for (const version of ['1.2.3', '01.2.3-beta.0', '1.2.3-beta.01', '1.2.3-rc.0', '1.2.3-beta.0\nevil=x']) {
    assert.throws(() => selectVersion('beta', version, metadata([])));
  }
  assert.throws(() => selectVersion('release', '1.2.3-beta.0', metadata([])));
  assert.throws(() => selectVersion('other', '1.2.3', metadata([])));
});
test('missing stable metadata requires an explicit beta', () => {
  assert.throws(() => selectVersion('beta', '', metadata(['1.0.0-beta.0'])), /No stable/);
  assert.equal(selectVersion('beta', '1.0.0-beta.1', metadata(['1.0.0-beta.0'])).version, '1.0.0-beta.1');
  assert.throws(() => selectVersion('beta', '', {}), /Missing npm versions/);
});
test('stable is restricted to main; beta can select another branch', () => {
  validateSource('beta', 'refs/heads/main', 'feature/button');
  validateSource('release', 'refs/heads/main', 'main');
  assert.throws(() => validateSource('release', 'refs/heads/main', 'feature/button'));
  assert.throws(() => validateSource('release', 'refs/tags/main', 'main'));
  assert.throws(() => validateSource('beta', 'refs/heads/feature', 'main'));
  assert.throws(() => validateSource('beta', 'refs/heads/main', 'refs/tags/v1'));
});
test('PR beta resolves the upstream PR head ref and overrides the branch input', () => {
  assert.equal(validateSource('beta', 'refs/heads/main', 'main', '205'), 'refs/pull/205/head');
  assert.equal(validateSource('beta', 'refs/heads/main', '', '205'), 'refs/pull/205/head');
  assert.equal(validateSource('beta', 'refs/heads/main', 'feature/button'), 'refs/heads/feature/button');
  assert.equal(validateSource('release', 'refs/heads/main', 'main'), 'refs/heads/main');
});
test('PR input cannot bypass the main workflow or stable release restrictions', () => {
  assert.throws(() => validateSource('release', 'refs/heads/main', 'main', '205'), /only publish beta/);
  assert.throws(() => validateSource('beta', 'refs/heads/feature', 'main', '205'), /from main/);
  for (const value of ['0', '-1', '0205', '205/head', '205\n', '205\ninvalid=x', 'https://github.com/tuya/tuya-panel-kit/pull/205']) {
    assert.throws(() => validateSource('beta', 'refs/heads/main', 'main', value), /positive PR number/);
  }
});
test('isolated publisher checks package identity and rejects dist-tag or registry overrides', () => {
  const manifest = { name: 'tuya-panel-kit', version: '4.10.4-beta.0' };
  const verify = pkg => verifyPackedManifest(pkg, manifest.name, manifest.version, 'beta');
  verify(manifest);
  verify({ ...manifest, publishConfig: { registry: 'https://registry.npmjs.org' } });
  assert.throws(() => verify({ ...manifest, name: 'another-package' }));
  assert.throws(() => verify({ ...manifest, version: '4.10.5' }));
  assert.throws(() => verify({ ...manifest, private: true }));
  assert.throws(() => verify({ ...manifest, publishConfig: { registry: 'https://example.com' } }));
  assert.throws(() => verify({ ...manifest, publishConfig: { tag: 'latest' } }));
  assert.throws(() => verify({ ...manifest, publishConfig: { access: 'restricted' } }));
  assert.throws(() => verify({ ...manifest, publishConfig: { ignoreScripts: false } }));
});
test('package selection rejects private packages and paths outside workspaces', () => {
  const root = mkdtempSync(join(tmpdir(), 'npm-release-'));
  try {
    for (const [directory, name, isPrivate] of [['one', 'public-pkg', false], ['two', 'private-pkg', true]]) {
      mkdirSync(join(root, 'packages', directory), { recursive: true });
      writeFileSync(join(root, 'packages', directory, 'package.json'), JSON.stringify({ name, private: isPrivate }));
    }
    assert.equal(findPackage(root, 'public-pkg').directory, 'packages/one');
    assert.throws(() => findPackage(root, 'private-pkg'));
    assert.throws(() => findPackage(root, '../../package.json'));
  } finally {
    rmSync(root, { recursive: true });
  }
});
test('legacy mirror rewrite preserves scope, versions and integrity fragments', () => {
  const lock = 'https://registry.nlark.com/@babel/core/download/@babel/core-7.0.0.tgz#abc\n' +
    'https://registry.npm.taobao.org/react/download/react-16.0.0.tgz?cache=0#def';
  assert.equal(normalizeLock(lock), 'https://registry.npmjs.org/@babel/core/-/core-7.0.0.tgz#abc\n' +
    'https://registry.npmjs.org/react/-/react-16.0.0.tgz#def');
});

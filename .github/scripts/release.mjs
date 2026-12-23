import assert from 'node:assert/strict';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const stablePattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const betaPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-beta\.(0|[1-9]\d*)$/;
const compare = (a, b) => {
  const left = a.split('.').map(BigInt);
  const right = b.split('.').map(BigInt);
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
};

export function validateSource(channel, workflowRef, branch, pr = '') {
  assert(['beta', 'release'].includes(channel), 'Unknown release channel');
  assert.equal(workflowRef, 'refs/heads/main', 'Run this workflow from main');
  if (pr) {
    assert.equal(channel, 'beta', 'Pull requests can only publish beta versions');
    assert(/^[1-9]\d*$/.test(pr) && pr.trim() === pr, 'Provide a positive PR number, for example 205');
    return `refs/pull/${pr}/head`;
  }
  assert(branch && !branch.startsWith('refs/'), 'Provide a branch name, not a ref or tag');
  if (channel === 'release') assert.equal(branch, 'main', 'Stable releases require main');
  return `refs/heads/${branch}`;
}

export function verifyPackedManifest(manifest, name, version, tag) {
  assert.equal(manifest.name, name, 'Tarball package name does not match the selected package');
  assert.equal(manifest.version, version, 'Tarball version does not match the planned version');
  assert(!manifest.private, 'Cannot publish a private package');
  const config = manifest.publishConfig || {};
  assert(Object.keys(config).every(key => ['registry', 'access', 'tag'].includes(key)),
    'Unsupported publishConfig in tarball');
  if (config.registry) assert.equal(config.registry.replace(/\/$/, ''), 'https://registry.npmjs.org');
  if (config.access) assert.equal(config.access, 'public');
  if (config.tag) assert.equal(config.tag, tag, 'Tarball cannot override the selected dist-tag');
}

export function selectVersion(channel, requested, metadata) {
  assert(['beta', 'release'].includes(channel), 'Unknown release channel');
  assert(metadata.versions && typeof metadata.versions === 'object', 'Missing npm versions');
  const versions = Object.keys(metadata.versions);
  const stable = versions.filter(v => stablePattern.test(v)).sort(compare);
  const latestStable = stable[stable.length - 1];
  let version = requested.trim();
  if (channel === 'beta' && !version) {
    // Use the highest published stable version, even if the latest tag was moved backwards.
    assert(latestStable, 'No stable npm version: enter an explicit X.Y.Z-beta.N version');
    const counters = versions.filter(v => betaPattern.test(v) && v.split('-')[0] === latestStable)
      .map(v => BigInt(v.split('.').pop()));
    const next = counters.reduce((max, n) => n > max ? n : max, -1n) + 1n;
    version = `${latestStable}-beta.${next}`;
  }
  assert((channel === 'beta' ? betaPattern : stablePattern).test(version),
    channel === 'beta' ? 'Expected X.Y.Z-beta.N' : 'Enter a stable X.Y.Z version');
  assert(!Object.hasOwn(metadata.versions, version), `${version} already exists on npm`);
  if (channel === 'release' && latestStable) {
    assert(compare(version, latestStable) > 0, `Stable version must exceed ${latestStable}`);
  }
  return { version, tag: channel === 'beta' ? 'beta' : 'latest' };
}

export function findPackage(root, name) {
  const packages = readdirSync(resolve(root, 'packages'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => {
      const directory = `packages/${entry.name}`;
      return { directory, manifest: JSON.parse(readFileSync(resolve(root, directory, 'package.json'))) };
    });
  const matches = packages.filter(pkg => pkg.manifest.name === name && !pkg.manifest.private);
  assert.equal(matches.length, 1, 'Select exactly one public workspace package by its npm name');
  return matches[0];
}

export function normalizeLock(lock) {
  // Keep locked versions and integrity; only replace retired mirror tarball locations in CI.
  return lock.replace(/https:\/\/registry\.(?:nlark\.com|npm\.taobao\.org)\/((?:@[^/"\s]+\/)?[^/"\s]+)\/download\/(?:@[^/"\s]+\/)?([^/"\s?#]+)(?:\?[^"\s#]*)?/g,
    'https://registry.npmjs.org/$1/-/$2');
}

async function main() {
  const { CHANNEL, RELEASE_VERSION = '', PACKAGE_NAME, SOURCE_BRANCH, PR_NUMBER = '', GITHUB_REF } = process.env;
  validateSource(CHANNEL, GITHUB_REF, SOURCE_BRANCH, PR_NUMBER);
  const root = resolve(process.argv[2] || '.');
  const response = await fetch(`https://registry.npmjs.org/${encodeURIComponent(PACKAGE_NAME)}`, {
    signal: AbortSignal.timeout(30000),
  });
  assert(response.ok, `npm metadata request failed: HTTP ${response.status}`);
  const metadata = await response.json();
  assert.equal(metadata.name, PACKAGE_NAME, 'Unexpected npm package metadata');
  if (process.argv[2] === '--verify-tarball') {
    const { version, tag } = selectVersion(CHANNEL, RELEASE_VERSION, metadata);
    assert.equal(process.env.PUBLISHED_VERSION, version, 'Planned version changed; rerun the workflow');
    const manifest = JSON.parse(execFileSync('tar', ['-xOf', resolve(process.argv[3]), 'package/package.json'], {
      encoding: 'utf8', maxBuffer: 1024 * 1024,
    }));
    verifyPackedManifest(manifest, PACKAGE_NAME, version, tag);
    console.log(`Verified ${PACKAGE_NAME}@${version} -> ${tag}`);
    return;
  }
  const pkg = findPackage(root, PACKAGE_NAME);
  const { version, tag } = selectVersion(CHANNEL, RELEASE_VERSION, metadata);
  // Run after dependency installation so Yarn still links the original workspace versions.
  pkg.manifest.version = version;
  writeFileSync(resolve(root, pkg.directory, 'package.json'), `${JSON.stringify(pkg.manifest, null, 2)}\n`);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `directory=${pkg.directory}\nversion=${version}\ntag=${tag}\n`);
  }
  console.log(`${PACKAGE_NAME}@${version} -> ${tag}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}

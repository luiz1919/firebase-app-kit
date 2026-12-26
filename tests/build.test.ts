import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compareVersions, isNewerBuild, latestVersion, parseBuildInfo } from '../src/utils/build.ts'

const running = { version: '1.4.2', commit: 'aaa1111', buildTime: '2026-12-01T10:00:00.000Z' }

test('compareVersions compares the numbers of each part, not the text', () => {
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  assert.ok(compareVersions('0.9.9', '1.0.0') < 0)
  assert.ok(compareVersions('2.0.1', '2.0.0') > 0)
  assert.equal(compareVersions('1.2', '1.2.0'), 0)
  assert.equal(compareVersions('1.2.3-beta', '1.2.3'), 0)
})

test('a higher published version is newer; the same or a lower one is not', () => {
  assert.equal(isNewerBuild(running, { ...running, version: '1.5.0', commit: 'bbb2222' }), true)
  assert.equal(isNewerBuild(running, { ...running, version: '1.4.10' }), true)
  assert.equal(isNewerBuild(running, running), false)
  assert.equal(isNewerBuild(running, { version: '1.4.1', commit: 'bbb2222', buildTime: '2026-12-05T10:00:00.000Z' }), false, 'a rollback')
})

test('the same version is newer only from another commit built later', () => {
  assert.equal(isNewerBuild(running, { ...running, commit: 'bbb2222', buildTime: '2026-12-02T10:00:00.000Z' }), true)
  assert.equal(isNewerBuild(running, { ...running, buildTime: '2026-12-02T10:00:00.000Z' }), false, 'the same commit built again')
  assert.equal(isNewerBuild(running, { ...running, commit: 'bbb2222', buildTime: '2026-11-30T10:00:00.000Z' }), false, 'built earlier')
})

test('a development build never asks to update', () => {
  assert.equal(isNewerBuild({ ...running, buildTime: '' }, { ...running, version: '9.0.0' }), false)
})

test('parseBuildInfo reads a version file and rejects anything else', () => {
  assert.deepEqual(parseBuildInfo({ ...running, extra: 1 }), running)
  assert.deepEqual(parseBuildInfo({ version: '1.0.0', commit: '', buildTime: '' }), { version: '1.0.0', commit: '', buildTime: '' })
  assert.equal(parseBuildInfo(null), null)
  assert.equal(parseBuildInfo('<!doctype html>'), null)
  assert.equal(parseBuildInfo({ version: '', commit: 'a', buildTime: 'b' }), null)
  assert.equal(parseBuildInfo({ version: '1.0.0', commit: 1, buildTime: 'b' }), null)
})

test('latestVersion: the published version only when it is newer than the running one', () => {
  const published = (version: string) => ({ version, commit: 'abc1234', buildTime: '2026-12-26T10:00:00.000Z' })
  assert.equal(latestVersion('1.10.4', published('1.10.6')), '1.10.6')
  assert.equal(latestVersion('1.10.4', published('1.10.4')), '1.10.4')
  // A rollback, or this device already on a version not published yet: the running one.
  assert.equal(latestVersion('1.10.4', published('1.9.9')), '1.10.4')
  assert.equal(latestVersion('1.10.4', null), '1.10.4')
})

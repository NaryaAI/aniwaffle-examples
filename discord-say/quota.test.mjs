import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createLimiter } from './quota.mjs'

test('limits survive closing and reopening, even with concurrent connections', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'say-'))
  let time = Date.UTC(2026, 0, 1, 12)
  const open = () => createLimiter({
    path: join(dir, 'quota.sqlite'), perDay: 2, globalPerDay: 3, now: () => time,
  })
  const first = open()
  assert.equal(first.take('a', '1').ok, true)
  first.close()
  const second = open()
  const third = open()
  t.after(() => { second.close(); third.close(); rmSync(dir, { recursive: true }) })
  assert.equal(second.take('a', '1').reason, 'duplicate')
  assert.deepEqual(second.take('a', '2'), { ok: false, reason: 'cooldown', waitSeconds: 10 })
  time += 10_000
  assert.equal(second.take('a', '3').left, 0)
  time += 10_000
  assert.equal(third.take('a', '4').reason, 'daily_limit')
  assert.equal(second.take('b', '5').ok, true)
  assert.equal(third.take('c', '6').reason, 'global_limit')
  const restarted = open()
  assert.equal(restarted.take('c', '7').reason, 'global_limit')
  time += 86_400_000
  assert.equal(restarted.take('a', '8').left, 1)
  restarted.close()
})

test('a refund belongs to one interaction and cannot restore shared budget or a later day', () => {
  let time = Date.UTC(2026, 0, 1, 23, 59, 59)
  const db = createLimiter({ path: ':memory:', perDay: 1, globalPerDay: 2, now: () => time })
  assert.equal(db.take('a', '1').ok, true)
  db.refund('1')
  db.refund('1')
  assert.equal(db.take('a', '2').ok, true)
  assert.equal(db.take('b', '3').reason, 'global_limit')
  time += 1000
  assert.equal(db.take('a', '4').reason, 'cooldown')
  time += 9000
  assert.equal(db.take('a', '5').ok, true)
  db.refund('2')
  time += 10000
  assert.equal(db.take('a', '6').reason, 'daily_limit')
  db.close()
})

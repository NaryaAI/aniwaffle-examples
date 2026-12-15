import { DatabaseSync } from 'node:sqlite'

// Store only the IDs and timestamps needed for limits. Never store lines or audio.
// Charge the shared budget before sending a request, even if the response is lost.
export function createLimiter({ path, perDay = 20, globalPerDay = 100, cooldownMs = 10_000, now = Date.now }) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS attempts (
      id TEXT PRIMARY KEY, user TEXT NOT NULL, started INTEGER NOT NULL, rejected INTEGER NOT NULL DEFAULT 0
    );
  `)
  const prune = db.prepare('DELETE FROM attempts WHERE started < ?')
  const duplicate = db.prepare('SELECT 1 FROM attempts WHERE id = ?')
  const total = db.prepare('SELECT count(*) AS n FROM attempts WHERE started >= ?')
  const personal = db.prepare(`
    SELECT max(started) AS last, count(*) FILTER (WHERE started >= ?) AS n
    FROM attempts WHERE user = ? AND rejected = 0
  `)
  const insert = db.prepare('INSERT INTO attempts (id, user, started) VALUES (?, ?, ?)')
  const reject = db.prepare('UPDATE attempts SET rejected = 1 WHERE id = ?')

  function reserve(userId, interactionId) {
    const t = now()
    const midnight = t - t % 86_400_000
    prune.run(Math.min(midnight, t - cooldownMs))
    if (duplicate.get(interactionId)) return { ok: false, reason: 'duplicate' }
    if (total.get(midnight).n >= globalPerDay) return { ok: false, reason: 'global_limit' }
    const { last, n } = personal.get(midnight, userId)
    if (last !== null && t - last < cooldownMs) {
      return { ok: false, reason: 'cooldown', waitSeconds: Math.ceil((cooldownMs - (t - last)) / 1000) }
    }
    if (n >= perDay) return { ok: false, reason: 'daily_limit', perDay }
    insert.run(interactionId, userId, t)
    return { ok: true, left: perDay - n - 1 }
  }

  return {
    take(userId, interactionId) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = reserve(userId, interactionId)
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    // Only refund that member's line on an explicit rejection, never on an
    // ambiguous timeout, a process crash, or a failed Discord upload.
    refund(interactionId) { reject.run(interactionId) },
    close() { db.close() },
  }
}

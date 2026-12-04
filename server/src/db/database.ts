import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

function migrateExistingPhase1Database(db: DatabaseSync): void {
  const claTable = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'club_leadership_assignments'"
    )
    .get() as { sql: string } | undefined;

  if (!claTable) return;

  const columns = db
    .prepare('PRAGMA table_info(club_leadership_assignments)')
    .all() as Array<{ name: string }>;
  const hasEndedAt = columns.some((c) => c.name === 'ended_at');

  if (hasEndedAt) return;

  // Ensure any existing Phase 1 club references exist in clubs before adding FK
  const existingClubRefs = db
    .prepare('SELECT DISTINCT club_id, club_name FROM club_leadership_assignments')
    .all() as Array<{ club_id: string; club_name: string }>;

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN;');
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS clubs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        description TEXT NOT NULL,
        logo_url TEXT,
        category TEXT NOT NULL,
        department TEXT,
        contact_details TEXT,
        teacher_mentor_id TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (teacher_mentor_id) REFERENCES users(id) ON DELETE SET NULL
      );
    `);

    const insertClub = db.prepare(
      `INSERT OR IGNORE INTO clubs (id, name, description, category, department, status)
       VALUES (?, ?, ?, 'Technical', 'General', 'ACTIVE')`
    );
    for (const ref of existingClubRefs) {
      insertClub.run(
        ref.club_id,
        ref.club_name,
        `${ref.club_name} — migrated from Phase 1 leadership registry.`
      );
    }

    db.exec(`
      CREATE TABLE club_leadership_assignments_v2 (
        id TEXT PRIMARY KEY,
        student_id TEXT NOT NULL,
        club_id TEXT NOT NULL,
        club_name TEXT NOT NULL,
        position TEXT NOT NULL,
        assigned_by_admin TEXT NOT NULL,
        assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        ended_at TEXT,
        status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
        FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE,
        FOREIGN KEY (assigned_by_admin) REFERENCES users(id) ON DELETE RESTRICT
      );

      INSERT INTO club_leadership_assignments_v2 (
        id, student_id, club_id, club_name, position, assigned_by_admin, assigned_at, ended_at, status
      )
      SELECT
        id, student_id, club_id, club_name, position, assigned_by_admin, assigned_at,
        CASE WHEN status = 'REVOKED' THEN assigned_at ELSE NULL END,
        status
      FROM club_leadership_assignments;

      DROP TABLE club_leadership_assignments;
      ALTER TABLE club_leadership_assignments_v2 RENAME TO club_leadership_assignments;
    `);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

export function initDatabase(dbPath: string = env.DB_PATH): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }

  migrateExistingPhase1Database(db);

  const schemaSql = fs.readFileSync(env.SCHEMA_PATH, 'utf-8');
  db.exec(schemaSql);

  return db;
}

import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { DATA_DIR, DB_PATH } from "./config.server";

let db: DatabaseSync | null = null;

export const getDb = () => {
    if (db) return db;

    fs.mkdirSync(DATA_DIR, { recursive: true });
    db = new DatabaseSync(DB_PATH);

    db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            render_count INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS projects (
            id TEXT PRIMARY KEY,
            owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            source_file TEXT NOT NULL,
            rendered_file TEXT,
            is_public INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS projects_owner_idx ON projects(owner_id, created_at);

        -- One-time password reset links, created by scripts/reset-password-link.mjs
        CREATE TABLE IF NOT EXISTS password_resets (
            token_hash TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            expires_at TEXT NOT NULL
        );

        -- Every render a project has had, so earlier versions can be viewed and restored.
        CREATE TABLE IF NOT EXISTS renders (
            id TEXT PRIMARY KEY,
            project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
            file TEXT NOT NULL,
            style TEXT,
            instructions TEXT,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS renders_project_idx ON renders(project_id, created_at);
    `);

    // Columns added after the first release; older databases get them on startup.
    const projectColumns = (db.prepare("PRAGMA table_info(projects)").all() as { name: string }[]).map((c) => c.name);
    if (!projectColumns.includes("kind")) db.exec("ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'floorplan'");
    if (!projectColumns.includes("style")) db.exec("ALTER TABLE projects ADD COLUMN style TEXT");
    if (!projectColumns.includes("instructions")) db.exec("ALTER TABLE projects ADD COLUMN instructions TEXT");
    // Text drawn onto the render so viewers know it is AI-made; NULL means no label.
    if (!projectColumns.includes("label_text")) db.exec("ALTER TABLE projects ADD COLUMN label_text TEXT");

    // Renders made before the history existed become the first version of their project.
    db.exec(`
        INSERT INTO renders (id, project_id, file, style, instructions, created_at)
        SELECT lower(hex(randomblob(16))), p.id, p.rendered_file, p.style, p.instructions, p.updated_at
        FROM projects p
        WHERE p.rendered_file IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM renders r WHERE r.project_id = p.id)
    `);

    return db;
};

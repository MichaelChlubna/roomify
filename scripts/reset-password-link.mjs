// Prints a one-time password reset link (valid 24 h).
// In the container:  node scripts/reset-password-link.mjs [email]
// Without an e-mail it lists the accounts.
import crypto from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dbPath = path.join(path.resolve(process.env.DATA_DIR || "./data"), "roomify.db");
const baseUrl = (process.env.APP_URL || "https://fotky.bytynadlani.cz").replace(/\/$/, "");
const db = new DatabaseSync(dbPath);
const email = process.argv[2]?.trim().toLowerCase();

if (!email) {
    for (const user of db.prepare("SELECT email, name, created_at FROM users ORDER BY created_at").all()) {
        console.log(`${user.email}\t${user.name}\t${user.created_at}`);
    }
    process.exit(0);
}

const user = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
if (!user) {
    console.error(`No account with e-mail ${email}`);
    process.exit(1);
}

db.exec(`CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
)`);

const token = crypto.randomBytes(32).toString("base64url");
const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
db.prepare("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(tokenHash, user.id, expiresAt);

console.log(`${baseUrl}/reset-password?token=${token}`);

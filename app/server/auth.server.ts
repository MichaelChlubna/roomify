import crypto from "node:crypto";
import { promisify } from "node:util";
import { createCookieSessionStorage } from "react-router";
import { getDb } from "./db.server";
import { getSessionSecret } from "./config.server";

const scrypt = promisify(crypto.scrypt) as (password: string, salt: string, keylen: number) => Promise<Buffer>;

export type DbUser = {
    id: string;
    email: string;
    name: string;
    password_hash: string;
    render_count: number;
    created_at: string;
};

export type PublicUser = { id: string; email: string; name: string };

const sessionStorage = createCookieSessionStorage<{ userId: string }>({
    cookie: {
        name: "roomify_session",
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.COOKIE_SECURE
            ? process.env.COOKIE_SECURE === "true"
            : process.env.NODE_ENV === "production",
        secrets: [getSessionSecret()],
        maxAge: 60 * 60 * 24 * 30,
    },
});

export const hashPassword = async (password: string) => {
    const salt = crypto.randomBytes(16).toString("hex");
    const hash = await scrypt(password, salt, 64);
    return `${salt}:${hash.toString("hex")}`;
};

export const verifyPassword = async (password: string, stored: string) => {
    const [salt, hashHex] = stored.split(":");
    if (!salt || !hashHex) return false;

    const expected = Buffer.from(hashHex, "hex");
    const actual = await scrypt(password, salt, expected.length);

    return crypto.timingSafeEqual(expected, actual);
};

export const toPublicUser = (user: DbUser): PublicUser => ({
    id: user.id,
    email: user.email,
    name: user.name,
});

export const findUserByEmail = (email: string) =>
    getDb().prepare("SELECT * FROM users WHERE email = ?").get(email.toLowerCase()) as DbUser | undefined;

export const findUserById = (id: string) =>
    getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as DbUser | undefined;

export const createUser = async ({ email, name, password }: { email: string; name: string; password: string }) => {
    const user: DbUser = {
        id: crypto.randomUUID(),
        email: email.toLowerCase(),
        name,
        password_hash: await hashPassword(password),
        render_count: 0,
        created_at: new Date().toISOString(),
    };

    getDb()
        .prepare("INSERT INTO users (id, email, name, password_hash, render_count, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .run(user.id, user.email, user.name, user.password_hash, user.render_count, user.created_at);

    return user;
};

const hashResetToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

const RESET_LINK_TTL_MS = 24 * 60 * 60 * 1000;

// Creates a one-time reset token; only its hash is stored.
export const createPasswordResetToken = (userId: string) => {
    const token = crypto.randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + RESET_LINK_TTL_MS).toISOString();
    getDb().prepare("INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
        .run(hashResetToken(token), userId, expiresAt);
    return token;
};

// Sets a new password through a one-time link; returns the user, or null when the link is unknown or expired.
export const resetPasswordWithToken = async (token: string, password: string) => {
    const db = getDb();
    const tokenHash = hashResetToken(token);
    const reset = db.prepare("SELECT user_id, expires_at FROM password_resets WHERE token_hash = ?").get(tokenHash) as
        | { user_id: string; expires_at: string }
        | undefined;

    db.prepare("DELETE FROM password_resets WHERE token_hash = ? OR expires_at < ?").run(tokenHash, new Date().toISOString());
    if (!reset || reset.expires_at < new Date().toISOString()) return null;

    const user = findUserById(reset.user_id);
    if (!user) return null;

    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(await hashPassword(password), user.id);
    db.prepare("DELETE FROM password_resets WHERE user_id = ?").run(user.id);
    return user;
};

export const getUser = async (request: Request) => {
    const session = await sessionStorage.getSession(request.headers.get("Cookie"));
    const userId = session.get("userId");

    return userId ? findUserById(userId) ?? null : null;
};

export const requireUser = async (request: Request) => {
    const user = await getUser(request);
    if (!user) throw Response.json({ error: "Je potřeba se přihlásit" }, { status: 401 });
    return user;
};

export const createUserSessionHeaders = async (request: Request, userId: string) => {
    const session = await sessionStorage.getSession(request.headers.get("Cookie"));
    session.set("userId", userId);
    return { "Set-Cookie": await sessionStorage.commitSession(session) };
};

export const destroyUserSessionHeaders = async (request: Request) => {
    const session = await sessionStorage.getSession(request.headers.get("Cookie"));
    return { "Set-Cookie": await sessionStorage.destroySession(session) };
};

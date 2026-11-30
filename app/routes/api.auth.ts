import type { Route } from "./+types/api.auth";
import {
    createUser,
    createUserSessionHeaders,
    destroyUserSessionHeaders,
    createPasswordResetToken,
    findUserByEmail,
    getUser,
    resetPasswordWithToken,
    toPublicUser,
    verifyPassword,
} from "../server/auth.server";
import { ALLOW_REGISTRATION, getAppUrl } from "../server/config.server";
import { isMailConfigured, sendMail } from "../server/mail.server";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Last reset e-mail per address, so the form can't be used to flood an inbox.
const lastResetMail = new Map<string, number>();
const RESET_MAIL_INTERVAL_MS = 2 * 60 * 1000;

export async function loader({ request }: Route.LoaderArgs) {
    const user = await getUser(request);
    return Response.json({ user: user ? toPublicUser(user) : null, allowRegistration: ALLOW_REGISTRATION });
}

export async function action({ request }: Route.ActionArgs) {
    const body = await request.json().catch(() => null);
    const intent = body?.intent;

    if (intent === "logout") {
        return Response.json({ user: null }, { headers: await destroyUserSessionHeaders(request) });
    }

    if (intent === "reset") {
        const token = String(body?.token ?? "");
        const password = String(body?.password ?? "");
        if (password.length < 8) return Response.json({ error: "Heslo musí mít aspoň 8 znaků" }, { status: 400 });

        const user = token ? await resetPasswordWithToken(token, password) : null;
        if (!user) return Response.json({ error: "Odkaz je neplatný nebo vypršel" }, { status: 400 });

        return Response.json({ user: toPublicUser(user) }, { headers: await createUserSessionHeaders(request, user.id) });
    }

    if (intent === "forgot") {
        const email = String(body?.email ?? "").trim().toLowerCase();
        if (!EMAIL_PATTERN.test(email)) return Response.json({ error: "Zadejte platný e-mail" }, { status: 400 });
        if (!isMailConfigured()) {
            return Response.json({ error: "Odesílání e-mailů není nastavené. Obraťte se na správce." }, { status: 503 });
        }

        const user = findUserByEmail(email);
        const last = lastResetMail.get(email) ?? 0;
        if (user && Date.now() - last > RESET_MAIL_INTERVAL_MS) {
            lastResetMail.set(email, Date.now());
            const link = `${getAppUrl(request)}/reset-password?token=${createPasswordResetToken(user.id)}`;
            await sendMail({
                to: user.email,
                subject: "Obnovení hesla",
                text: `Dobrý den,\n\npro nastavení nového hesla otevřete tento odkaz (platí 24 hodin):\n${link}\n\nPokud jste o obnovu nežádali, e-mail ignorujte.`,
            });
        }

        // Same answer whether or not the account exists
        return Response.json({ ok: true });
    }

    const email = String(body?.email ?? "").trim().toLowerCase();
    const password = String(body?.password ?? "");

    if (!EMAIL_PATTERN.test(email) || !password) {
        return Response.json({ error: "Zadejte platný e-mail a heslo" }, { status: 400 });
    }

    if (intent === "register") {
        if (!ALLOW_REGISTRATION) return Response.json({ error: "Registrace je momentálně vypnutá" }, { status: 403 });
        if (password.length < 8) return Response.json({ error: "Heslo musí mít aspoň 8 znaků" }, { status: 400 });
        if (findUserByEmail(email)) return Response.json({ error: "Účet s tímto e-mailem už existuje" }, { status: 409 });

        const name = String(body?.name ?? "").trim() || email.split("@")[0];
        const user = await createUser({ email, name, password });

        return Response.json({ user: toPublicUser(user) }, { headers: await createUserSessionHeaders(request, user.id) });
    }

    if (intent === "login") {
        const user = findUserByEmail(email);
        if (!user || !(await verifyPassword(password, user.password_hash))) {
            return Response.json({ error: "Nesprávný e-mail nebo heslo" }, { status: 401 });
        }

        return Response.json({ user: toPublicUser(user) }, { headers: await createUserSessionHeaders(request, user.id) });
    }

    return Response.json({ error: "Unknown intent" }, { status: 400 });
}

import type { Route } from "./+types/reset-password";
import {useState} from "react";
import {Link, useNavigate, useOutletContext, useSearchParams} from "react-router";
import Button from "../../components/ui/Button";
import {APP_NAME} from "../../lib/constants";
import {resetPassword} from "../../lib/api";

export function meta({}: Route.MetaArgs) {
    return [{ title: `Nové heslo | ${APP_NAME}` }];
}

export default function ResetPassword() {
    const navigate = useNavigate();
    const { refreshAuth } = useOutletContext<AuthContext>();
    const [searchParams] = useSearchParams();
    const token = searchParams.get("token") ?? "";

    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);

        if (password !== confirm) {
            setError("Hesla se neshodují");
            return;
        }

        setIsSubmitting(true);
        try {
            await resetPassword({ token, password });
            await refreshAuth();
            navigate("/");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Něco se pokazilo");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-card">
                <Link to="/" className="flex items-center gap-2.5 mb-7">
                    <span className="logo-mark">{APP_NAME[0]}</span>
                    <span className="text-lg font-bold">{APP_NAME}</span>
                </Link>

                <h1 className="text-[28px] font-bold mb-1.5">Nové heslo</h1>
                <p className="text-[15px] text-subtle-foreground mb-6">
                    {token ? "Zvolte si nové heslo, aspoň 8 znaků." : "Odkaz je neúplný. Požádejte o nový."}
                </p>

                {token && (
                    <form onSubmit={handleSubmit} className="space-y-3">
                        <input className="auth-input" type="password" placeholder="Nové heslo" value={password} required
                               minLength={8} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                        <input className="auth-input" type="password" placeholder="Heslo znovu" value={confirm} required
                               minLength={8} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" />

                        {error && <p className="text-sm text-destructive">{error}</p>}

                        <Button type="submit" fullWidth disabled={isSubmitting}>
                            {isSubmitting ? "Chvilku…" : "Uložit a přihlásit"}
                        </Button>
                    </form>
                )}
            </div>
        </div>
    );
}

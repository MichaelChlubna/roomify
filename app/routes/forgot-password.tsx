import type { Route } from "./+types/forgot-password";
import {useState} from "react";
import {Link} from "react-router";
import Button from "../../components/ui/Button";
import {APP_NAME} from "../../lib/constants";
import {requestPasswordReset} from "../../lib/api";

export function meta({}: Route.MetaArgs) {
    return [{ title: `Zapomenuté heslo | ${APP_NAME}` }];
}

export default function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [isSent, setIsSent] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setIsSubmitting(true);

        try {
            await requestPasswordReset({ email });
            setIsSent(true);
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

                <h1 className="text-[28px] font-bold mb-1.5">Zapomenuté heslo</h1>
                <p className="text-[15px] text-subtle-foreground mb-6">
                    {isSent
                        ? "Pokud k tomuto e-mailu existuje účet, poslali jsme na něj odkaz pro nastavení nového hesla. Platí 24 hodin."
                        : "Zadejte e-mail svého účtu a pošleme vám odkaz pro nastavení nového hesla."}
                </p>

                {!isSent && (
                    <form onSubmit={handleSubmit} className="space-y-3">
                        <input className="auth-input" type="email" placeholder="E-mail" value={email} required
                               onChange={(e) => setEmail(e.target.value)} autoComplete="email" />

                        {error && <p className="text-sm text-destructive">{error}</p>}

                        <Button type="submit" fullWidth disabled={isSubmitting}>
                            {isSubmitting ? "Chvilku…" : "Poslat odkaz"}
                        </Button>
                    </form>
                )}

                <p className="text-sm text-muted-foreground mt-6 text-center">
                    <Link to="/login" className="text-primary font-semibold">Zpět na přihlášení</Link>
                </p>
            </div>
        </div>
    );
}

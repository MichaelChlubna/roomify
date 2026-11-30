import nodemailer, { type Transporter } from "nodemailer";

let transporter: Transporter | null | undefined;

const getTransporter = () => {
    if (transporter !== undefined) return transporter;

    transporter = process.env.SMTP_HOST
        ? nodemailer.createTransport({
              host: process.env.SMTP_HOST,
              port: Number(process.env.SMTP_PORT || 587),
              secure: process.env.SMTP_SECURE === "true",
              auth: process.env.SMTP_USER
                  ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
                  : undefined,
          })
        : null;

    return transporter;
};

export const isMailConfigured = () => !!process.env.SMTP_HOST;

export const sendMail = async (message: { to: string; subject: string; text: string }) => {
    const t = getTransporter();
    if (!t) throw new Error("SMTP is not configured");

    await t.sendMail({ from: process.env.SMTP_FROM || "Interio <noreply@localhost>", ...message });
};

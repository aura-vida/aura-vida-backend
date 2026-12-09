// Verifies SMTP login using the SMTP_* values in .env (does not send an email).
// Usage: node scripts/test-smtp.js
import 'dotenv/config';
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

try {
    await transporter.verify();
    console.log(`✅ SMTP login OK for ${process.env.SMTP_USER} on ${process.env.SMTP_HOST}`);
} catch (err) {
    console.error(`❌ SMTP login failed: ${err.message}`);
    process.exitCode = 1;
}

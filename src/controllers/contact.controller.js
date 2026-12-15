import * as contactModel from '../models/contact.model.js';
import { getAdminEmails, notifyAdmins } from '../models/notification.model.js';
import { sendEmail } from '../services/email.service.js';

const escapeHtml = (value) =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());

export const submitEnquiry = async (req, res) => {
    try {
        const { name, email, phone, message, category, subject, type } = req.body;

        const trimmedName = String(name || req.user?.full_name || '').trim();
        const trimmedEmail = String(email || req.user?.email || '').trim().toLowerCase();
        const trimmedPhone = String(phone || req.user?.phone || '').trim() || null;
        const trimmedMessage = String(message || '').trim();
        const trimmedCategory = String(category || '').trim();
        const trimmedSubject = String(subject || '').trim();

        if (!trimmedName || !trimmedEmail || !trimmedMessage) {
            return res.status(400).json({ error: 'name, email, and message are required.' });
        }
        if (!isValidEmail(trimmedEmail)) {
            return res.status(400).json({ error: 'Please enter a valid email address.' });
        }

        const isWaitlist = type === 'waitlist' || trimmedName.toLowerCase() === 'waitlist signup';
        const prefixParts = [trimmedCategory, trimmedSubject].filter(Boolean);
        const storedMessage = prefixParts.length
            ? `[${prefixParts.join(' · ')}]\n\n${trimmedMessage}`
            : trimmedMessage;

        let enquiry = null;
        try {
            enquiry = await contactModel.createEnquiry({
                name: trimmedName,
                email: trimmedEmail,
                phone: trimmedPhone,
                message: storedMessage,
            });
        } catch (dbErr) {
            console.warn('⚠️ [CONTACT] Failed to persist contact_enquiries row:', dbErr.message);
        }

        const issueTitle = trimmedSubject || (trimmedCategory ? `${trimmedCategory} — ${trimmedName}` : `New Query from ${trimmedName}`);

        // Notify admins in-app
        await notifyAdmins(
            isWaitlist ? `Waitlist signup: ${trimmedEmail}` : issueTitle,
            `${trimmedName} (${trimmedEmail}): ${trimmedMessage.slice(0, 200)}`,
            isWaitlist ? 'info' : 'support',
            enquiry?.id || null
        );

        // Collect admin + configured support emails (deduplicated)
        let adminEmails = [];
        try {
            adminEmails = await getAdminEmails();
        } catch (err) {
            console.warn('⚠️ [CONTACT] Could not fetch admin emails:', err.message);
        }
        const fallbackSupport = (process.env.SUPPORT_EMAIL || process.env.SMTP_USER || 'sahil.dhanani@kusala.in').trim();
        const recipientSet = new Set(
            [...adminEmails, fallbackSupport]
                .map((e) => String(e || '').trim().toLowerCase())
                .filter((e) => isValidEmail(e))
        );
        const recipients = Array.from(recipientSet);

        const emailTasks = [];

        if (recipients.length > 0) {
            const adminSubject = isWaitlist
                ? `[Waitlist] New signup: ${trimmedEmail}`
                : `[Customer Query${trimmedCategory ? ` · ${trimmedCategory}` : ''}] ${issueTitle}`;

            const adminHtml = `
              <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;background-color:#ffffff;">
                <div style="border-bottom:2px solid #2d6a4f;padding-bottom:12px;margin-bottom:20px;">
                  <span style="font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#2d6a4f;font-weight:700;">
                    Kuśala &bull; ${isWaitlist ? 'Waitlist Signup' : 'Client Query / Support Request'}
                  </span>
                  <h2 style="margin:8px 0 0;color:#111827;font-size:20px;font-weight:600;">${escapeHtml(issueTitle)}</h2>
                </div>
                <div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin-bottom:20px;font-size:13px;color:#4b5563;">
                  <p style="margin:0 0 6px;"><strong>From:</strong> ${escapeHtml(trimmedName)}${req.user?.id ? ' (Signed-in account)' : ''}</p>
                  <p style="margin:0 0 6px;"><strong>Email:</strong> <a href="mailto:${escapeHtml(trimmedEmail)}" style="color:#2d6a4f;">${escapeHtml(trimmedEmail)}</a>${trimmedPhone ? ` &bull; <strong>Phone:</strong> ${escapeHtml(trimmedPhone)}` : ''}</p>
                  ${trimmedCategory ? `<p style="margin:0;"><strong>Category:</strong> ${escapeHtml(trimmedCategory)}</p>` : ''}
                </div>
                <div style="margin-bottom:20px;">
                  <h3 style="font-size:12px;text-transform:uppercase;letter-spacing:1px;color:#6b7280;margin:0 0 8px;">Message</h3>
                  <div style="padding:16px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:8px;font-size:14px;line-height:1.6;color:#1f2937;white-space:pre-wrap;">${escapeHtml(trimmedMessage)}</div>
                </div>
                <p style="font-size:12px;color:#9ca3af;border-top:1px solid #e5e7eb;padding-top:14px;margin:0;">
                  Reply directly to this email to respond to ${escapeHtml(trimmedName)} (${escapeHtml(trimmedEmail)}).
                </p>
              </div>
            `;

            emailTasks.push(
                sendEmail({
                    to: recipients,
                    replyTo: trimmedEmail,
                    subject: adminSubject,
                    html: adminHtml,
                })
            );
        }

        if (!isWaitlist) {
            const userAckHtml = `
              <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;background-color:#ffffff;">
                <h1 style="font-size:22px;color:#1a5c38;margin:0 0 8px;">We’ve received your query</h1>
                <p style="color:#4b5563;font-size:14px;line-height:1.6;margin:0 0 16px;">
                  Hi ${escapeHtml(trimmedName)}, thank you for reaching out to Kuśala. Our team has received your message and will reply to you shortly.
                </p>
                <div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:14px 16px;font-size:13px;color:#374151;margin-bottom:16px;">
                  ${trimmedCategory ? `<p style="margin:0 0 6px;"><strong>Topic:</strong> ${escapeHtml(trimmedCategory)}</p>` : ''}
                  ${trimmedSubject ? `<p style="margin:0 0 6px;"><strong>Subject:</strong> ${escapeHtml(trimmedSubject)}</p>` : ''}
                  <p style="margin:0;white-space:pre-wrap;">${escapeHtml(trimmedMessage)}</p>
                </div>
                <p style="font-size:12px;color:#9ca3af;margin:0;">Kuśala &bull; sahil.dhanani@kusala.in</p>
              </div>
            `;

            emailTasks.push(
                sendEmail({
                    to: trimmedEmail,
                    subject: `We received your query — Kuśala`,
                    html: userAckHtml,
                })
            );
        }

        if (emailTasks.length > 0) {
            await Promise.allSettled(emailTasks);
        }

        res.status(201).json({
            message: isWaitlist
                ? 'Enquiry submitted successfully.'
                : 'Your query has been sent to our team. We will get back to you shortly.',
            data: enquiry,
        });
    } catch (error) {
        console.error('submitEnquiry error:', error);
        res.status(500).json({ error: error.message || 'Failed to submit enquiry' });
    }
};

export const listEnquiries = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
        const result = await contactModel.listEnquiries(page, limit);
        res.status(200).json(result);
    } catch (error) {
        console.error('listEnquiries error:', error);
        res.status(500).json({ error: error.message || 'Failed to list enquiries' });
    }
};


import nodemailer from 'nodemailer';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { studentName, parentName, parentEmail, subject, topic, lesson, message } = req.body || {};
  if (!parentEmail || !message) return res.status(400).json({ error: 'Missing parentEmail or message' });

  const user = process.env.MAIL_USER;
  const pass = process.env.MAIL_PASS;
  if (!user || !pass) return res.status(500).json({ error: 'Mailer not configured (MAIL_USER/MAIL_PASS missing)' });

  try {
    const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
    const mailOpts = {
      from: `Success Tutoring Parramatta <${user}>`,
      to: `${parentName || 'Parent'} <${parentEmail}>`,
      subject: `${studentName} – ${subject} • ${topic} • ${lesson}`,
      text: `Hi ${parentName || 'Parent'},

${message}

Kind regards,
Success Tutoring Parramatta`,
    };
    if (process.env.REPLY_TO) mailOpts.replyTo = process.env.REPLY_TO;
    const mail = await transporter.sendMail(mailOpts);
    res.status(200).json({ id: mail.messageId });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
}

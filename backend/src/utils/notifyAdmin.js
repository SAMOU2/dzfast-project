import nodemailer from 'nodemailer';

export async function notifyAdmin(order) {
  const lines = [
    `Nouvelle commande DZFAST : ${order.code_suivi}`,
    `Client : ${order.first_name} ${order.last_name}`,
    `Téléphone : ${order.phone}`,
    `Livraison : ${order.delivery_type === 'domicile' ? 'À domicile' : 'Stopdesk'} - ${order.wilaya_name}`,
    `Total : ${order.total} DZD`,
    'Articles :',
    ...order.items.map((item) => `- ${item.quantity} x ${item.part_name} (${item.line_total} DZD)`)
  ];
  const message = lines.join('\n');
  const tasks = [];

  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    tasks.push((async () => {
      const response = await fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: message })
      });
      if (!response.ok) throw new Error(`Telegram notification failed (${response.status})`);
    })());
  }

  if (process.env.SMTP_HOST && process.env.ADMIN_NOTIFICATION_EMAIL) {
    tasks.push((async () => {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === 'true',
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' } : undefined
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@dzfast.local',
        to: process.env.ADMIN_NOTIFICATION_EMAIL,
        subject: `Nouvelle commande DZFAST ${order.code_suivi}`,
        text: message
      });
    })());
  }

  const results = await Promise.allSettled(tasks);
  for (const result of results) if (result.status === 'rejected') console.error('Notification admin non envoyée :', result.reason?.message || result.reason);
}

// Helper compartilhado para disparar e-mails transacionais via Cloudflare Pages Function + Resend
async function enviarEmail(to, subject, html) {
    try {
        await fetch('/send-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to: to, subject: subject, html: html })
        });
    } catch (err) {
        console.warn('Erro ao enviar e-mail (não crítico):', err);
    }
}

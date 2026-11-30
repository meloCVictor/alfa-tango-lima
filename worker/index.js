export default {
    async fetch(request, env) {
        const url = new URL(request.url);

        if (url.pathname === "/send-email") {
            return handleSendEmail(request, env);
        }

        return env.ASSETS.fetch(request);
    }
};

async function handleSendEmail(request, env) {
    if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405 });
    }

    const RESEND_API_KEY = env.RESEND_API_KEY;
    const FROM_EMAIL = env.FROM_EMAIL || "Curso Alvorada <onboarding@resend.dev>";

    if (!RESEND_API_KEY) {
        return Response.json(
            { error: "RESEND_API_KEY não configurada no Cloudflare" },
            { status: 500 }
        );
    }

    let payload;
    try {
        payload = await request.json();
    } catch (err) {
        return Response.json({ error: "JSON inválido" }, { status: 400 });
    }

    const { to, subject, html } = payload || {};
    if (!to || !subject || !html) {
        return Response.json(
            { error: "Campos obrigatórios: to, subject, html" },
            { status: 400 }
        );
    }

    try {
        const resp = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: "Bearer " + RESEND_API_KEY,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ from: FROM_EMAIL, to: [to], subject, html })
        });

        const data = await resp.json();
        return Response.json(data, { status: resp.status });
    } catch (err) {
        return Response.json({ error: err.message }, { status: 500 });
    }
}

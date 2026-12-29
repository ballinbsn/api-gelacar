// Gateway Pix MangoFy (API de pagamentos V1). Docs: https://app.mangofy.com.br/api/doc
// Autenticação: header Authorization = chave da API, header Store-Code = código da loja. Valores em CENTAVOS.

// Status da MangoFy → status usado pelo site (PENDING | PAID | FAILED | CHARGEBACK).
export function mapStatus(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'approved' || s === 'paid') return 'PAID';
  if (s === 'refunded' || s === 'chargeback' || s === 'chargedback') return 'CHARGEBACK';
  if (['expired', 'refused', 'canceled', 'cancelled', 'canceled_antifraud'].includes(s)) return 'FAILED';
  return 'PENDING'; // pending, in_process, in_review...
}

const digits = (v) => String(v ?? '').replace(/\D/g, '');
// texto simples para a adquirente (sem acento nem símbolos especiais)
const ascii = (v) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‐-―]/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// O nome do item é onde o dono lê a personalização no painel. Se passar de 200 letras, vira mais de um item
// (por unidade), dividindo o valor; a soma continua igual ao total cobrado.
export function itemsFor(title, amountCents) {
  const names = [];
  for (const part of ascii(title).split(' | ')) {
    const last = names[names.length - 1];
    if (last !== undefined && `${last} | ${part}`.length <= 200) names[names.length - 1] = `${last} | ${part}`;
    else for (let i = 0; i < part.length; i += 200) names.push(part.slice(i, i + 200));
  }
  const each = Math.floor(amountCents / names.length);
  return names.map((name, i) => ({ code: `produto-${i + 1}`, name, quantity: 1, price: i ? each : amountCents - each * (names.length - 1) }));
}

export function createMangofyClient(cfg, { fetchImpl = fetch } = {}) {
  const headers = () => ({
    Authorization: cfg.apiKey,
    'Store-Code': cfg.storeCode,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  });
  const configured = () => !!(cfg.apiKey && cfg.storeCode);

  return {
    configured,

    // Cria a cobrança Pix. `amountCents` é o valor final cobrado.
    async createPix({ orderId, amountCents, customer, address, title, ip, userAgent, tracking }) {
      const phone = digits(customer.phone);
      const payload = {
        external_code: orderId,
        payment_method: 'pix',
        payment_format: 'regular',
        installments: 1,
        payment_amount: amountCents,
        shipping_amount: 0,
        postback_url: cfg.webhookUrl || undefined,
        items: itemsFor(title, amountCents),
        customer: {
          email: customer.email,
          name: String(customer.name).slice(0, 254),
          document: digits(customer.document),
          phone: phone.length <= 11 ? `55${phone}` : phone, // a API pede DDI + DDD
          ip: ip || '0.0.0.0',
        },
        shipping: {
          street: address.street,
          street_number: address.number,
          complement: address.complement || null,
          neighborhood: address.neighborhood || null,
          city: address.city,
          state: address.state,
          zip_code: digits(address.zip),
          country: 'BR',
        },
        pix: { expires_in_days: 1 },
        extra: {
          user_agent: userAgent || null,
          metadata: { order_id: orderId, utm_source: tracking?.utm_source || '', utm_campaign: tracking?.utm_campaign || '' },
        },
      };
      const r = await fetchImpl(`${cfg.baseUrl}/api/v1/payment`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      });
      const body = await r.json().catch(() => ({}));
      const data = body?.data?.payment_code ? body.data : body;
      if (!(r.status === 200 || r.status === 202) || !data?.payment_code || !data?.pix?.pix_qrcode_text) {
        const err = new Error('gateway_error');
        const safe = body && typeof body === 'object' ? { ...body, customer: undefined, shipping: undefined, items: undefined } : body;
        err.detail = { httpStatus: r.status, body: safe };
        throw err;
      }
      return {
        transactionId: String(data.payment_code),
        status: data.payment_status,
        code: data.pix.pix_qrcode_text,
        expiresAt: data.pix.pix_expires_at || data.expires_at || null,
      };
    },

    // Consulta autenticada (fonte da verdade). Devolve { status } ou null.
    async getTransaction(paymentCode) {
      const r = await fetchImpl(`${cfg.baseUrl}/api/v1/payment/${encodeURIComponent(paymentCode)}`, {
        headers: headers(),
        signal: AbortSignal.timeout(10_000),
      });
      const body = await r.json().catch(() => null);
      const tx = body?.data ?? body;
      if (!r.ok || !tx?.payment_code) return null;
      return { ...tx, status: tx.payment_status };
    },

    // Confere se a MangoFy aceita a chave/loja deste servidor, sem criar cobrança.
    async authStatus() {
      if (!configured()) return { ok: false, httpStatus: 0 };
      const r = await fetchImpl(`${cfg.baseUrl}/api/v1/payment/verificacao-${Date.now()}`, { headers: headers(), signal: AbortSignal.timeout(10_000) });
      return { ok: ![401, 403].includes(r.status) && r.status < 500, httpStatus: r.status };
    },
  };
}

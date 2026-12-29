// Toda a configuração vem do ambiente (.env). Nada daqui é herdado da operação original.
const bool = (v, d) => (v === undefined || v === '' ? d : /^(1|true|yes|sim)$/i.test(String(v)));
const str = (v) => (v === undefined ? '' : String(v).trim());
// valores-modelo (TROCAR_...) contam como vazios até o dono trocar
const secret = (v) => (/TROCAR|PREENCHER/i.test(String(v ?? '')) ? '' : str(v));
const withProto = (v) => (v && !/^https?:\/\//i.test(v) ? `https://${v}` : v);

export function loadConfig(env = process.env) {
  const siteUrl = str(env.SITE_URL).replace(/\/+$/, '');
  // endereço público DESTA API (nunca o do site), para onde a MangoFy manda o aviso de pagamento
  const apiUrl = (withProto(str(env.PUBLIC_URL)) || withProto(str(env.RAILWAY_PUBLIC_DOMAIN))).replace(/\/+$/, '') || siteUrl;
  return {
    port: Number(env.PORT) || 3000,
    // URL pública do novo domínio. Vazia = deduzida de cada requisição (útil em testes locais).
    siteUrl,
    // true = JS/CSS com cache de 1 ano (só ative se nunca mais reconstruir public/ com o mesmo nome de arquivo)
    assetsImmutable: bool(env.ASSETS_IMMUTABLE, false),
    // Domínio do site estático que chama esta API (ex.: https://seudominio.com.br). Vazio = só mesma origem.
    corsOrigin: withProto(str(env.CORS_ORIGIN)).replace(/\/+$/, ''),
    dataDir: str(env.DATA_DIR) || './data',
    adminToken: str(env.ADMIN_TOKEN),

    gateway: {
      apiKey: secret(env.MANGOFY_API_KEY),
      storeCode: secret(env.MANGOFY_STORE_CODE),
      baseUrl: (str(env.MANGOFY_BASE) || 'https://checkout.mangofy.com.br').replace(/\/+$/, ''),
      // URL que a MangoFy chama quando o Pix muda de status (vai em cada cobrança; não precisa cadastrar).
      webhookUrl: str(env.MANGOFY_WEBHOOK_URL) || (apiUrl ? `${apiUrl}/api/webhooks/mangofy` : ''),
      // Confere o valor embutido no Pix (campo 54 do EMV) antes de mostrar o QR ao cliente.
      verifyEmv: bool(env.VERIFY_EMV, true),
      // Modo de teste local: NÃO chama a MangoFy; gera um Pix fictício e permite simular o pagamento.
      mock: bool(env.GATEWAY_MOCK, false),
    },

    meta: {
      pixelId: str(env.META_PIXEL_ID),
      capiToken: str(env.META_CAPI_TOKEN),
      testEventCode: str(env.META_TEST_EVENT_CODE),
      graphVersion: str(env.META_GRAPH_VERSION) || 'v21.0',
    },

    utmify: {
      pixelId: str(env.UTMIFY_PIXEL_ID), // pixel do navegador (script da UTMify)
      apiToken: secret(env.UTMIFY_API_TOKEN), // envio server-side de pedidos (opcional)
      platform: str(env.UTMIFY_PLATFORM).replace(/^adex$/i, '') || 'MangoFy',
    },

    debug: {
      // SÓ PARA TESTES: registra as chamadas do Pixel em window.__fbqLog em vez de carregar o fbevents.js.
      fbqStub: bool(env.DEBUG_FBQ_STUB, false),
    },

    checkout: {
      // O fluxo implementado (MangoFy) é Pix. Cartão fica oculto até existir integração própria.
      cardEnabled: bool(env.CARD_ENABLED, false),
    },
  };
}

import { createApp } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { app } = createApp({ config });

app.listen(config.port, () => {
  console.log(`GelaCar v2 rodando na porta ${config.port}`);
  const warn = (m) => console.warn(`⚠️  ${m}`);
  if (config.gateway.mock) warn('GATEWAY_MOCK=true: pagamentos são SIMULADOS (nada é cobrado). Não use em produção.');
  else if (!config.gateway.apiKey || !config.gateway.storeCode) warn('MANGOFY_API_KEY / MANGOFY_STORE_CODE não configuradas: o checkout não conseguirá gerar Pix.');
  if (!config.gateway.webhookUrl && !config.gateway.mock) warn('Defina PUBLIC_URL: a MangoFy precisa de uma URL pública para avisar os pagamentos.');
  if (!config.meta.pixelId) warn('META_PIXEL_ID não configurado: o Pixel da Meta não será carregado.');
  else if (!config.meta.capiToken) warn('META_CAPI_TOKEN não configurado: a API de Conversões (e o Purchase do servidor) ficará desligada.');
  if (!config.adminToken) warn('ADMIN_TOKEN não configurado: o painel /admin/pedidos fica desativado.');
});

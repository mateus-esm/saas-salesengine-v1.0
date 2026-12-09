// Sprint 19 · Rev 2 — o tema de cada rota pública.
//
// IDV Rev 2: a linha principal é laranja e grafite (o app abre escuro), e a
// versão clara é a de "documentos e propostas". Quem abre uma proposta, um
// relatório ou um formulário por link não tem preferência salva e está lendo
// um documento: vê claro, sempre.

const DOCUMENT_ROUTES = [
  /^\/proposta\//,
  /^\/sales-engine\//,
  /^\/relatorio\//,
  /^\/f\//,
  /^\/discovery\//,
  /^\/privacidade\/?$/,
  /^\/termos\/?$/,
  /^\/exclusao-de-dados\/?$/,
];

export function forcedThemeFor(pathname: string): "light" | undefined {
  return DOCUMENT_ROUTES.some((r) => r.test(pathname)) ? "light" : undefined;
}

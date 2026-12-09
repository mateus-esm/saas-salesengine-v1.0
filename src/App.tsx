import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { forcedThemeFor } from "@/lib/routeTheme";
import { AuthProvider } from "@/contexts/AuthContext";
import { TenantProvider } from "@/contexts/TenantContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AuthenticatedLayout } from "@/components/AuthenticatedLayout";
import { PageRouteGuard } from "@/components/PageRouteGuard";
import Login from "./pages/Login";
import SetPassword from "./pages/SetPassword";
import Home from "./pages/Home";
import Chat from "./pages/Chat";
import CRM from "./pages/CRM";
import PipelineSettings from "./pages/PipelineSettings";
import Webhooks from "./pages/Webhooks";
import Integrations from "./pages/Integrations";
import MetaCallback from "./pages/MetaCallback";
import DataDeletionStatus from "./pages/DataDeletionStatus";
import { PrivacyPolicy, TermsOfService } from "./pages/LegalPages";
import OutreachSettings from "./pages/OutreachSettings";
import Suporte from "./pages/Suporte";
import DashboardLayout from "./pages/dashboard/DashboardLayout";
import DashboardOverviewPage from "./pages/dashboard/OverviewPage";
import DashboardFunnelPage from "./pages/dashboard/FunnelPage";
import DashboardTeamPage from "./pages/dashboard/TeamPage";
import DashboardChannelsPage from "./pages/dashboard/ChannelsPage";
import DashboardReportsPage from "./pages/dashboard/ReportsPage";
import BillingLayout from "./pages/billing/BillingLayout";
import BillingOverviewPage from "./pages/billing/OverviewPage";
import BillingInvoicesPage from "./pages/billing/InvoicesPage";
import BillingCreditsPage from "./pages/billing/CreditsPage";
import BillingPlanPage from "./pages/billing/PlanPage";
import BillingDataPage from "./pages/billing/BillingDataPage";
import PublicProposal from "./pages/PublicProposal";
import PublicReport from "./pages/PublicReport";
import PublicForm from "./pages/PublicForm";
import PublicDiscovery from "./pages/PublicDiscovery";
import TeamAccessPage from "./pages/team/TeamAccessPage";
import NotificationsPage from "./pages/NotificationsPage";
import DocsLayout from "./pages/docs/DocsLayout";
import DocsIndex from "./pages/docs/DocsIndex";
import DocsArticle from "./pages/docs/DocsArticle";
import NotFound from "./pages/NotFound";
import Admin from "./pages/Admin";
import AIStudioLayout from "./pages/ai-studio/AIStudioLayout";
import UsagePage from "./pages/ai-studio/UsagePage";
import KnowledgePage from "./pages/ai-studio/KnowledgePage";
import SkillsPage from "./pages/ai-studio/SkillsPage";
import ChannelsPage from "./pages/ai-studio/ChannelsPage";
import SettingsPage from "./pages/ai-studio/SettingsPage";
import { ToolkitPage, ClubePage } from "./pages/ComingSoon";

// Sprint 5.2 T12 — keep query data hot between screen switches so navigating
// (e.g. CRM -> Chat) is a layout swap, not a refetch-and-flash.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000, // 1 min: data stays fresh across navigations
      gcTime: 5 * 60_000, // keep unmounted query cache warm for 5 min
      refetchOnWindowFocus: false,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TenantProvider>
      <AuthProvider>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          // Sprint 19 · Rev 2 — documentos abertos por link são sempre claros.
          forcedTheme={forcedThemeFor(window.location.pathname)}
        >
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <Routes>
                {/* Public */}
                <Route path="/" element={<Navigate to="/login" replace />} />
                <Route path="/login" element={<Login />} />
                {/* Sprint 8.2 — o destino do convite e do link das boas-vindas.
                    Público de propósito: quem chega aqui ainda não tem senha,
                    então não pode passar por ProtectedRoute. */}
                <Route path="/definir-senha" element={<SetPassword />} />
                {/* Sprint 8 T17 — public, outside ProtectedRoute: the person
                    reading a proposal is not a user yet. */}
                <Route path="/proposta/:codigo" element={<PublicProposal />} />
                {/* Alias for proposta.soloventures.com.br/sales-engine/:codigo -
                    DNS points here and the path stays readable in the link. */}
                <Route path="/sales-engine/:codigo" element={<PublicProposal />} />
                {/* Sprint 9 — the full report behind the WhatsApp link. Public
                    on purpose: whoever opens it just tapped a message and is
                    not logged in. The token is the whole authorisation. */}
                <Route path="/relatorio/:token" element={<PublicReport />} />
                {/* Sprint 11 · T45 — the client fills their own data ("Dados para
                    Contrato") from the seller's link. Public: the token is the
                    whole authorisation. */}
                <Route path="/f/:token" element={<PublicForm />} />
                {/* Sprint 17 — status público da exclusão de dados pedida pelo Meta. */}
                <Route path="/exclusao-de-dados" element={<DataDeletionStatus />} />
                {/* Sprint 17 — URLs públicas exigidas pelo Meta para publicar o app. */}
                <Route path="/privacidade" element={<PrivacyPolicy />} />
                <Route path="/termos" element={<TermsOfService />} />
                {/* Sprint 8.2 discovery_q&a — o cliente responde o discovery
                    antes da reunião de implantação. Público: o token é toda a
                    autorização, e o link é repassável a quem sabe a resposta. */}
                <Route path="/discovery/:token" element={<PublicDiscovery />} />

                {/* Authenticated shell — mounted once; children swap via <Outlet/> */}
                <Route
                  element={
                    <ProtectedRoute>
                      <AuthenticatedLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route path="/home" element={<Home />} />
                  {/* Sprint 9 — the BI area. Sub-routes share one filter
                      state held by the layout, so switching tabs keeps the
                      period and pipeline you had chosen. */}
                  <Route path="/dashboard" element={<DashboardLayout />}>
                    <Route path="visao-geral" element={<DashboardOverviewPage />} />
                    <Route path="funil" element={<DashboardFunnelPage />} />
                    <Route path="time" element={<DashboardTeamPage />} />
                    <Route path="canais" element={<DashboardChannelsPage />} />
                    <Route path="relatorios" element={<DashboardReportsPage />} />
                  </Route>
                  <Route path="/chat" element={<Chat />} />
                  <Route path="/crm" element={<CRM />} />
                  {/* Sprint 11 · T68 — the Copilot is the app's opening now */}
                  <Route path="/copiloto" element={<Navigate to="/home" replace />} />
                  {/* Tasks live inside CRM now; keep this redirect for old links/bookmarks. */}
                  <Route path="/tasks" element={<Navigate to="/crm?tab=tasks" replace />} />
                  <Route path="/pipeline" element={<PipelineSettings />} />
                  <Route path="/webhooks" element={
                    <PageRouteGuard permissionKey="webhooks">
                      <Webhooks />
                    </PageRouteGuard>
                  } />
                  <Route path="/integracoes" element={
                    <PageRouteGuard permissionKey="webhooks">
                      <Integrations />
                    </PageRouteGuard>
                  } />
                  <Route path="/integracoes/meta/callback" element={
                    <PageRouteGuard permissionKey="webhooks">
                      <MetaCallback />
                    </PageRouteGuard>
                  } />
                  <Route path="/outreach" element={
                    <PageRouteGuard permissionKey="webhooks">
                      <OutreachSettings />
                    </PageRouteGuard>
                  } />
                  <Route path="/ai-studio" element={
                    <PageRouteGuard permissionKey="ai_studio">
                      <AIStudioLayout />
                    </PageRouteGuard>
                  }>
                    <Route path="usage" element={<UsagePage />} />
                    <Route path="knowledge" element={<KnowledgePage />} />
                    <Route path="skills" element={<SkillsPage />} />
                    <Route path="channels" element={<ChannelsPage />} />
                    <Route path="settings" element={<SettingsPage />} />
                  </Route>
                  <Route path="/billing" element={
                    <PageRouteGuard permissionKey="billing">
                      <BillingLayout />
                    </PageRouteGuard>
                  }>
                    <Route index element={<BillingOverviewPage />} />
                    <Route path="faturas" element={<BillingInvoicesPage />} />
                    <Route path="creditos" element={<BillingCreditsPage />} />
                    <Route path="plano" element={<BillingPlanPage />} />
                    <Route path="contrato" element={<Navigate to="/billing/plano" replace />} />
                    <Route path="dados" element={<BillingDataPage />} />
                  </Route>
                  {/* SE-TEAMACCESS-001 — o dono gerencia usuários da equipe.
                      O guard de verdade é a edge function; a página só redireciona. */}
                  <Route path="/equipe" element={<TeamAccessPage />} />
                  <Route path="/notificacoes" element={<NotificationsPage />} />
                  <Route path="/suporte" element={
                    <PageRouteGuard permissionKey="suporte">
                      <Suporte />
                    </PageRouteGuard>
                  } />
                  {/* SE-DOCS-001 — Central de Ajuda: visível para todos,
                      como o /tutorial sempre foi. /tutorial redireciona para
                      cá para não deixar link quebrado. */}
                  <Route path="/docs" element={<DocsLayout />}>
                    <Route index element={<DocsIndex />} />
                    <Route path=":slug" element={<DocsArticle />} />
                  </Route>
                  <Route path="/tutorial" element={<Navigate to="/docs" replace />} />
                  {/* ADD ALL CUSTOM AUTHENTICATED ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                  <Route path="/admin" element={<Admin />} />
                  <Route path="/toolkit" element={
                    <PageRouteGuard permissionKey="toolkit">
                      <ToolkitPage />
                    </PageRouteGuard>
                  } />
                  <Route path="/clube" element={
                    <PageRouteGuard permissionKey="clube">
                      <ClubePage />
                    </PageRouteGuard>
                  } />
                </Route>

                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </ThemeProvider>
      </AuthProvider>
    </TenantProvider>
  </QueryClientProvider>
);

export default App;

import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./lib/auth";
import { ROUTE_PERMISSIONS } from "./lib/permissions";
import { ToastProvider } from "./components/Toast";
import { RequireAnyPermission, RequireAuth, RequirePermission } from "./components/RouteGuards";
import { AppShell } from "./layout/AppShell";
import { LoginPage } from "./pages/LoginPage";
import { NotFoundPage } from "./pages/HomePage";
import { DashboardPage } from "./pages/DashboardPage";
import { CustomersPage } from "./pages/CustomersPage";
import { CustomerDetailPage } from "./pages/CustomerDetailPage";
import { CustomersImportPage } from "./pages/CustomersImportPage";
import { ProformasPage } from "./pages/ProformasPage";
import { ProformaEditorPage } from "./pages/ProformaEditorPage";
import { ProformaDetailPage } from "./pages/ProformaDetailPage";
import { PayPage } from "./pages/PayPage";
import { ApprovalsPage } from "./pages/ApprovalsPage";
import { DispatchPage } from "./pages/DispatchPage";
import { VisitsPage } from "./pages/VisitsPage";
import { AuditPage } from "./pages/AuditPage";
import { ExportsPage } from "./pages/ExportsPage";
import { ProductsPage } from "./pages/ProductsPage";
import { ProductEditorPage } from "./pages/ProductEditorPage";
import { CategoriesPage } from "./pages/CategoriesPage";
import { IndustriesPage } from "./pages/IndustriesPage";
import { EnquiriesPage } from "./pages/EnquiriesPage";
import { UsersPage } from "./pages/UsersPage";
import { SettingsPage } from "./pages/SettingsPage";
import { PaymentsSettingsPage } from "./pages/PaymentsSettingsPage";
import { TransportersPage } from "./pages/TransportersPage";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/pay/:token" element={<PayPage />} />
            <Route element={<RequireAuth />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<DashboardPage />} />
                <Route
                  path="/customers"
                  element={
                    <RequireAnyPermission permissions={ROUTE_PERMISSIONS.customers.anyPermission}>
                      <CustomersPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/customers/import"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.customerImport.permission}>
                      <CustomersImportPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/customers/:id"
                  element={
                    <RequireAnyPermission permissions={ROUTE_PERMISSIONS.customers.anyPermission}>
                      <CustomerDetailPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/proformas"
                  element={
                    <RequireAnyPermission permissions={ROUTE_PERMISSIONS.proformas.anyPermission}>
                      <ProformasPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/proformas/new"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.proformaCreate.permission}>
                      <ProformaEditorPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/proformas/:id"
                  element={
                    <RequireAnyPermission permissions={ROUTE_PERMISSIONS.proformas.anyPermission}>
                      <ProformaDetailPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/approvals"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.approvals.permission}>
                      <ApprovalsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/dispatch"
                  element={
                    <RequireAnyPermission permissions={ROUTE_PERMISSIONS.dispatch.anyPermission}>
                      <DispatchPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/visits"
                  element={
                    <RequireAnyPermission permissions={ROUTE_PERMISSIONS.visits.anyPermission}>
                      <VisitsPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/audit"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.audit.permission}>
                      <AuditPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/exports"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.exports.permission}>
                      <ExportsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/products"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.products.permission}>
                      <ProductsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/products/new"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.products.permission}>
                      <ProductEditorPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/products/:id"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.products.permission}>
                      <ProductEditorPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/categories"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.categories.permission}>
                      <CategoriesPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/industries"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.industries.permission}>
                      <IndustriesPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/enquiries"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.enquiries.permission}>
                      <EnquiriesPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/pages"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.pages.permission}>
                      <PagesPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/redirects"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.redirects.permission}>
                      <RedirectsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/users"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.users.permission}>
                      <UsersPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/transporters"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.transporters.permission}>
                      <TransportersPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.settings.permission}>
                      <SettingsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/payments"
                  element={
                    <RequirePermission permission={ROUTE_PERMISSIONS.settings.permission}>
                      <PaymentsSettingsPage />
                    </RequirePermission>
                  }
                />
              </Route>
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

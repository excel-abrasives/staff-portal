import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./lib/auth";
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
import { PagesPage } from "./pages/PagesPage";
import { RedirectsPage } from "./pages/RedirectsPage";
import { UsersPage } from "./pages/UsersPage";
import { SettingsPage } from "./pages/SettingsPage";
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
                    <RequireAnyPermission permissions={["sales.work", "proformas.view_all"]}>
                      <CustomersPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/customers/import"
                  element={
                    <RequirePermission permission="data.import">
                      <CustomersImportPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/customers/:id"
                  element={
                    <RequireAnyPermission permissions={["sales.work", "proformas.view_all"]}>
                      <CustomerDetailPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/proformas"
                  element={
                    <RequireAnyPermission permissions={["sales.work", "proformas.view_all"]}>
                      <ProformasPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/proformas/new"
                  element={
                    <RequirePermission permission="sales.work">
                      <ProformaEditorPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/proformas/:id"
                  element={
                    <RequireAnyPermission permissions={["sales.work", "proformas.view_all"]}>
                      <ProformaDetailPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/approvals"
                  element={
                    <RequirePermission permission="payments.approve">
                      <ApprovalsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/dispatch"
                  element={
                    <RequireAnyPermission permissions={["dispatch.mark", "proformas.view_all"]}>
                      <DispatchPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/visits"
                  element={
                    <RequireAnyPermission permissions={["sales.work", "visits.view_all"]}>
                      <VisitsPage />
                    </RequireAnyPermission>
                  }
                />
                <Route
                  path="/audit"
                  element={
                    <RequirePermission permission="reports.export">
                      <AuditPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/exports"
                  element={
                    <RequirePermission permission="reports.export">
                      <ExportsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/products"
                  element={
                    <RequirePermission permission="products.manage">
                      <ProductsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/products/new"
                  element={
                    <RequirePermission permission="products.manage">
                      <ProductEditorPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/products/:id"
                  element={
                    <RequirePermission permission="products.manage">
                      <ProductEditorPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/categories"
                  element={
                    <RequirePermission permission="products.manage">
                      <CategoriesPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/industries"
                  element={
                    <RequirePermission permission="products.manage">
                      <IndustriesPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/enquiries"
                  element={
                    <RequirePermission permission="enquiries.manage">
                      <EnquiriesPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/pages"
                  element={
                    <RequirePermission permission="products.manage">
                      <PagesPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/redirects"
                  element={
                    <RequirePermission permission="products.manage">
                      <RedirectsPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/users"
                  element={
                    <RequirePermission permission="users.manage">
                      <UsersPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/transporters"
                  element={
                    <RequirePermission permission="settings.manage">
                      <TransportersPage />
                    </RequirePermission>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <RequirePermission permission="settings.manage">
                      <SettingsPage />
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

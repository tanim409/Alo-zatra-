import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AppProvider } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { ApplyPage } from './pages/ApplyPage';
import { CaseDetailPage } from './pages/CaseDetailPage';
import { CasesPage } from './pages/CasesPage';
import { DashboardPage } from './pages/DashboardPage';
import { DocsPage } from './pages/DocsPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ReportChildPage } from './pages/ReportChildPage';

export function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <AuthProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/cases" element={<CasesPage />} />
              <Route path="/cases/:code" element={<CaseDetailPage />} />
              <Route path="/apply" element={<ApplyPage />} />
              <Route path="/report-child" element={<ReportChildPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/docs" element={<DocsPage />} />
            </Routes>
          </Layout>
        </AuthProvider>
      </AppProvider>
    </BrowserRouter>
  );
}

export default App;

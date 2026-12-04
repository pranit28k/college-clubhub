import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider, getDashboardPathForRole, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { AdminClubDetailPage } from './pages/admin/AdminClubDetailPage';
import { AdminClubsPage } from './pages/admin/AdminClubsPage';
import { AdminOverviewPage } from './pages/admin/AdminOverviewPage';
import { AdminPositionsPage } from './pages/admin/AdminPositionsPage';
import { ClubLeadershipPage } from './pages/admin/ClubLeadershipPage';
import { UserManagementPage } from './pages/admin/UserManagementPage';
import { ClubDetailPage } from './pages/clubs/ClubDetailPage';
import { ClubDirectoryPage } from './pages/clubs/ClubDirectoryPage';
import { PresidentWorkspacePage } from './pages/student/PresidentWorkspacePage';
import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { TeacherClubDetailPage } from './pages/teacher/TeacherClubDetailPage';
import { TeacherDashboardPage } from './pages/teacher/TeacherDashboardPage';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getDashboardPathForRole(user.primary_role)} replace />;
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />

            {/* Shared authenticated routes */}
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/clubs"
              element={
                <ProtectedRoute>
                  <ClubDirectoryPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/clubs/:clubId"
              element={
                <ProtectedRoute>
                  <ClubDetailPage />
                </ProtectedRoute>
              }
            />

            {/* Admin routes */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminOverviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <UserManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/teachers"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <UserManagementPage fixedRole="TEACHER" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/students"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <UserManagementPage fixedRole="STUDENT" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/leadership"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <ClubLeadershipPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/clubs"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminClubsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/clubs/:clubId"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminClubDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/positions"
              element={
                <ProtectedRoute allowedRoles={['ADMIN']}>
                  <AdminPositionsPage />
                </ProtectedRoute>
              }
            />

            {/* Teacher routes */}
            <Route
              path="/teacher"
              element={
                <ProtectedRoute allowedRoles={['TEACHER']}>
                  <TeacherDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teacher/clubs/:clubId"
              element={
                <ProtectedRoute allowedRoles={['TEACHER']}>
                  <TeacherClubDetailPage />
                </ProtectedRoute>
              }
            />

            {/* Student routes */}
            <Route
              path="/student"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <StudentDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/president/:clubId"
              element={
                <ProtectedRoute allowedRoles={['STUDENT']}>
                  <PresidentWorkspacePage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;

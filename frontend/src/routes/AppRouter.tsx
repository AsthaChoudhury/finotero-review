import { lazy, type FC } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from '../components/layout/AppLayout';
import Login from '../pages/Login';
import ForceChange from '../pages/ForceChange';
import { AuthProvider, useAuth } from '../context/AuthContext';

const Customers = lazy(() => import('../pages/Customer'));
const Home = lazy(() => import('../pages/Home'));
const Analytics = lazy(() => import('../pages/Analytics'));
const Leads = lazy(() => import('../pages/Leads'));
const Deals = lazy(() => import('../pages/Deals'));
const Lenders = lazy(() => import('../pages/Lenders'));
const LenderDetail = lazy(() => import('../pages/LenderDetail'));
const Products = lazy(() => import('../pages/Products'));
const ProductDetail = lazy(() => import('../pages/ProductDetail'));
const Reminders = lazy(() => import('../pages/Reminders'));
const Team = lazy(() => import('../pages/Team'));
const Settings = lazy(() => import('../pages/Settings'));
const Import = lazy(() => import('../pages/Import'));
const Renewals = lazy(() => import('../pages/Renewals'));
const FileDetail = lazy(() => import('../pages/FileDetail'));
const Documents = lazy(() => import('../pages/Documents'));
const CustomerDetail = lazy(() => import('../pages/CustomerDetail'));

const Gate: FC = () => {
    const { currentUser, mustChangePassword, isLoading } = useAuth();
    if (isLoading) return <div className="empty" style={{ padding: 40, textAlign: 'center' }}>Loading…</div>;
    if (!currentUser) return <Login />;
    if (mustChangePassword) return <ForceChange />;
    return <AppLayout />;
};

export const AppRouter: FC = () => {
    return (
        <AuthProvider>
            <BrowserRouter>
                <Routes>
                    <Route path="/" element={<Gate />}>
                        <Route index element={<Navigate to="/home" replace />} />
                        <Route path="home" element={<Home />} />
                        <Route path="customers" element={<Customers />} />
                        <Route path="analytics" element={<Analytics />} />
                        <Route path="leads" element={<Leads />} />
                        <Route path="deals" element={<Deals />} />
                        <Route path="lenders" element={<Lenders />} />
                        <Route path="lenders/:name" element={<LenderDetail />} />
                        <Route path="products" element={<Products />} />
                        <Route path="products/:id" element={<ProductDetail />} />
                        <Route path="reminders" element={<Reminders />} />
                        <Route path="team" element={<Team />} />
                        <Route path="settings" element={<Settings />} />
                        <Route path="import" element={<Import />} />
                        <Route path="renewals" element={<Renewals />} />
                        <Route path="file/:id" element={<FileDetail />} />
                        <Route path="documents" element={<Documents />} />
                        <Route path="customers/:id" element={<CustomerDetail />} />
                        <Route path="*" element={<Navigate to="/home" replace />} />
                    </Route>
                </Routes>
            </BrowserRouter>
        </AuthProvider>
    );
};

export default AppRouter;

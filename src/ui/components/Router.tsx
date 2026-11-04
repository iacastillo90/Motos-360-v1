import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { HomePage } from '../pages/HomePage';
import { ProductDetailPage } from '../pages/ProductDetailPage';
import { CatalogPage } from '../pages/CatalogPage';
import { CatalogItemDetailPage } from '../pages/CatalogItemDetailPage';
import { LoginPage } from '../pages/LoginPage';
import { AccountPage } from '../pages/AccountPage';
import { AboutUsPage } from '../pages/AboutUsPage';
import { ContactPage } from '../pages/ContactPage';

export const AppRouter: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/nosotros" element={<AboutUsPage />} />
        <Route path="/contacto" element={<ContactPage />} />
        <Route path="/producto/:id" element={<ProductDetailPage />} />

        {/* Category pages */}
        <Route path="/motos" element={<CatalogPage />} />
        <Route path="/repuestos" element={<CatalogPage />} />
        <Route path="/lubricantes" element={<CatalogPage />} />
        <Route path="/accesorios" element={<CatalogPage />} />

        {/* Subcategory pages - Repuestos (dynamic route) */}
        <Route path="/repuestos/:subcategory" element={<CatalogPage />} />

        {/* Subcategory pages - Lubricantes (dynamic route) */}
        <Route path="/lubricantes/:subcategory" element={<CatalogPage />} />

        {/* Subcategory pages - Accesorios (dynamic route) */}
        <Route path="/accesorios/:subcategory" element={<CatalogPage />} />

        {/* Catalog dynamic routing */}
        <Route path="/catalog" element={<CatalogPage />} />
        <Route path="/catalog/:category" element={<CatalogPage />} />
        <Route path="/catalog/:category/:subcategory" element={<CatalogPage />} />
        <Route path="/catalog/:category/:subcategory/:itemId" element={<CatalogItemDetailPage />} />

        <Route path="/login" element={<LoginPage />} />
        <Route path="/cuenta" element={<AccountPage />} />
      </Routes>
    </BrowserRouter>
  );
};
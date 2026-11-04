import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CatalogCategory, CatalogItem, CATALOG_CATEGORIES, getCatalogItems } from '../../core/domain/models/Catalog';
import { Button } from '../components/atoms/Button';
import { Icon } from '../components/atoms/Icon';
import { Badge } from '../components/atoms/Badge';

export const CatalogItemDetailPage: React.FC = () => {
  const navigate = useNavigate();
  const { category, id } = useParams<{ category: string; id: string }>();

  // Resolve the catalog item from URL params
  const resolvedCategory = (category as CatalogCategory) || null;
  const resolvedId = id || null;

  let resolvedItem: CatalogItem | null = null;

  if (resolvedCategory && resolvedId) {
    const items = getCatalogItems(resolvedCategory);
    resolvedItem = items.find((i) => i.id === resolvedId) || null;
  }

  if (!resolvedItem) {
    return (
      <div className="min-h-screen bg-[#0f0f0f] text-white flex items-center justify-center">
        <div className="text-center p-8">
          <Icon name="wrench" size={48} className="mx-auto text-[#f05212] mb-4" />
          <h2 className="text-2xl font-bold font-racing uppercase text-white mb-2">
            Producto No Encontrado
          </h2>
          <p className="text-[#8a8aa3] mb-6">
            El producto que buscas no existe o ha sido eliminado.
          </p>
          <Button variant="primary" size="md" onClick={() => navigate('/')}>
            Volver al Catálogo
          </Button>
        </div>
      </div>
    );
  }

  const categoryConfig = CATALOG_CATEGORIES.find((c) => c.id === resolvedItem.category);

  return (
    <div className="min-h-screen bg-[#0f0f0f] text-white">
      {/* Header with back navigation */}
      <div className="bg-[#0f0f0f] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Icon name="chevronRight" size={16} className="rotate-180" />}
            onClick={() => navigate('/catalog')}
            className="text-xs"
          >
            Volver al Catálogo
          </Button>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          {/* Product Image */}
          <div className="relative">
            <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#140B06]">
              <img
                src={resolvedItem.imageUrl}
                alt={resolvedItem.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
            </div>

            {/* Category Badge */}
            <div className="absolute top-4 left-4">
              <Badge variant="competition" className="text-xs">
                {resolvedItem.category}
              </Badge>
            </div>
          </div>

          {/* Product Info */}
          <div className="flex flex-col">
            {/* Category Label */}
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xs font-mono text-[#f05212] uppercase tracking-widest">
                {categoryConfig?.label || resolvedItem.category}
              </span>
              {categoryConfig && (
                <Icon name={categoryConfig.icon as any} size={14} className="text-[#f05212]" />
              )}
            </div>

            {/* Product Name */}
            <h1 className="text-3xl sm:text-4xl font-extrabold uppercase font-racing tracking-tight text-white mb-4">
              {resolvedItem.name}
            </h1>

            {/* Subcategory if available */}
            {resolvedItem.subcategory && (
              <p className="text-sm text-[#ff6900] font-mono mb-6">
                {resolvedItem.subcategory}
              </p>
            )}

            {/* Description */}
            <p className="text-neutral-300 leading-relaxed mb-8">
              Este producto forma parte de nuestro catálogo de {categoryConfig?.label || resolvedItem.category}.
              Consulta la imagen para ver los detalles del artículo.
            </p>

            {/* Product Specs */}
            <div className="grid grid-cols-2 gap-4 mb-8">
              <div className="p-4 bg-[#1d1d22] border border-white/10 rounded-xs">
                <span className="block text-[10px] text-[#8a8aa3] uppercase font-mono tracking-wider">
                  Categoría
                </span>
                <span className="block text-sm font-semibold text-white font-mono">
                  {resolvedItem.category}
                </span>
              </div>
              <div className="p-4 bg-[#1d1d22] border border-white/10 rounded-xs">
                <span className="block text-[10px] text-[#8a8aa3] uppercase font-mono tracking-wider">
                  ID
                </span>
                <span className="block text-sm font-semibold text-white font-mono">
                  {resolvedItem.id}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-6 border-t border-white/10">
              <Button
                variant="outline"
                size="md"
                leftIcon={<Icon name="search" size={16} />}
                onClick={() => window.open(resolvedItem.path, '_blank')}
              >
                Ver Imagen Original
              </Button>
              <Button
                variant="primary"
                size="md"
                neonGlow
                leftIcon={<Icon name="shoppingBag" size={16} />}
                className="font-racing uppercase tracking-wider text-sm flex-1"
                onClick={() => navigate('/catalog')}
              >
                Explorar Catálogo
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
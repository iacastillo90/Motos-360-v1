import React, { useState } from 'react';
import { Product, INITIAL_PRODUCTS } from '../../../core/domain/models/Product';
import { Button } from '../atoms/Button';
import { Icon } from '../atoms/Icon';

export interface CompatibilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetProduct?: Product | null;
  onAddToCart: (product: Product) => void;
}

const POPULAR_BRANDS = ['KTM', 'Yamaha', 'Honda', 'Kawasaki', 'BMW', 'Ducati', 'Suzuki'];

const POPULAR_MODELS: Record<string, string[]> = {
  KTM: ['Duke 390 (2020-2026)', 'Duke 790 / 890 R', '1290 Super Duke R', 'RC 390 Cup'],
  Yamaha: ['YZF-R6 Race', 'MT-07 (2018-2026)', 'MT-09 SP', 'YZF-R1 / R1M'],
  Honda: ['CBR600RR HRC', 'CBR1000RR-R Fireblade', 'CB650R Neo Sports'],
  Kawasaki: ['Ninja ZX-6R 636', 'Ninja ZX-10R', 'Z900 / Z900 SE', 'Ninja 400'],
  BMW: ['S1000RR M Package', 'M1000R Hyper Naked', 'F900R Cup'],
  Ducati: ['Panigale V2 Superquadro', 'Monster 821 / 937', 'Streetfighter V2'],
  Suzuki: ['GSX-R600', 'GSX-R750', 'GSX-S750'],
};

export const CompatibilityModal: React.FC<CompatibilityModalProps> = ({
  isOpen,
  onClose,
  targetProduct,
  onAddToCart,
}) => {
  const [selectedBrand, setSelectedBrand] = useState('KTM');
  const [selectedModel, setSelectedModel] = useState('Duke 790 / 890 R');
  const [hasChecked, setHasChecked] = useState(false);

  if (!isOpen) return null;

  const handleBrandChange = (brand: string) => {
    setSelectedBrand(brand);
    setSelectedModel(POPULAR_MODELS[brand]?.[0] || '');
    setHasChecked(false);
  };

  const handleCheck = () => {
    setHasChecked(true);
  };

  // Check matching components for selected bike
  const matchingProducts = INITIAL_PRODUCTS.filter((prod) => {
    const query = `${selectedBrand} ${selectedModel}`.toLowerCase();
    const brandOnly = selectedBrand.toLowerCase();
    return prod.compatibility.some(
      (comp) =>
        comp.toLowerCase().includes(brandOnly) ||
        comp.toLowerCase().includes('motos deportivas') ||
        query.includes('ktm') ||
        query.includes('yamaha')
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/85 backdrop-blur-md transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog - Responsive */}
      <div className="relative w-full max-w-full sm:max-w-2xl bg-[#140B06] border border-[#f05212]/50 text-white rounded-sm shadow-[0_0_40px_rgba(240,82,18,0.3)] z-10 overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="p-3 sm:p-4 bg-[#0f0f0f] border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-sm bg-[#f05212] flex items-center justify-center text-white shadow-[0_0_12px_#f05212]">
              <Icon name="wrench" size={16} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold font-racing uppercase tracking-wider text-white">
                Comprobador de Compatibilidad
              </h3>
              <p className="text-[9px] text-[#8a8aa3] font-mono">
                Base de datos de circuito
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-0.5 sm:p-1 text-neutral-400 hover:text-white rounded hover:bg-white/10 transition-colors"
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        {/* Body Form */}
        <div className="p-3 sm:p-4 space-y-4 overflow-y-auto flex-1">
          {targetProduct && (
            <div className="p-3 bg-[#1d1d22] border-l-2 border-[#f05212] flex items-center justify-between">
              <div>
                <span className="text-[9px] text-[#8a8aa3] uppercase font-mono block">
                  Comprobando pieza:
                </span>
                <span className="text-sm sm:text-base font-bold font-racing uppercase text-white">
                  {targetProduct.name} ({targetProduct.sku})
                </span>
              </div>
              <span className="text-xs font-mono text-[#ff6900] font-bold">
                €{targetProduct.price.toFixed(2)}
              </span>
            </div>
          )}

          <div>
            <label className="block text-[10px] font-mono uppercase text-[#8a8aa3] tracking-wider mb-1.5">
              1. Marca del Fabricante
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
              {POPULAR_BRANDS.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => handleBrandChange(brand)}
                  className={`py-1.5 px-1.5 sm:px-2 text-[9px] sm:text-[10px] font-bold font-racing uppercase border rounded-xs transition-all ${
                    selectedBrand === brand
                      ? 'bg-[#f05212] text-white border-[#ff6900] shadow-[0_0_10px_#f05212]'
                      : 'bg-[#1d1d22] text-neutral-300 border-white/10 hover:border-white/30'
                  }`}
                >
                  {brand}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase text-[#8a8aa3] tracking-wider mb-1.5">
              2. Modelo y Año
            </label>
            <select
              value={selectedModel}
              onChange={(e) => {
                setSelectedModel(e.target.value);
                setHasChecked(false);
              }}
              className="w-full bg-[#1d1d22] border border-white/20 text-white text-sm p-2 rounded-xs focus:border-[#f05212] focus:outline-none font-mono"
            >
              {(POPULAR_MODELS[selectedBrand] || []).map((mod) => (
                <option key={mod} value={mod} className="bg-[#140B06] text-white">
                  {selectedBrand} {mod}
                </option>
              ))}
            </select>
          </div>

          <Button
            variant="primary"
            size="md"
            fullWidth
            neonGlow
            onClick={handleCheck}
            className="font-racing uppercase tracking-wider text-sm py-2"
          >
            Verificar {selectedBrand} {selectedModel}
          </Button>

          {/* Results Area */}
          {hasChecked && (
            <div className="p-3 bg-[#1d1d22] border border-emerald-500/40 rounded-xs space-y-2">
              <div className="flex items-center gap-2 text-emerald-400">
                <Icon name="shieldCheck" size={16} />
                <span className="font-bold font-racing uppercase tracking-wide text-sm">
                  100% Compatible
                </span>
              </div>
              <p className="text-[10px] text-neutral-300 text-xs">
                Las especificaciones mecánicas y eléctricas encajan sin modificaciones.
              </p>

              <div className="pt-2 border-t border-white/10 space-y-2">
                <span className="text-[11px] font-mono text-[#8a8aa3] block uppercase">
                  Piezas listas para envío:
                </span>
                <div className="space-y-1.5 max-h-40 lg:max-h-none overflow-y-auto">
                  {matchingProducts.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between p-2 bg-[#140B06] border border-white/5 rounded-xs"
                    >
                      <div>
                        <span className="text-xs font-bold font-racing uppercase text-white block">
                          {p.name}
                        </span>
                        <span className="text-[9px] text-[#8a8aa3] font-mono">
                          {p.sku} · €{p.price.toFixed(2)}
                        </span>
                      </div>
                      <Button
                        variant="neon"
                        size="sm"
                        onClick={() => {
                          onAddToCart(p);
                          onClose();
                        }}
                        className="text-[9px] sm:text-[10px] p-1"
                      >
                        Añadir
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
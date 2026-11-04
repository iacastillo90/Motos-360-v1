import React from 'react';
import { Icon, IconName } from '../atoms/Icon';

export interface FeatureItemProps {
  icon: IconName;
  title: string;
  description: string;
  badge?: string;
}

export const FeatureItem: React.FC<FeatureItemProps> = ({
  icon,
  title,
  description,
  badge,
}) => {
  return (
    <div className="group relative p-6 bg-[#140B06] border border-white/5 hover:border-[#f05212]/40 rounded-sm transition-all duration-300 hover:shadow-[0_0_20px_rgba(240,82,18,0.15)] flex flex-col justify-between">
      <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-[#f05212]/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
      
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="w-10 h-10 rounded bg-[#1d1d22] border border-[#f05212]/20 flex items-center justify-center text-[#f05212] group-hover:text-[#ff6900] group-hover:border-[#f05212] group-hover:shadow-[0_0_12px_rgba(240,82,18,0.4)] transition-all">
            <Icon name={icon} size={20} />
          </div>
          {badge && (
            <span className="text-[11px] font-mono text-[#f05212] tracking-wider uppercase bg-[#f05212]/10 px-2 py-0.5 border border-[#f05212]/20 rounded-xs">
              {badge}
            </span>
          )}
        </div>

        <h3 className="text-lg font-bold text-white tracking-wide uppercase mb-2 font-racing group-hover:text-[#ff6900] transition-colors">
          {title}
        </h3>
        <p className="text-sm text-[#8a8aa3] leading-relaxed">
          {description}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-white/5 flex items-center gap-1.5 text-xs text-[#8a8aa3] font-mono">
        <span className="w-1.5 h-1.5 bg-[#f05212] rounded-full inline-block" />
        <span>Estándar FIM / Competición</span>
      </div>
    </div>
  );
};

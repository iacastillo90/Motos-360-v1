import React from 'react';

export interface NavLinkProps {
  href: string;
  label: string;
  active?: boolean;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

export const NavLink: React.FC<NavLinkProps> = ({ href, label, active = false, onClick }) => {
  return (
    <a
      href={href}
      onClick={onClick}
      className={`relative py-1 text-sm font-medium tracking-wide whitespace-nowrap shrink-0 transition-colors duration-200 group ${
        active ? 'text-[#ff6900]' : 'text-neutral-300 hover:text-white'
      }`}
    >
      <span>{label}</span>
      <span
        className={`absolute bottom-0 left-0 h-[2px] bg-[#f05212] transition-all duration-300 ${
          active ? 'w-full shadow-[0_0_8px_#f05212]' : 'w-0 group-hover:w-full group-hover:shadow-[0_0_8px_#f05212]'
        }`}
      />
    </a>
  );
};

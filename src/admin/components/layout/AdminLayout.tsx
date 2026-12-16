import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AdminSidebar } from './AdminSidebar';
import { AdminHeader } from './AdminHeader';
import { CommandPalette } from './CommandPalette';
import { PosModal } from '../sales/PosModal';

export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [posOpen, setPosOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#141414] font-cuerpo antialiased selection:bg-[#E8202A] selection:text-white">
      {/* Sidebar fixed */}
      <AdminSidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />

      {/* Main Content Area */}
      <div
        className={`transition-all duration-300 flex flex-col min-h-screen ${
          collapsed ? 'pl-20' : 'pl-64'
        }`}
      >
        <AdminHeader
          onOpenCommand={() => setCommandOpen(true)}
          onOpenPOS={() => setPosOpen(true)}
        />

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Global Command Palette (Ctrl+K) */}
      <CommandPalette
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        onOpenPOS={() => {
          setCommandOpen(false);
          setPosOpen(true);
        }}
      />

      {/* Pos Countertop Modal */}
      <PosModal isOpen={posOpen} onClose={() => setPosOpen(false)} />
    </div>
  );
}


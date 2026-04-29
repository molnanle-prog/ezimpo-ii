import React from 'react';
import { AlertCircle, X } from 'lucide-react';

interface ToolboxAlertModalProps {
  message: string;
  onClose: () => void;
}

export const ToolboxAlertModal: React.FC<ToolboxAlertModalProps> = ({ message, onClose }) => {
  if (!message) return null;

  return (
    <div className="fixed inset-0 z-[15000] flex items-center justify-center p-6 animate-in fade-in duration-300">
      {/* Backdrop with enhanced blur */}
      <div 
        className="absolute inset-0 bg-black/40 backdrop-blur-md" 
        onClick={onClose} 
      />
      
      {/* Modal Container */}
      <div className="relative w-full max-w-[420px] bg-zinc-900/90 border border-white/10 rounded-[2.5rem] shadow-[0_32px_80px_rgba(0,0,0,0.7)] overflow-hidden animate-in zoom-in-95 duration-300 backdrop-blur-2xl">
        
        {/* Aesthetic Background Decoration */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-500/10 blur-[80px] rounded-full pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-emerald-500/10 blur-[80px] rounded-full pointer-events-none" />

        <div className="relative z-10 px-8 pt-10 pb-8 flex flex-col items-center text-center">
          {/* Icon Section */}
          <div className="mb-6 relative group">
            <div className="absolute inset-0 bg-blue-500/20 blur-2xl rounded-full scale-150 animate-pulse" />
            <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-[0_15px_35px_rgba(59,130,246,0.4)] transform group-hover:scale-105 transition-transform duration-500">
              <AlertCircle size={40} className="text-white" strokeWidth={2.5} />
            </div>
          </div>

          {/* Title / Header */}
          <h2 className="text-[13px] font-black text-blue-400 uppercase tracking-[0.2em] mb-4 drop-shadow-[0_0_10px_rgba(96,165,250,0.5)]">
            System Notification
          </h2>

          {/* Message Body */}
          <div className="mb-8">
            <p className="text-[18px] font-black text-white leading-tight tracking-tight whitespace-pre-line">
              {message}
            </p>
          </div>

          {/* Action Button */}
          <button
            onClick={onClose}
            className="w-full h-14 bg-white hover:bg-zinc-200 text-zinc-900 font-black text-[15px] rounded-2xl shadow-[0_10px_25px_rgba(255,255,255,0.1)] transition-all active:scale-95 flex items-center justify-center group"
          >
            <span>확인했습니다</span>
          </button>
        </div>

        {/* Subtle Bottom Bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-blue-500 via-emerald-500 to-blue-500" />
      </div>
    </div>
  );
};

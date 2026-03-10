
import React from 'react';

interface SectionCardProps {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  className?: string;
  actions?: React.ReactNode;
}

export const SectionCard: React.FC<SectionCardProps> = ({ icon, title, children, className = '', actions }) => {
  return (
    <section className={`bg-zinc-800/50 p-[clamp(3px,0.5vh,8px)] rounded-lg border border-zinc-700/50 ${className}`}>
      <div className="flex items-center justify-between space-x-2 mb-[clamp(1px,0.4vh,6px)]">
        <div className="flex items-center space-x-2 text-sky-400">
          <div className="scale-[clamp(0.75,1vh,1)] origin-left">{icon}</div>
          <h3 className="text-[clamp(10px,1.1vh,13px)] font-bold uppercase tracking-tight">{title}</h3>
        </div>
        {actions && <div className="scale-[clamp(0.8,1vh,1)] origin-right">{actions}</div>}
      </div>
      <div className="flex flex-col gap-[clamp(1px,0.4vh,6px)]">
        {children}
      </div>
    </section>
  );
};

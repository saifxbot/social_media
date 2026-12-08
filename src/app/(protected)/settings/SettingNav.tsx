'use client';
import React, { useState } from 'react';
import { Bell, MessageSquare, ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import DrwerNotification from './DrwerNotification';

const SettingNav: React.FC = () => {
  const t = useTranslations('settings');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  return (
    <>
      <nav className="relative z-40 flex h-16 w-full items-center justify-between rounded-t-xl border-b border-border bg-card px-6">
        <div className="text-lg font-medium text-foreground">{t('title')}</div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => setIsDrawerOpen(true)}
            className="relative rounded-full border border-border p-2 text-foreground transition-colors hover:bg-muted">
            <Bell size={20} />
            <span className="absolute bottom-1.5 left-1.5 h-2 w-2 rounded-full border border-white bg-blue-400"></span>
          </button>

          <button className="relative rounded-full border border-border p-2 text-foreground transition-colors hover:bg-muted">
            <MessageSquare size={20} />
            <span className="absolute bottom-1.5 left-1.5 h-2 w-2 rounded-full border border-white bg-blue-400"></span>
          </button>

          <div className="ml-2 flex cursor-pointer items-center">
            <div className="relative">
              <img
                src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=100&h=100"
                alt="User"
                className="h-10 w-10 rounded-full border border-gray-200 object-cover"
              />
              <div className="absolute -bottom-1 -right-1 rounded-full border border-border bg-card">
                <ChevronDown size={14} className="text-muted-foreground" />
              </div>
            </div>
          </div>
        </div>
      </nav>
      <div>
        <DrwerNotification isDrawerOpen={isDrawerOpen} setIsDrawerOpen={setIsDrawerOpen} />
      </div>
    </>
  );
};

export default SettingNav;

// import React from 'react';
// import { Bell, MessageSquare, ChevronDown } from 'lucide-react';

// const SettingNav: React.FC = () => {
//   return (
//     <nav className="w-full h-16 px-6 flex items-center justify-between bg-gradient-to-r from-[#e0f0ff] via-[#fdf8f0] to-[#f5ede3] rounded-t-xl border-b border-gray-100">

//       <div className="text-gray-800 font-medium text-lg">
//         Settings
//       </div>

//       <div className="flex items-center gap-4">

//         <button className="relative p-2 rounded-full border border-black hover:bg-black/5 transition-colors">
//           <Bell size={20} className="text-gray-700" />
//           <span className="absolute bottom-1.5 left-1.5 w-2 h-2 bg-blue-400 border border-white rounded-full"></span>
//         </button>

//         <button className="relative p-2 rounded-full border border-black hover:bg-black/5 transition-colors">
//           <MessageSquare size={20} className="text-gray-700" />
//           <span className="absolute bottom-1.5 left-1.5 w-2 h-2 bg-blue-400 border border-white rounded-full"></span>
//         </button>

//         <div className="flex items-center cursor-pointer ml-2">
//           <div className="relative">
//             <img
//               src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=100&h=100"
//               alt="User"
//               className="w-10 h-10 rounded-full object-cover border border-gray-200"
//             />
//             <div className="absolute -bottom-1 -right-1 bg-white rounded-full border border-gray-200">
//               <ChevronDown size={14} className="text-gray-600" />
//             </div>
//           </div>
//         </div>

//       </div>
//     </nav>
//   );
// };

// export default SettingNav;

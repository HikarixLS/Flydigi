import React, { useEffect, useState } from 'react';
import { Activity, Music, Vibrate, Usb } from 'lucide-react';
import Header from './components/Header';
import TabDiagnostics from './components/TabDiagnostics';
import TabRhythmRumble from './components/TabRhythmRumble';
import TabManualRumble from './components/TabManualRumble';
import TabWebHid from './components/TabWebHid';
import {
  getActiveGamepad,
  resetGamepadVibration,
} from './utils/gamepadHelpers';

const TABS = [
  {
    id: 'diagnostics',
    label: 'Test Phần Cứng & Hall Effect',
    icon: Activity,
  },
  {
    id: 'rhythm',
    label: 'Rung Theo Nhịp Nhạc',
    icon: Music,
  },
  {
    id: 'manual',
    label: 'Test Motor Rung',
    icon: Vibrate,
  },
  {
    id: 'hid',
    label: 'Cấu Hình & WebHID Sniffer',
    icon: Usb,
  },
];

function extractGamepadMeta(gp) {
  if (!gp) return null;
  return {
    index: gp.index,
    id: gp.id,
    mapping: gp.mapping,
    hasVibration: Boolean(
      gp.vibrationActuator &&
        typeof gp.vibrationActuator.playEffect === 'function'
    ),
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState('diagnostics');
  const [connectedGamepad, setConnectedGamepad] = useState(() =>
    extractGamepadMeta(getActiveGamepad())
  );

  // Theo dõi sự kiện kết nối / ngắt kết nối tay cầm (chỉ cập nhật state rời rạc)
  useEffect(() => {
    const syncGamepad = () => {
      const gp = getActiveGamepad();
      setConnectedGamepad((prev) => {
        if (!gp) return prev ? null : prev;
        if (
          prev &&
          prev.index === gp.index &&
          prev.id === gp.id &&
          prev.hasVibration ===
            Boolean(gp.vibrationActuator?.playEffect)
        ) {
          return prev;
        }
        return extractGamepadMeta(gp);
      });
    };

    const handleConnected = (e) => {
      setConnectedGamepad(extractGamepadMeta(e.gamepad));
    };

    const handleDisconnected = () => {
      const next = getActiveGamepad();
      setConnectedGamepad(extractGamepadMeta(next));
    };

    window.addEventListener('gamepadconnected', handleConnected);
    window.addEventListener('gamepaddisconnected', handleDisconnected);

    // Kiểm tra định kỳ nhẹ (500ms) để nhận diện tay cầm đã cắm sẵn trước khi mở tab
    const pollTimer = setInterval(syncGamepad, 500);

    return () => {
      window.removeEventListener('gamepadconnected', handleConnected);
      window.removeEventListener('gamepaddisconnected', handleDisconnected);
      clearInterval(pollTimer);
    };
  }, []);

  const handleTabChange = (tabId) => {
    if (tabId === activeTab) return;
    // Ngắt rung hoàn toàn khi chuyển đổi giữa các chế độ
    resetGamepadVibration(connectedGamepad?.index ?? null);
    setActiveTab(tabId);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0E14] text-slate-100">
      <Header connectedGamepad={connectedGamepad} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {/* Thanh điều hướng 4 Tabs */}
        <nav
          aria-label="Phân hệ chức năng"
          className="mb-6 grid grid-cols-2 gap-2 rounded-2xl border border-[#232B38] bg-[#151A23] p-1.5 lg:grid-cols-4"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  isActive
                    ? 'bg-[#D9B382] text-[#0B0E14] shadow-[0_0_20px_rgba(217,179,130,0.22)]'
                    : 'text-slate-400 hover:bg-[#1B2230] hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Nội dung Tab đang chọn */}
        {activeTab === 'diagnostics' && (
          <TabDiagnostics gamepadIndex={connectedGamepad?.index ?? null} />
        )}
        {activeTab === 'rhythm' && (
          <TabRhythmRumble gamepadIndex={connectedGamepad?.index ?? null} />
        )}
        {activeTab === 'manual' && (
          <TabManualRumble
            gamepadIndex={connectedGamepad?.index ?? null}
            hasGamepad={Boolean(connectedGamepad)}
          />
        )}
        {activeTab === 'hid' && <TabWebHid />}
      </main>

      <footer className="border-t border-[#232B38] bg-[#0B0E14] py-4 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          Flydigi Dune Fox Diagnostic Suite • Hall Effect (0% / 5% Deadzone) • Cò 255
          mức • USB-C 500Hz / 2.4GHz 400Hz / BT 125Hz • Asymmetric Dual-Rumble
        </div>
      </footer>
    </div>
  );
}

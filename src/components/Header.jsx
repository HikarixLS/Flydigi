import React from 'react';
import { Gamepad2, Vibrate, Zap, AlertCircle } from 'lucide-react';
import { getActiveGamepad, triggerDualRumble } from '../utils/gamepadHelpers';

/**
 * Header cố định hiển thị trạng thái kết nối tay cầm Flydigi Dune Fox,
 * hỗ trợ rung và nút Test nhanh.
 */
export default function Header({ connectedGamepad }) {
  const handleQuickTest = () => {
    const gp = getActiveGamepad(connectedGamepad?.index ?? null);
    if (!gp) return;
    triggerDualRumble(gp, {
      duration: 260,
      strongMagnitude: 0.75,
      weakMagnitude: 0.75,
    });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#232B38] bg-[#0B0E14]/90 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Logo & Tên ứng dụng */}
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#D9B382]/40 bg-[#151A23] text-[#D9B382] shadow-[0_0_16px_rgba(217,179,130,0.15)]">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-100 sm:text-lg">
                  FLYDIGI <span className="text-[#D9B382]">DUNE FOX</span>
                </h1>
                <span className="hidden rounded border border-[#D9B382]/30 bg-[#D9B382]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#D9B382] sm:inline-block">
                  Diagnostic Suite
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Kiểm tra Hall Effect • Đồng bộ rung theo nhạc • WebHID Sniffer
              </p>
            </div>
          </div>

          {/* Trạng thái tay cầm & Nút Rung thử */}
          <div className="flex flex-wrap items-center gap-2.5">
            {connectedGamepad ? (
              <>
                <div className="flex items-center gap-2.5 rounded-lg border border-[#232B38] bg-[#151A23] px-3 py-1.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  </span>
                  <div className="max-w-[210px] sm:max-w-[300px]">
                    <div
                      className="truncate font-mono text-xs font-semibold text-slate-100"
                      title={connectedGamepad.id}
                    >
                      {connectedGamepad.id}
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span
                        className={
                          connectedGamepad.hasVibration
                            ? 'text-emerald-400'
                            : 'text-amber-400'
                        }
                      >
                        {connectedGamepad.hasVibration
                          ? 'Hỗ trợ Dual-Rumble'
                          : 'Không có vibrationActuator'}
                      </span>
                      <span className="text-slate-600">•</span>
                      <span className="font-mono text-slate-400">
                        Slot #{connectedGamepad.index}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleQuickTest}
                  disabled={!connectedGamepad.hasVibration}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9B382]/50 bg-[#D9B382]/15 px-3 py-2 text-xs font-semibold text-[#D9B382] transition hover:bg-[#D9B382]/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Vibrate className="h-4 w-4" />
                  <span>Rung thử (Test)</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-amber-300">
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="text-xs font-medium">Chưa nhận diện tay cầm</span>
              </div>
            )}
          </div>
        </div>

        {/* Hộp hướng dẫn ngắn khi chưa nhận diện tay cầm */}
        {!connectedGamepad && (
          <div className="mt-2.5 flex items-center gap-2.5 rounded-lg border border-[#D9B382]/30 bg-[#151A23] px-3.5 py-2 text-xs text-slate-300">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#D9B382]" />
            <span>
              Cắm tay cầm (chế độ X-Input qua cáp USB hoặc Receiver 2.4GHz) và bấm một
              nút bất kỳ trên tay cầm để kích hoạt
            </span>
            <Zap className="ml-auto hidden h-3.5 w-3.5 shrink-0 text-[#D9B382]/70 sm:block" />
          </div>
        )}
      </div>
    </header>
  );
}

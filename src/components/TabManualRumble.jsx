import React, { useEffect, useRef, useState } from 'react';
import { Vibrate, Waves, Square, Clock, AlertTriangle } from 'lucide-react';
import {
  getActiveGamepad,
  triggerDualRumble,
  resetGamepadVibration,
} from '../utils/gamepadHelpers';

export default function TabManualRumble({ gamepadIndex, hasGamepad }) {
  const [strongPct, setStrongPct] = useState(75);
  const [weakPct, setWeakPct] = useState(75);
  const [durationMs, setDurationMs] = useState(600);
  const [activePattern, setActivePattern] = useState('');

  const pulseTimersRef = useRef([]);

  const clearPulseTimers = () => {
    pulseTimersRef.current.forEach((id) => clearTimeout(id));
    pulseTimersRef.current = [];
  };

  // Dọn dẹp toàn bộ timer & dừng rung khi rời tab
  useEffect(() => {
    return () => {
      clearPulseTimers();
      resetGamepadVibration(gamepadIndex);
    };
  }, [gamepadIndex]);

  const stopAllRumble = () => {
    clearPulseTimers();
    setActivePattern('');
    resetGamepadVibration(gamepadIndex);
  };

  const runRumble = (strong, weak, label) => {
    clearPulseTimers();
    const gp = getActiveGamepad(gamepadIndex);
    if (!gp) return;

    setActivePattern(label);
    triggerDualRumble(gp, {
      startDelay: 0,
      duration: durationMs,
      strongMagnitude: strong / 100,
      weakMagnitude: weak / 100,
    });

    const timer = setTimeout(() => {
      setActivePattern('');
    }, durationMs);
    pulseTimersRef.current.push(timer);
  };

  /**
   * Chạy chuỗi xung nhịp bất đối xứng (Pulse Pattern)
   * kết hợp nhịp trống trầm motor trái và tiếng tách sắc nét motor phải.
   */
  const runPulsePattern = () => {
    clearPulseTimers();
    const gp = getActiveGamepad(gamepadIndex);
    if (!gp) return;

    setActivePattern('Kiểu Xung Nhịp (Pulse Pattern)');
    const steps = [
      { delay: 0, dur: 120, strong: strongPct / 100, weak: 0 },
      { delay: 180, dur: 90, strong: 0, weak: weakPct / 100 },
      { delay: 320, dur: 140, strong: strongPct / 100, weak: weakPct / 100 },
      { delay: 560, dur: 100, strong: strongPct / 100, weak: 0 },
      { delay: 720, dur: 90, strong: 0, weak: weakPct / 100 },
      { delay: 880, dur: 220, strong: strongPct / 100, weak: weakPct / 100 },
    ];

    steps.forEach((step) => {
      const id = setTimeout(() => {
        const currentGp = getActiveGamepad(gamepadIndex);
        if (currentGp) {
          triggerDualRumble(currentGp, {
            startDelay: 0,
            duration: step.dur,
            strongMagnitude: step.strong,
            weakMagnitude: step.weak,
          });
        }
      }, step.delay);
      pulseTimersRef.current.push(id);
    });

    const endTimer = setTimeout(() => {
      setActivePattern('');
    }, 1150);
    pulseTimersRef.current.push(endTimer);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Vibrate className="h-5 w-5 text-[#D9B382]" />
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Kiểm tra độc lập 2 Motor Rung (Asymmetric Dual-Rumble)
              </h2>
              <p className="text-xs text-slate-400">
                Motor trái tạo lực rung nặng tần số thấp; Motor phải tạo xung rung nhẹ tần
                số cao
              </p>
            </div>
          </div>

          {activePattern && (
            <span className="rounded-full border border-[#D9B382]/40 bg-[#D9B382]/15 px-3 py-1 font-mono text-xs font-semibold text-[#D9B382]">
              Đang chạy: {activePattern}
            </span>
          )}
        </div>

        {!hasGamepad && (
          <div className="mb-5 flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Chưa phát hiện tay cầm. Hãy kết nối Flydigi Dune Fox và bấm một nút bất kỳ
              để kích hoạt.
            </span>
          </div>
        )}

        {/* 3 Thanh trượt thông số */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/70 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Motor Trái / Nặng (Strong)
              </span>
              <span className="font-mono font-bold text-[#D9B382]">{strongPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={strongPct}
              onChange={(e) => setStrongPct(Number(e.target.value))}
              className="dune-slider w-full"
            />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-slate-500">
              <span>0%</span>
              <span>Tần số thấp</span>
              <span>100%</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/70 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Motor Phải / Nhẹ (Weak)
              </span>
              <span className="font-mono font-bold text-sky-400">{weakPct}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={weakPct}
              onChange={(e) => setWeakPct(Number(e.target.value))}
              className="dune-slider w-full"
            />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-slate-500">
              <span>0%</span>
              <span>Tần số cao</span>
              <span>100%</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/70 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                Thời gian rung (Duration)
              </span>
              <span className="font-mono font-bold text-slate-100">{durationMs} ms</span>
            </div>
            <input
              type="range"
              min={100}
              max={3000}
              step={50}
              value={durationMs}
              onChange={(e) => setDurationMs(Number(e.target.value))}
              className="dune-slider w-full"
            />
            <div className="mt-2 flex justify-between font-mono text-[10px] text-slate-500">
              <span>100ms</span>
              <span>1500ms</span>
              <span>3000ms</span>
            </div>
          </div>
        </div>

        {/* Các nút kích hoạt nhanh */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!hasGamepad}
            onClick={() => runRumble(strongPct, 0, 'Motor Trái (Strong)')}
            className="inline-flex items-center gap-2 rounded-xl border border-[#D9B382]/50 bg-[#D9B382]/15 px-4 py-2.5 text-xs font-semibold text-[#D9B382] transition hover:bg-[#D9B382]/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Vibrate className="h-4 w-4" />
            <span>Test Motor Trái</span>
          </button>

          <button
            type="button"
            disabled={!hasGamepad}
            onClick={() => runRumble(0, weakPct, 'Motor Phải (Weak)')}
            className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-xs font-semibold text-sky-300 transition hover:bg-sky-500/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Vibrate className="h-4 w-4" />
            <span>Test Motor Phải</span>
          </button>

          <button
            type="button"
            disabled={!hasGamepad}
            onClick={() => runRumble(strongPct, weakPct, 'Cả Hai Motor')}
            className="inline-flex items-center gap-2 rounded-xl bg-[#D9B382] px-4 py-2.5 text-xs font-bold text-[#0B0E14] transition hover:bg-[#E8C99B] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Vibrate className="h-4 w-4" />
            <span>Test Cả Hai</span>
          </button>

          <button
            type="button"
            disabled={!hasGamepad}
            onClick={runPulsePattern}
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Waves className="h-4 w-4" />
            <span>Kiểu Xung Nhịp (Pulse Pattern)</span>
          </button>

          <button
            type="button"
            disabled={!hasGamepad}
            onClick={stopAllRumble}
            className="ml-auto inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Square className="h-3.5 w-3.5" />
            <span>Dừng Rung</span>
          </button>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef } from 'react';
import { RotateCcw, Activity, Crosshair, Gauge } from 'lucide-react';
import DuneFoxSvg from './DuneFoxSvg';
import { getActiveGamepad } from '../utils/gamepadHelpers';

const BUTTON_ACTIVE_COLORS = {
  0: '#22C55E', // A
  1: '#EF4444', // B
  2: '#3B82F6', // X
  3: '#EAB308', // Y
  4: '#D9B382', // LB
  5: '#D9B382', // RB
  8: '#D9B382', // View
  9: '#D9B382', // Menu
  10: '#D9B382', // L3
  11: '#D9B382', // R3
  12: '#D9B382', // D-Up
  13: '#D9B382', // D-Down
  14: '#D9B382', // D-Left
  15: '#D9B382', // D-Right
  16: '#D9B382', // Home
};

/**
 * Vẽ đồ thị Hall Effect Joystick & vết di chuyển độ tròn trên Canvas độ phân giải cao.
 */
function drawStickCanvas(canvas, x, y, tracePoints, sectorMax) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;
  const radius = Math.min(w, h) * 0.41;

  ctx.clearRect(0, 0, w, h);

  // Nền vùng tròn
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#0D1118';
  ctx.fill();

  // Tô 16 góc phần tư đã lấy mẫu độ tròn
  for (let i = 0; i < 16; i++) {
    const rMax = sectorMax[i];
    if (rMax > 0.25) {
      const a0 = -Math.PI + (i * Math.PI * 2) / 16;
      const a1 = -Math.PI + ((i + 1) * Math.PI * 2) / 16;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, Math.min(rMax, 1.15) * radius, a0, a1);
      ctx.closePath();
      const err = Math.abs(rMax - 1.0);
      ctx.fillStyle =
        err <= 0.05
          ? 'rgba(16, 185, 129, 0.14)'
          : err <= 0.12
            ? 'rgba(217, 179, 130, 0.16)'
            : 'rgba(239, 68, 68, 0.16)';
      ctx.fill();
    }
  }

  // Vòng giới hạn ngoài r = 1.0
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5 * dpr;
  ctx.stroke();

  // Vòng tham chiếu Deadzone 5%
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.05, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(217, 179, 130, 0.35)';
  ctx.lineWidth = 1 * dpr;
  ctx.stroke();

  // Vòng tham chiếu 50%
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
  ctx.setLineDash([4 * dpr, 4 * dpr]);
  ctx.strokeStyle = '#1E293B';
  ctx.stroke();
  ctx.setLineDash([]);

  // Tâm chữ thập
  ctx.beginPath();
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx, cy + radius);
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1 * dpr;
  ctx.stroke();

  // Vẽ đường vết di chuyển (trace path)
  if (tracePoints.length > 1) {
    ctx.beginPath();
    for (let i = 0; i < tracePoints.length; i++) {
      const px = cx + tracePoints[i].x * radius;
      const py = cy + tracePoints[i].y * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(217, 179, 130, 0.72)';
    ctx.lineWidth = 1.6 * dpr;
    ctx.stroke();
  }

  // Đường vector từ tâm đến vị trí cần hiện tại
  const dotX = cx + x * radius;
  const dotY = cy + y * radius;

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(dotX, dotY);
  ctx.strokeStyle = 'rgba(217, 179, 130, 0.5)';
  ctx.lineWidth = 1.5 * dpr;
  ctx.stroke();

  // Điểm vị trí cần trực tiếp
  ctx.beginPath();
  ctx.arc(dotX, dotY, 6 * dpr, 0, Math.PI * 2);
  ctx.fillStyle = '#D9B382';
  ctx.fill();
  ctx.strokeStyle = '#0B0E14';
  ctx.lineWidth = 2 * dpr;
  ctx.stroke();
}

/**
 * Tính sai số độ tròn (%) dựa trên bán kính tối đa của 16 góc phần tư.
 */
function calculateCircularityError(sectorMax) {
  let sumErr = 0;
  let count = 0;
  for (let i = 0; i < 16; i++) {
    if (sectorMax[i] > 0.4) {
      sumErr += Math.abs(sectorMax[i] - 1.0);
      count++;
    }
  }
  if (count === 0) return { errorPct: null, sectorsCount: 0 };
  return {
    errorPct: (sumErr / count) * 100,
    sectorsCount: count,
  };
}

export default function TabDiagnostics({ gamepadIndex }) {
  // Refs cho SVG trực quan
  const svgRefs = useRef({
    buttons: {},
    ltFill: null,
    rtFill: null,
    leftStickKnob: null,
    rightStickKnob: null,
  });

  // Refs cho Canvas & chỉ số Joystick (Zero-Lag, không dùng useState)
  const leftCanvasRef = useRef(null);
  const rightCanvasRef = useRef(null);
  const leftXRef = useRef(null);
  const leftYRef = useRef(null);
  const leftErrRef = useRef(null);
  const rightXRef = useRef(null);
  const rightYRef = useRef(null);
  const rightErrRef = useRef(null);

  // Dữ liệu vết & 16 góc phần tư lưu trong ref
  const stickDataRef = useRef({
    left: { trace: [], sectors: new Float32Array(16), lastX: 0, lastY: 0 },
    right: { trace: [], sectors: new Float32Array(16), lastX: 0, lastY: 0 },
  });

  // Refs cho cò LT / RT 255 mức
  const ltBarRef = useRef(null);
  const ltRawRef = useRef(null);
  const ltPctRef = useRef(null);
  const rtBarRef = useRef(null);
  const rtRawRef = useRef(null);
  const rtPctRef = useRef(null);

  // Refs cho Polling Rate & độ trễ
  const hzRef = useRef(null);
  const msRef = useRef(null);
  const modeHintRef = useRef(null);
  const pollingStateRef = useRef({
    lastTimestamp: -1,
    lastPerfTime: 0,
    lastSnapshot: '',
    intervals: [],
    lastUiUpdate: 0,
  });

  const handleResetTrace = () => {
    stickDataRef.current.left = {
      trace: [],
      sectors: new Float32Array(16),
      lastX: 0,
      lastY: 0,
    };
    stickDataRef.current.right = {
      trace: [],
      sectors: new Float32Array(16),
      lastX: 0,
      lastY: 0,
    };
    if (leftErrRef.current) leftErrRef.current.textContent = '--% (0/16)';
    if (rightErrRef.current) rightErrRef.current.textContent = '--% (0/16)';
  };

  useEffect(() => {
    let rafId = null;

    const updateStick = (key, x, y, canvas, xEl, yEl, errEl) => {
      const store = stickDataRef.current[key];
      const mag = Math.hypot(x, y);

      // Ghi nhận vết khi cần di chuyển đủ xa hoặc ở vùng rìa ngoài
      const dist = Math.hypot(x - store.lastX, y - store.lastY);
      if (mag > 0.25 && dist > 0.015) {
        store.trace.push({ x, y });
        if (store.trace.length > 500) {
          store.trace.shift();
        }
        store.lastX = x;
        store.lastY = y;
      }

      // Lấy mẫu bán kính tối đa trên 16 góc phần tư
      if (mag > 0.4) {
        const angle = Math.atan2(y, x); // -PI..PI
        const sector = Math.floor(((angle + Math.PI) / (2 * Math.PI)) * 16) % 16;
        if (mag > store.sectors[sector]) {
          store.sectors[sector] = mag;
        }
      }

      drawStickCanvas(canvas, x, y, store.trace, store.sectors);

      if (xEl) xEl.textContent = x.toFixed(4);
      if (yEl) yEl.textContent = y.toFixed(4);
      if (errEl) {
        const { errorPct, sectorsCount } = calculateCircularityError(store.sectors);
        errEl.textContent =
          errorPct === null
            ? '--% (0/16)'
            : `${errorPct.toFixed(2)}% (${sectorsCount}/16)`;
      }
    };

    const loop = (now) => {
      const gp = getActiveGamepad(gamepadIndex);

      if (gp) {
        // 1. Cập nhật SVG nút bấm trực tiếp qua DOM ref
        const buttons = gp.buttons || [];
        for (let idx = 0; idx < buttons.length; idx++) {
          const el = svgRefs.current.buttons[idx];
          if (!el) continue;
          const pressed = Boolean(buttons[idx]?.pressed);
          if (pressed) {
            const activeColor = BUTTON_ACTIVE_COLORS[idx] || '#D9B382';
            el.setAttribute('fill', activeColor);
            el.setAttribute('filter', 'url(#duneGlow)');
          } else {
            el.setAttribute('fill', idx >= 12 && idx <= 15 ? '#1D2432' : '#1B2230');
            el.removeAttribute('filter');
          }
        }

        // 2. Cập nhật cần Analog & Circularity Canvas
        const lx = gp.axes[0] ?? 0;
        const ly = gp.axes[1] ?? 0;
        const rx = gp.axes[2] ?? 0;
        const ry = gp.axes[3] ?? 0;

        if (svgRefs.current.leftStickKnob) {
          svgRefs.current.leftStickKnob.style.transform = `translate(${lx * 14}px, ${ly * 14}px)`;
        }
        if (svgRefs.current.rightStickKnob) {
          svgRefs.current.rightStickKnob.style.transform = `translate(${rx * 14}px, ${ry * 14}px)`;
        }

        updateStick(
          'left',
          lx,
          ly,
          leftCanvasRef.current,
          leftXRef.current,
          leftYRef.current,
          leftErrRef.current
        );
        updateStick(
          'right',
          rx,
          ry,
          rightCanvasRef.current,
          rightXRef.current,
          rightYRef.current,
          rightErrRef.current
        );

        // 3. Cập nhật cò tuyến tính Hall Effect LT / RT (0-255)
        const ltVal = Math.max(0, Math.min(1, buttons[6]?.value ?? 0));
        const rtVal = Math.max(0, Math.min(1, buttons[7]?.value ?? 0));

        if (svgRefs.current.ltFill) {
          svgRefs.current.ltFill.setAttribute('opacity', String(ltVal));
        }
        if (svgRefs.current.rtFill) {
          svgRefs.current.rtFill.setAttribute('opacity', String(rtVal));
        }

        if (ltBarRef.current) ltBarRef.current.style.width = `${(ltVal * 100).toFixed(1)}%`;
        if (ltRawRef.current) ltRawRef.current.textContent = `${Math.round(ltVal * 255)} / 255`;
        if (ltPctRef.current) ltPctRef.current.textContent = `${(ltVal * 100).toFixed(1)}%`;

        if (rtBarRef.current) rtBarRef.current.style.width = `${(rtVal * 100).toFixed(1)}%`;
        if (rtRawRef.current) rtRawRef.current.textContent = `${Math.round(rtVal * 255)} / 255`;
        if (rtPctRef.current) rtPctRef.current.textContent = `${(rtVal * 100).toFixed(1)}%`;

        // 4. Đo Polling Rate & độ trễ đầu vào trực tiếp bằng performance.now()
        const pState = pollingStateRef.current;
        const snapshot = `${lx.toFixed(4)},${ly.toFixed(4)},${rx.toFixed(4)},${ry.toFixed(4)},${ltVal.toFixed(3)},${rtVal.toFixed(3)},${buttons.map((b) => (b.pressed ? '1' : '0')).join('')}`;

        const stateChanged =
          (gp.timestamp && gp.timestamp !== pState.lastTimestamp) ||
          snapshot !== pState.lastSnapshot;

        if (stateChanged) {
          if (pState.lastPerfTime > 0) {
            const delta = now - pState.lastPerfTime;
            // Lọc khoảng hợp lệ (0.5ms - 100ms) để tránh nhiễu khi tay cầm đứng yên
            if (delta >= 0.5 && delta <= 100) {
              pState.intervals.push(delta);
              if (pState.intervals.length > 32) {
                pState.intervals.shift();
              }
            }
          }
          pState.lastPerfTime = now;
          pState.lastTimestamp = gp.timestamp;
          pState.lastSnapshot = snapshot;
        }

        // Cập nhật text Polling Rate mỗi ~120ms để số dễ đọc nhưng không gây lag
        if (now - pState.lastUiUpdate > 120) {
          pState.lastUiUpdate = now;
          if (pState.intervals.length >= 3) {
            const avgMs =
              pState.intervals.reduce((acc, v) => acc + v, 0) / pState.intervals.length;
            const hz = 1000 / avgMs;
            if (hzRef.current) hzRef.current.textContent = `${Math.round(hz)} Hz`;
            if (msRef.current) msRef.current.textContent = `${avgMs.toFixed(2)} ms`;
            if (modeHintRef.current) {
              if (hz >= 440) {
                modeHintRef.current.textContent = 'USB-C Có dây (~500Hz)';
              } else if (hz >= 280) {
                modeHintRef.current.textContent = 'Dongle 2.4GHz (~400Hz)';
              } else if (hz >= 80) {
                modeHintRef.current.textContent = 'Bluetooth 5.3 / Giới hạn VSync';
              } else {
                modeHintRef.current.textContent = 'Đang đo (hãy xoay cần liên tục)';
              }
            }
          }
        }
      } else {
        // Vẽ trạng thái nghỉ khi chưa có tay cầm
        drawStickCanvas(
          leftCanvasRef.current,
          0,
          0,
          stickDataRef.current.left.trace,
          stickDataRef.current.left.sectors
        );
        drawStickCanvas(
          rightCanvasRef.current,
          0,
          0,
          stickDataRef.current.right.trace,
          stickDataRef.current.right.sectors
        );
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [gamepadIndex]);

  return (
    <div className="space-y-6">
      {/* Hàng 1: Sơ đồ SVG trực quan + Thước đo Cò 255 mức & Polling Rate */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Live Visualizer */}
        <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#D9B382]" />
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Mô phỏng Flydigi Dune Fox trực quan
              </h2>
            </div>
            <span className="rounded bg-[#0B0E14] px-2 py-0.5 font-mono text-[11px] text-slate-400">
              Zero-Lag DOM Ref
            </span>
          </div>
          <DuneFoxSvg svgRefs={svgRefs} />
        </div>

        {/* Cò Hall Effect 255 mức & Polling Rate */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          {/* Cò LT / RT */}
          <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-[#D9B382]" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  Cò Hall Effect (255 mức áp lực)
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#D9B382]">0 – 255</span>
            </div>

            <div className="space-y-4">
              {/* LT */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">Cò Trái (LT)</span>
                  <div className="flex items-center gap-3 font-mono">
                    <span ref={ltRawRef} className="text-[#D9B382]">
                      0 / 255
                    </span>
                    <span ref={ltPctRef} className="w-14 text-right text-slate-400">
                      0.0%
                    </span>
                  </div>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full border border-[#232B38] bg-[#0B0E14]">
                  <div
                    ref={ltBarRef}
                    style={{ width: '0%' }}
                    className="h-full rounded-full bg-gradient-to-r from-[#A68459] to-[#D9B382]"
                  />
                </div>
              </div>

              {/* RT */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">Cò Phải (RT)</span>
                  <div className="flex items-center gap-3 font-mono">
                    <span ref={rtRawRef} className="text-[#D9B382]">
                      0 / 255
                    </span>
                    <span ref={rtPctRef} className="w-14 text-right text-slate-400">
                      0.0%
                    </span>
                  </div>
                </div>
                <div className="h-3.5 w-full overflow-hidden rounded-full border border-[#232B38] bg-[#0B0E14]">
                  <div
                    ref={rtBarRef}
                    style={{ width: '0%' }}
                    className="h-full rounded-full bg-gradient-to-r from-[#A68459] to-[#D9B382]"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Đo Polling Rate & Độ trễ */}
          <div className="flex-1 rounded-2xl border border-[#232B38] bg-[#151A23] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#D9B382]" />
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                  Polling Rate & Độ trễ đầu vào
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#232B38] bg-[#0B0E14] p-3.5">
                <div className="text-[11px] text-slate-400">Tần số quét thực tế</div>
                <div
                  ref={hzRef}
                  className="mt-1 font-mono text-2xl font-bold text-[#D9B382]"
                >
                  -- Hz
                </div>
              </div>
              <div className="rounded-xl border border-[#232B38] bg-[#0B0E14] p-3.5">
                <div className="text-[11px] text-slate-400">Chu kỳ phản hồi</div>
                <div
                  ref={msRef}
                  className="mt-1 font-mono text-2xl font-bold text-slate-100"
                >
                  -- ms
                </div>
              </div>
            </div>

            <div className="mt-3 rounded-lg border border-[#232B38] bg-[#0B0E14]/70 px-3 py-2 text-xs">
              <span className="text-slate-400">Nhận định kết nối: </span>
              <span ref={modeHintRef} className="font-mono font-medium text-emerald-400">
                Xoay cần analog liên tục để đo...
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-400">
              <span className="rounded border border-[#232B38] bg-[#0B0E14] px-2 py-0.5 font-mono">
                USB-C: 500Hz (2ms)
              </span>
              <span className="rounded border border-[#232B38] bg-[#0B0E14] px-2 py-0.5 font-mono">
                2.4GHz: 400Hz (2.5ms)
              </span>
              <span className="rounded border border-[#232B38] bg-[#0B0E14] px-2 py-0.5 font-mono">
                BT 5.3: 125Hz (8ms)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Hàng 2: Đồ thị Joystick Hall Effect & Đo độ lệch tròn */}
      <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Crosshair className="h-4 w-4 text-[#D9B382]" />
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Kiểm tra Joystick Hall Effect & Sai số độ tròn (Circularity Test)
              </h2>
              <p className="text-xs text-slate-400">
                Xoay hết vòng ngoài cần gạt để lấy mẫu 16 góc phần tư và đánh giá sai số
                hiệu chuẩn
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetTrace}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E384B] bg-[#0B0E14] px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#D9B382]/60 hover:text-[#D9B382] active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Đặt lại vết & độ tròn (Reset Trace)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Left Stick */}
          <div className="flex flex-col items-center rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex w-full items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Left Stick (Cần Trái)
              </span>
              <span className="font-mono text-xs text-slate-400">
                Sai số tròn:{' '}
                <strong ref={leftErrRef} className="text-[#D9B382]">
                  --% (0/16)
                </strong>
              </span>
            </div>
            <canvas
              ref={leftCanvasRef}
              className="h-64 w-64 sm:h-72 sm:w-72"
            />
            <div className="mt-3 grid w-full grid-cols-2 gap-3 font-mono text-xs">
              <div className="flex items-center justify-between rounded-lg border border-[#232B38] bg-[#151A23] px-3 py-2">
                <span className="text-slate-400">Trục X</span>
                <span ref={leftXRef} className="font-semibold text-slate-100">
                  0.0000
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[#232B38] bg-[#151A23] px-3 py-2">
                <span className="text-slate-400">Trục Y</span>
                <span ref={leftYRef} className="font-semibold text-slate-100">
                  0.0000
                </span>
              </div>
            </div>
          </div>

          {/* Right Stick */}
          <div className="flex flex-col items-center rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex w-full items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Right Stick (Cần Phải)
              </span>
              <span className="font-mono text-xs text-slate-400">
                Sai số tròn:{' '}
                <strong ref={rightErrRef} className="text-[#D9B382]">
                  --% (0/16)
                </strong>
              </span>
            </div>
            <canvas
              ref={rightCanvasRef}
              className="h-64 w-64 sm:h-72 sm:w-72"
            />
            <div className="mt-3 grid w-full grid-cols-2 gap-3 font-mono text-xs">
              <div className="flex items-center justify-between rounded-lg border border-[#232B38] bg-[#151A23] px-3 py-2">
                <span className="text-slate-400">Trục X</span>
                <span ref={rightXRef} className="font-semibold text-slate-100">
                  0.0000
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[#232B38] bg-[#151A23] px-3 py-2">
                <span className="text-slate-400">Trục Y</span>
                <span ref={rightYRef} className="font-semibold text-slate-100">
                  0.0000
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

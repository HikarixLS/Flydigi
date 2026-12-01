import React, { useEffect, useRef, useState } from 'react';
import {
  Usb,
  Send,
  Pause,
  Play,
  Trash2,
  Download,
  Plus,
  Edit3,
  Check,
  X,
  RotateCcw,
  ShieldAlert,
  Terminal,
} from 'lucide-react';

const STORAGE_KEY = 'flydigi_dunefox_hid_presets_v1';

const DEFAULT_PRESETS = [
  {
    id: 'dz-0',
    name: 'Deadzone 0%',
    reportId: '05',
    hexBytes: '5A 00 01 00',
    padSize: 32,
  },
  {
    id: 'dz-5',
    name: 'Deadzone 5%',
    reportId: '05',
    hexBytes: '5A 00 01 05',
    padSize: 32,
  },
  {
    id: 'rumble-high',
    name: 'Rumble High',
    reportId: '05',
    hexBytes: '5A 02 FF FF',
    padSize: 32,
  },
  {
    id: 'rumble-off',
    name: 'Rumble Off',
    reportId: '05',
    hexBytes: '5A 02 00 00',
    padSize: 32,
  },
  {
    id: 'custom',
    name: 'Custom Payload',
    reportId: '05',
    hexBytes: '5A A5 00 01 02 03',
    padSize: 64,
  },
];

function toHex(num, pad = 2) {
  return Number(num).toString(16).toUpperCase().padStart(pad, '0');
}

/**
 * Chuyển chuỗi hex (ví dụ "5A 00 FF") thành Uint8Array được đệm 0 tới padSize (32 hoặc 64 byte).
 */
function parseHexPayload(hexString, padSize = 32) {
  const cleaned = hexString
    .replace(/0x/gi, '')
    .replace(/[^0-9a-fA-F]/g, ' ')
    .trim();
  const tokens = cleaned ? cleaned.split(/\s+/) : [];
  const bytes = [];

  for (const tok of tokens) {
    if (tok.length <= 2) {
      bytes.push(parseInt(tok, 16) & 0xff);
    } else {
      for (let i = 0; i < tok.length; i += 2) {
        bytes.push(parseInt(tok.slice(i, i + 2), 16) & 0xff);
      }
    }
  }

  const targetLen = Math.max(padSize, bytes.length);
  const out = new Uint8Array(targetLen);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i];
  }
  return out;
}

export default function TabWebHid() {
  const isHidSupported = typeof navigator !== 'undefined' && 'hid' in navigator;
  const isSecure = typeof window !== 'undefined' && window.isSecureContext;

  const [hidDevice, setHidDevice] = useState(null);
  const [hidError, setHidError] = useState('');
  const [hidStatus, setHidStatus] = useState('');

  // Sniffer log state
  const [logs, setLogs] = useState([]);
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  const logContainerRef = useRef(null);

  // Send report form state
  const [reportIdHex, setReportIdHex] = useState('05');
  const [payloadHex, setPayloadHex] = useState('5A 00 01 00');
  const [padSize, setPadSize] = useState(32);

  // Command Presets lưu trong localStorage
  const [presets, setPresets] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback mặc định
    }
    return DEFAULT_PRESETS;
  });
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    name: '',
    reportId: '05',
    hexBytes: '',
    padSize: 32,
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
    } catch {
      // Bỏ qua lỗi quota localStorage
    }
  }, [presets]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  // Lắng nghe gói tin inputreport từ thiết bị HID đang mở
  useEffect(() => {
    if (!hidDevice) return;

    const handleInputReport = (event) => {
      if (isPausedRef.current) return;
      const view = event.data;
      const arr = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
      const hexStr = Array.from(arr, (b) => toHex(b, 2)).join(' ');

      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}.${String(now.getMilliseconds()).padStart(3, '0')}`;

      const entry = {
        id: `${performance.now()}-${Math.random()}`,
        time: timeStr,
        reportId: `0x${toHex(event.reportId, 2)}`,
        length: arr.length,
        hex: hexStr,
      };

      setLogs((prev) => {
        const next = [...prev, entry];
        return next.length > 250 ? next.slice(next.length - 250) : next;
      });
    };

    hidDevice.addEventListener('inputreport', handleInputReport);
    return () => {
      hidDevice.removeEventListener('inputreport', handleInputReport);
    };
  }, [hidDevice]);

  // Tự động cuộn xuống cuối bảng log khi có gói tin mới
  useEffect(() => {
    if (!isPaused && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, isPaused]);

  // Đóng kết nối thiết bị HID khi rời component hoặc ngắt kết nối
  useEffect(() => {
    return () => {
      if (hidDevice && hidDevice.opened) {
        hidDevice.close().catch(() => {});
      }
    };
  }, [hidDevice]);

  const handleConnectHid = async () => {
    setHidError('');
    setHidStatus('');

    if (!isHidSupported) {
      setHidError(
        'Trình duyệt hiện tại không hỗ trợ WebHID API. Vui lòng dùng Chrome hoặc Edge bản mới.'
      );
      return;
    }

    try {
      const devices = await navigator.hid.requestDevice({ filters: [] });
      if (!devices || devices.length === 0) return;

      const device = devices[0];
      if (!device.opened) {
        await device.open();
      }
      setHidDevice(device);
      setHidStatus(`Đã mở kết nối HID tới "${device.productName || 'Thiết bị HID'}"`);
    } catch (err) {
      setHidError(`Không thể kết nối WebHID: ${err?.message || 'Lỗi không xác định'}`);
    }
  };

  const handleDisconnectHid = async () => {
    if (hidDevice && hidDevice.opened) {
      try {
        await hidDevice.close();
      } catch {
        // Bỏ qua
      }
    }
    setHidDevice(null);
    setHidStatus('Đã ngắt kết nối HID.');
  };

  const sendHidReport = async (rIdHex, hexStr, size) => {
    setHidError('');
    setHidStatus('');

    if (!hidDevice || !hidDevice.opened) {
      setHidError('Vui lòng kết nối thiết bị HID trước khi gửi gói tin.');
      return;
    }

    try {
      const reportId = parseInt(rIdHex.replace(/0x/gi, ''), 16) || 0;
      const buffer = parseHexPayload(hexStr, size);
      await hidDevice.sendReport(reportId, buffer);
      setHidStatus(
        `Đã gửi Report ID 0x${toHex(reportId, 2)} (${buffer.length} bytes): ${Array.from(buffer.slice(0, 8), (b) => toHex(b, 2)).join(' ')}...`
      );
    } catch (err) {
      setHidError(
        `Gửi gói tin thất bại: ${err?.message || 'Interface này có thể bị Windows X-Input khóa quyền ghi. Hãy chọn interface có usagePage >= 0xFF00.'}`
      );
    }
  };

  const handleExportLogs = () => {
    if (logs.length === 0) return;
    const content = logs
      .map((l) => `[${l.time}] ID=${l.reportId} (${l.length}B): ${l.hex}`)
      .join('\n');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dunefox-hid-log-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startEditPreset = (preset) => {
    setEditingId(preset.id);
    setEditForm({
      name: preset.name,
      reportId: preset.reportId,
      hexBytes: preset.hexBytes,
      padSize: preset.padSize || 32,
    });
  };

  const saveEditPreset = (id) => {
    setPresets((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...editForm } : p))
    );
    setEditingId(null);
  };

  const addNewPreset = () => {
    const newPreset = {
      id: `preset-${Date.now()}`,
      name: `Preset #${presets.length + 1}`,
      reportId: reportIdHex,
      hexBytes: payloadHex,
      padSize,
    };
    setPresets((prev) => [...prev, newPreset]);
  };

  const deletePreset = (id) => {
    setPresets((prev) => prev.filter((p) => p.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Cảnh báo môi trường nếu chưa hỗ trợ WebHID / chưa chạy HTTPS/localhost */}
      {(!isHidSupported || !isSecure) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
          <div className="space-y-1">
            <div className="font-semibold">
              {!isHidSupported
                ? 'Trình duyệt không hỗ trợ WebHID API'
                : 'WebHID yêu cầu ngữ cảnh bảo mật (HTTPS hoặc localhost)'}
            </div>
            <p className="text-amber-300/80">
              Vui lòng mở ứng dụng bằng Google Chrome hoặc Microsoft Edge trên{' '}
              <code className="font-mono">localhost</code> hoặc{' '}
              <code className="font-mono">https://</code> để truy cập thiết bị USB-C HID.
            </p>
          </div>
        </div>
      )}

      {/* Hàng 1: Quản lý kết nối & Metadata HID */}
      <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Usb className="h-5 w-5 text-[#D9B382]" />
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
                Giao tiếp WebHID (Chế độ cắm dây USB-C)
              </h2>
              <p className="text-xs text-slate-400">
                Chọn interface cấu hình của hãng (thường có{' '}
                <code className="font-mono text-[#D9B382]">usagePage &gt;= 0xFF00</code>)
                để tránh bị Windows khóa quyền ghi X-Input
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hidDevice ? (
              <button
                type="button"
                onClick={handleDisconnectHid}
                className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
              >
                <X className="h-4 w-4" />
                <span>Ngắt HID</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!isHidSupported}
                onClick={handleConnectHid}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D9B382] px-4 py-2 text-xs font-bold text-[#0B0E14] transition hover:bg-[#E8C99B] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Usb className="h-4 w-4" />
                <span>Kết nối thiết bị HID</span>
              </button>
            )}
          </div>
        </div>

        {hidError && (
          <div className="mt-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {hidError}
          </div>
        )}
        {hidStatus && (
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 font-mono text-xs text-emerald-300">
            {hidStatus}
          </div>
        )}

        {/* Metadata thiết bị & Danh sách Collections */}
        {hidDevice && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#232B38] bg-[#0B0E14] p-3">
                <div className="text-[11px] text-slate-400">Product Name</div>
                <div className="mt-0.5 truncate font-mono text-xs font-semibold text-slate-100">
                  {hidDevice.productName || 'N/A'}
                </div>
              </div>
              <div className="rounded-xl border border-[#232B38] bg-[#0B0E14] p-3">
                <div className="text-[11px] text-slate-400">Vendor ID (VID)</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[#D9B382]">
                  0x{toHex(hidDevice.vendorId, 4)}
                </div>
              </div>
              <div className="rounded-xl border border-[#232B38] bg-[#0B0E14] p-3">
                <div className="text-[11px] text-slate-400">Product ID (PID)</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-[#D9B382]">
                  0x{toHex(hidDevice.productId, 4)}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[#232B38] bg-[#0B0E14] p-3.5">
              <div className="mb-2 text-xs font-semibold text-slate-300">
                HID Collections ({hidDevice.collections?.length || 0})
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {hidDevice.collections?.map((col, idx) => {
                  const isVendor = col.usagePage >= 0xff00;
                  return (
                    <div
                      key={idx}
                      className={`rounded-lg border px-3 py-2 font-mono text-[11px] ${
                        isVendor
                          ? 'border-[#D9B382]/40 bg-[#D9B382]/10 text-[#D9B382]'
                          : 'border-[#232B38] bg-[#151A23] text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between font-semibold">
                        <span>
                          usagePage: 0x{toHex(col.usagePage, 4)} | usage: 0x
                          {toHex(col.usage, 2)}
                        </span>
                        {isVendor && (
                          <span className="rounded bg-[#D9B382] px-1.5 py-0.5 text-[9px] font-bold text-[#0B0E14]">
                            VENDOR
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[10px] opacity-80">
                        inputReports: {col.inputReports?.length || 0} • outputReports:{' '}
                        {col.outputReports?.length || 0}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Hàng 2: Trình theo dõi gói tin thô (inputreport Sniffer) */}
      <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#D9B382]" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Trình theo dõi gói tin thô (inputreport Sniffer)
            </h2>
            <span className="rounded bg-[#0B0E14] px-2 py-0.5 font-mono text-[11px] text-slate-400">
              {logs.length} gói
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                isPaused
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
              }`}
            >
              {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{isPaused ? 'Tiếp tục (Resume)' : 'Tạm dừng (Pause)'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLogs([])}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232B38] bg-[#0B0E14] px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-rose-500/40 hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Xóa log (Clear)</span>
            </button>

            <button
              type="button"
              disabled={logs.length === 0}
              onClick={handleExportLogs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232B38] bg-[#0B0E14] px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:border-[#D9B382]/50 hover:text-[#D9B382] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Xuất file .txt</span>
            </button>
          </div>
        </div>

        <div
          ref={logContainerRef}
          className="h-64 overflow-y-auto rounded-xl border border-[#232B38] bg-[#0B0E14] p-3 font-mono text-xs"
        >
          {logs.length === 0 ? (
            <div className="flex h-full items-center justify-center text-slate-500">
              {hidDevice
                ? 'Đang chờ gói tin inputreport từ thiết bị...'
                : 'Chưa có dữ liệu. Kết nối thiết bị HID để bắt đầu ghi gói tin.'}
            </div>
          ) : (
            <table className="w-full text-left">
              <thead className="sticky top-0 bg-[#0B0E14] text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="pb-2 pr-3">Thời gian</th>
                  <th className="pb-2 pr-3">Report ID</th>
                  <th className="pb-2 pr-3">Len</th>
                  <th className="pb-2">Dữ liệu Hex</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A212D]">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#151A23]/60">
                    <td className="py-1 pr-3 text-slate-500">{log.time}</td>
                    <td className="py-1 pr-3 font-semibold text-[#D9B382]">
                      {log.reportId}
                    </td>
                    <td className="py-1 pr-3 text-slate-400">{log.length}B</td>
                    <td className="break-all py-1 text-slate-200">{log.hex}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Hàng 3: Trình gửi lệnh Hex & Command Presets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Gửi lệnh Hex tùy chỉnh */}
        <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5 lg:col-span-5">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-slate-200">
            Gửi gói tin tùy chỉnh (sendReport)
          </h2>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Report ID (Hex)
                </label>
                <input
                  type="text"
                  value={reportIdHex}
                  onChange={(e) => setReportIdHex(e.target.value)}
                  placeholder="05"
                  className="w-full rounded-lg border border-[#232B38] bg-[#0B0E14] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#D9B382]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-400">
                  Đệm Padding (Bytes)
                </label>
                <select
                  value={padSize}
                  onChange={(e) => setPadSize(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#232B38] bg-[#0B0E14] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#D9B382]"
                >
                  <option value={32}>32 bytes</option>
                  <option value={64}>64 bytes</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-slate-400">
                Chuỗi Byte Hex (cách nhau bằng dấu cách)
              </label>
              <textarea
                rows={3}
                value={payloadHex}
                onChange={(e) => setPayloadHex(e.target.value)}
                placeholder="5A 00 01 00"
                className="w-full rounded-lg border border-[#232B38] bg-[#0B0E14] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#D9B382]"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => sendHidReport(reportIdHex, payloadHex, padSize)}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#D9B382] px-4 py-2.5 text-xs font-bold text-[#0B0E14] transition hover:bg-[#E8C99B] active:scale-95"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Gửi gói tin (Send Report)</span>
              </button>

              <button
                type="button"
                onClick={addNewPreset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#232B38] bg-[#0B0E14] px-3 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-[#D9B382]/50 hover:text-[#D9B382]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Lưu thành Preset</span>
              </button>
            </div>
          </div>
        </div>

        {/* Danh sách Command Presets (localStorage) */}
        <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Command Presets (Lưu cục bộ)
            </h2>
            <button
              type="button"
              onClick={() => setPresets(DEFAULT_PRESETS)}
              className="inline-flex items-center gap-1 text-xs text-slate-400 transition hover:text-[#D9B382]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Khôi phục mặc định</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {presets.map((preset) => {
              const isEditing = editingId === preset.id;
              return (
                <div
                  key={preset.id}
                  className="rounded-xl border border-[#232B38] bg-[#0B0E14]/70 p-3"
                >
                  {isEditing ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <input
                          type="text"
                          value={editForm.name}
                          onChange={(e) =>
                            setEditForm({ ...editForm, name: e.target.value })
                          }
                          className="rounded border border-[#2E384B] bg-[#151A23] px-2.5 py-1.5 text-xs text-slate-100"
                          placeholder="Tên Preset"
                        />
                        <input
                          type="text"
                          value={editForm.reportId}
                          onChange={(e) =>
                            setEditForm({ ...editForm, reportId: e.target.value })
                          }
                          className="rounded border border-[#2E384B] bg-[#151A23] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                          placeholder="Report ID (05)"
                        />
                        <select
                          value={editForm.padSize}
                          onChange={(e) =>
                            setEditForm({
                              ...editForm,
                              padSize: Number(e.target.value),
                            })
                          }
                          className="rounded border border-[#2E384B] bg-[#151A23] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                        >
                          <option value={32}>32 bytes</option>
                          <option value={64}>64 bytes</option>
                        </select>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editForm.hexBytes}
                          onChange={(e) =>
                            setEditForm({ ...editForm, hexBytes: e.target.value })
                          }
                          className="flex-1 rounded border border-[#2E384B] bg-[#151A23] px-2.5 py-1.5 font-mono text-xs text-slate-100"
                          placeholder="5A 00 01 00"
                        />
                        <button
                          type="button"
                          onClick={() => saveEditPreset(preset.id)}
                          className="rounded bg-emerald-500/20 px-2.5 py-1.5 text-emerald-300 hover:bg-emerald-500/30"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="rounded bg-slate-700/40 px-2.5 py-1.5 text-slate-300 hover:bg-slate-700/60"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-100">
                          {preset.name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                          ID: <span className="text-[#D9B382]">0x{preset.reportId}</span>{' '}
                          • {preset.padSize || 32}B • {preset.hexBytes}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            sendHidReport(
                              preset.reportId,
                              preset.hexBytes,
                              preset.padSize || 32
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D9B382]/40 bg-[#D9B382]/15 px-3 py-1.5 text-xs font-semibold text-[#D9B382] transition hover:bg-[#D9B382]/25 active:scale-95"
                        >
                          <Send className="h-3 w-3" />
                          <span>Gửi</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditPreset(preset)}
                          className="rounded-lg border border-[#232B38] bg-[#151A23] p-1.5 text-slate-400 transition hover:text-slate-100"
                          title="Chỉnh sửa"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePreset(preset.id)}
                          className="rounded-lg border border-[#232B38] bg-[#151A23] p-1.5 text-slate-400 transition hover:text-rose-400"
                          title="Xóa"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

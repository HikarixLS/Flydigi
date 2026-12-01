import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Music,
  MonitorPlay,
  Mic,
  Play,
  Pause,
  Square,
  Upload,
  Volume2,
  Sliders,
  VibrateOff,
  Sparkles,
  Info,
} from 'lucide-react';
import {
  getActiveGamepad,
  triggerDualRumble,
  resetGamepadVibration,
} from '../utils/gamepadHelpers';

const RHYTHM_PRESETS = {
  edm: {
    id: 'edm',
    label: 'EDM / Vinahouse',
    bassThreshold: 55,
    bassGain: 165,
    trebleThreshold: 50,
    trebleGain: 45,
  },
  rock: {
    id: 'rock',
    label: 'Rock / Metal',
    bassThreshold: 40,
    bassGain: 120,
    trebleThreshold: 32,
    trebleGain: 110,
  },
  pop: {
    id: 'pop',
    label: 'Pop / Acoustic',
    bassThreshold: 28,
    bassGain: 95,
    trebleThreshold: 24,
    trebleGain: 85,
  },
};

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function TabRhythmRumble({ gamepadIndex }) {
  // Sub-tab nguồn âm thanh: 'file' | 'tab' | 'mic'
  const [sourceMode, setSourceMode] = useState('file');
  const [trackName, setTrackName] = useState('Chưa chọn tệp nhạc');
  const [hasAudioFile, setHasAudioFile] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [streamActive, setStreamActive] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [volume, setVolume] = useState(0.85);

  // Trạng thái Preset & 4 thanh trượt tinh chỉnh
  const [activePreset, setActivePreset] = useState('default');
  const [isRumblePaused, setIsRumblePaused] = useState(false);
  const [bassThreshold, setBassThreshold] = useState(45);
  const [bassGain, setBassGain] = useState(120);
  const [trebleThreshold, setTrebleThreshold] = useState(35);
  const [trebleGain, setTrebleGain] = useState(80);

  // Refs cho Web Audio & vòng lặp 60fps (Zero-Lag)
  const audioElRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const fileSourceRef = useRef(null);
  const streamSourceRef = useRef(null);
  const activeStreamRef = useRef(null);
  const objectUrlRef = useRef(null);

  // Refs cho Canvas & VU Meter & Thanh tua thời gian
  const spectrumCanvasRef = useRef(null);
  const strongVuBarRef = useRef(null);
  const strongVuTextRef = useRef(null);
  const weakVuBarRef = useRef(null);
  const weakVuTextRef = useRef(null);
  const seekBarRef = useRef(null);
  const currentTimeRef = useRef(null);
  const durationTimeRef = useRef(null);

  // Đồng bộ tham số DSP vào ref để vòng lặp rAF đọc tức thì không cần restart effect
  const dspParamsRef = useRef({
    bassThreshold: 45,
    bassGain: 120,
    trebleThreshold: 35,
    trebleGain: 80,
    isRumblePaused: false,
    gamepadIndex,
  });

  useEffect(() => {
    dspParamsRef.current = {
      bassThreshold,
      bassGain,
      trebleThreshold,
      trebleGain,
      isRumblePaused,
      gamepadIndex,
    };
  }, [
    bassThreshold,
    bassGain,
    trebleThreshold,
    trebleGain,
    isRumblePaused,
    gamepadIndex,
  ]);

  /**
   * Khởi tạo AudioContext + AnalyserNode (fftSize = 512, smoothing = 0.6)
   * và đảm bảo gọi resume() sau tương tác người dùng.
   */
  const ensureAudioEngine = useCallback(async () => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.6;
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;
    }

    if (audioCtxRef.current.state === 'suspended') {
      await audioCtxRef.current.resume();
    }
    return {
      ctx: audioCtxRef.current,
      analyser: analyserRef.current,
    };
  }, []);

  /**
   * Dọn dẹp toàn bộ nguồn MediaStream (Tab/Mic), tạm dừng file nhạc và ngắt rung tay cầm.
   */
  const cleanupAudioSources = useCallback((stopFileAudio = true) => {
    if (streamSourceRef.current) {
      try {
        streamSourceRef.current.disconnect();
      } catch {
        // Bỏ qua nếu đã ngắt
      }
      streamSourceRef.current = null;
    }

    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((track) => track.stop());
      activeStreamRef.current = null;
    }
    setStreamActive(false);

    if (stopFileAudio && audioElRef.current) {
      audioElRef.current.pause();
      setIsPlaying(false);
    }

    resetGamepadVibration(dspParamsRef.current.gamepadIndex);
  }, []);

  // Dọn dẹp triệt để khi rời Tab 2
  useEffect(() => {
    return () => {
      cleanupAudioSources(true);
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [cleanupAudioSources]);

  // Chuyển sub-tab nguồn âm thanh
  const handleSwitchSource = (mode) => {
    if (mode === sourceMode) return;
    setStatusError('');
    cleanupAudioSources(true);
    setSourceMode(mode);
  };

  // Nạp file nhạc từ máy
  const loadAudioFile = async (file) => {
    if (!file) return;
    setStatusError('');
    cleanupAudioSources(true);

    try {
      const { ctx, analyser } = await ensureAudioEngine();
      const audioEl = audioElRef.current;
      if (!audioEl) return;

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      audioEl.src = url;
      audioEl.volume = volume;

      // Chỉ tạo MediaElementSource 1 lần duy nhất cho thẻ <audio>
      if (!fileSourceRef.current) {
        const srcNode = ctx.createMediaElementSource(audioEl);
        srcNode.connect(analyser);
        analyser.connect(ctx.destination);
        fileSourceRef.current = srcNode;
      } else {
        try {
          fileSourceRef.current.connect(analyser);
          analyser.connect(ctx.destination);
        } catch {
          // Đã kết nối sẵn
        }
      }

      setTrackName(file.name);
      setHasAudioFile(true);
      await audioEl.play();
      setIsPlaying(true);
    } catch (err) {
      setStatusError(`Không thể phát tệp âm thanh: ${err?.message || 'Lỗi không xác định'}`);
    }
  };

  const togglePlayPause = async () => {
    const audioEl = audioElRef.current;
    if (!audioEl || !audioEl.src) return;
    await ensureAudioEngine();

    if (audioEl.paused) {
      await audioEl.play();
      setIsPlaying(true);
    } else {
      audioEl.pause();
      setIsPlaying(false);
      resetGamepadVibration(gamepadIndex);
    }
  };

  const handleVolumeChange = (e) => {
    const val = Number(e.target.value);
    setVolume(val);
    if (audioElRef.current) {
      audioElRef.current.volume = val;
    }
  };

  const handleSeek = (e) => {
    const audioEl = audioElRef.current;
    if (!audioEl || !Number.isFinite(audioEl.duration)) return;
    audioEl.currentTime = Number(e.target.value);
  };

  // Nguồn 2: Bắt âm thanh Tab trình duyệt
  const handleStartTabAudio = async () => {
    setStatusError('');
    cleanupAudioSources(true);

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setStatusError('Trình duyệt không hỗ trợ getDisplayMedia để thu âm thanh Tab.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });

      // Dừng & giải phóng ngay track video để tiết kiệm CPU/GPU, chỉ giữ track audio
      stream.getVideoTracks().forEach((track) => track.stop());

      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        setStatusError(
          'Không tìm thấy luồng âm thanh! Hãy nhớ tích vào ô "Chia sẻ âm thanh của thẻ" (Share tab audio).'
        );
        return;
      }

      const { ctx, analyser } = await ensureAudioEngine();
      // Ngắt kết nối ra loa mặc định khi thu Tab/Mic để tránh vọng âm (feedback)
      try {
        analyser.disconnect(ctx.destination);
      } catch {
        // Không sao nếu chưa kết nối
      }

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      activeStreamRef.current = stream;
      streamSourceRef.current = source;
      setStreamActive(true);

      audioTracks[0].onended = () => {
        cleanupAudioSources(false);
      };
    } catch (err) {
      if (err?.name !== 'AbortError' && err?.name !== 'NotAllowedError') {
        setStatusError(`Lỗi thu âm thanh Tab: ${err?.message || 'Không xác định'}`);
      }
    }
  };

  // Nguồn 3: Bật Micro thu âm loa ngoài
  const handleStartMic = async () => {
    setStatusError('');
    cleanupAudioSources(true);

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusError('Trình duyệt không hỗ trợ truy cập Micro.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const { ctx, analyser } = await ensureAudioEngine();
      try {
        analyser.disconnect(ctx.destination);
      } catch {
        // Tránh vọng tiếng micro ra loa
      }

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      activeStreamRef.current = stream;
      streamSourceRef.current = source;
      setStreamActive(true);
    } catch (err) {
      setStatusError(`Không thể truy cập Micro: ${err?.message || 'Bị từ chối quyền'}`);
    }
  };

  const applyPreset = (presetKey) => {
    const p = RHYTHM_PRESETS[presetKey];
    if (!p) return;
    setActivePreset(presetKey);
    setIsRumblePaused(false);
    setBassThreshold(p.bassThreshold);
    setBassGain(p.bassGain);
    setTrebleThreshold(p.trebleThreshold);
    setTrebleGain(p.trebleGain);
  };

  const handlePauseRumblePreset = () => {
    setActivePreset('paused');
    setIsRumblePaused(true);
    resetGamepadVibration(gamepadIndex);
  };

  // Vòng lặp 60fps: Phân tích FFT + Vẽ Visualizer + Kích hoạt Dual-Rumble
  useEffect(() => {
    let rafId = null;
    let freqData = null;

    const renderLoop = () => {
      const analyser = analyserRef.current;
      const ctx = audioCtxRef.current;
      const canvas = spectrumCanvasRef.current;

      let strongMag = 0;
      let weakMag = 0;

      // Cập nhật thanh tua thời gian cho File nhạc qua DOM ref (không dùng useState)
      const audioEl = audioElRef.current;
      if (audioEl && Number.isFinite(audioEl.duration)) {
        if (seekBarRef.current) {
          seekBarRef.current.max = String(audioEl.duration);
          seekBarRef.current.value = String(audioEl.currentTime);
        }
        if (currentTimeRef.current) {
          currentTimeRef.current.textContent = formatTime(audioEl.currentTime);
        }
        if (durationTimeRef.current) {
          durationTimeRef.current.textContent = formatTime(audioEl.duration);
        }
      }

      if (analyser && ctx) {
        const binCount = analyser.frequencyBinCount; // 256 bins khi fftSize = 512
        if (!freqData || freqData.length !== binCount) {
          freqData = new Uint8Array(binCount);
        }
        analyser.getByteFrequencyData(freqData);

        const sampleRate = ctx.sampleRate || 48000;
        const binHz = sampleRate / analyser.fftSize;

        // Dải trầm (Bass: ~20Hz - 140Hz) -> Motor Trái (Strong)
        const bassStart = Math.max(1, Math.floor(20 / binHz));
        const bassEnd = Math.min(binCount - 1, Math.ceil(140 / binHz));
        let bassSum = 0;
        for (let i = bassStart; i <= bassEnd; i++) {
          bassSum += freqData[i];
        }
        const bassNorm = bassSum / (Math.max(1, bassEnd - bassStart + 1) * 255);

        // Dải trung/cao (Mid/Treble: ~150Hz - 2000Hz) -> Motor Phải (Weak)
        const trebleStart = Math.max(bassEnd + 1, Math.floor(150 / binHz));
        const trebleEnd = Math.min(binCount - 1, Math.ceil(2000 / binHz));
        let trebleSum = 0;
        for (let i = trebleStart; i <= trebleEnd; i++) {
          trebleSum += freqData[i];
        }
        const trebleNorm = trebleSum / (Math.max(1, trebleEnd - trebleStart + 1) * 255);

        const params = dspParamsRef.current;
        const bassThresh = params.bassThreshold / 100;
        const trebleThresh = params.trebleThreshold / 100;
        const bGain = params.bassGain / 100;
        const tGain = params.trebleGain / 100;

        // Bộ lọc ngưỡng (Noise Gate) + Đường cong lũy thừa để giật dứt khoát theo trống
        if (bassNorm > bassThresh) {
          strongMag = Math.min(1, Math.pow(bassNorm, 1.8) * bGain);
        }
        if (trebleNorm > trebleThresh) {
          weakMag = Math.min(1, Math.pow(trebleNorm, 1.8) * tGain);
        }

        // Gửi lệnh rung Dual-Rumble nếu không tạm dừng rung
        if (!params.isRumblePaused && (strongMag > 0.01 || weakMag > 0.01)) {
          const gp = getActiveGamepad(params.gamepadIndex);
          if (gp) {
            triggerDualRumble(gp, {
              startDelay: 0,
              duration: 50,
              strongMagnitude: strongMag,
              weakMagnitude: weakMag,
            });
          }
        }

        // Vẽ phổ tần số lên Canvas 60fps
        if (canvas) {
          const cCtx = canvas.getContext('2d');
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
          cCtx.clearRect(0, 0, w, h);

          // Chỉ vẽ tới ~48 bins (~4.5kHz) để dải Bass & Mid/Treble hiển thị rõ nét
          const displayBins = Math.min(binCount, 48);
          const barW = w / displayBins;

          for (let i = 0; i < displayBins; i++) {
            const val = freqData[i] / 255;
            const barH = val * (h - 12 * dpr);
            const x = i * barW;
            const y = h - barH;

            const isBass = i <= bassEnd;
            const isTreble = i >= trebleStart && i <= trebleEnd;

            cCtx.fillStyle = isBass
              ? '#D9B382'
              : isTreble
                ? '#38BDF8'
                : '#334155';
            cCtx.fillRect(x + 1 * dpr, y, Math.max(2 * dpr, barW - 2 * dpr), barH);
          }
        }
      } else if (canvas) {
        const cCtx = canvas.getContext('2d');
        cCtx.clearRect(0, 0, canvas.width, canvas.height);
      }

      // Cập nhật 2 thanh VU Meter trực tiếp qua DOM ref
      const sPct = Math.round(strongMag * 100);
      const wPct = Math.round(weakMag * 100);
      if (strongVuBarRef.current) strongVuBarRef.current.style.height = `${sPct}%`;
      if (strongVuTextRef.current) strongVuTextRef.current.textContent = `${sPct}%`;
      if (weakVuBarRef.current) weakVuBarRef.current.style.height = `${wPct}%`;
      if (weakVuTextRef.current) weakVuTextRef.current.textContent = `${wPct}%`;

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Audio element ẩn dùng chung cho Nguồn 1 */}
      <audio
        ref={audioElRef}
        onEnded={() => {
          setIsPlaying(false);
          resetGamepadVibration(gamepadIndex);
        }}
      />

      {/* Hàng 1: Chọn nguồn âm thanh (3 Sub-tabs) */}
      <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleSwitchSource('file')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                sourceMode === 'file'
                  ? 'bg-[#D9B382] text-[#0B0E14]'
                  : 'border border-[#232B38] bg-[#0B0E14] text-slate-300 hover:border-[#D9B382]/50'
              }`}
            >
              <Music className="h-4 w-4" />
              <span>File nhạc từ máy</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchSource('tab')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                sourceMode === 'tab'
                  ? 'bg-[#D9B382] text-[#0B0E14]'
                  : 'border border-[#232B38] bg-[#0B0E14] text-slate-300 hover:border-[#D9B382]/50'
              }`}
            >
              <MonitorPlay className="h-4 w-4" />
              <span>Âm thanh Tab trình duyệt</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchSource('mic')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                sourceMode === 'mic'
                  ? 'bg-[#D9B382] text-[#0B0E14]'
                  : 'border border-[#232B38] bg-[#0B0E14] text-slate-300 hover:border-[#D9B382]/50'
              }`}
            >
              <Mic className="h-4 w-4" />
              <span>Micro (Loa ngoài)</span>
            </button>
          </div>

          {streamActive && (
            <button
              type="button"
              onClick={() => cleanupAudioSources(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/25"
            >
              <Square className="h-3.5 w-3.5" />
              <span>Dừng thu âm</span>
            </button>
          )}
        </div>

        {statusError && (
          <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
            {statusError}
          </div>
        )}

        {/* Nội dung Sub-tab 1: File nhạc */}
        {sourceMode === 'file' && (
          <div className="space-y-4">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) loadAudioFile(file);
              }}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
                isDragging
                  ? 'border-[#D9B382] bg-[#D9B382]/10'
                  : 'border-[#2B3547] bg-[#0B0E14]/60 hover:border-[#D9B382]/50'
              }`}
            >
              <Upload className="mb-2 h-6 w-6 text-[#D9B382]" />
              <span className="text-xs font-semibold text-slate-200">
                Chọn hoặc kéo-thả tệp nhạc (.mp3, .wav, .ogg, .flac)
              </span>
              <span className="mt-1 font-mono text-[11px] text-slate-400">
                Đang chọn: {trackName}
              </span>
              <input
                type="file"
                accept=".mp3,.wav,.ogg,.flac,audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) loadAudioFile(file);
                }}
              />
            </label>

            {/* Trình phát đầy đủ */}
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#232B38] bg-[#0B0E14] px-4 py-3">
              <button
                type="button"
                onClick={togglePlayPause}
                disabled={!hasAudioFile}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#D9B382] text-[#0B0E14] transition hover:bg-[#E8C99B] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>

              <div className="flex min-w-[200px] flex-1 items-center gap-2.5">
                <span
                  ref={currentTimeRef}
                  className="w-11 font-mono text-xs text-slate-400"
                >
                  00:00
                </span>
                <input
                  ref={seekBarRef}
                  type="range"
                  min={0}
                  max={100}
                  defaultValue={0}
                  onChange={handleSeek}
                  className="dune-slider flex-1"
                />
                <span
                  ref={durationTimeRef}
                  className="w-11 text-right font-mono text-xs text-slate-400"
                >
                  00:00
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-slate-400" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={volume}
                  onChange={handleVolumeChange}
                  className="dune-slider w-24"
                />
              </div>
            </div>
          </div>
        )}

        {/* Nội dung Sub-tab 2: Tab trình duyệt */}
        {sourceMode === 'tab' && (
          <div className="flex flex-col gap-3 rounded-xl border border-[#232B38] bg-[#0B0E14]/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#D9B382]" />
              <span>
                Khi hộp thoại trình duyệt hiện lên, hãy chọn thẻ (Tab) đang phát nhạc và
                nhớ tích vào ô{' '}
                <strong className="text-[#D9B382]">
                  &apos;Chia sẻ âm thanh của thẻ&apos; (Share tab audio)
                </strong>
                .
              </span>
            </div>
            <button
              type="button"
              onClick={handleStartTabAudio}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#D9B382] px-4 py-2.5 text-xs font-bold text-[#0B0E14] transition hover:bg-[#E8C99B] active:scale-95"
            >
              <MonitorPlay className="h-4 w-4" />
              <span>{streamActive ? 'Đổi Tab phát nhạc' : 'Chọn Tab phát nhạc'}</span>
            </button>
          </div>
        )}

        {/* Nội dung Sub-tab 3: Micro */}
        {sourceMode === 'mic' && (
          <div className="flex flex-col gap-3 rounded-xl border border-[#232B38] bg-[#0B0E14]/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-300">
              Thu âm thanh trực tiếp từ loa ngoài qua Micro để tay cầm rung theo nhịp nhạc
              môi trường xung quanh.
            </p>
            <button
              type="button"
              onClick={handleStartMic}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#D9B382] px-4 py-2.5 text-xs font-bold text-[#0B0E14] transition hover:bg-[#E8C99B] active:scale-95"
            >
              <Mic className="h-4 w-4" />
              <span>{streamActive ? 'Đang thu Micro' : 'Bật Micro'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Hàng 2: Visualizer sóng âm 60fps & 2 VU Meter Motor Trái / Phải */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5 lg:col-span-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Phổ tần số thời gian thực (FFT 512)
            </h2>
            <div className="flex items-center gap-3 text-[11px]">
              <span className="flex items-center gap-1 text-[#D9B382]">
                <span className="h-2 w-2 rounded-full bg-[#D9B382]" /> Bass (20–140Hz)
              </span>
              <span className="flex items-center gap-1 text-sky-400">
                <span className="h-2 w-2 rounded-full bg-sky-400" /> Mid/Treble
                (150–2kHz)
              </span>
            </div>
          </div>
          <canvas
            ref={spectrumCanvasRef}
            className="h-48 w-full rounded-xl border border-[#232B38] bg-[#0B0E14]"
          />
        </div>

        {/* VU Meter 2 Motor */}
        <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5 lg:col-span-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-200">
            Cường độ Motor Rung (VU Meter)
          </h2>
          <div className="grid h-48 grid-cols-2 gap-4">
            {/* Motor Trái (Strong) */}
            <div className="flex flex-col items-center rounded-xl border border-[#232B38] bg-[#0B0E14] p-3">
              <div className="relative flex w-10 flex-1 items-end overflow-hidden rounded-lg bg-[#151A23]">
                <div
                  ref={strongVuBarRef}
                  style={{ height: '0%' }}
                  className="w-full rounded-t bg-gradient-to-t from-[#A68459] to-[#D9B382]"
                />
              </div>
              <span
                ref={strongVuTextRef}
                className="mt-2 font-mono text-xs font-bold text-[#D9B382]"
              >
                0%
              </span>
              <span className="text-[11px] text-slate-400">Trái (Strong)</span>
            </div>

            {/* Motor Phải (Weak) */}
            <div className="flex flex-col items-center rounded-xl border border-[#232B38] bg-[#0B0E14] p-3">
              <div className="relative flex w-10 flex-1 items-end overflow-hidden rounded-lg bg-[#151A23]">
                <div
                  ref={weakVuBarRef}
                  style={{ height: '0%' }}
                  className="w-full rounded-t bg-gradient-to-t from-sky-600 to-sky-400"
                />
              </div>
              <span
                ref={weakVuTextRef}
                className="mt-2 font-mono text-xs font-bold text-sky-400"
              >
                0%
              </span>
              <span className="text-[11px] text-slate-400">Phải (Weak)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Hàng 3: Preset thể loại nhạc & 4 thanh trượt tinh chỉnh */}
      <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#D9B382]" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Preset thể loại & Tinh chỉnh bộ lọc ngưỡng
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {Object.values(RHYTHM_PRESETS).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activePreset === preset.id && !isRumblePaused
                    ? 'bg-[#D9B382] text-[#0B0E14]'
                    : 'border border-[#232B38] bg-[#0B0E14] text-slate-300 hover:border-[#D9B382]/50'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{preset.label}</span>
              </button>
            ))}

            <button
              type="button"
              onClick={handlePauseRumblePreset}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                isRumblePaused
                  ? 'bg-rose-500 text-white'
                  : 'border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
              }`}
            >
              <VibrateOff className="h-3.5 w-3.5" />
              <span>Tắt rung (Pause Rumble)</span>
            </button>
          </div>
        </div>

        {/* 4 Sliders */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Ngưỡng kích hoạt Bass (Noise Gate)
              </span>
              <span className="font-mono font-bold text-[#D9B382]">{bassThreshold}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              value={bassThreshold}
              onChange={(e) => {
                setActivePreset('custom');
                setBassThreshold(Number(e.target.value));
              }}
              className="dune-slider w-full"
            />
          </div>

          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Độ mạnh Bass / Strong Gain
              </span>
              <span className="font-mono font-bold text-[#D9B382]">{bassGain}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={200}
              value={bassGain}
              onChange={(e) => {
                setActivePreset('custom');
                setBassGain(Number(e.target.value));
              }}
              className="dune-slider w-full"
            />
          </div>

          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Ngưỡng kích hoạt Treble (Noise Gate)
              </span>
              <span className="font-mono font-bold text-sky-400">{trebleThreshold}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={90}
              value={trebleThreshold}
              onChange={(e) => {
                setActivePreset('custom');
                setTrebleThreshold(Number(e.target.value));
              }}
              className="dune-slider w-full"
            />
          </div>

          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">
                Độ mạnh Treble / Weak Gain
              </span>
              <span className="font-mono font-bold text-sky-400">{trebleGain}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={200}
              value={trebleGain}
              onChange={(e) => {
                setActivePreset('custom');
                setTrebleGain(Number(e.target.value));
              }}
              className="dune-slider w-full"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

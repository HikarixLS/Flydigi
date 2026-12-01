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
  Zap,
} from 'lucide-react';
import {
  getActiveGamepad,
  triggerDualRumble,
  resetGamepadVibration,
} from '../utils/gamepadHelpers';

// Bộ Preset tối ưu riêng cho dải Bass
const BASS_PRESETS = {
  vinahouse: {
    id: 'vinahouse',
    label: 'Vinahouse / EDM Punch',
    bassCutoff: 130,
    bassThreshold: 50,
    bassGain: 150,
  },
  trap: {
    id: 'trap',
    label: 'Deep Sub-Bass / Trap',
    bassCutoff: 100,
    bassThreshold: 40,
    bassGain: 140,
  },
  pop: {
    id: 'pop',
    label: 'Pop / Acoustic Kick',
    bassCutoff: 150,
    bassThreshold: 25,
    bassGain: 110,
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

  // Trạng thái Preset & 4 bộ điều khiển tinh chỉnh Bass
  const [activePreset, setActivePreset] = useState('default');
  const [isRumblePaused, setIsRumblePaused] = useState(false);
  const [bassThreshold, setBassThreshold] = useState(45);
  const [bassGain, setBassGain] = useState(130);
  const [bassCutoff, setBassCutoff] = useState(140);
  const [dualBassBoost, setDualBassBoost] = useState(false);

  // Refs cho Web Audio & vòng lặp 60fps (Zero-Lag)
  const audioElRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const fileSourceRef = useRef(null);
  const streamSourceRef = useRef(null);
  const activeStreamRef = useRef(null);
  const objectUrlRef = useRef(null);

  // Refs cho Canvas, Bass VU Meter & Thanh tua thời gian
  const spectrumCanvasRef = useRef(null);
  const strongVuBarRef = useRef(null);
  const strongVuTextRef = useRef(null);
  const bassRawTextRef = useRef(null);
  const seekBarRef = useRef(null);
  const currentTimeRef = useRef(null);
  const durationTimeRef = useRef(null);

  // Đồng bộ tham số DSP vào ref để vòng lặp rAF đọc tức thì không gây re-render
  const dspParamsRef = useRef({
    bassThreshold: 45,
    bassGain: 130,
    bassCutoff: 140,
    dualBassBoost: false,
    isRumblePaused: false,
    gamepadIndex,
  });

  useEffect(() => {
    dspParamsRef.current = {
      bassThreshold,
      bassGain,
      bassCutoff,
      dualBassBoost,
      isRumblePaused,
      gamepadIndex,
    };
  }, [
    bassThreshold,
    bassGain,
    bassCutoff,
    dualBassBoost,
    isRumblePaused,
    gamepadIndex,
  ]);

  /**
   * Khởi tạo AudioContext + AnalyserNode (fftSize = 512, smoothingTimeConstant = 0.55)
   * để phản hồi nhanh với cú đánh trống kick và gọi resume() khi có tương tác người dùng.
   */
  const ensureAudioEngine = useCallback(async () => {
    if (!audioCtxRef.current) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.55;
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
   * Dọn dẹp triệt để MediaStreamSource cũ, dừng các track Micro/Tab đang mở
   * và ngắt rung hoàn toàn trên tay cầm.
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

  // Dọn dẹp tài nguyên khi rời Tab 2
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

  const handleSwitchSource = (mode) => {
    if (mode === sourceMode) return;
    setStatusError('');
    cleanupAudioSources(true);
    setSourceMode(mode);
  };

  // Nguồn 1: Nạp file nhạc từ máy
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
    if (!audioEl || !hasAudioFile) return;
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

  // Nguồn 2: Thu âm thanh Tab trình duyệt (tự động giải phóng track video)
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
      try {
        analyser.disconnect(ctx.destination);
      } catch {
        // Không phát lại ra loa để tránh vọng âm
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
    const p = BASS_PRESETS[presetKey];
    if (!p) return;
    setActivePreset(presetKey);
    setIsRumblePaused(false);
    setBassCutoff(p.bassCutoff);
    setBassThreshold(p.bassThreshold);
    setBassGain(p.bassGain);
  };

  const handlePauseRumblePreset = () => {
    setActivePreset('paused');
    setIsRumblePaused(true);
    resetGamepadVibration(gamepadIndex);
  };

  // Vòng lặp 60fps: Chỉ tách dải Bass (20Hz - bassCutoff), bỏ qua Mid/Treble
  useEffect(() => {
    let rafId = null;
    let freqData = null;

    const renderLoop = () => {
      const analyser = analyserRef.current;
      const ctx = audioCtxRef.current;
      const canvas = spectrumCanvasRef.current;

      let intensity = 0;
      let bassValue = 0;

      // Cập nhật thanh tua thời gian cho File nhạc qua DOM ref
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

        const params = dspParamsRef.current;
        const sampleRate = ctx.sampleRate || 48000;
        const binHz = sampleRate / analyser.fftSize; // ~93.75Hz ở 48kHz hoặc ~86.1Hz ở 44.1kHz

        // 1. Tính biên độ trung bình CHỈ trong vùng bin từ 20Hz đến bassCutoff (mặc định 140Hz)
        // Bỏ qua hoàn toàn dải Mid & Treble (> bassCutoff) để vocal/hi-hat không gây rung rì rì
        const bassStartBin = Math.max(0, Math.floor(20 / binHz));
        const bassEndBin = Math.min(binCount - 1, Math.max(bassStartBin, Math.floor(params.bassCutoff / binHz)));

        let bassSum = 0;
        for (let i = bassStartBin; i <= bassEndBin; i++) {
          bassSum += freqData[i];
        }
        bassValue = bassSum / (Math.max(1, bassEndBin - bassStartBin + 1) * 255);

        // 2. Bộ lọc ngưỡng (Bass Noise Gate) + 3. Đường cong phản hồi dứt khoát
        const threshold = params.bassThreshold / 100;
        const gain = params.bassGain / 100;

        if (bassValue < threshold) {
          intensity = 0;
        } else {
          const normalizedAboveGate = (bassValue - threshold) / Math.max(0.05, 1 - threshold);
          intensity = Math.min(1, Math.pow(normalizedAboveGate, 1.8) * gain);
        }

        // 4. Điều khiển Motor chuyên biệt cho Bass:
        // - Motor Trái (strongMagnitude) nhận toàn bộ lực đánh Bass
        // - Motor Phải (weakMagnitude) mặc định = 0 để triệt tiêu rung rè tần số cao
        //   (trừ khi người dùng bật công tắc Cộng hưởng Motor Phải)
        if (!params.isRumblePaused && intensity > 0.01) {
          const gp = getActiveGamepad(params.gamepadIndex);
          if (gp) {
            triggerDualRumble(gp, {
              startDelay: 0,
              duration: 50,
              strongMagnitude: intensity,
              weakMagnitude: params.dualBassBoost ? intensity * 0.6 : 0,
            });
          }
        }

        // Vẽ phổ tần số 60fps: Tô sáng vùng Bass (#D9B382), làm mờ vùng Mid/Treble bị loại bỏ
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

          // Hiển thị 36 bins đầu (~3.3kHz) để dải Bass 20-180Hz hiện rõ nét
          const displayBins = Math.min(binCount, 36);
          const barW = w / displayBins;
          const cutoffX = (bassEndBin + 1) * barW;

          // Tô nền vùng Bass đang hoạt động
          cCtx.fillStyle = 'rgba(217, 179, 130, 0.07)';
          cCtx.fillRect(0, 0, cutoffX, h);

          for (let i = 0; i < displayBins; i++) {
            const val = freqData[i] / 255;
            const barH = val * (h - 18 * dpr);
            const x = i * barW;
            const y = h - barH;

            const isBassActive = i >= bassStartBin && i <= bassEndBin;
            cCtx.fillStyle = isBassActive
              ? '#D9B382'
              : 'rgba(100, 116, 139, 0.24)';
            cCtx.fillRect(x + 1.5 * dpr, y, Math.max(2 * dpr, barW - 3 * dpr), barH);
          }

          // Vạch giới hạn tần số cắt Bass
          cCtx.beginPath();
          cCtx.moveTo(cutoffX, 0);
          cCtx.lineTo(cutoffX, h);
          cCtx.strokeStyle = '#D9B382';
          cCtx.lineWidth = 1.5 * dpr;
          cCtx.setLineDash([4 * dpr, 4 * dpr]);
          cCtx.stroke();
          cCtx.setLineDash([]);

          // Nhãn tần số cắt trên Canvas
          cCtx.fillStyle = '#D9B382';
          cCtx.font = `600 ${11 * dpr}px "JetBrains Mono", monospace`;
          cCtx.fillText(`Cắt Bass: ${params.bassCutoff}Hz`, cutoffX + 6 * dpr, 15 * dpr);

          cCtx.fillStyle = 'rgba(148, 163, 184, 0.55)';
          cCtx.font = `500 ${10 * dpr}px "Inter", sans-serif`;
          cCtx.fillText('Mid / Treble (Đã loại bỏ)', cutoffX + 6 * dpr, 30 * dpr);
        }
      } else if (canvas) {
        const cCtx = canvas.getContext('2d');
        cCtx.clearRect(0, 0, canvas.width, canvas.height);
      }

      // Cập nhật Bass Rumble VU Meter (Motor Trái 0-100%) qua DOM ref
      const sPct = Math.round(intensity * 100);
      const bPct = Math.round(bassValue * 100);
      if (strongVuBarRef.current) strongVuBarRef.current.style.height = `${sPct}%`;
      if (strongVuTextRef.current) strongVuTextRef.current.textContent = `${sPct}%`;
      if (bassRawTextRef.current) bassRawTextRef.current.textContent = `Bass thô: ${bPct}%`;

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="space-y-6">
      <audio
        ref={audioElRef}
        onEnded={() => {
          setIsPlaying(false);
          resetGamepadVibration(gamepadIndex);
        }}
      />

      {/* Hàng 1: 3 Sub-tabs nguồn đầu vào âm thanh */}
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
              <span>Micro (Thu âm loa ngoài)</span>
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

        {/* Nguồn 1: File nhạc từ máy */}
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
                Bài hát: {trackName}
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

        {/* Nguồn 2: Âm thanh Tab trình duyệt */}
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

        {/* Nguồn 3: Micro */}
        {sourceMode === 'mic' && (
          <div className="flex flex-col gap-3 rounded-xl border border-[#232B38] bg-[#0B0E14]/70 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-300">
              Thu âm thanh trực tiếp từ loa ngoài qua Micro để tay cầm bắt nhịp trống
              Bass từ môi trường xung quanh.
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

      {/* Hàng 2: Visualizer Bass 60fps & Bass Rumble VU Meter */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5 lg:col-span-9">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Phổ tần số Bass-Only (20Hz – {bassCutoff}Hz)
            </h2>
            <div className="flex items-center gap-4 text-[11px]">
              <span className="flex items-center gap-1.5 text-[#D9B382]">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#D9B382]" />
                Bass kích hoạt rung
              </span>
              <span className="flex items-center gap-1.5 text-slate-500">
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-600/40" />
                Mid / Treble bị loại bỏ
              </span>
            </div>
          </div>
          <canvas
            ref={spectrumCanvasRef}
            className="h-52 w-full rounded-xl border border-[#232B38] bg-[#0B0E14]"
          />
        </div>

        {/* Bass Rumble VU Meter (Motor Trái) */}
        <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Bass VU Meter
            </h2>
            <span className="rounded bg-[#0B0E14] px-2 py-0.5 font-mono text-[10px] text-[#D9B382]">
              Motor Trái
            </span>
          </div>

          <div className="flex h-52 flex-col items-center rounded-xl border border-[#232B38] bg-[#0B0E14] p-3">
            <div className="relative flex w-14 flex-1 items-end overflow-hidden rounded-lg bg-[#151A23]">
              <div
                ref={strongVuBarRef}
                style={{ height: '0%' }}
                className="w-full rounded-t bg-gradient-to-t from-[#A68459] to-[#D9B382]"
              />
            </div>
            <span
              ref={strongVuTextRef}
              className="mt-2 font-mono text-base font-bold text-[#D9B382]"
            >
              0%
            </span>
            <span
              ref={bassRawTextRef}
              className="font-mono text-[11px] text-slate-400"
            >
              Bass thô: 0%
            </span>
          </div>
        </div>
      </div>

      {/* Hàng 3: Preset nhanh 1-click & 4 Bộ điều khiển tinh chỉnh */}
      <div className="rounded-2xl border border-[#232B38] bg-[#151A23] p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-[#D9B382]" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Preset Bass nhanh & Bộ tinh chỉnh thời gian thực
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            {Object.values(BASS_PRESETS).map((preset) => (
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

        {/* 4 Bộ điều khiển tinh chỉnh */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {/* 1. Ngưỡng kích hoạt Bass */}
          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Ngưỡng kích hoạt Bass (Bass Threshold)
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
            <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-500">
              <span>0% (Nhạy tối đa)</span>
              <span>45%</span>
              <span>90% (Chỉ đỉnh trống)</span>
            </div>
          </div>

          {/* 2. Độ mạnh lực đánh Bass */}
          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Độ mạnh lực đánh Bass (Bass Gain)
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
            <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-500">
              <span>0%</span>
              <span>130%</span>
              <span>200% (Đánh cực mạnh)</span>
            </div>
          </div>

          {/* 3. Tần số cắt Bass tối đa */}
          <div className="rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-200">
                Tần số cắt Bass tối đa (Bass Cutoff)
              </span>
              <span className="font-mono font-bold text-[#D9B382]">{bassCutoff} Hz</span>
            </div>
            <input
              type="range"
              min={80}
              max={180}
              step={5}
              value={bassCutoff}
              onChange={(e) => {
                setActivePreset('custom');
                setBassCutoff(Number(e.target.value));
              }}
              className="dune-slider w-full"
            />
            <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-500">
              <span>80Hz (Siêu trầm)</span>
              <span>140Hz</span>
              <span>180Hz (Bass rộng)</span>
            </div>
          </div>

          {/* 4. Công tắc Cộng hưởng Motor Phải */}
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#232B38] bg-[#0B0E14]/60 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Zap className="h-3.5 w-3.5 text-[#D9B382]" />
                <span>Cộng hưởng thêm Motor Phải theo nhịp Bass</span>
              </div>
              <p className="text-[11px] text-slate-400">
                {dualBassBoost
                  ? 'Đang bật: weakMagnitude = 60% lực Bass để tăng độ đầm tối đa'
                  : 'Đang tắt: weakMagnitude = 0 (triệt tiêu rung rè tần số cao)'}
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={dualBassBoost}
              onClick={() => setDualBassBoost((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                dualBassBoost
                  ? 'border-[#D9B382] bg-[#D9B382]'
                  : 'border-[#2E384B] bg-[#151A23]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full transition-transform ${
                  dualBassBoost
                    ? 'translate-x-6 bg-[#0B0E14]'
                    : 'translate-x-1 bg-slate-400'
                }`}
              />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

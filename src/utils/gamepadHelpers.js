/**
 * Các hàm tiện ích làm việc với Gamepad API và hệ thống rung kép (Dual-Rumble)
 * cho tay cầm Flydigi Dune Fox.
 */

// Ánh xạ chỉ số nút chuẩn X-Input (Standard Gamepad Mapping)
export const XINPUT_BUTTONS = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  VIEW: 8,
  MENU: 9,
  L3: 10,
  R3: 11,
  DPAD_UP: 12,
  DPAD_DOWN: 13,
  DPAD_LEFT: 14,
  DPAD_RIGHT: 15,
  HOME: 16,
};

/**
 * Lấy đối tượng Gamepad đang hoạt động từ trình duyệt.
 * Ưu tiên tay cầm theo index đã chọn, nếu không có sẽ tìm tay cầm kết nối đầu tiên.
 * @param {number|null} preferredIndex
 * @returns {Gamepad|null}
 */
export function getActiveGamepad(preferredIndex = null) {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) {
    return null;
  }
  const gamepads = navigator.getGamepads();
  if (!gamepads) return null;

  if (preferredIndex !== null && gamepads[preferredIndex]?.connected) {
    return gamepads[preferredIndex];
  }

  for (let i = 0; i < gamepads.length; i++) {
    if (gamepads[i] && gamepads[i].connected) {
      return gamepads[i];
    }
  }
  return null;
}

/**
 * Gửi lệnh rung kép (Asymmetric Dual-Rumble) tới tay cầm.
 * Motor trái (strongMagnitude) chịu trách nhiệm dải trầm, lực mạnh.
 * Motor phải (weakMagnitude) chịu trách nhiệm dải cao, rung nhẹ & sắc.
 *
 * @param {Gamepad|null} gamepad
 * @param {object} options
 * @param {number} options.duration Thời gian rung (ms)
 * @param {number} options.strongMagnitude Cường độ motor trái (0.0 - 1.0)
 * @param {number} options.weakMagnitude Cường độ motor phải (0.0 - 1.0)
 * @param {number} [options.startDelay=0] Độ trễ bắt đầu (ms)
 */
export function triggerDualRumble(
  gamepad,
  { duration = 50, strongMagnitude = 0, weakMagnitude = 0, startDelay = 0 }
) {
  if (!gamepad || !gamepad.vibrationActuator) return;

  const strong = Math.max(0, Math.min(1, Number(strongMagnitude) || 0));
  const weak = Math.max(0, Math.min(1, Number(weakMagnitude) || 0));

  try {
    const actuator = gamepad.vibrationActuator;
    if (typeof actuator.playEffect === 'function') {
      const result = actuator.playEffect('dual-rumble', {
        startDelay,
        duration,
        strongMagnitude: strong,
        weakMagnitude: weak,
      });
      if (result && typeof result.catch === 'function') {
        result.catch(() => {
          // Bỏ qua lỗi khi tay cầm ngắt kết nối đột ngột hoặc trình duyệt chặn
        });
      }
    }
  } catch {
    // Bỏ qua ngoại lệ phần cứng nếu actuator không khả dụng
  }
}

/**
 * Ngắt toàn bộ hiệu ứng rung trên tay cầm ngay lập tức.
 * Bắt buộc gọi khi chuyển Tab, đổi nguồn nhạc hoặc bấm Dừng.
 * @param {number|null} preferredIndex
 */
export function resetGamepadVibration(preferredIndex = null) {
  const gp = getActiveGamepad(preferredIndex);
  if (!gp || !gp.vibrationActuator) return;

  try {
    const actuator = gp.vibrationActuator;
    if (typeof actuator.reset === 'function') {
      const res = actuator.reset();
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } else if (typeof actuator.playEffect === 'function') {
      const res = actuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: 0,
        strongMagnitude: 0,
        weakMagnitude: 0,
      });
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    }
  } catch {
    // Bỏ qua lỗi khi thiết bị đã ngắt
  }
}

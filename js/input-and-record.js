// js/input-and-record.js — 多點觸控/滑音、電腦全鍵盤自定義綁定、Web Audio 純淨內錄與導出

(function () {
  const engine = window.PianoEngine;
  if (!engine) return;

  const STORAGE_KEY_BINDINGS = "aether_grand_key_bindings_v1";

  // 1. 設備偵測（手機 / 平板 / 觸控裝置）
  function detectMobileDevice() {
    const hasTouch =
      "ontouchstart" in window ||
      (navigator.maxTouchPoints && navigator.maxTouchPoints > 0);
    const smallScreen = window.matchMedia("(max-width: 1024px)").matches;
    const mobileUA =
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Tablet/i.test(
        navigator.userAgent
      );
    return Boolean(mobileUA || (hasTouch && smallScreen));
  }

  let isMobile = detectMobileDevice();

  function syncDeviceMode() {
    isMobile = detectMobileDevice();
    document.body.classList.toggle("is-mobile", isMobile);
    if (isMobile) {
      setBindingMode(false);
    }
  }

  syncDeviceMode();
  window.addEventListener("resize", syncDeviceMode, { passive: true });

  // 防止手機與平板雙擊放大（放行按鈕、輸入框與整個鋼琴琴鍵區，確保琴鍵可正常連點）
  let lastTapTime = 0;

  document.addEventListener(
    "touchstart",
    (e) => {
      if (!isMobile) return;
      if (
        e.target &&
        e.target.closest(
          "button, input, label, a, select, textarea, #piano-keyboard, .piano-cabinet"
        )
      ) {
        return;
      }
      const now = Date.now();
      if (now - lastTapTime <= 350) {
        e.preventDefault();
      }
      lastTapTime = now;
    },
    { passive: false }
  );

  // 阻止 iOS / 觸控瀏覽器多指手勢縮放（gesturestart）
  document.addEventListener(
    "gesturestart",
    (e) => {
      e.preventDefault();
    },
    { passive: false }
  );

  // 2. 鍵盤映射管理（event.code -> note）
  let keyBindings = loadBindings();
  let isBindingMode = false;
  let selectedNoteForBinding = null;

  const toggleBindModeBtn = document.getElementById("toggle-bind-mode-btn");
  const clearBindingsBtn = document.getElementById("clear-bindings-btn");
  const resetBindingsBtn = document.getElementById("reset-bindings-btn");
  const bindingBanner = document.getElementById("binding-banner");
  const bindingInstruction = document.getElementById("binding-instruction");

  function loadBindings() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_BINDINGS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          return parsed;
        }
      }
    } catch (err) {
      console.warn("讀取鍵盤綁定失敗，使用默認鍵位：", err);
    }
    return { ...engine.DEFAULT_KEY_BINDINGS };
  }

  function saveBindings() {
    try {
      localStorage.setItem(STORAGE_KEY_BINDINGS, JSON.stringify(keyBindings));
    } catch (err) {
      console.warn("儲存鍵盤綁定失敗：", err);
    }
  }

  // 將 event.code 轉為簡短易讀的鍵帽標籤
  function formatKeyCapLabel(code) {
    if (!code) return "";
    if (code.startsWith("Key")) return code.slice(3);
    if (code.startsWith("Digit")) return code.slice(5);
    if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
    const specialMap = {
      Space: "Space",
      Enter: "Enter",
      Tab: "Tab",
      ShiftLeft: "Shift",
      ShiftRight: "Shift",
      ControlLeft: "Ctrl",
      ControlRight: "Ctrl",
      AltLeft: "Alt",
      AltRight: "Alt",
      CapsLock: "Caps",
      Backspace: "Bksp",
      Slash: "/",
      Backslash: "\\",
      Period: ".",
      Comma: ",",
      Semicolon: ";",
      Quote: "'",
      BracketLeft: "[",
      BracketRight: "]",
      Minus: "-",
      Equal: "=",
      Backquote: "`",
      ArrowUp: "↑",
      ArrowDown: "↓",
      ArrowLeft: "←",
      ArrowRight: "→",
    };
    return specialMap[code] || code;
  }

  // 刷新所有琴鍵表面的鍵帽提示文字
  function refreshKeyCapLabels() {
    document.querySelectorAll(".key-bind-label").forEach((labelEl) => {
      labelEl.textContent = "";
    });

    const noteToCodes = new Map();
    Object.entries(keyBindings).forEach(([code, note]) => {
      if (!note) return;
      if (!noteToCodes.has(note)) {
        noteToCodes.set(note, []);
      }
      noteToCodes.get(note).push(code);
    });

    noteToCodes.forEach((codes, note) => {
      const labelEl = document.querySelector(
        `.key-bind-label[data-bind-for="${note}"]`
      );
      if (labelEl) {
        labelEl.textContent = codes.map(formatKeyCapLabel).join("/");
      }
    });
  }

  function clearSelectedBindingKey() {
    if (selectedNoteForBinding) {
      const prevEl = engine.getKeyElement(selectedNoteForBinding);
      if (prevEl) prevEl.classList.remove("waiting-bind");
      selectedNoteForBinding = null;
    }
  }

  function setBindingMode(enabled) {
    isBindingMode = Boolean(enabled) && !isMobile;
    clearSelectedBindingKey();

    if (toggleBindModeBtn) {
      toggleBindModeBtn.classList.toggle("active", isBindingMode);
      toggleBindModeBtn.innerHTML = isBindingMode
        ? "<span>⌨️ 按鍵綁定模式：開</span>"
        : "<span>⌨️ 按鍵綁定模式：關</span>";
    }

    if (bindingBanner) {
      bindingBanner.classList.toggle("visible", isBindingMode);
    }
    if (bindingInstruction && isBindingMode) {
      bindingInstruction.textContent =
        "綁定模式已開啟：請先點擊一個鋼琴琴鍵，再按下電腦鍵盤按鍵（按 Esc 取消目前選鍵）。";
    }
  }

  if (toggleBindModeBtn) {
    toggleBindModeBtn.addEventListener("click", () => {
      setBindingMode(!isBindingMode);
    });
  }

  if (clearBindingsBtn) {
    clearBindingsBtn.addEventListener("click", () => {
      keyBindings = {};
      saveBindings();
      refreshKeyCapLabels();
      clearSelectedBindingKey();
    });
  }

  if (resetBindingsBtn) {
    resetBindingsBtn.addEventListener("click", () => {
      keyBindings = { ...engine.DEFAULT_KEY_BINDINGS };
      saveBindings();
      refreshKeyCapLabels();
      clearSelectedBindingKey();
    });
  }

  // 3. 琴鍵交互：滑鼠點擊 + 手機/平板多點觸控與滑音
  const keyboardEl = document.getElementById("piano-keyboard");
  const activeTouches = new Map(); // touchId -> note
  let mouseDownNote = null;

  function findNoteFromTarget(target) {
    const keyEl = target ? target.closest("[data-note]") : null;
    return keyEl ? keyEl.dataset.note : null;
  }

  function handleKeySelectionInBindingMode(note) {
    clearSelectedBindingKey();
    selectedNoteForBinding = note;
    const el = engine.getKeyElement(note);
    if (el) el.classList.add("waiting-bind");
    if (bindingInstruction) {
      bindingInstruction.textContent = `已選中琴鍵 ${note}：請按下電腦鍵盤上的任意按鍵進行綁定...`;
    }
  }

  if (keyboardEl) {
    // 滑鼠按下（桌面端）
    keyboardEl.addEventListener("mousedown", (e) => {
      if (isMobile) return;
      const note = findNoteFromTarget(e.target);
      if (!note) return;

      if (isBindingMode) {
        handleKeySelectionInBindingMode(note);
        return;
      }

      mouseDownNote = note;
      engine.triggerNoteOn(note);
    });

    // 滑鼠滑動切換琴鍵（按住滑鼠拖曳時）
    keyboardEl.addEventListener("mouseover", (e) => {
      if (isMobile || isBindingMode || !mouseDownNote) return;
      if (e.buttons !== 1) {
        engine.triggerNoteOff(mouseDownNote);
        mouseDownNote = null;
        return;
      }
      const nextNote = findNoteFromTarget(e.target);
      if (nextNote && nextNote !== mouseDownNote) {
        engine.triggerNoteOff(mouseDownNote);
        mouseDownNote = nextNote;
        engine.triggerNoteOn(nextNote);
      }
    });

    // 多點觸控開始（通用於所有手機/平板，不影響電腦滑鼠與鍵盤）
    keyboardEl.addEventListener(
      "touchstart",
      (e) => {
        if (e.cancelable) e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const elAtPoint = document.elementFromPoint(t.clientX, t.clientY);
          const note = findNoteFromTarget(elAtPoint) || findNoteFromTarget(t.target) || findNoteFromTarget(e.target);
          if (note) {
            activeTouches.set(t.identifier, note);
            engine.triggerNoteOn(note);
          }
        }
      },
      { passive: false }
    );

    // 多點觸控滑音（Glissando）
    keyboardEl.addEventListener(
      "touchmove",
      (e) => {
        if (e.cancelable) e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          const prevNote = activeTouches.get(t.identifier);
          const elAtPoint = document.elementFromPoint(t.clientX, t.clientY);
          const nextNote = findNoteFromTarget(elAtPoint);

          if (nextNote !== prevNote) {
            if (prevNote) {
              engine.triggerNoteOff(prevNote);
              activeTouches.delete(t.identifier);
            }
            if (nextNote) {
              activeTouches.set(t.identifier, nextNote);
              engine.triggerNoteOn(nextNote);
            }
          }
        }
      },
      { passive: false }
    );

    // 多點觸控結束 / 取消
    function handleTouchEnd(e) {
      if (e.cancelable) e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        const prevNote = activeTouches.get(t.identifier);
        if (prevNote) {
          engine.triggerNoteOff(prevNote);
          activeTouches.delete(t.identifier);
        }
      }
    }

    keyboardEl.addEventListener("touchend", handleTouchEnd, { passive: false });
    keyboardEl.addEventListener("touchcancel", handleTouchEnd, { passive: false });
  }

  window.addEventListener("mouseup", () => {
    if (mouseDownNote) {
      engine.triggerNoteOff(mouseDownNote);
      mouseDownNote = null;
    }
  });

  // 4. 電腦鍵盤按下 / 放開監聽（僅限電腦端）
  const pressedCodes = new Set();

  window.addEventListener("keydown", (e) => {
    if (isMobile) return;
    // 若正在輸入錄音名稱，不觸發鋼琴鍵盤
    if (
      document.activeElement &&
      document.activeElement.classList.contains("rec-name-input")
    ) {
      return;
    }

    if (isBindingMode && selectedNoteForBinding) {
      e.preventDefault();
      if (e.code === "Escape") {
        clearSelectedBindingKey();
        if (bindingInstruction) {
          bindingInstruction.textContent =
            "已取消選中琴鍵；請重新點擊一個琴鍵，或再次點擊「按鍵綁定模式」退出。";
        }
        return;
      }

      // 若該按鍵先前綁定了其他音符，先解除舊綁定
      keyBindings[e.code] = selectedNoteForBinding;
      saveBindings();
      refreshKeyCapLabels();

      const boundNote = selectedNoteForBinding;
      const capText = formatKeyCapLabel(e.code);
      clearSelectedBindingKey();
      if (bindingInstruction) {
        bindingInstruction.textContent = `已將鍵盤 [${capText}] 綁定至 ${boundNote}！可繼續點擊其他琴鍵綁定。`;
      }
      return;
    }

    if (!isBindingMode && e.code === "Space") {
      e.preventDefault();
      if (!e.repeat && window.PianoEngine && window.PianoEngine.setSustain) {
        window.PianoEngine.setSustain(true);
      }
      return;
    }

    if (e.repeat || pressedCodes.has(e.code)) return;
    const mappedNote = keyBindings[e.code];
    if (mappedNote) {
      e.preventDefault();
      pressedCodes.add(e.code);
      engine.triggerNoteOn(mappedNote);
    }
  });

  window.addEventListener("keyup", (e) => {
    if (isMobile) return;
    if (!isBindingMode && e.code === "Space") {
      if (window.PianoEngine && window.PianoEngine.setSustain) {
        window.PianoEngine.setSustain(false);
      }
    }
    pressedCodes.delete(e.code);
    const mappedNote = keyBindings[e.code];
    if (mappedNote) {
      engine.triggerNoteOff(mappedNote);
    }
  });

  window.addEventListener("blur", () => {
    pressedCodes.forEach((code) => {
      const note = keyBindings[code];
      if (note) engine.triggerNoteOff(note);
    });
    pressedCodes.clear();
  });

  refreshKeyCapLabels();

  // 5. 純淨網頁內錄（MediaStreamAudioDestinationNode + MediaRecorder，絕不調用麥克風）
  const recordToggleBtn = document.getElementById("record-toggle-btn");
  const recordBtnText = document.getElementById("record-btn-text");
  const recordTimerEl = document.getElementById("record-timer");
  const toggleRecordingsBtn = document.getElementById("toggle-recordings-btn");
  const closeDrawerBtn = document.getElementById("close-drawer-btn");
  const recordingsDrawer = document.getElementById("recordings-drawer");
  const recordingsListEl = document.getElementById("recordings-list");
  const recCountEl = document.getElementById("rec-count");

  let mediaRecorder = null;
  let recordedChunks = [];
  let isRecording = false;
  let recordStartTime = 0;
  let timerIntervalId = null;
  let currentPlayingAudio = null;
  let currentPlayingBtn = null;

  // 存放當前會話的錄音記錄陣列
  const recordings = [];

  function formatDuration(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function updateRecordTimer() {
    const elapsed = (Date.now() - recordStartTime) / 1000;
    if (recordTimerEl) {
      recordTimerEl.textContent = formatDuration(elapsed);
    }
  }

  function pickSupportedMimeType() {
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/ogg;codecs=opus",
    ];
    for (const type of candidates) {
      if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return "";
  }

  async function startRecording() {
    engine.initAudioEngine();
    await Tone.start();

    const stream = engine.getRecordStream();
    if (!stream || stream.getAudioTracks().length === 0) {
      alert("音頻串流尚未就緒，請先點擊任意琴鍵後再開始錄音。");
      return;
    }

    recordedChunks = [];
    const mimeType = pickSupportedMimeType();

    try {
      mediaRecorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
    } catch (err) {
      console.error("無法建立 MediaRecorder：", err);
      alert("您的瀏覽器不支援網頁內部音頻錄製。");
      return;
    }

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = () => {
      const durationSec = Math.max(1, Math.round((Date.now() - recordStartTime) / 1000));
      const actualType = mediaRecorder.mimeType || mimeType || "audio/webm";
      const blob = new Blob(recordedChunks, { type: actualType });
      const url = URL.createObjectURL(blob);
      const ext = actualType.includes("mp4")
        ? "m4a"
        : actualType.includes("ogg")
        ? "ogg"
        : "webm";

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

      recordings.unshift({
        id: `rec_${Date.now()}`,
        name: `鋼琴錄音_${recordings.length + 1}`,
        timeStr,
        durationSec,
        blob,
        url,
        ext,
      });

      renderRecordingsList();
      if (recordingsDrawer) {
        recordingsDrawer.classList.add("open");
      }
    };

    mediaRecorder.start(200);
    isRecording = true;
    recordStartTime = Date.now();
    updateRecordTimer();
    timerIntervalId = setInterval(updateRecordTimer, 250);

    if (recordToggleBtn) recordToggleBtn.classList.add("recording");
    if (recordBtnText) recordBtnText.textContent = "停止並保存";
  }

  function stopRecording() {
    if (!isRecording || !mediaRecorder) return;
    isRecording = false;
    clearInterval(timerIntervalId);
    timerIntervalId = null;

    if (mediaRecorder.state !== "inactive") {
      mediaRecorder.stop();
    }

    if (recordToggleBtn) recordToggleBtn.classList.remove("recording");
    if (recordBtnText) recordBtnText.textContent = "開始錄音";
  }

  if (recordToggleBtn) {
    recordToggleBtn.addEventListener("click", () => {
      if (!isRecording) {
        startRecording();
      } else {
        stopRecording();
      }
    });
  }

  if (toggleRecordingsBtn && recordingsDrawer) {
    toggleRecordingsBtn.addEventListener("click", () => {
      recordingsDrawer.classList.toggle("open");
    });
  }

  if (closeDrawerBtn && recordingsDrawer) {
    closeDrawerBtn.addEventListener("click", () => {
      recordingsDrawer.classList.remove("open");
    });
  }

  function stopCurrentPlayback() {
    if (currentPlayingAudio) {
      currentPlayingAudio.pause();
      currentPlayingAudio.currentTime = 0;
      currentPlayingAudio = null;
    }
    if (currentPlayingBtn) {
      currentPlayingBtn.textContent = "▶ 試聽";
      currentPlayingBtn = null;
    }
  }

  function renderRecordingsList() {
    if (recCountEl) {
      recCountEl.textContent = String(recordings.length);
    }
    if (!recordingsListEl) return;

    if (recordings.length === 0) {
      recordingsListEl.innerHTML = `<p style="font-size: 0.8rem; color: var(--text-muted); text-align: center; padding: 16px 0;">尚無錄音記錄，點擊上方「開始錄音」即可錄製純淨鋼琴音頻。</p>`;
      return;
    }

    recordingsListEl.innerHTML = "";

    recordings.forEach((item) => {
      const card = document.createElement("div");
      card.className = "rec-item";

      const topRow = document.createElement("div");
      topRow.className = "rec-item-top";

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "rec-name-input";
      nameInput.value = item.name;
      nameInput.title = "點擊重新命名錄音";
      nameInput.addEventListener("change", (e) => {
        const val = e.target.value.trim();
        if (val) item.name = val;
      });

      const metaSpan = document.createElement("span");
      metaSpan.className = "rec-meta";
      metaSpan.textContent = `${formatDuration(item.durationSec)} · ${item.timeStr}`;

      topRow.appendChild(nameInput);
      topRow.appendChild(metaSpan);

      const actionsRow = document.createElement("div");
      actionsRow.className = "rec-actions";

      const playBtn = document.createElement("button");
      playBtn.type = "button";
      playBtn.className = "btn btn-gold";
      playBtn.textContent = "▶ 試聽";
      playBtn.addEventListener("click", () => {
        if (currentPlayingBtn === playBtn && currentPlayingAudio) {
          stopCurrentPlayback();
          return;
        }
        stopCurrentPlayback();
        const audio = new Audio(item.url);
        currentPlayingAudio = audio;
        currentPlayingBtn = playBtn;
        playBtn.textContent = "⏸ 停止";
        audio.play().catch((err) => console.error("播放失敗：", err));
        audio.onended = () => {
          stopCurrentPlayback();
        };
      });

      const downloadBtn = document.createElement("button");
      downloadBtn.type = "button";
      downloadBtn.className = "btn";
      downloadBtn.textContent = "⬇ 導出";
      downloadBtn.addEventListener("click", () => {
        const safeName = (item.name || "piano-recording").replace(/[\\/:*?"<>|]/g, "_");
        const link = document.createElement("a");
        link.href = item.url;
        link.download = `${safeName}.${item.ext}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      });

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn";
      deleteBtn.textContent = "🗑 刪除";
      deleteBtn.addEventListener("click", () => {
        if (currentPlayingBtn === playBtn) {
          stopCurrentPlayback();
        }
        URL.revokeObjectURL(item.url);
        const idx = recordings.findIndex((r) => r.id === item.id);
        if (idx !== -1) recordings.splice(idx, 1);
        renderRecordingsList();
      });

      actionsRow.appendChild(playBtn);
      actionsRow.appendChild(downloadBtn);
      actionsRow.appendChild(deleteBtn);

      card.appendChild(topRow);
      card.appendChild(actionsRow);
      recordingsListEl.appendChild(card);
    });
  }
})();

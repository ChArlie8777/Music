// js/piano-engine.js — Tone.js 真實三角鋼琴採樣音色、88 鍵結構、縮放與音區跳轉

(function () {
  const WHITE_NOTES_IN_OCTAVE = ["C", "D", "E", "F", "G", "A", "B"];
  // 每個白鍵後方是否有黑鍵（C->C#, D->D#, F->F#, G->G#, A->A#）
  const HAS_BLACK_AFTER = {
    C: "C#",
    D: "D#",
    E: null,
    F: "F#",
    G: "G#",
    A: "A#",
    B: null,
  };

  // 預設電腦鍵盤映射（event.code -> 音名），方便電腦端開箱即彈，也支援自定義覆蓋
  const DEFAULT_KEY_BINDINGS = {
    KeyZ: "C3",
    KeyS: "C#3",
    KeyX: "D3",
    KeyD: "D#3",
    KeyC: "E3",
    KeyV: "F3",
    KeyG: "F#3",
    KeyB: "G3",
    KeyH: "G#3",
    KeyN: "A3",
    KeyJ: "A#3",
    KeyM: "B3",

    KeyQ: "C4",
    Digit2: "C#4",
    KeyW: "D4",
    Digit3: "D#4",
    KeyE: "E4",
    KeyR: "F4",
    Digit5: "F#4",
    KeyT: "G4",
    Digit6: "G#4",
    KeyY: "A4",
    Digit7: "A#4",
    KeyU: "B4",

    KeyI: "C5",
    Digit9: "C#5",
    KeyO: "D5",
    Digit0: "D#5",
    KeyP: "E5",
  };

  // 生成標準 88 鍵音名陣列（A0 ~ C8）
  function build88Keys() {
    const keys = [];
    // 第 0 八度只有 A0, A#0, B0
    ["A", "A#", "B"].forEach((note) => {
      keys.push({
        note: `${note}0`,
        isBlack: note.includes("#"),
        octave: 0,
      });
    });

    // 第 1 到第 7 八度（C1 ~ B7）
    for (let oct = 1; oct <= 7; oct++) {
      WHITE_NOTES_IN_OCTAVE.forEach((wNote) => {
        keys.push({
          note: `${wNote}${oct}`,
          isBlack: false,
          octave: oct,
        });
        const bNote = HAS_BLACK_AFTER[wNote];
        if (bNote) {
          keys.push({
            note: `${bNote}${oct}`,
            isBlack: true,
            octave: oct,
          });
        }
      });
    }

    // 第 88 鍵：C8
    keys.push({
      note: "C8",
      isBlack: false,
      octave: 8,
    });

    return keys;
  }

  const all88Keys = build88Keys();
  const keyElementsByNote = new Map();
  const activeNotes = new Set();

  // 音頻狀態與節點
  let sampler = null;
  let isSamplerReady = false;
  let isAudioUnlocked = false;
  let recordStreamDest = null;

  const statusDot = document.getElementById("status-dot");
  const statusText = document.getElementById("status-text");
  const keyboardEl = document.getElementById("piano-keyboard");
  const scrollWrapperEl = document.getElementById("piano-scroll-wrapper");
  const scaleSlider = document.getElementById("key-scale-slider");
  const scaleValueLabel = document.getElementById("key-scale-value");

  function setStatus(text, loading = false) {
    if (statusText) statusText.textContent = text;
    if (statusDot) {
      statusDot.classList.toggle("loading", loading);
    }
  }

  // 初始化 Tone.js 與 Salamander Grand Piano 真實採樣音源
  function initAudioEngine() {
    if (sampler) return;

    setStatus("正在載入 Salamander 三角鋼琴採樣...", true);

    // 建立純淨錄音輸出節點（不接麥克風，只接鋼琴音頻輸出）
    const rawCtx = Tone.getContext().rawContext;
    recordStreamDest = rawCtx.createMediaStreamDestination();

    const reverb = new Tone.Reverb({
      decay: 2.2,
      preDelay: 0.015,
      wet: 0.22,
    }).toDestination();

    // 同時將音頻送往喇叭輸出與純淨內錄串流節點
    reverb.connect(recordStreamDest);

    sampler = new Tone.Sampler({
      urls: {
        A0: "A0.mp3",
        C1: "C1.mp3",
        "D#1": "Ds1.mp3",
        "F#1": "Fs1.mp3",
        A1: "A1.mp3",
        C2: "C2.mp3",
        "D#2": "Ds2.mp3",
        "F#2": "Fs2.mp3",
        A2: "A2.mp3",
        C3: "C3.mp3",
        "D#3": "Ds3.mp3",
        "F#3": "Fs3.mp3",
        A3: "A3.mp3",
        C4: "C4.mp3",
        "D#4": "Ds4.mp3",
        "F#4": "Fs4.mp3",
        A4: "A4.mp3",
        C5: "C5.mp3",
        "D#5": "Ds5.mp3",
        "F#5": "Fs5.mp3",
        A5: "A5.mp3",
        C6: "C6.mp3",
        "D#6": "Ds6.mp3",
        "F#6": "Fs6.mp3",
        A6: "A6.mp3",
        C7: "C7.mp3",
        "D#7": "Ds7.mp3",
        "F#7": "Fs7.mp3",
        A7: "A7.mp3",
        C8: "C8.mp3",
      },
      release: 1.8,
      baseUrl: "https://tonejs.github.io/audio/salamander/",
      onload: () => {
        isSamplerReady = true;
        setStatus("Salamander 三角鋼琴已就緒", false);
      },
      onerror: () => {
        setStatus("採樣載入逾時，請檢查網路後重試", false);
      },
    }).connect(reverb);
  }

  async function ensureAudioStarted() {
    if (!sampler) {
      initAudioEngine();
    }
    if (Tone.context && Tone.context.state === "suspended") {
      await Tone.context.resume();
    }
    if (!isAudioUnlocked) {
      await Tone.start();
      isAudioUnlocked = true;
    }
  }

  // 播放音符（按下）
  async function triggerNoteOn(note) {
    if (!note) return;
    if (typeof Tone !== "undefined") {
      try {
        await Tone.start();
        if (Tone.context && Tone.context.state === "suspended") {
          await Tone.context.resume();
        }
      } catch (e) {
        console.warn("音訊喚醒失敗：", e);
      }
    }
    if (!sampler) {
      initAudioEngine();
    }

    const keyEl = keyElementsByNote.get(note);
    if (keyEl) {
      keyEl.classList.add("active");
    }

    if (activeNotes.has(note) && sampler) {
      sampler.triggerRelease(note, Tone.now());
    }
    activeNotes.add(note);

    if (sampler) {
      sampler.triggerAttack(note, Tone.now(), 0.9);
    }
  }

  // 釋放音符（放開）
  function triggerNoteOff(note) {
    if (!note) return;
    const keyEl = keyElementsByNote.get(note);
    if (keyEl) {
      keyEl.classList.remove("active");
    }
    activeNotes.delete(note);

    if (sampler) {
      sampler.triggerRelease(note, Tone.now());
    }
  }

  // 渲染 88 鍵結構
  function render88Keyboard() {
    if (!keyboardEl) return;
    keyboardEl.innerHTML = "";
    keyElementsByNote.clear();

    const whiteKeys = all88Keys.filter((k) => !k.isBlack);
    const blackKeys = all88Keys.filter((k) => k.isBlack);

    // 先建立所有白鍵
    whiteKeys.forEach((k, index) => {
      const btn = document.createElement("div");
      btn.className = "key-white";
      btn.dataset.note = k.note;
      btn.dataset.whiteIndex = String(index);

      const bindSpan = document.createElement("span");
      bindSpan.className = "key-bind-label";
      bindSpan.dataset.bindFor = k.note;

      const noteSpan = document.createElement("span");
      noteSpan.className = "key-note-name";
      noteSpan.textContent = k.note;

      btn.appendChild(bindSpan);
      btn.appendChild(noteSpan);
      keyboardEl.appendChild(btn);
      keyElementsByNote.set(k.note, btn);
    });

    // 再建立所有黑鍵並依白鍵索引精準定位
    const noteToWhiteIndex = new Map();
    let wCounter = 0;
    all88Keys.forEach((k) => {
      if (!k.isBlack) {
        noteToWhiteIndex.set(k.note, wCounter);
        wCounter++;
      } else {
        // 該黑鍵緊跟在前一個白鍵之後，索引為 wCounter - 1
        noteToWhiteIndex.set(k.note, wCounter - 1);
      }
    });

    blackKeys.forEach((k) => {
      const prevWhiteIdx = noteToWhiteIndex.get(k.note) ?? 0;
      const btn = document.createElement("div");
      btn.className = "key-black";
      btn.dataset.note = k.note;
      btn.dataset.afterWhiteIndex = String(prevWhiteIdx);

      const bindSpan = document.createElement("span");
      bindSpan.className = "key-bind-label";
      bindSpan.dataset.bindFor = k.note;

      const noteSpan = document.createElement("span");
      noteSpan.className = "key-note-name";
      noteSpan.textContent = k.note;

      btn.appendChild(bindSpan);
      btn.appendChild(noteSpan);
      keyboardEl.appendChild(btn);
      keyElementsByNote.set(k.note, btn);
    });

    updateKeyScale(parseFloat(scaleSlider?.value || "1"));
  }

  // 即時更新琴鍵寬高與黑鍵精準位置
  function updateKeyScale(scale) {
    const safeScale = Math.min(1.6, Math.max(0.65, scale || 1));
    const baseWhiteW = 44;
    const baseWhiteH = 210;
    const baseBlackW = 28;
    const baseBlackH = 132;

    const whiteW = Math.round(baseWhiteW * safeScale);
    const whiteH = Math.round(baseWhiteH * safeScale);
    const blackW = Math.round(baseBlackW * safeScale);
    const blackH = Math.round(baseBlackH * safeScale);

    document.documentElement.style.setProperty("--white-key-w", `${whiteW}px`);
    document.documentElement.style.setProperty("--white-key-h", `${whiteH}px`);
    document.documentElement.style.setProperty("--black-key-w", `${blackW}px`);
    document.documentElement.style.setProperty("--black-key-h", `${blackH}px`);

    // 重新計算黑鍵水平位置：位於前一個白鍵右邊緣附近
    keyboardEl.querySelectorAll(".key-black").forEach((blackEl) => {
      const afterIdx = parseInt(blackEl.dataset.afterWhiteIndex || "0", 10);
      const leftPos = (afterIdx + 1) * whiteW - Math.round(blackW / 2);
      blackEl.style.left = `${leftPos}px`;
    });

    if (scaleValueLabel) {
      scaleValueLabel.textContent = `${Math.round(safeScale * 100)}%`;
    }
  }

  // 音區快速跳轉
  function scrollToNote(note) {
    const targetEl = keyElementsByNote.get(note);
    if (!targetEl || !scrollWrapperEl) return;
    const targetLeft = targetEl.offsetLeft - scrollWrapperEl.clientWidth * 0.25;
    scrollWrapperEl.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: "smooth",
    });
  }

  // 綁定滑塊與音區跳轉按鈕事件
  if (scaleSlider) {
    scaleSlider.addEventListener("input", (e) => {
      updateKeyScale(parseFloat(e.target.value));
    });
  }

  document.querySelectorAll(".oct-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const note = btn.dataset.note;
      if (note) scrollToNote(note);
    });
  });

  render88Keyboard();
  // 預設捲動到中央 C (C4) 附近，方便一眼看到常用音區
  setTimeout(() => scrollToNote("C4"), 120);

let isSustainOn = false;
  const sustainedNotes = new Set();
  const sustainBtn = document.getElementById("sustain-pedal-btn");
  const sustainBtnText = document.getElementById("sustain-btn-text");

  function setSustain(active) {
    isSustainOn = Boolean(active);
    if (sustainBtn) {
      sustainBtn.classList.toggle("sustain-active", isSustainOn);
    }
    if (sustainBtnText) {
      sustainBtnText.textContent = isSustainOn ? "🦶 延音踏板：開" : "🦶 延音踏板：關";
    }
    if (!isSustainOn) {
      sustainedNotes.forEach((note) => {
        if (!activeNotes.has(note) && sampler) {
          sampler.triggerRelease(note, Tone.now());
        }
      });
      sustainedNotes.clear();
    }
  }

  const baseTriggerNoteOn = triggerNoteOn;
  triggerNoteOn = async function (note) {
    sustainedNotes.delete(note);
    return baseTriggerNoteOn(note);
  };

  triggerNoteOff = function (note) {
    if (!note) return;
    const keyEl = keyElementsByNote.get(note);
    if (keyEl) {
      keyEl.classList.remove("active");
    }
    activeNotes.delete(note);

    if (isSustainOn) {
      sustainedNotes.add(note);
      return;
    }

    if (sampler) {
      sampler.triggerRelease(note, Tone.now());
    }
  };

  if (sustainBtn) {
    sustainBtn.addEventListener("click", () => {
      setSustain(!isSustainOn);
    });
  }

  // 暴露給 input-and-record.js 使用的介面
  window.PianoEngine = {
    DEFAULT_KEY_BINDINGS,
    triggerNoteOn,
    triggerNoteOff,
    scrollToNote,
    getRecordStream: () => (recordStreamDest ? recordStreamDest.stream : null),
    getKeyElement: (note) => keyElementsByNote.get(note),
    initAudioEngine,
    setSustain,
    isSustainActive: () => isSustainOn,
  };
})();

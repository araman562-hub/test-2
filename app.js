/**
 * Antokha - English Pronunciation Tutor
 * HTML + CSS + JavaScript only - no React or Node.js
 * Supports: lip tracking (MediaPipe) + speech recognition (Web Speech API)
 */

// ============ Lessons ============
const LESSONS = [
  { id: '1', word: 'Hello', phonetics: '/həˈloʊ/', tip: 'Start with a clear H sound, then round your lips forward for the O.' },
  { id: '2', word: 'World', phonetics: '/wɜːrld/', tip: 'Bring your lips together for W, then open them slowly while keeping the tongue back.' },
  { id: '3', word: 'Think', phonetics: '/θɪŋk/', tip: 'Place the tongue gently between the teeth for the TH sound.' },
  { id: '4', word: 'Thank', phonetics: '/θæŋk/', tip: 'Same TH as in "Think", but open your mouth wider for the short A.' },
  { id: '5', word: 'Beautiful', phonetics: '/ˈbjuːtɪfl/', tip: 'Break it into parts: beau-ti-ful, and keep the long U smooth.' },
  { id: '6', word: 'Pronunciation', phonetics: '/prəˌnʌnsiˈeɪʃn/', tip: 'Focus on prə-NUN-see-AY-shən, making each syllable clear.' },
];

// ============ Elements ============
const video = document.getElementById('video');
const videoPlaceholder = document.getElementById('video-placeholder');
const canvas = document.getElementById('mouth-canvas');
const ctx = canvas.getContext('2d');
const cameraBtn = document.getElementById('camera-btn');
const faceError = document.getElementById('face-error');
const speechBtn = document.getElementById('speech-btn');
const speechError = document.getElementById('speech-error');
const transcriptBox = document.getElementById('transcript-box');
const transcriptEl = document.getElementById('transcript');
const targetWordEl = document.getElementById('target-word');
const wordEl = document.getElementById('word');
const phoneticsEl = document.getElementById('phonetics');
const tipEl = document.getElementById('tip');
const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const hearBtn = document.getElementById('hear-btn');
const feedbackEl = document.getElementById('feedback-msg');

// ============ State ============
let state = {
  currentIndex: 0,
  cameraActive: false,
  stream: null,
  isListening: false,
  transcript: '',
  interimTranscript: '',
  faceMesh: null,
  landmarks: null,
  speechRecognition: null,
};

// ============ Text-to-Speech (AI says the word) ============
function getEnglishVoice() {
  const voices = speechSynthesis.getVoices();
  const en = voices.find(v => v.lang.startsWith('en') && v.name.includes('Google')) ||
    voices.find(v => v.lang.startsWith('en-US')) ||
    voices.find(v => v.lang.startsWith('en'));
  return en || voices[0];
}

function speakWord(word) {
  if (!word || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(word);
  u.lang = 'en-US';
  u.rate = 0.9;
  u.pitch = 1;
  const voice = getEnglishVoice();
  if (voice) u.voice = voice;
  speechSynthesis.speak(u);
}

// Preload voices (required in some browsers like Chrome)
if (window.speechSynthesis) {
  speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}

// ============ Pronunciation comparison ============
function normalizeText(s) {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isCorrectPronounciation(transcript, targetWord) {
  const t = normalizeText(transcript);
  const w = normalizeText(targetWord);
  if (!t) return false;
  return t === w || t.includes(w) || w.includes(t);
}

// ============ Web Speech API ============
const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;

function initSpeech() {
  if (!SpeechRecognitionAPI) {
    speechError.textContent = 'Your browser does not support speech recognition. Please try Chrome or Edge.';
    return;
  }

  const recognition = new SpeechRecognitionAPI();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';
  recognition.maxAlternatives = 3;

  recognition.onresult = (event) => {
    let final = '';
    let interim = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript ?? '';
      if (result.isFinal) {
        final += text;
      } else {
        interim += text;
      }
    }
    if (final) state.transcript += final;
    state.interimTranscript = interim;
    updateTranscript();
  };

  recognition.onerror = (e) => {
    const err = e.error;
    if (err === 'aborted') return;
    if (err === 'no-speech') speechError.textContent = 'No speech detected. Please try again.';
    else if (err === 'audio-capture') speechError.textContent = 'Could not access the microphone.';
    else if (err === 'not-allowed') speechError.textContent = 'Please allow microphone access in your browser.';
    else speechError.textContent = 'An error occurred during speech recognition. Please try again.';
  };

  recognition.onend = () => {
    state.isListening = false;
    speechBtn.textContent = '🎤 Start recording';
    speechBtn.classList.remove('recording');
    drawMouth();

    const lesson = LESSONS[state.currentIndex];
    const target = lesson?.word || '';
    const said = state.transcript.trim();

    if (said && !isCorrectPronounciation(said, target)) {
      feedbackEl.textContent = 'Pronunciation not correct. Listen to the correct pronunciation ↓';
      feedbackEl.className = 'feedback-msg wrong';
      setTimeout(() => speakWord(target), 500);
    } else if (said && isCorrectPronounciation(said, target)) {
      feedbackEl.textContent = 'Great job! Correct pronunciation ✓';
      feedbackEl.className = 'feedback-msg correct';
    } else if (!said) {
      feedbackEl.textContent = 'No word detected. Listen to the correct pronunciation.';
      feedbackEl.className = 'feedback-msg wrong';
      speakWord(target);
    }
  };

  state.speechRecognition = recognition;
}

function startListening() {
  if (!state.speechRecognition) return;
  state.transcript = '';
  state.interimTranscript = '';
  feedbackEl.textContent = '';
  feedbackEl.className = 'feedback-msg';
  transcriptBox.classList.remove('hidden');
  updateTranscript();
  speechSynthesis.cancel();
  state.speechRecognition.start();
  state.isListening = true;
  speechBtn.textContent = '⏹ Stop recording';
  speechBtn.classList.add('recording');
}

function stopListening() {
  if (state.speechRecognition) state.speechRecognition.stop();
}

function updateTranscript() {
  transcriptEl.innerHTML = state.transcript + '<span class="interim">' + state.interimTranscript + '</span>';
}

// ============ MediaPipe Face Mesh ============
async function initFaceMesh() {
  try {
    const { FaceMesh } = await import('https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4/+esm');
    const faceMesh = new FaceMesh({
      locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4/${file}`,
    });

    faceMesh.setOptions({
      maxNumFaces: 1,
      refineLandmarks: true,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    faceMesh.onResults((results) => {
      if (results.multiFaceLandmarks?.[0]) {
        state.landmarks = results.multiFaceLandmarks[0];
      } else {
        state.landmarks = null;
      }
    });

    state.faceMesh = faceMesh;
    faceError.textContent = '';
    return true;
  } catch (e) {
    console.warn('MediaPipe Face Mesh:', e);
    faceError.textContent = 'Lip tracking is not available. Use the animated mouth illustration instead.';
    return false;
  }
}

async function processVideoFrame() {
  if (!state.faceMesh || !video || video.readyState < 2) return;
  try {
    await state.faceMesh.send({ image: video });
  } catch (e) {
    console.warn('Face mesh:', e);
  }
  requestAnimationFrame(processVideoFrame);
}

// ============ Camera ============
async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: 640, height: 480, facingMode: 'user' },
    });
    video.srcObject = stream;
    video.classList.add('active');
    videoPlaceholder.classList.add('hidden');
    state.stream = stream;
    state.cameraActive = true;
    cameraBtn.textContent = 'Stop lip tracking';
    cameraBtn.classList.add('active');

    video.onloadedmetadata = () => {
      video.play();
      if (state.faceMesh) processVideoFrame();
    };
  } catch (e) {
    faceError.textContent = 'Could not access the camera. Please check permissions.';
  }
}

function stopCamera() {
  state.stream?.getTracks().forEach((t) => t.stop());
  state.stream = null;
  state.cameraActive = false;
  state.landmarks = null;
  video.srcObject = null;
  video.classList.remove('active');
  videoPlaceholder.classList.remove('hidden');
  cameraBtn.textContent = 'Start lip tracking';
  cameraBtn.classList.remove('active');
  drawMouth();
}

// ============ Drawing mouth, lips, and jaw ============
const LIP_INDICES = {
  upper: [61, 185, 40, 39, 0, 267, 269, 270],
  lower: [146, 91, 181, 84, 17, 314, 405, 321],
};
// Jaw line - from chin to cheek
const JAW_INDICES = [152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

function drawFaceMeshLandmarks() {
  if (!state.landmarks?.length) return false;

  const pts = state.landmarks;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);

  const scaleX = w;
  const scaleY = h;
  const toCanvas = (p) => ({ x: (1 - p.x) * scaleX, y: p.y * scaleY });

  // Jaw line
  ctx.beginPath();
  JAW_INDICES.forEach((i, idx) => {
    const p = pts[i];
    if (p) {
      const { x, y } = toCanvas(p);
      idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
  });
  ctx.strokeStyle = 'rgba(14, 165, 233, 0.7)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Upper lip
  ctx.beginPath();
  LIP_INDICES.upper.forEach((i, idx) => {
    const p = pts[i];
    if (p) {
      const { x, y } = toCanvas(p);
      idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(14, 165, 233, 0.4)';
  ctx.fill();
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Lower lip
  ctx.beginPath();
  LIP_INDICES.lower.forEach((i, idx) => {
    const p = pts[i];
    if (p) {
      const { x, y } = toCanvas(p);
      idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
  });
  ctx.closePath();
  ctx.fillStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.stroke();

  return true;
}

function drawAnimatedMouth() {
  const w = canvas.width;
  const h = canvas.height;
  const cx = w / 2;
  const cy = h / 2;

  ctx.clearRect(0, 0, w, h);

  // Face background
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.4, h * 0.45, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e0f2fe';
  ctx.fill();
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 2;
  ctx.stroke();

  const mouthOpen = state.isListening ? 15 + Math.sin(Date.now() / 100) * 5 : 5;
  const mouthWidth = 60 + (state.isListening ? 10 : 0);

  // Upper lip
  ctx.beginPath();
  ctx.moveTo(cx - mouthWidth, cy);
  ctx.quadraticCurveTo(cx - mouthWidth / 2, cy - 10, cx, cy - mouthOpen);
  ctx.quadraticCurveTo(cx + mouthWidth / 2, cy - 10, cx + mouthWidth, cy);
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Lower lip
  ctx.beginPath();
  ctx.moveTo(cx - mouthWidth, cy);
  ctx.quadraticCurveTo(cx - mouthWidth / 2, cy + 12, cx, cy + mouthOpen);
  ctx.quadraticCurveTo(cx + mouthWidth / 2, cy + 12, cx + mouthWidth, cy);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (state.isListening) {
    ctx.beginPath();
    ctx.ellipse(cx, cy + mouthOpen / 2, mouthWidth * 0.6, mouthOpen, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(2, 132, 199, 0.3)';
    ctx.fill();
  }
}

function drawMouth() {
  if (!ctx) return;

  const rect = canvas.getBoundingClientRect();
  const w = rect.width;
  const h = rect.height;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const hasLandmarks = state.cameraActive && state.landmarks?.length;
  const drawn = hasLandmarks && drawFaceMeshLandmarks();
  if (!drawn) drawAnimatedMouth();

  requestAnimationFrame(drawMouth);
}

// ============ Lessons ============
function updateLesson() {
  const lesson = LESSONS[state.currentIndex];
  wordEl.textContent = lesson.word;
  phoneticsEl.textContent = lesson.phonetics;
  tipEl.textContent = lesson.tip;
  targetWordEl.textContent = lesson.word;
  feedbackEl.textContent = '';

  prevBtn.disabled = state.currentIndex === 0;
  nextBtn.disabled = state.currentIndex === LESSONS.length - 1;
}

// ============ Event Listeners ============
cameraBtn.addEventListener('click', () => {
  if (state.cameraActive) stopCamera();
  else startCamera();
});

speechBtn.addEventListener('click', () => {
  if (state.isListening) stopListening();
  else startListening();
});

prevBtn.addEventListener('click', () => {
  if (state.currentIndex > 0) {
    state.currentIndex--;
    updateLesson();
  }
});

nextBtn.addEventListener('click', () => {
  if (state.currentIndex < LESSONS.length - 1) {
    state.currentIndex++;
    updateLesson();
  }
});

hearBtn.addEventListener('click', () => {
  const lesson = LESSONS[state.currentIndex];
  if (lesson?.word) {
    speakWord(lesson.word);
    feedbackEl.textContent = 'استمع للنطق الصحيح...';
    feedbackEl.className = 'feedback-msg';
  }
});

// ============ التهيئة ============
async function init() {
  initSpeech();
  await initFaceMesh();
  updateLesson();
  drawMouth();

  window.addEventListener('resize', () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
  });
}

init();

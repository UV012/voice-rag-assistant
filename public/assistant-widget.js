(function () {
  "use strict";

  // Local development
  const BACKEND_URL = "http://localhost:3001";

  // Production
  // const BACKEND_URL = "https://your-domain.com";

  // ---------- Feature detection ----------
  const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
  const speechRecognitionSupported = !!SpeechRecognitionAPI;
  const speechSynthesisSupported = "speechSynthesis" in window;

  // ---------- Session ----------
  const sessionId = crypto.randomUUID();

  // ---------- Inject styles ----------
  const style = document.createElement("style");
  style.textContent = `
    #misspl-assistant-toggle { padding: 0; overflow: hidden; }
    #misspl-avatar-photo-small, #misspl-avatar-photo-large {
      width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%;
    }
    #misspl-avatar-photo-large { border-radius: 8px; }
    .misspl-avatar-wrap { position: relative; display: inline-block; }
    .misspl-mouth {
      position: absolute;
      width: 14%; height: 1.8%;
      background: #3a1414;
      border-radius: 50%;
      transform: translate(-50%, -50%) scaleY(1);
      transition: transform 0.08s ease-out;
      pointer-events: none;
    }
    #misspl-assistant-toggle {
      transition: transform 0.25s ease;
    }
    #misspl-assistant-toggle.expanded {
      transform: scale(1.15);
    }
    #misspl-assistant-toggle { position: fixed; bottom: 20px; right: 20px; width: 60px; height: 60px; border-radius: 50%; background: #1967d2; color: white; display: flex; align-items: center; justify-content: center; font-size: 28px; cursor: pointer; box-shadow: 0 4px 12px rgba(0,0,0,0.25); z-index: 9999; border: none; }
    #misspl-assistant-panel { position: fixed; bottom: 120px; right: 20px; width: 340px; max-width: 90vw; height: 480px; max-height: 70vh; background: white; border-radius: 12px; box-shadow: 0 8px 30px rgba(0,0,0,0.3); display: none; flex-direction: column; overflow: hidden; z-index: 9999; font-family: system-ui, sans-serif; }
    #misspl-assistant-panel.open { display: flex; }
    #misspl-assistant-header { background: #1967d2; color: white; padding: 12px 14px; display: flex; align-items: center; justify-content: space-between; }
    #misspl-assistant-header .title { font-weight: 600; font-size: 15px; }
    #misspl-voice-toggle-label { display: flex; align-items: center; gap: 6px; font-size: 12px; cursor: pointer; }
    #misspl-close-btn { background: none; border: none; color: white; font-size: 20px; cursor: pointer; line-height: 1; }
    #misspl-messages { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 10px; background: #f7f8fa; }
    .misspl-msg { max-width: 80%; padding: 8px 12px; border-radius: 10px; font-size: 14px; line-height: 1.4; position: relative; white-space: pre-wrap; }
    .misspl-msg.user { align-self: flex-end; background: #1967d2; color: white; border-bottom-right-radius: 2px; }
    .misspl-msg.assistant { align-self: flex-start; background: white; border: 1px solid #ddd; border-bottom-left-radius: 2px; padding-right: 30px; }
    .misspl-speak-btn { position: absolute; bottom: 4px; right: 6px; background: none; border: none; cursor: pointer; font-size: 13px; opacity: 0.6; }
    .misspl-speak-btn:hover { opacity: 1; }
    #misspl-input-row { display: flex; align-items: center; gap: 6px; padding: 10px; border-top: 1px solid #eee; }
    #misspl-input { flex: 1; border: 1px solid #ccc; border-radius: 18px; padding: 8px 12px; font-size: 14px; outline: none; }
    #misspl-mic-btn, #misspl-send-btn { background: none; border: none; font-size: 18px; cursor: pointer; padding: 4px 6px; }
    #misspl-mic-btn.listening { color: #d93025; animation: misspl-pulse 1s infinite; }
    @keyframes misspl-pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
  `;
  document.head.appendChild(style);

  // ---------- Inject HTML ----------
  // const toggleBtn = document.createElement("button");
  // toggleBtn.id = "misspl-assistant-toggle";
  // toggleBtn.innerHTML = "🤖";
  // document.body.appendChild(toggleBtn);

  // Replace the plain div/button toggle with the dotlottie-wc element:
  // const toggleBtn = document.createElement("dotlottie-wc");
  // toggleBtn.id = "misspl-assistant-toggle";
  // toggleBtn.setAttribute("src", "https://lottie.host/1830ddad-8c6b-48c9-876b-a5d5212c6a71/SmvhU01RnZ.lottie");
  // toggleBtn.setAttribute("autoplay", "true");
  // toggleBtn.setAttribute("loop", "true");
  // toggleBtn.setAttribute("speed", "1");
  // document.body.appendChild(toggleBtn);

  // MOUTH POSITION — estimated from your actual photo (352×472px)
  const MOUTH_POS = { left: 48, top: 40 };
  const AVATAR_PHOTO_URL = "my-face.JPG"; // note: uppercase .JPG to match your actual filename — Windows is case-insensitive but many static file servers are NOT

  // ---------- Replace the old toggleBtn creation with this ----------
  const toggleBtn = document.createElement("button");
  toggleBtn.id = "misspl-assistant-toggle";
  toggleBtn.innerHTML = `
    <div class="misspl-avatar-wrap" style="width:60px;height:60px;">
      <img id="misspl-avatar-photo-small" src="${AVATAR_PHOTO_URL}" />
      <div class="misspl-mouth" id="misspl-mouth-small" style="left:${MOUTH_POS.left}%; top:${MOUTH_POS.top}%;"></div>
    </div>
  `;
  document.body.appendChild(toggleBtn);

  // ---------- Add a large avatar into the panel header (put this inside panel.innerHTML, above the title) ----------
  // Insert this markup right after <div id="misspl-assistant-header"> opens:
  //   <div class="misspl-avatar-wrap" style="width:44px;height:44px;">
  //     <img id="misspl-avatar-photo-large" src="${AVATAR_PHOTO_URL}" />
  //     <div class="misspl-mouth" id="misspl-mouth-large" style="left:${MOUTH_POS.left}%; top:${MOUTH_POS.top}%;"></div>
  //   </div>

  const panel = document.createElement("div");
  panel.id = "misspl-assistant-panel";
  panel.innerHTML = `
    <div id="misspl-assistant-header">
      <div class="misspl-avatar-wrap" style="width:44px;height:44px;">
        <img id="misspl-avatar-photo-large" src="${AVATAR_PHOTO_URL}" />
        <div class="misspl-mouth" id="misspl-mouth-large" style="left:${MOUTH_POS.left}%; top:${MOUTH_POS.top}%;"></div>
      </div>
      <span class="title">MISSPL Assistant</span>
      <label id="misspl-voice-toggle-label">
        <input type="checkbox" id="misspl-voice-toggle" />
        Voice mode
      </label>
      <button id="misspl-close-btn">&times;</button>
    </div>
    <div id="misspl-messages"></div>
    <div id="misspl-input-row">
      <input type="text" id="misspl-input" placeholder="Ask us anything..." />
      <button id="misspl-mic-btn" title="Speak">🎤</button>
      <button id="misspl-send-btn" title="Send">➤</button>
    </div>
  `;
  document.body.appendChild(panel);

  if (!speechRecognitionSupported) {
    panel.querySelector("#misspl-mic-btn").style.display = "none";
  }
  if (!speechRecognitionSupported || !speechSynthesisSupported) {
    panel.querySelector("#misspl-voice-toggle-label").style.display = "none";
  }

  // ---------- Elements ----------
  const messagesEl = panel.querySelector("#misspl-messages");
  const inputEl = panel.querySelector("#misspl-input");
  const micBtn = panel.querySelector("#misspl-mic-btn");
  const sendBtn = panel.querySelector("#misspl-send-btn");
  const voiceToggle = panel.querySelector("#misspl-voice-toggle");

  // ---------- State ----------
  let isListening = false;
  let isSpeaking = false;

  // ---------- Open/close ----------
  let hasWelcomed = false;
  // toggleBtn.addEventListener("click", () => {
  //   panel.classList.toggle("open");
  //   if (panel.classList.contains("open") && !hasWelcomed) {
  //     hasWelcomed = true;
  //     addMessage("assistant",
  //       "👋 Welcome to Maas Infosolutions (MISSPL)!\nWe help businesses with Software Development, Cloud Solutions, Cybersecurity, IT Infrastructure, and more. Ask me anything about our services, and I'll be happy to help."
  //     );
  //   }
  // });
  // In your toggleBtn click handler (enlarge on open):
  toggleBtn.addEventListener("click", () => {
    panel.classList.toggle("open");
    const opening = panel.classList.contains("open");
    toggleBtn.classList.toggle("expanded", opening);

    if (opening && !hasWelcomed) {
      hasWelcomed = true;
      const welcomeMsg = "Welcome to Maas Infosolutions!\nWe help businesses with Software Development, Cloud Solutions, Cybersecurity, IT Infrastructure, and more. Ask me anything about our services, and I'll be happy to help.";
      addMessage("assistant", welcomeMsg);
      speakText(welcomeMsg);
    }
  });

  panel.querySelector("#misspl-close-btn").addEventListener("click", () => {
    panel.classList.remove("open");
    stopListening();
    window.speechSynthesis.cancel();
  });

  // ---------- Rendering ----------
  function addMessage(role, text) {
    const msgEl = document.createElement("div");
    msgEl.className = `misspl-msg ${role}`;
    msgEl.textContent = text;

    if (role === "assistant" && speechSynthesisSupported) {
      const speakBtn = document.createElement("button");
      speakBtn.className = "misspl-speak-btn";
      speakBtn.innerHTML = "🔊";
      speakBtn.title = "Listen";
      speakBtn.addEventListener("click", () => speakText(text));
      msgEl.appendChild(speakBtn);
    }

    messagesEl.appendChild(msgEl);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return msgEl;
  }

  // ---------- Sending messages ----------
  async function sendMessage(text) {
    const trimmed = text.trim();
    if (!trimmed) return;

    addMessage("user", trimmed);
    inputEl.value = "";

    let reply;
    try {
      const res = await fetch(`${BACKEND_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: trimmed }),
      });
      const data = await res.json();
      reply = data.reply || "Sorry, I couldn't process that.";
    } catch (err) {
      console.error("Assistant request failed:", err);
      reply = "Sorry, something went wrong reaching the assistant. Please try again.";
    }

    addMessage("assistant", reply);
    handleVoiceModeAfterReply(reply);
  }

  sendBtn.addEventListener("click", () => sendMessage(inputEl.value));
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendMessage(inputEl.value);
  });

  // ---------- Text-to-speech ----------
  // function speakText(text) {
  //   if (!speechSynthesisSupported) return;
  //   window.speechSynthesis.cancel();
  //   const utterance = new SpeechSynthesisUtterance(text);
  //   isSpeaking = true;
  //   utterance.onend = () => {
  //     isSpeaking = false;
  //     onSpeechEnd();
  //   };
  //   utterance.onerror = () => {
  //     isSpeaking = false;
  //   };
  //   window.speechSynthesis.speak(utterance);
  // }

  // In speakText — swap speed + glow instead of a separate animation:
  // function speakText(text) {
  //   if (!speechSynthesisSupported) return;
  //   window.speechSynthesis.cancel();
  //   const utterance = new SpeechSynthesisUtterance(text);
  //   isSpeaking = true;
  //   toggleBtn.setAttribute("speed", "1.6");
  //   toggleBtn.classList.add("talking");

  //   utterance.onend = () => {
  //     isSpeaking = false;
  //     toggleBtn.setAttribute("speed", "1");
  //     toggleBtn.classList.remove("talking");
  //     onSpeechEnd();
  //   };
  //   utterance.onerror = () => {
  //     isSpeaking = false;
  //     toggleBtn.setAttribute("speed", "1");
  //     toggleBtn.classList.remove("talking");
  //   };
  //   window.speechSynthesis.speak(utterance);
  // }

  function pulseMouths(open) {
  const scale = open ? 2.2 : 1;
  const small = document.getElementById("misspl-mouth-small");
  const large = document.getElementById("misspl-mouth-large");
  if (small) small.style.transform = `translate(-50%, -50%) scaleY(${scale})`;
  if (large) large.style.transform = `translate(-50%, -50%) scaleY(${scale})`;
  }

  function speakText(text) {
    if (!speechSynthesisSupported) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    isSpeaking = true;

    utterance.onboundary = (event) => {
      if (event.name === "word") {
        pulseMouths(true);
        setTimeout(() => pulseMouths(false), 120);
      }
    };

    utterance.onend = () => {
      isSpeaking = false;
      pulseMouths(false);
      onSpeechEnd();
    };
    utterance.onerror = () => {
      isSpeaking = false;
      pulseMouths(false);
    };

    window.speechSynthesis.speak(utterance);
  }

  // ---------- Speech-to-text ----------
  let recognition = null;
  if (speechRecognitionSupported) {
    recognition = new SpeechRecognitionAPI();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onresult = (Event) => {
      const transcript = Event.results[0][0].transcript;
      inputEl.value = transcript;
      sendMessage(transcript);
    };

    recognition.onerror = (Event) => {
      console.error("Speech recognition error:", Event.error);
      isListening = false;
      micBtn.classList.remove("listening");
    };

    recognition.onend = () => {
      isListening = false;
      micBtn.classList.remove("listening");
    };
  }

  function startListening() {
    if (!recognition || isListening) return;
    isListening = true;
    micBtn.classList.add("listening");
    recognition.start();
  }

  function stopListening() {
    if (recognition && isListening) recognition.stop();
  }

  micBtn.addEventListener("click", () => {
    if (isListening) {
      stopListening();
    } else {
      if (isSpeaking) {
        window.speechSynthesis.cancel();
        isSpeaking = false;
      }
      startListening();
    }
  });
  
  function handleVoiceModeAfterReply(reply) {
  // Only automate speech when voice mode is enabled.
    if (voiceToggle.checked) {
        speakText(reply);
    }
  }

function onSpeechEnd() {
  // Re-check the toggle NOW (not when speech started).
  // The user may have turned it off while the assistant was talking.
    if (voiceToggle.checked) {
        startListening();
    }
  }

// voiceToggle.addEventListener("change", () => {
//   if (!voiceToggle.checked) {
//     // Stop any active listening immediately.
//     stopListening();

//     // Optional but recommended:
//     // stop any speech already in progress so the assistant
//     // doesn't continue talking after voice mode is disabled.
//     window.speechSynthesis.cancel();
//   } else {
//     if (!isSpeaking) {
//       startListening();
//     }
//   }
// });

voiceToggle.addEventListener("change", () => {
  if (!voiceToggle.checked) {
    stopListening();
    window.speechSynthesis.cancel();
  } else {
    if (!isSpeaking) {
      const voiceWelcomeMessage =
        "Voice mode is on. Welcome to Maas Infosolutions! I'm here to help — please go ahead and ask me anything about us or our services like software development, cloud, cybersecurity, IT services and more and I'll answer right away.";

      addMessage("assistant", voiceWelcomeMessage);
      speakText(voiceWelcomeMessage);
      // speakText sets isSpeaking = true and, on utterance.onend, calls
      // onSpeechEnd() — which already re-checks voiceToggle.checked and
      // calls startListening() if it's still on. No new logic needed here;
      // the mic will start automatically once this welcome finishes speaking.
    }
    // If something is already speaking (e.g. a manual 🔊 click was mid-playback),
    // skip the welcome entirely per your call — the loop will simply begin
    // on the next reply instead.
  }
});

})();
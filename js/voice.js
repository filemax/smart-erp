let activeVoiceRecognition = null;

window.startVoiceInput = function(targetInputOrId, btnEl = null) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
        alert('🎤 ඔබගේ Browser එකේ කටහඬින් ටයිප් කිරීමේ (Voice Input) පහසුකම සහාය නොදක්වයි. Google Chrome භාවිතා කරන්න.');
        return;
    }

    const inputEl = (typeof targetInputOrId === 'string')
        ? document.getElementById(targetInputOrId)
        : targetInputOrId;
    if (!inputEl) return;

    if (activeVoiceRecognition) {
        try { activeVoiceRecognition.stop(); } catch (_) {}
        activeVoiceRecognition = null;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'si-LK';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    if (btnEl) btnEl.classList.add('listening');

    recognition.onresult = (event) => {
        const transcript = (event.results && event.results[0] && event.results[0][0])
            ? event.results[0][0].transcript.trim()
            : '';
        if (transcript) {
            if (inputEl.type === 'search') {
                inputEl.value = transcript;
            } else {
                inputEl.value = inputEl.value ? (inputEl.value + ' ' + transcript) : transcript;
            }
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            inputEl.focus();
        }
    };

    recognition.onerror = (event) => {
        if (event.error === 'not-allowed') {
            alert('🎤 Microphone අවසරය (Permission) ලබා දී නැත.');
        }
    };

    recognition.onend = () => {
        if (btnEl) btnEl.classList.remove('listening');
        activeVoiceRecognition = null;
    };

    activeVoiceRecognition = recognition;
    try {
        recognition.start();
    } catch (err) {
        if (btnEl) btnEl.classList.remove('listening');
        activeVoiceRecognition = null;
    }
};

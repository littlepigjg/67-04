const AudioSynth = (function() {
    let audioContext = null;
    let masterGain = null;
    const trackSynths = new Map();
    const activeNotes = new Map();

    function init() {
        if (audioContext) return;
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        masterGain = audioContext.createGain();
        masterGain.gain.value = 0.5;
        masterGain.connect(audioContext.destination);
    }

    function resume() {
        if (audioContext && audioContext.state === 'suspended') {
            audioContext.resume();
        }
    }

    function getContext() {
        return audioContext;
    }

    function midiToFreq(midiNote) {
        return 440 * Math.pow(2, (midiNote - 69) / 12);
    }

    function createTrackSynth(trackId) {
        if (trackSynths.has(trackId)) return trackSynths.get(trackId);

        const gainNode = audioContext.createGain();
        gainNode.gain.value = 0.8;
        gainNode.connect(masterGain);

        const synth = {
            gainNode,
            activeNotes: new Map()
        };

        trackSynths.set(trackId, synth);
        return synth;
    }

    function removeTrackSynth(trackId) {
        const synth = trackSynths.get(trackId);
        if (synth) {
            synth.activeNotes.forEach((osc, noteId) => {
                try {
                    osc.stop();
                    osc.disconnect();
                } catch (e) {}
            });
            synth.gainNode.disconnect();
            trackSynths.delete(trackId);
        }
    }

    function setTrackVolume(trackId, volume) {
        const synth = trackSynths.get(trackId);
        if (synth) {
            synth.gainNode.gain.setValueAtTime(volume, audioContext.currentTime);
        }
    }

    function setTrackMuted(trackId, muted) {
        const synth = trackSynths.get(trackId);
        if (synth) {
            synth.gainNode.gain.setValueAtTime(muted ? 0 : (synth.lastVolume || 0.8), audioContext.currentTime);
            if (!muted) synth.lastVolume = null;
        }
    }

    function noteOn(trackId, noteId, pitch, velocity = 100, when = 0) {
        init();
        resume();

        const synth = createTrackSynth(trackId);
        const startTime = when || audioContext.currentTime;

        const freq = midiToFreq(pitch);
        const vel = velocity / 127;

        const osc1 = audioContext.createOscillator();
        const osc2 = audioContext.createOscillator();
        const gain = audioContext.createGain();
        const filter = audioContext.createBiquadFilter();

        osc1.type = 'sawtooth';
        osc1.frequency.value = freq;

        osc2.type = 'square';
        osc2.frequency.value = freq * 2;

        filter.type = 'lowpass';
        filter.frequency.value = 2000;
        filter.Q.value = 1;

        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(vel * 0.3, startTime + 0.01);
        gain.gain.linearRampToValueAtTime(vel * 0.2, startTime + 0.1);

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(gain);
        gain.connect(synth.gainNode);

        osc1.start(startTime);
        osc2.start(startTime);

        const noteData = { osc1, osc2, gain, filter, pitch, startTime };
        synth.activeNotes.set(noteId, noteData);

        return noteData;
    }

    function noteOff(trackId, noteId, when = 0) {
        const synth = trackSynths.get(trackId);
        if (!synth) return;

        const note = synth.activeNotes.get(noteId);
        if (!note) return;

        const stopTime = when || audioContext.currentTime;
        const releaseTime = 0.1;

        note.gain.gain.cancelScheduledValues(stopTime);
        note.gain.gain.setValueAtTime(note.gain.gain.value, stopTime);
        note.gain.gain.linearRampToValueAtTime(0, stopTime + releaseTime);

        try {
            note.osc1.stop(stopTime + releaseTime);
            note.osc2.stop(stopTime + releaseTime);
        } catch (e) {}

        setTimeout(() => {
            try {
                note.osc1.disconnect();
                note.osc2.disconnect();
                note.gain.disconnect();
                note.filter.disconnect();
            } catch (e) {}
        }, (releaseTime + 0.05) * 1000);

        synth.activeNotes.delete(noteId);
    }

    function allNotesOff(trackId = null) {
        if (trackId) {
            const synth = trackSynths.get(trackId);
            if (synth) {
                synth.activeNotes.forEach((note, id) => {
                    noteOff(trackId, id);
                });
            }
        } else {
            trackSynths.forEach((synth, tid) => {
                synth.activeNotes.forEach((note, id) => {
                    noteOff(tid, id);
                });
            });
        }
    }

    function playNote(trackId, pitch, duration = 0.25, velocity = 100) {
        init();
        resume();

        const noteId = 'temp_' + Date.now() + '_' + Math.random();
        const now = audioContext.currentTime;

        noteOn(trackId, noteId, pitch, velocity, now);
        noteOff(trackId, noteId, now + duration);

        return noteId;
    }

    function setMasterVolume(volume) {
        if (masterGain) {
            masterGain.gain.setValueAtTime(volume, audioContext.currentTime);
        }
    }

    return {
        init,
        resume,
        getContext,
        midiToFreq,
        createTrackSynth,
        removeTrackSynth,
        setTrackVolume,
        setTrackMuted,
        noteOn,
        noteOff,
        allNotesOff,
        playNote,
        setMasterVolume
    };
})();

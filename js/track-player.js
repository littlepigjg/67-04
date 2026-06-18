const TrackPlayer = (function() {
    let startTime = 0;
    let scheduledNotes = [];
    let animationFrameId = null;
    let isPlaying = false;
    let onTimeUpdate = null;

    function beatToSeconds(beat) {
        return (beat / State.bpm) * 60;
    }

    function secondsToBeat(seconds) {
        return (seconds / 60) * State.bpm;
    }

    function getTotalBeats() {
        return State.totalMeasures * State.beatsPerMeasure;
    }

    function hasSoloTrack() {
        return State.tracks.some(t => t.solo);
    }

    function isTrackAudible(track) {
        if (track.muted) return false;
        const soloExists = hasSoloTrack();
        if (soloExists && !track.solo) return false;
        return true;
    }

    function scheduleNotes() {
        const audioCtx = AudioSynth.getContext();
        if (!audioCtx) return;

        const currentAudioTime = audioCtx.currentTime - startTime;
        const currentBeat = secondsToBeat(currentAudioTime);
        const lookAhead = 0.1;
        const lookAheadBeats = secondsToBeat(lookAhead);

        const scheduleEnd = currentBeat + lookAheadBeats;

        State.tracks.forEach(track => {
            if (!isTrackAudible(track)) return;

            AudioSynth.setTrackVolume(track.id, track.volume);

            track.notes.forEach(note => {
                if (note.startTime >= currentBeat && note.startTime < scheduleEnd) {
                    const noteKey = `${track.id}_${note.id}`;
                    if (!scheduledNotes.includes(noteKey)) {
                        scheduledNotes.push(noteKey);
                        const noteStartAudioTime = startTime + beatToSeconds(note.startTime);
                        const noteEndAudioTime = noteStartAudioTime + beatToSeconds(note.duration);

                        AudioSynth.noteOn(track.id, note.id, note.pitch, note.velocity, noteStartAudioTime);
                        AudioSynth.noteOff(track.id, note.id, noteEndAudioTime);
                    }
                }
            });
        });

        scheduledNotes = scheduledNotes.filter(key => {
            const [trackId, noteId] = key.split('_').slice(0, 2);
            const track = State.tracks.find(t => t.id === trackId);
            if (!track) return false;
            const note = track.getNote(noteId);
            if (!note) return false;
            return note.endTime > currentBeat - 1;
        });
    }

    function playLoop() {
        if (!isPlaying) return;

        const audioCtx = AudioSynth.getContext();
        if (audioCtx) {
            const elapsed = audioCtx.currentTime - startTime;
            const currentBeat = secondsToBeat(elapsed);
            State.currentTime = currentBeat;

            if (currentBeat >= getTotalBeats()) {
                stop();
                State.currentTime = 0;
                if (typeof renderPianoRoll === 'function') renderPianoRoll();
                return;
            }

            scheduleNotes();

            if (onTimeUpdate) {
                onTimeUpdate(currentBeat);
            }
        }

        animationFrameId = requestAnimationFrame(playLoop);
    }

    function play() {
        if (isPlaying) return;

        AudioSynth.init();
        AudioSynth.resume();

        const audioCtx = AudioSynth.getContext();
        if (!audioCtx) return;

        isPlaying = true;
        State.isPlaying = true;
        scheduledNotes = [];

        const currentBeat = State.currentTime || 0;
        startTime = audioCtx.currentTime - beatToSeconds(currentBeat);

        State.tracks.forEach(track => {
            AudioSynth.createTrackSynth(track.id);
            AudioSynth.setTrackVolume(track.id, track.muted ? 0 : track.volume);
        });

        playLoop();
    }

    function stop() {
        isPlaying = false;
        State.isPlaying = false;

        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
            animationFrameId = null;
        }

        AudioSynth.allNotesOff();
        scheduledNotes = [];
    }

    function pause() {
        if (!isPlaying) return;

        stop();
    }

    function rewind() {
        stop();
        State.currentTime = 0;
    }

    function seek(beat) {
        const wasPlaying = isPlaying;
        if (wasPlaying) {
            stop();
        }
        State.currentTime = Math.max(0, Math.min(beat, getTotalBeats()));
        if (wasPlaying) {
            play();
        }
    }

    function setOnTimeUpdate(callback) {
        onTimeUpdate = callback;
    }

    function setBpm(bpm) {
        const wasPlaying = isPlaying;
        const currentBeat = State.currentTime;
        if (wasPlaying) {
            stop();
        }
        State.bpm = bpm;
        State.currentTime = currentBeat;
        if (wasPlaying) {
            play();
        }
    }

    return {
        play,
        stop,
        pause,
        rewind,
        seek,
        setBpm,
        setOnTimeUpdate,
        beatToSeconds,
        secondsToBeat,
        getTotalBeats,
        isTrackAudible,
        hasSoloTrack
    };
})();

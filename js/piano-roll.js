const PianoRoll = (function() {
    let canvas = null;
    let ctx = null;
    let container = null;
    let noteKeysCanvas = null;
    let timeRulerCanvas = null;

    const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

    function noteName(pitch) {
        const octave = Math.floor(pitch / 12) - 1;
        const note = pitch % 12;
        return NOTE_NAMES[note] + octave;
    }

    function isBlackKey(pitch) {
        const note = pitch % 12;
        return [1, 3, 6, 8, 10].includes(note);
    }

    function getNoteY(pitch, trackIndex = 0, totalTracks = 1) {
        const config = State.pianoRollConfig;
        const noteRange = config.highestNote - config.lowestNote + 1;
        const trackOffset = trackIndex * noteRange * config.noteHeight;
        const noteIndex = config.highestNote - pitch;
        return trackOffset + noteIndex * config.noteHeight;
    }

    function getTrackIndexFromY(y) {
        const config = State.pianoRollConfig;
        const noteRange = config.highestNote - config.lowestNote + 1;
        const trackHeight = noteRange * config.noteHeight;
        return Math.floor((y + config.scrollY) / trackHeight);
    }

    function getPitchFromY(y, trackIndex) {
        const config = State.pianoRollConfig;
        const noteRange = config.highestNote - config.lowestNote + 1;
        const trackHeight = noteRange * config.noteHeight;
        const localY = y + config.scrollY - trackIndex * trackHeight;
        const pitch = config.highestNote - Math.floor(localY / config.noteHeight);
        return Math.max(config.lowestNote, Math.min(config.highestNote, pitch));
    }

    function getBeatFromX(x) {
        const config = State.pianoRollConfig;
        return (x + config.scrollX) / config.beatWidth;
    }

    function getXFromBeat(beat) {
        const config = State.pianoRollConfig;
        return beat * config.beatWidth - config.scrollX;
    }

    function getTrackVerticalOffset(trackIndex) {
        const config = State.pianoRollConfig;
        const noteRange = config.highestNote - config.lowestNote + 1;
        return trackIndex * noteRange * config.noteHeight;
    }

    function calculateNoteLayout(track) {
        return track.notes.map(note => ({
            note,
            x: note.startTime * State.pianoRollConfig.beatWidth,
            width: note.duration * State.pianoRollConfig.beatWidth,
            pitch: note.pitch
        }));
    }

    function init(canvasEl) {
        container = canvasEl.closest('#piano-roll-container');
        canvas = canvasEl;
        ctx = canvas.getContext('2d');
        noteKeysCanvas = document.getElementById('note-keys-canvas');
        timeRulerCanvas = document.getElementById('time-ruler-canvas');

        resize();
        window.addEventListener('resize', resize);

        setupInteraction();
    }

    function resize() {
        if (!canvas || !container) return;
        const rect = container.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
        if (noteKeysCanvas) {
            noteKeysCanvas.width = 60;
            noteKeysCanvas.height = rect.height;
        }
        if (timeRulerCanvas) {
            timeRulerCanvas.width = rect.width - 60;
            timeRulerCanvas.height = 30;
        }
    }

    function render() {
        if (!ctx || !canvas) return;

        const config = State.pianoRollConfig;
        const totalBeats = State.totalMeasures * State.beatsPerMeasure;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        drawGrid();
        drawTrackSeparators();
        drawNotes();
        drawPlayhead();

        renderNoteKeys();
        renderTimeRuler();
    }

    function drawGrid() {
        const config = State.pianoRollConfig;
        const totalBeats = State.totalMeasures * State.beatsPerMeasure;
        const noteRange = config.highestNote - config.lowestNote + 1;
        const totalTracks = State.tracks.length || 1;
        const totalHeight = noteRange * config.noteHeight * totalTracks;

        for (let trackIdx = 0; trackIdx < totalTracks; trackIdx++) {
            const trackOffset = trackIdx * noteRange * config.noteHeight;

            for (let i = 0; i <= noteRange; i++) {
                const y = i * config.noteHeight + trackOffset - config.scrollY;
                if (y < 0 || y > canvas.height) continue;

                const pitch = config.highestNote - i;
                const isBlack = isBlackKey(pitch);

                if (isBlack) {
                    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
                    ctx.fillRect(0, y, canvas.width, config.noteHeight);
                }

                ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.moveTo(0, y);
                ctx.lineTo(canvas.width, y);
                ctx.stroke();
            }
        }

        for (let beat = 0; beat <= totalBeats; beat++) {
            const x = beat * config.beatWidth - config.scrollX;
            if (x < 0 || x > canvas.width) continue;

            const isMeasure = beat % State.beatsPerMeasure === 0;

            ctx.strokeStyle = isMeasure ? 'rgba(233, 69, 96, 0.3)' : 'rgba(255, 255, 255, 0.1)';
            ctx.lineWidth = isMeasure ? 2 : 1;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, canvas.height);
            ctx.stroke();
        }
    }

    function drawTrackSeparators() {
        const config = State.pianoRollConfig;
        const noteRange = config.highestNote - config.lowestNote + 1;

        for (let i = 1; i < State.tracks.length; i++) {
            const y = i * noteRange * config.noteHeight - config.scrollY;
            if (y < 0 || y > canvas.height) continue;

            const track = State.tracks[i - 1];
            ctx.fillStyle = track.color;
            ctx.fillRect(0, y - 3, canvas.width, 3);

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }
    }

    function drawNotes() {
        const config = State.pianoRollConfig;
        const noteRange = config.highestNote - config.lowestNote + 1;

        State.tracks.forEach((track, trackIdx) => {
            const trackOffset = trackIdx * noteRange * config.noteHeight;
            const isAudible = TrackPlayer.isTrackAudible(track);
            const alpha = isAudible ? 1 : 0.3;

            track.notes.forEach(note => {
                const x = getXFromBeat(note.startTime);
                const y = getNoteY(note.pitch, trackIdx, State.tracks.length) - config.scrollY;
                const width = note.duration * config.beatWidth;
                const height = config.noteHeight - 2;

                if (x + width < 0 || x > canvas.width) return;
                if (y + height < 0 || y > canvas.height) return;

                const isSelected = State.selectedNoteId === note.id &&
                                   State.selectedTrackId === track.id;

                ctx.globalAlpha = alpha;

                ctx.fillStyle = track.color;
                if (typeof ctx.roundRect === 'function') {
                    ctx.beginPath();
                    ctx.roundRect(x, y, width, height, 3);
                    ctx.fill();
                } else {
                    ctx.fillRect(x, y, width, height);
                }

                if (isSelected) {
                    ctx.strokeStyle = '#fff';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                }

                ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
                ctx.fillRect(x, y, width, 4);

                ctx.globalAlpha = 1;
            });
        });
    }

    function drawPlayhead() {
        const config = State.pianoRollConfig;
        const x = getXFromBeat(State.currentTime);

        if (x < 0 || x > canvas.width) return;

        ctx.strokeStyle = '#e94560';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();

        ctx.fillStyle = '#e94560';
        ctx.beginPath();
        ctx.moveTo(x - 6, 0);
        ctx.lineTo(x + 6, 0);
        ctx.lineTo(x, 8);
        ctx.closePath();
        ctx.fill();
    }

    function renderNoteKeys() {
        if (!noteKeysCanvas) return;
        const nctx = noteKeysCanvas.getContext('2d');
        const config = State.pianoRollConfig;
        const noteRange = config.highestNote - config.lowestNote + 1;
        const totalTracks = State.tracks.length || 1;

        nctx.clearRect(0, 0, noteKeysCanvas.width, noteKeysCanvas.height);

        for (let trackIdx = 0; trackIdx < totalTracks; trackIdx++) {
            const trackOffset = trackIdx * noteRange * config.noteHeight;
            const track = State.tracks[trackIdx];

            for (let i = 0; i < noteRange; i++) {
                const y = i * config.noteHeight + trackOffset - config.scrollY;
                if (y < -config.noteHeight || y > noteKeysCanvas.height) continue;

                const pitch = config.highestNote - i;
                const isBlack = isBlackKey(pitch);

                nctx.fillStyle = isBlack ? '#2a2a4a' : '#3a3a5a';
                nctx.fillRect(0, y, noteKeysCanvas.width, config.noteHeight);

                nctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
                nctx.strokeRect(0, y, noteKeysCanvas.width, config.noteHeight);

                const noteNameStr = NOTE_NAMES[pitch % 12];
                if (pitch % 12 === 0) {
                    nctx.fillStyle = '#e0e0e0';
                    nctx.font = '10px Arial';
                    nctx.textAlign = 'right';
                    nctx.textBaseline = 'middle';
                    nctx.fillText(noteNameStr + (Math.floor(pitch / 12) - 1), noteKeysCanvas.width - 5, y + config.noteHeight / 2);
                }
            }

            if (track) {
                const trackY = trackIdx * noteRange * config.noteHeight - config.scrollY;
                if (trackY >= 0 && trackY < noteKeysCanvas.height) {
                    nctx.fillStyle = track.color;
                    nctx.fillRect(0, trackY - 3, noteKeysCanvas.width, 3);
                }
            }
        }
    }

    function renderTimeRuler() {
        if (!timeRulerCanvas) return;
        const tctx = timeRulerCanvas.getContext('2d');
        const config = State.pianoRollConfig;
        const totalBeats = State.totalMeasures * State.beatsPerMeasure;

        tctx.clearRect(0, 0, timeRulerCanvas.width, timeRulerCanvas.height);

        tctx.fillStyle = '#16213e';
        tctx.fillRect(0, 0, timeRulerCanvas.width, timeRulerCanvas.height);

        for (let beat = 0; beat <= totalBeats; beat++) {
            const x = beat * config.beatWidth - config.scrollX;
            if (x < 0 || x > timeRulerCanvas.width) continue;

            const isMeasure = beat % State.beatsPerMeasure === 0;
            const measureNum = Math.floor(beat / State.beatsPerMeasure);

            if (isMeasure) {
                tctx.strokeStyle = '#e94560';
                tctx.lineWidth = 2;
                tctx.beginPath();
                tctx.moveTo(x, 0);
                tctx.lineTo(x, timeRulerCanvas.height);
                tctx.stroke();

                tctx.fillStyle = '#e0e0e0';
                tctx.font = '11px Arial';
                tctx.textAlign = 'left';
                tctx.fillText(measureNum + 1, x + 4, 18);
            } else {
                tctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                tctx.lineWidth = 1;
                tctx.beginPath();
                tctx.moveTo(x, 15);
                tctx.lineTo(x, timeRulerCanvas.height);
                tctx.stroke();
            }
        }

        const playheadX = getXFromBeat(State.currentTime);
        if (playheadX >= 0 && playheadX <= timeRulerCanvas.width) {
            tctx.fillStyle = '#e94560';
            tctx.beginPath();
            tctx.moveTo(playheadX - 5, 0);
            tctx.lineTo(playheadX + 5, 0);
            tctx.lineTo(playheadX, 8);
            tctx.closePath();
            tctx.fill();
        }
    }

    let isDraggingNote = false;
    let dragNote = null;
    let dragTrack = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragStartNoteStart = 0;
    let dragStartNotePitch = 0;
    let isResizingNote = false;

    function setupInteraction() {
        if (!canvas) return;

        canvas.addEventListener('mousedown', onMouseDown);
        canvas.addEventListener('mousemove', onMouseMove);
        canvas.addEventListener('mouseup', onMouseUp);
        canvas.addEventListener('wheel', onWheel, { passive: false });
        canvas.addEventListener('dblclick', onDoubleClick);
    }

    function getMousePos(e) {
        const rect = canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        };
    }

    function hitTestNote(x, y) {
        const config = State.pianoRollConfig;
        const noteRange = config.highestNote - config.lowestNote + 1;

        for (let i = State.tracks.length - 1; i >= 0; i--) {
            const track = State.tracks[i];
            const trackOffset = i * noteRange * config.noteHeight;

            for (let j = track.notes.length - 1; j >= 0; j--) {
                const note = track.notes[j];
                const nx = getXFromBeat(note.startTime);
                const ny = getNoteY(note.pitch, i, State.tracks.length) - config.scrollY + trackOffset;
                const nw = note.duration * config.beatWidth;
                const nh = config.noteHeight - 2;

                if (x >= nx && x <= nx + nw && y >= ny && y <= ny + nh) {
                    return { note, track, trackIndex: i, isResize: x > nx + nw - 8 };
                }
            }
        }
        return null;
    }

    function onMouseDown(e) {
        const pos = getMousePos(e);
        const hit = hitTestNote(pos.x, pos.y);

        if (hit) {
            isDraggingNote = true;
            isResizingNote = hit.isResize;
            dragNote = hit.note;
            dragTrack = hit.track;
            dragStartX = pos.x;
            dragStartY = pos.y;
            dragStartNoteStart = dragNote.startTime;
            dragStartNotePitch = dragNote.pitch;
            State.selectedNoteId = dragNote.id;
            State.selectedTrackId = dragTrack.id;
        } else {
            const trackIdx = getTrackIndexFromY(pos.y);
            if (trackIdx >= 0 && trackIdx < State.tracks.length) {
                State.selectedTrackId = State.tracks[trackIdx].id;
                State.selectedNoteId = null;
            }
        }

        render();
        if (typeof renderTrackList === 'function') renderTrackList();
    }

    function onMouseMove(e) {
        if (!isDraggingNote || !dragNote) return;

        const pos = getMousePos(e);
        const config = State.pianoRollConfig;
        const dx = pos.x - dragStartX;
        const dy = pos.y - dragStartY;

        const trackIdx = State.tracks.findIndex(t => t.id === dragTrack.id);
        const noteRange = config.highestNote - config.lowestNote + 1;

        if (isResizingNote) {
            let newDuration = dragNote.duration + (dx / config.beatWidth);
            newDuration = Math.max(0.25, Math.round(newDuration * 4) / 4);
            dragNote.duration = newDuration;
        } else {
            let newStart = dragStartNoteStart + (dx / config.beatWidth);
            newStart = Math.max(0, Math.round(newStart * 4) / 4);
            dragNote.startTime = newStart;

            const newPitch = getPitchFromY(pos.y, trackIdx);
            if (newPitch !== dragNote.pitch) {
                dragNote.pitch = newPitch;
            }
        }

        dragTrack.sortNotes();
        render();
    }

    function onMouseUp() {
        isDraggingNote = false;
        isResizingNote = false;
        dragNote = null;
        dragTrack = null;
    }

    function onWheel(e) {
        e.preventDefault();
        const config = State.pianoRollConfig;

        if (e.ctrlKey || e.metaKey) {
            const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
            config.beatWidth = Math.max(10, Math.min(100, config.beatWidth * zoomFactor));
            config.noteHeight = Math.max(8, Math.min(30, config.noteHeight * zoomFactor));
        } else {
            config.scrollX += e.deltaX;
            config.scrollY += e.deltaY;
            config.scrollX = Math.max(0, config.scrollX);
            config.scrollY = Math.max(0, config.scrollY);
        }

        render();
    }

    function onDoubleClick(e) {
        const pos = getMousePos(e);
        const config = State.pianoRollConfig;
        const trackIdx = getTrackIndexFromY(pos.y);

        if (trackIdx < 0 || trackIdx >= State.tracks.length) return;

        const track = State.tracks[trackIdx];
        const pitch = getPitchFromY(pos.y, trackIdx);
        const beat = Math.floor(getBeatFromX(pos.x) * 4) / 4;

        track.addNote(pitch, beat, 0.5, 100);
        render();
    }

    function scrollToBeat(beat) {
        const config = State.pianoRollConfig;
        const x = beat * config.beatWidth;

        if (x < config.scrollX || x > config.scrollX + canvas.width) {
            config.scrollX = Math.max(0, x - canvas.width / 2);
        }
    }

    function deleteSelectedNote() {
        if (!State.selectedNoteId || !State.selectedTrackId) return;

        const track = State.tracks.find(t => t.id === State.selectedTrackId);
        if (track) {
            track.removeNote(State.selectedNoteId);
            State.selectedNoteId = null;
            render();
        }
    }

    return {
        init,
        render,
        resize,
        getNoteY,
        getPitchFromY,
        getBeatFromX,
        getXFromBeat,
        getTrackIndexFromY,
        getTrackVerticalOffset,
        calculateNoteLayout,
        scrollToBeat,
        deleteSelectedNote,
        noteName,
        isBlackKey
    };
})();

const TrackUI = (function() {
    function addTrack() {
        const track = new Track();
        State.tracks.push(track);
        State.selectedTrackId = track.id;
        AudioSynth.createTrackSynth(track.id);

        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();

        return track;
    }

    function removeTrack(trackId) {
        const index = State.tracks.findIndex(t => t.id === trackId);
        if (index === -1) return;

        if (State.tracks.length <= 1) {
            alert('至少需要保留一个音轨');
            return;
        }

        AudioSynth.removeTrackSynth(trackId);
        State.tracks.splice(index, 1);

        if (State.selectedTrackId === trackId) {
            State.selectedTrackId = State.tracks[0]?.id || null;
        }

        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function duplicateTrack(trackId) {
        const track = State.tracks.find(t => t.id === trackId);
        if (!track) return;

        const newTrack = track.clone();
        newTrack.name = track.name + ' 副本';

        const index = State.tracks.findIndex(t => t.id === trackId);
        State.tracks.splice(index + 1, 0, newTrack);

        State.selectedTrackId = newTrack.id;
        AudioSynth.createTrackSynth(newTrack.id);

        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function toggleMute(trackId) {
        const track = State.tracks.find(t => t.id === trackId);
        if (!track) return;

        track.muted = !track.muted;
        AudioSynth.setTrackMuted(trackId, track.muted);

        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function toggleSolo(trackId) {
        const track = State.tracks.find(t => t.id === trackId);
        if (!track) return;

        track.solo = !track.solo;

        State.tracks.forEach(t => {
            const audible = TrackPlayer.isTrackAudible(t);
            AudioSynth.setTrackVolume(t.id, audible ? t.volume : 0);
        });

        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function setVolume(trackId, volume) {
        const track = State.tracks.find(t => t.id === trackId);
        if (!track) return;

        track.volume = Math.max(0, Math.min(1, volume));

        if (TrackPlayer.isTrackAudible(track)) {
            AudioSynth.setTrackVolume(trackId, track.volume);
        }

        if (typeof renderTrackList === 'function') renderTrackList();
    }

    function setTrackName(trackId, name) {
        const track = State.tracks.find(t => t.id === trackId);
        if (!track) return;

        track.name = name;
        if (typeof renderTrackList === 'function') renderTrackList();
    }

    function setTrackColor(trackId, color) {
        const track = State.tracks.find(t => t.id === trackId);
        if (!track) return;

        track.color = color;
        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function setTrackInstrument(trackId, instrument) {
        const track = State.tracks.find(t => t.id === trackId);
        if (!track) return;

        track.instrument = instrument;
        if (typeof renderTrackList === 'function') renderTrackList();
    }

    function setTrackMidiChannel(trackId, channel) {
        const track = State.tracks.find(t => t.id === trackId);
        if (!track) return;

        track.midiChannel = Math.max(0, Math.min(15, channel));
        if (typeof renderTrackList === 'function') renderTrackList();
    }

    function selectTrack(trackId) {
        State.selectedTrackId = trackId;
        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function moveTrackUp(trackId) {
        const index = State.tracks.findIndex(t => t.id === trackId);
        if (index <= 0) return;

        const temp = State.tracks[index - 1];
        State.tracks[index - 1] = State.tracks[index];
        State.tracks[index] = temp;

        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function moveTrackDown(trackId) {
        const index = State.tracks.findIndex(t => t.id === trackId);
        if (index === -1 || index >= State.tracks.length - 1) return;

        const temp = State.tracks[index + 1];
        State.tracks[index + 1] = State.tracks[index];
        State.tracks[index] = temp;

        if (typeof renderTrackList === 'function') renderTrackList();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function renderTrackList() {
        const container = document.getElementById('track-list');
        if (!container) return;

        container.innerHTML = '';

        State.tracks.forEach((track, index) => {
            const trackEl = document.createElement('div');
            trackEl.className = 'track-item' +
                (State.selectedTrackId === track.id ? ' selected' : '') +
                (track.muted ? ' muted' : '') +
                (track.solo ? ' solo' : '');
            trackEl.dataset.trackId = track.id;

            trackEl.innerHTML = `
                <div class="track-header" style="border-left: 4px solid ${track.color}">
                    <div class="track-color-picker" style="background: ${track.color}" title="选择颜色"></div>
                    <div class="track-name" title="${track.name}">${track.name}</div>
                    <div class="track-controls">
                        <button class="track-btn mute-btn ${track.muted ? 'active' : ''}" title="静音">M</button>
                        <button class="track-btn solo-btn ${track.solo ? 'active' : ''}" title="独奏">S</button>
                    </div>
                </div>
                <div class="track-body">
                    <div class="volume-control">
                        <span class="volume-label">音量</span>
                        <input type="range" class="volume-slider" min="0" max="1" step="0.01" value="${track.volume}">
                        <span class="volume-value">${Math.round(track.volume * 100)}%</span>
                    </div>
                    <div class="track-info">
                        <span class="info-item">音符: ${track.notes.length}</span>
                        <span class="info-item">通道: ${track.midiChannel + 1}</span>
                    </div>
                    <div class="track-actions">
                        <button class="action-btn" data-action="up" title="上移">↑</button>
                        <button class="action-btn" data-action="down" title="下移">↓</button>
                        <button class="action-btn" data-action="duplicate" title="复制">📋</button>
                        <button class="action-btn" data-action="delete" title="删除">🗑</button>
                    </div>
                </div>
            `;

            trackEl.querySelector('.track-header').addEventListener('click', (e) => {
                if (!e.target.closest('.track-btn') && !e.target.closest('.track-color-picker')) {
                    selectTrack(track.id);
                }
            });

            trackEl.querySelector('.mute-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                toggleMute(track.id);
            });

            trackEl.querySelector('.solo-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                toggleSolo(track.id);
            });

            trackEl.querySelector('.volume-slider').addEventListener('input', (e) => {
                setVolume(track.id, parseFloat(e.target.value));
            });

            trackEl.querySelector('.track-color-picker').addEventListener('click', (e) => {
                e.stopPropagation();
                showColorPicker(track.id, track.color);
            });

            trackEl.querySelectorAll('.action-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const action = btn.dataset.action;
                    switch (action) {
                        case 'up': moveTrackUp(track.id); break;
                        case 'down': moveTrackDown(track.id); break;
                        case 'duplicate': duplicateTrack(track.id); break;
                        case 'delete': removeTrack(track.id); break;
                    }
                });
            });

            trackEl.querySelector('.track-name').addEventListener('dblclick', (e) => {
                e.stopPropagation();
                const newName = prompt('输入音轨名称:', track.name);
                if (newName !== null && newName.trim()) {
                    setTrackName(track.id, newName.trim());
                }
            });

            container.appendChild(trackEl);
        });

        const addBtn = document.createElement('button');
        addBtn.className = 'add-track-btn';
        addBtn.innerHTML = '+ 添加音轨';
        addBtn.addEventListener('click', addTrack);
        container.appendChild(addBtn);
    }

    function showColorPicker(trackId, currentColor) {
        const colors = TRACK_COLORS;
        const picker = document.createElement('div');
        picker.className = 'color-picker-popup';

        colors.forEach(color => {
            const colorBtn = document.createElement('div');
            colorBtn.className = 'color-option';
            colorBtn.style.background = color;
            colorBtn.addEventListener('click', () => {
                setTrackColor(trackId, color);
                picker.remove();
            });
            picker.appendChild(colorBtn);
        });

        const customInput = document.createElement('input');
        customInput.type = 'color';
        customInput.value = currentColor;
        customInput.className = 'custom-color-input';
        customInput.addEventListener('change', (e) => {
            setTrackColor(trackId, e.target.value);
            picker.remove();
        });
        picker.appendChild(customInput);

        document.body.appendChild(picker);

        const trackItem = document.querySelector(`[data-track-id="${trackId}"] .track-color-picker`);
        const rect = trackItem.getBoundingClientRect();
        picker.style.left = rect.left + 'px';
        picker.style.top = (rect.bottom + 5) + 'px';

        setTimeout(() => {
            document.addEventListener('click', function closePicker(e) {
                if (!picker.contains(e.target)) {
                    picker.remove();
                    document.removeEventListener('click', closePicker);
                }
            });
        }, 0);
    }

    function renderTransportControls() {
        const container = document.getElementById('transport-controls');
        if (!container) return;

        container.innerHTML = `
            <div class="transport-buttons">
                <button class="transport-btn" id="btn-rewind" title="回到开头">⏮</button>
                <button class="transport-btn play-btn" id="btn-play" title="播放/停止">
                    ${State.isPlaying ? '⏸' : '▶'}
                </button>
                <button class="transport-btn" id="btn-stop" title="停止">⏹</button>
            </div>
            <div class="time-display">
                <span id="current-time">${formatTime(State.currentTime)}</span>
                <span class="time-separator">/</span>
                <span id="total-time">${formatTime(State.totalMeasures * State.beatsPerMeasure)}</span>
            </div>
            <div class="bpm-control">
                <label>BPM:</label>
                <input type="number" id="bpm-input" value="${State.bpm}" min="20" max="300" step="1">
            </div>
        `;

        document.getElementById('btn-play').addEventListener('click', togglePlay);
        document.getElementById('btn-stop').addEventListener('click', stopPlayback);
        document.getElementById('btn-rewind').addEventListener('click', rewindPlayback);
        document.getElementById('bpm-input').addEventListener('change', (e) => {
            const bpm = parseInt(e.target.value);
            if (bpm && bpm >= 20 && bpm <= 300) {
                TrackPlayer.setBpm(bpm);
                if (typeof renderPianoRoll === 'function') renderPianoRoll();
            }
        });
    }

    function formatTime(beats) {
        const measure = Math.floor(beats / State.beatsPerMeasure) + 1;
        const beat = Math.floor(beats % State.beatsPerMeasure) + 1;
        const fraction = Math.floor((beats % 1) * 4) + 1;
        return `${measure}:${beat}:${fraction}`;
    }

    function togglePlay() {
        if (State.isPlaying) {
            TrackPlayer.pause();
        } else {
            TrackPlayer.play();
        }
        updatePlayButton();
    }

    function stopPlayback() {
        TrackPlayer.stop();
        State.currentTime = 0;
        updatePlayButton();
        updateTimeDisplay();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function rewindPlayback() {
        TrackPlayer.rewind();
        updateTimeDisplay();
        if (typeof renderPianoRoll === 'function') renderPianoRoll();
    }

    function updatePlayButton() {
        const btn = document.getElementById('btn-play');
        if (btn) {
            btn.textContent = State.isPlaying ? '⏸' : '▶';
        }
    }

    function updateTimeDisplay() {
        const el = document.getElementById('current-time');
        if (el) {
            el.textContent = formatTime(State.currentTime);
        }
    }

    function initTrackUI() {
        renderTransportControls();
        renderTrackList();

        TrackPlayer.setOnTimeUpdate((time) => {
            updateTimeDisplay();
            if (typeof renderPianoRoll === 'function') {
                PianoRoll.scrollToBeat(time);
                renderPianoRoll();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            if (e.code === 'Space') {
                e.preventDefault();
                togglePlay();
            }
            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (State.selectedNoteId) {
                    PianoRoll.deleteSelectedNote();
                    e.preventDefault();
                }
            }
        });

        if (State.tracks.length === 0) {
            addTrack();
        }
    }

    return {
        addTrack,
        removeTrack,
        duplicateTrack,
        toggleMute,
        toggleSolo,
        setVolume,
        setTrackName,
        setTrackColor,
        setTrackInstrument,
        setTrackMidiChannel,
        selectTrack,
        moveTrackUp,
        moveTrackDown,
        renderTrackList,
        renderTransportControls,
        initTrackUI,
        togglePlay,
        stopPlayback,
        rewindPlayback,
        updatePlayButton,
        updateTimeDisplay,
        formatTime
    };
})();

function renderTrackList() {
    TrackUI.renderTrackList();
}

function renderPianoRoll() {
    if (typeof PianoRoll !== 'undefined' && PianoRoll.render) {
        PianoRoll.render();
    }
}

// ============ 电路逻辑仿真器 & 音乐编辑器 - 主入口文件
// 各模块已拆分到 js/ 目录下，按依赖顺序加载

let currentTab = 'circuit';

function switchTab(tabName) {
    currentTab = tabName;

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    document.querySelectorAll('.view-content').forEach(view => {
        view.classList.remove('active');
    });
    document.getElementById(tabName + '-view').classList.add('active');

    document.getElementById('circuit-toolbar').classList.toggle('hidden', tabName !== 'circuit');
    document.getElementById('circuit-toolbar-right').classList.toggle('hidden', tabName !== 'circuit');
    document.getElementById('music-toolbar').classList.toggle('hidden', tabName !== 'music');
    document.getElementById('music-toolbar-right').classList.toggle('hidden', tabName !== 'music');

    if (tabName === 'music') {
        if (typeof PianoRoll !== 'undefined' && PianoRoll.init) {
            PianoRoll.init(document.getElementById('piano-roll-canvas'));
        }
        setTimeout(() => {
            if (typeof PianoRoll !== 'undefined' && PianoRoll.resize) {
                PianoRoll.resize();
                PianoRoll.render();
            }
        }, 50);
    }
}

function init() {
    const saved = localStorage.getItem('circuit_modules');
    if (saved) {
        try { State.modules = JSON.parse(saved); } catch (e) { State.modules = {}; }
    }

    setupDragDrop();
    renderModuleList();

    document.getElementById('btn-run').addEventListener('click', startSimulation);
    document.getElementById('btn-stop').addEventListener('click', stopSimulation);
    document.getElementById('btn-step').addEventListener('click', () => {
        runSimulationStep();
        renderAll();
    });
    document.getElementById('btn-clear').addEventListener('click', () => {
        if (State.components.length && !confirm('确定要清空画布吗？')) return;
        stopSimulation();
        State.components = [];
        State.wires = [];
        State.selectedComponent = null;
        State.connectingFrom = null;
        State.tempWireEnd = null;
        resetCounters();
        renderAll();
    });
    document.getElementById('btn-save').addEventListener('click', () => showModuleDialog(false));
    document.getElementById('btn-export-module').addEventListener('click', () => showModuleDialog(true));
    document.getElementById('btn-load').addEventListener('click', () => {
        document.getElementById('file-input').click();
    });
    document.getElementById('file-input').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const data = JSON.parse(ev.target.result);
                loadCircuitFile(data);
            } catch (err) {
                alert('文件解析失败: ' + err.message);
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    });

    document.getElementById('modal-cancel').addEventListener('click', hideModuleDialog);
    document.getElementById('modal-confirm').addEventListener('click', () => {
        const dialog = document.getElementById('module-dialog');
        if (dialog.dataset.mode === 'export') {
            exportModule();
        } else {
            saveCircuitFile();
        }
    });

    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    if (typeof TrackUI !== 'undefined' && TrackUI.initTrackUI) {
        TrackUI.initTrackUI();
    }

    document.getElementById('btn-export-midi').addEventListener('click', () => {
        if (typeof MidiExport !== 'undefined' && MidiExport.exportMidi) {
            MidiExport.exportMidi('music.mid');
        }
    });

    document.getElementById('btn-import-midi').addEventListener('click', () => {
        document.getElementById('midi-input').click();
    });

    document.getElementById('midi-input').addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (typeof MidiExport !== 'undefined' && MidiExport.importMidi) {
            try {
                const tracks = await MidiExport.importMidi(file);
                if (tracks && tracks.length > 0) {
                    if (confirm(`导入了 ${tracks.length} 个音轨，是否替换当前音轨？`)) {
                        State.tracks = tracks;
                        State.trackCounter = tracks.length + 1;
                        State.selectedTrackId = tracks[0]?.id || null;
                        if (typeof renderTrackList === 'function') renderTrackList();
                        if (typeof renderPianoRoll === 'function') renderPianoRoll();
                    } else {
                        State.tracks.push(...tracks);
                        if (typeof renderTrackList === 'function') renderTrackList();
                        if (typeof renderPianoRoll === 'function') renderPianoRoll();
                    }
                }
            } catch (err) {
                alert('MIDI 导入失败: ' + err.message);
            }
        }
        e.target.value = '';
    });

    renderAll();

    setTimeout(() => {
        State.components.push(new CircuitComponent('switch', 80, 100));
        State.components.push(new CircuitComponent('switch', 80, 220));
        State.components.push(new CircuitComponent('and', 280, 150));
        State.components.push(new CircuitComponent('bulb', 480, 155));
        renderAll();

        setTimeout(() => {
            const sw1 = State.components[0];
            const sw2 = State.components[1];
            const and = State.components[2];
            const bulb = State.components[3];

            State.wires.push({ id: 'wire_' + State.nextId++, fromComp: sw1.id, fromPort: 'out', toComp: and.id, toPort: 'a' });
            State.wires.push({ id: 'wire_' + State.nextId++, fromComp: sw2.id, fromPort: 'out', toComp: and.id, toPort: 'b' });
            State.wires.push({ id: 'wire_' + State.nextId++, fromComp: and.id, fromPort: 'out', toComp: bulb.id, toPort: 'in' });

            renderAll();
        }, 100);
    }, 100);

    initDemoTracks();
}

function initDemoTracks() {
    if (typeof Track === 'undefined' || typeof Note === 'undefined') return;
    if (State.tracks.length > 0) return;

    const track1 = new Track('主旋律', '#e94560', 0);
    const notes1 = [
        [60, 0, 0.5],
        [62, 0.5, 0.5],
        [64, 1, 0.5],
        [65, 1.5, 0.5],
        [67, 2, 1],
        [64, 3, 0.5],
        [67, 3.5, 0.5],
        [69, 4, 1],
    ];
    notes1.forEach(([pitch, start, dur]) => track1.addNote(pitch, start, dur, 100));
    State.tracks.push(track1);

    const track2 = new Track('和弦', '#3498db', 1);
    const notes2 = [
        [48, 0, 1],
        [52, 0, 1],
        [55, 0, 1],
        [48, 1, 1],
        [52, 1, 1],
        [55, 1, 1],
        [47, 2, 1],
        [50, 2, 1],
        [55, 2, 1],
        [48, 3, 1],
        [52, 3, 1],
        [57, 3, 1],
    ];
    notes2.forEach(([pitch, start, dur]) => track2.addNote(pitch, start, dur, 80));
    State.tracks.push(track2);

    const track3 = new Track('低音', '#27ae60', 2);
    const notes3 = [
        [36, 0, 0.5],
        [36, 1, 0.5],
        [35, 2, 0.5],
        [36, 3, 0.5],
        [36, 4, 0.5],
        [36, 5, 0.5],
        [35, 6, 0.5],
        [36, 7, 0.5],
    ];
    notes3.forEach(([pitch, start, dur]) => track3.addNote(pitch, start, dur, 90));
    State.tracks.push(track3);

    State.selectedTrackId = track1.id;
}

document.addEventListener('DOMContentLoaded', init);

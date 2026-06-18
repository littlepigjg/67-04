const State = {
    components: [],
    wires: [],
    modules: {},
    selectedComponent: null,
    connectingFrom: null,
    tempWireEnd: null,
    isSimulating: false,
    simInterval: null,
    nextId: 1,
    switchCounter: 1,
    bulbCounter: 1,
    gateCounter: 1,
    moduleCounter: 1,

    tracks: [],
    selectedTrackId: null,
    selectedNoteId: null,
    isPlaying: false,
    currentTime: 0,
    playInterval: null,
    bpm: 120,
    beatsPerMeasure: 4,
    totalMeasures: 8,
    trackCounter: 1,
    noteCounter: 1,

    pianoRollConfig: {
        noteHeight: 16,
        beatWidth: 40,
        lowestNote: 36,
        highestNote: 96,
        scrollX: 0,
        scrollY: 0
    }
};

function resetCounters() {
    State.switchCounter = 1;
    State.bulbCounter = 1;
    State.gateCounter = 1;
    State.moduleCounter = 1;
}

const TRACK_COLORS = [
    '#e94560',
    '#3498db',
    '#27ae60',
    '#f39c12',
    '#9b59b6',
    '#1abc9c',
    '#e74c3c',
    '#34495e'
];

class Note {
    constructor(pitch, startTime, duration, velocity = 100) {
        this.id = 'note_' + (State.noteCounter++);
        this.pitch = pitch;
        this.startTime = startTime;
        this.duration = duration;
        this.velocity = velocity;
    }

    get endTime() {
        return this.startTime + this.duration;
    }

    clone() {
        return new Note(this.pitch, this.startTime, this.duration, this.velocity);
    }
}

class Track {
    constructor(name = null, color = null, midiChannel = 0) {
        this.id = 'track_' + (State.trackCounter++);
        this.name = name || `音轨 ${State.trackCounter - 1}`;
        this.color = color || TRACK_COLORS[(State.trackCounter - 2) % TRACK_COLORS.length];
        this.notes = [];
        this.volume = 0.8;
        this.muted = false;
        this.solo = false;
        this.midiChannel = midiChannel;
        this.instrument = 0;
    }

    addNote(pitch, startTime, duration, velocity = 100) {
        const note = new Note(pitch, startTime, duration, velocity);
        this.notes.push(note);
        this.sortNotes();
        return note;
    }

    removeNote(noteId) {
        this.notes = this.notes.filter(n => n.id !== noteId);
    }

    getNote(noteId) {
        return this.notes.find(n => n.id === noteId);
    }

    sortNotes() {
        this.notes.sort((a, b) => a.startTime - b.startTime || a.pitch - b.pitch);
    }

    getNotesInRange(startTime, endTime) {
        return this.notes.filter(n => n.startTime < endTime && n.endTime > startTime);
    }

    clone() {
        const track = new Track(this.name, this.color, this.midiChannel);
        track.volume = this.volume;
        track.muted = this.muted;
        track.solo = this.solo;
        track.instrument = this.instrument;
        track.notes = this.notes.map(n => n.clone());
        return track;
    }
}

const MidiExport = (function() {
    const HEADER_CHUNK_TYPE = [0x4D, 0x54, 0x68, 0x64];
    const TRACK_CHUNK_TYPE = [0x4D, 0x54, 0x72, 0x6B];
    const HEADER_LENGTH = [0x00, 0x00, 0x00, 0x06];
    const FORMAT_TYPE = [0x00, 0x01];

    function beatsToTicks(beats, ticksPerBeat) {
        return Math.round(beats * ticksPerBeat);
    }

    function writeVariableLength(value) {
        const result = [];
        let buffer = value & 0x7F;

        while ((value >>= 7) > 0) {
            buffer <<= 8;
            buffer |= 0x80;
            buffer += value & 0x7F;
        }

        while (true) {
            result.push(buffer & 0xFF);
            if (buffer & 0x80) {
                buffer >>= 8;
            } else {
                break;
            }
        }

        return result;
    }

    function stringToBytes(str) {
        const bytes = [];
        for (let i = 0; i < str.length; i++) {
            bytes.push(str.charCodeAt(i) & 0xFF);
        }
        return bytes;
    }

    function intTo16Bit(value) {
        return [(value >> 8) & 0xFF, value & 0xFF];
    }

    function intTo32Bit(value) {
        return [
            (value >> 24) & 0xFF,
            (value >> 16) & 0xFF,
            (value >> 8) & 0xFF,
            value & 0xFF
        ];
    }

    function buildTrackChunk(track, channel, ticksPerBeat) {
        const events = [];
        let lastTick = 0;

        events.push({
            tick: 0,
            data: [0xFF, 0x03, ...writeVariableLength(track.name.length), ...stringToBytes(track.name)]
        });

        events.push({
            tick: 0,
            data: [0xC0 | (channel & 0x0F), track.instrument & 0x7F]
        });

        const volume = Math.round(track.volume * 127);
        events.push({
            tick: 0,
            data: [0xB0 | (channel & 0x0F), 0x07, volume & 0x7F]
        });

        const noteEvents = [];
        track.notes.forEach(note => {
            const startTick = beatsToTicks(note.startTime, ticksPerBeat);
            const endTick = beatsToTicks(note.endTime, ticksPerBeat);
            const velocity = Math.min(127, Math.max(0, note.velocity));

            noteEvents.push({
                tick: startTick,
                data: [0x90 | (channel & 0x0F), note.pitch & 0x7F, velocity & 0x7F]
            });

            noteEvents.push({
                tick: endTick,
                data: [0x80 | (channel & 0x0F), note.pitch & 0x7F, 0x40]
            });
        });

        noteEvents.sort((a, b) => a.tick - b.tick);
        events.push(...noteEvents);

        events.push({
            tick: events.length > 0 ? Math.max(...events.map(e => e.tick)) + 1 : 0,
            data: [0xFF, 0x2F, 0x00]
        });

        events.sort((a, b) => a.tick - b.tick);

        const trackData = [];
        let prevTick = 0;
        events.forEach(event => {
            const delta = event.tick - prevTick;
            trackData.push(...writeVariableLength(delta));
            trackData.push(...event.data);
            prevTick = event.tick;
        });

        const lengthBytes = intTo32Bit(trackData.length);
        return [...TRACK_CHUNK_TYPE, ...lengthBytes, ...trackData];
    }

    function buildHeaderChunk(numTracks, ticksPerBeat) {
        const numTracksBytes = intTo16Bit(numTracks);
        const divisionBytes = intTo16Bit(ticksPerBeat);
        return [...HEADER_CHUNK_TYPE, ...HEADER_LENGTH, ...FORMAT_TYPE, ...numTracksBytes, ...divisionBytes];
    }

    function exportMidi(filename = 'music.mid') {
        const ticksPerBeat = 480;
        const numTracks = State.tracks.length;

        if (numTracks === 0) {
            alert('没有音轨可导出');
            return;
        }

        const midiData = [];

        midiData.push(...buildHeaderChunk(numTracks, ticksPerBeat));

        State.tracks.forEach((track, index) => {
            const channel = track.midiChannel % 16;
            const trackChunk = buildTrackChunk(track, channel, ticksPerBeat);
            midiData.push(...trackChunk);
        });

        const byteArray = new Uint8Array(midiData);
        const blob = new Blob([byteArray], { type: 'audio/midi' });

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    function importMidi(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target.result);
                    const tracks = parseMidi(data);
                    resolve(tracks);
                } catch (err) {
                    reject(err);
                }
            };
            reader.onerror = reject;
            reader.readAsArrayBuffer(file);
        });
    }

    function parseMidi(data) {
        let offset = 0;

        function read32() {
            const val = (data[offset] << 24) | (data[offset + 1] << 16) |
                        (data[offset + 2] << 8) | data[offset + 3];
            offset += 4;
            return val >>> 0;
        }

        function read16() {
            const val = (data[offset] << 8) | data[offset + 1];
            offset += 2;
            return val;
        }

        function readVariableLength() {
            let value = 0;
            let byte;
            do {
                byte = data[offset++];
                value = (value << 7) | (byte & 0x7F);
            } while (byte & 0x80);
            return value;
        }

        function readString(length) {
            let str = '';
            for (let i = 0; i < length; i++) {
                str += String.fromCharCode(data[offset++]);
            }
            return str;
        }

        const headerChunk = read32();
        const headerLength = read32();
        const format = read16();
        const numTracks = read16();
        const division = read16();

        const ticksPerBeat = division & 0x7FFF;
        const beatUnit = division & 0x8000 ? -1 : 1;

        const tracks = [];

        for (let i = 0; i < numTracks; i++) {
            const trackChunkType = read32();
            const trackLength = read32();
            const trackEnd = offset + trackLength;

            const track = new Track(`音轨 ${i + 1}`);
            let currentTick = 0;
            let lastStatus = 0;
            let channel = i % 16;

            while (offset < trackEnd) {
                const deltaTime = readVariableLength();
                currentTick += deltaTime;

                let status = data[offset];
                if (status < 0x80) {
                    status = lastStatus;
                } else {
                    offset++;
                }
                lastStatus = status;

                const type = status & 0xF0;
                channel = status & 0x0F;

                switch (type) {
                    case 0x80: {
                        const pitch = data[offset++];
                        const velocity = data[offset++];
                        track.midiChannel = channel;
                        break;
                    }
                    case 0x90: {
                        const pitch = data[offset++];
                        const velocity = data[offset++];
                        if (velocity > 0) {
                            track.addNote(pitch, currentTick / ticksPerBeat, 0.5, velocity);
                        }
                        track.midiChannel = channel;
                        break;
                    }
                    case 0xA0:
                    case 0xB0:
                    case 0xE0:
                        offset += 2;
                        break;
                    case 0xC0:
                    case 0xD0:
                        track.instrument = data[offset++];
                        break;
                    case 0xF0: {
                        if (status === 0xFF) {
                            const metaType = data[offset++];
                            const length = readVariableLength();
                            if (metaType === 0x03) {
                                track.name = readString(length);
                            } else {
                                offset += length;
                            }
                        } else if (status === 0xF0 || status === 0xF7) {
                            const length = readVariableLength();
                            offset += length;
                        }
                        break;
                    }
                    default:
                        offset++;
                        break;
                }
            }

            track.sortNotes();
            fixNoteDurations(track, ticksPerBeat);

            if (track.notes.length > 0) {
                tracks.push(track);
            }
        }

        return tracks;
    }

    function fixNoteDurations(track, ticksPerBeat) {
        const noteOnEvents = [];
        const notes = [];

        track.notes.forEach(note => {
            noteOnEvents.push({
                pitch: note.pitch,
                start: note.startTime,
                velocity: note.velocity
            });
        });

        const activeNotes = {};
        const finalNotes = [];

        noteOnEvents.sort((a, b) => a.start - b.start);

        noteOnEvents.forEach((event, idx) => {
            if (activeNotes[event.pitch] !== undefined) {
                const startIdx = activeNotes[event.pitch];
                const startNote = noteOnEvents[startIdx];
                const duration = event.start - startNote.start;
                if (duration > 0) {
                    finalNotes.push(new Note(event.pitch, startNote.start, duration, startNote.velocity));
                }
            }
            activeNotes[event.pitch] = idx;
        });

        Object.keys(activeNotes).forEach(pitch => {
            const startIdx = activeNotes[pitch];
            const startNote = noteOnEvents[startIdx];
            let endTime = startNote.start + 0.5;
            for (let i = startIdx + 1; i < noteOnEvents.length; i++) {
                if (noteOnEvents[i].pitch == pitch) {
                    endTime = noteOnEvents[i].start;
                    break;
                }
            }
            const duration = endTime - startNote.start;
            if (duration > 0) {
                finalNotes.push(new Note(parseInt(pitch), startNote.start, duration, startNote.velocity));
            }
        });

        track.notes = finalNotes;
        track.sortNotes();
    }

    return {
        exportMidi,
        importMidi
    };
})();

// 64 ms of 16 kHz mono speech per packet. Never connect mic input to speakers.
class CabinAudio extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(1024);
    this.offset = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      this.samples[this.offset++] = Math.max(-1, Math.min(1, sample)) * 32767;
      if (this.offset === this.samples.length) {
        this.port.postMessage(this.samples.buffer, [this.samples.buffer]);
        this.samples = new Int16Array(1024);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('cabin-audio', CabinAudio);

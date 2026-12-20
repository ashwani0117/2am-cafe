// Low-bandwidth fallback for pairs without a direct ICE route. Only start
// capturing after the user has enabled that track and a peer needs it.
function cabinRelay(send, report, playBlocked) {
  const context = new AudioContext({ sampleRate: 16000 });
  const clocks = new Map();
  const image = document.getElementById('cabin-slide');
  let enabled = false,
    closed = false,
    mic = null,
    display = null,
    source,
    processor,
    worklet;
  let nextSlide, slideURL, incoming;

  async function voice(track) {
    if (track === mic) return;
    mic = track;
    source?.disconnect();
    processor?.disconnect();
    if (!track) return;
    try {
      worklet ||= context.audioWorklet.addModule('/cabin-audio.js');
      await worklet;
      if (closed || mic !== track) return;
      source = context.createMediaStreamSource(new MediaStream([track]));
      processor = new AudioWorkletNode(context, 'cabin-audio', { numberOfOutputs: 0 });
      processor.port.onmessage = ({ data }) => {
        if (!closed && mic === track) send('voice', data);
      };
      source.connect(processor);
    } catch {
      report('Voice relay unavailable. Try an up-to-date browser over HTTPS.');
    }
  }
  function slides(stream) {
    if (display === stream) return;
    display = stream;
    clearTimeout(nextSlide);
    if (!display) return;
    const video = document.getElementById('cabin-video');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    async function capture() {
      if (closed || display !== stream) return;
      if (video.videoWidth && video.srcObject === stream) {
        const scale = Math.min(1, 960 / video.videoWidth, 600 / video.videoHeight);
        canvas.width = Math.max(1, Math.floor(scale * video.videoWidth));
        canvas.height = Math.max(1, Math.floor(scale * video.videoHeight));
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.7, 0.38, 0.18]) {
          const frame = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
          if (frame && frame.size <= 45000) {
            const bytes = await frame.arrayBuffer();
            if (!closed && display === stream) send('slide', bytes);
            break;
          }
          canvas.width = Math.floor(canvas.width * 0.8);
          canvas.height = Math.floor(canvas.height * 0.8);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        }
      }
      if (!closed && display === stream) nextSlide = setTimeout(capture, 500);
    }
    capture();
  }
  function show(id) {
    if (incoming === id) return;
    incoming = id;
    if (slideURL) URL.revokeObjectURL(slideURL);
    image.removeAttribute('src');
    image.hidden = !id;
    document.getElementById('cabin-video').hidden = !!id;
  }
  return {
    play: () => context.resume().catch(playBlocked),
    update(active, track, stream, remote) {
      enabled = active;
      voice(enabled ? track : null);
      slides(enabled ? stream : null);
      show(remote);
    },
    receive(id, kind, bytes) {
      if (!enabled || closed || !(bytes instanceof ArrayBuffer)) return;
      if (kind === 'slide' && incoming === id) {
        if (slideURL) URL.revokeObjectURL(slideURL);
        slideURL = URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' }));
        image.src = slideURL;
      } else if (kind === 'voice' && bytes.byteLength === 2048) {
        if (context.state !== 'running') {
          playBlocked();
          return;
        }
        const now = context.currentTime;
        let start = clocks.get(id) || 0;
        if (start > now + 0.28) return;
        if (start < now) start = now + 0.075;
        const block = context.createBuffer(1, 1024, 16000);
        const values = new Int16Array(bytes),
          out = block.getChannelData(0);
        for (let i = 0; i < values.length; i++) out[i] = values[i] / 32768;
        const node = context.createBufferSource();
        node.buffer = block;
        node.connect(context.destination);
        node.start(start);
        clocks.set(id, start + block.duration);
      }
    },
    close() {
      closed = true;
      voice(null);
      slides(null);
      show(null);
      context.close();
    },
  };
}

(function(){

  // ---------- Track data ----------
  // Each track has a short generated melody (note frequencies in Hz + beat length)
  // so the player has real audible audio without needing external files.
  const N = { // note frequencies
    C3:130.81, D3:146.83, E3:164.81, F3:174.61, G3:196.00, A3:220.00, B3:246.94,
    C4:261.63, D4:293.66, E4:329.63, F4:349.23, G4:392.00, A4:440.00, B4:493.88,
    C5:523.25, D5:587.33, E5:659.25, G5:783.99
  };

  function loop(seq, times){
    let out = [];
    for(let i=0;i<times;i++) out = out.concat(seq);
    return out;
  }

  const TRACKS = [
    {
      id:1, title:"Amber Hallway", artist:"Low Static", genre:"Lo-fi", duration:118,
      tempo:0.42, wave:"triangle",
      melody: loop([N.C4,N.E4,N.G4,N.E4, N.A3,N.C4,N.E4,N.C4], 6)
    },
    {
      id:2, title:"Coastal Drift", artist:"Low Static", genre:"Ambient", duration:96,
      tempo:0.65, wave:"sine",
      melody: loop([N.C4,N.G4,N.E4,N.G4], 8)
    },
    {
      id:3, title:"Night Terminal", artist:"Vega Run", genre:"Synthwave", duration:132,
      tempo:0.30, wave:"sawtooth",
      melody: loop([N.A3,N.C4,N.E4,N.A4, N.G3,N.C4,N.D4,N.G4], 6)
    },
    {
      id:4, title:"Chrome Skyline", artist:"Vega Run", genre:"Synthwave", duration:141,
      tempo:0.27, wave:"sawtooth",
      melody: loop([N.D4,N.F4,N.A4,N.D5, N.C4,N.E4,N.G4,N.C5], 6)
    },
    {
      id:5, title:"Corner Booth", artist:"Marlowe Trio", genre:"Jazz", duration:104,
      tempo:0.5, wave:"triangle",
      melody: loop([N.G3,N.B3,N.D4,N.F4, N.E4,N.C4,N.A3,N.B3], 6)
    },
    {
      id:6, title:"Rainlight", artist:"Marlowe Trio", genre:"Jazz", duration:112,
      tempo:0.55, wave:"sine",
      melody: loop([N.F3,N.A3,N.C4,N.E4, N.D4,N.C4,N.A3,N.F3], 6)
    },
    {
      id:7, title:"Quiet Static", artist:"Low Static", genre:"Ambient", duration:88,
      tempo:0.8, wave:"sine",
      melody: loop([N.C4,N.D4,N.E4,N.D4], 8)
    },
    {
      id:8, title:"Neon Ledge", artist:"Vega Run", genre:"Synthwave", duration:126,
      tempo:0.32, wave:"sawtooth",
      melody: loop([N.E4,N.G4,N.B4,N.E5, N.D4,N.F4,N.A4,N.D5], 6)
    }
  ];

  // ---------- DOM ----------
  const trackListEl = document.getElementById('trackList');
  const noResultsEl = document.getElementById('noResults');
  const genreTabsEl = document.getElementById('genreTabs');
  const searchInput = document.getElementById('searchInput');

  const vinylEl = document.getElementById('vinyl');
  const tonearmEl = document.getElementById('tonearm');
  const labelTitle = document.getElementById('labelTitle');
  const labelArtist = document.getElementById('labelArtist');
  const npTitle = document.getElementById('npTitle');
  const npMeta = document.getElementById('npMeta');
  const progressFill = document.getElementById('progressFill');
  const timeElapsed = document.getElementById('timeElapsed');
  const timeTotal = document.getElementById('timeTotal');
  const playBtn = document.getElementById('playBtn');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');
  const volumeSlider = document.getElementById('volume');
  const volValue = document.getElementById('volValue');

  // ---------- State ----------
  let currentIndex = -1;   // index into `filtered`
  let filtered = TRACKS.slice();
  let activeGenre = 'All';
  let searchTerm = '';
  let isPlaying = false;
  let elapsed = 0;
  let progressTimer = null;

  // ---------- Audio engine (Web Audio synth) ----------
  let audioCtx = null;
  let masterGain = null;
  let noteTimer = null;
  let noteIndex = 0;

  function ensureAudio(){
    if(!audioCtx){
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = volumeSlider.value / 100;
      masterGain.connect(audioCtx.destination);
    }
    if(audioCtx.state === 'suspended') audioCtx.resume();
  }

  function playNote(freq, dur, wave){
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.linearRampToValueAtTime(0.9, audioCtx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(g);
    g.connect(masterGain);
    osc.start();
    osc.stop(audioCtx.currentTime + dur + 0.05);
  }

  function scheduleMelody(track){
    clearTimeout(noteTimer);
    noteIndex = noteIndex % track.melody.length;
    function step(){
      if(!isPlaying) return;
      const freq = track.melody[noteIndex];
      playNote(freq, track.tempo * 0.9, track.wave);
      noteIndex = (noteIndex + 1) % track.melody.length;
      noteTimer = setTimeout(step, track.tempo * 1000);
    }
    step();
  }

  function stopMelody(){
    clearTimeout(noteTimer);
  }

  // ---------- Rendering ----------
  function formatTime(sec){
    sec = Math.max(0, Math.floor(sec));
    const m = Math.floor(sec/60);
    const s = sec % 60;
    return m + ':' + String(s).padStart(2,'0');
  }

  function renderGenreTabs(){
    const genres = ['All', ...new Set(TRACKS.map(t => t.genre))];
    genreTabsEl.innerHTML = '';
    genres.forEach(g => {
      const btn = document.createElement('button');
      btn.className = 'genre-tab' + (g === activeGenre ? ' active' : '');
      btn.textContent = g;
      btn.onclick = () => { activeGenre = g; applyFilters(); };
      genreTabsEl.appendChild(btn);
    });
  }

  function applyFilters(){
    const term = searchTerm.trim().toLowerCase();
    filtered = TRACKS.filter(t => {
      const genreOk = activeGenre === 'All' || t.genre === activeGenre;
      const searchOk = !term || t.title.toLowerCase().includes(term) || t.artist.toLowerCase().includes(term);
      return genreOk && searchOk;
    });
    renderGenreTabs();
    renderTrackList();
  }

  function renderTrackList(){
    trackListEl.innerHTML = '';
    noResultsEl.style.display = filtered.length ? 'none' : 'block';

    const currentTrack = currentIndex >= 0 ? filtered[currentIndex] : null;

    filtered.forEach((track, i) => {
      const li = document.createElement('li');
      const isActive = currentTrack && track.id === currentTrack.id;
      li.className = 'track' + (isActive ? ' active' : '');
      li.innerHTML = `
        <span class="num">${String(i+1).padStart(2,'0')}</span>
        <span class="eq"><span style="animation-delay:0s"></span><span style="animation-delay:.15s"></span><span style="animation-delay:.3s"></span></span>
        <span class="info">
          <div class="t-title">${escapeHtml(track.title)}</div>
          <div class="t-artist">${escapeHtml(track.artist)}</div>
        </span>
        <span class="t-genre">${escapeHtml(track.genre)}</span>
        <span class="t-dur">${formatTime(track.duration)}</span>
      `;
      li.onclick = () => loadTrack(i, true);
      trackListEl.appendChild(li);
    });

    // keep currentIndex aligned with filtered list after filtering
    if(currentTrack){
      const newIdx = filtered.findIndex(t => t.id === currentTrack.id);
      currentIndex = newIdx;
    }
  }

  function escapeHtml(str){
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ---------- Playback control ----------
  function loadTrack(index, autoplay){
    if(index < 0 || index >= filtered.length) return;
    currentIndex = index;
    const track = filtered[currentIndex];

    stopMelody();
    clearInterval(progressTimer);
    elapsed = 0;
    noteIndex = 0;

    labelTitle.textContent = track.title;
    labelArtist.textContent = track.artist;
    npTitle.textContent = track.title;
    npMeta.textContent = track.artist + ' · ' + track.genre;
    timeTotal.textContent = formatTime(track.duration);
    timeElapsed.textContent = '0:00';
    progressFill.style.width = '0%';

    renderTrackList();

    if(autoplay){
      play();
    } else {
      pause();
    }
  }

  function play(){
    if(currentIndex < 0){
      if(filtered.length){ loadTrack(0, true); }
      return;
    }
    ensureAudio();
    isPlaying = true;
    playBtn.textContent = '❚❚';
    vinylEl.classList.add('spinning');
    tonearmEl.classList.add('dropped');

    scheduleMelody(filtered[currentIndex]);
    clearInterval(progressTimer);
    progressTimer = setInterval(tick, 1000);
  }

  function pause(){
    isPlaying = false;
    playBtn.textContent = '▶';
    vinylEl.classList.remove('spinning');
    tonearmEl.classList.remove('dropped');
    stopMelody();
    clearInterval(progressTimer);
  }

  function tick(){
    const track = filtered[currentIndex];
    if(!track) return;
    elapsed++;
    timeElapsed.textContent = formatTime(elapsed);
    progressFill.style.width = Math.min(100, (elapsed / track.duration) * 100) + '%';
    if(elapsed >= track.duration){
      next();
    }
  }

  function next(){
    if(!filtered.length) return;
    const nextIndex = (currentIndex + 1) % filtered.length;
    loadTrack(nextIndex, true);
  }

  function prev(){
    if(!filtered.length) return;
    const prevIndex = (currentIndex - 1 + filtered.length) % filtered.length;
    loadTrack(prevIndex, true);
  }

  // ---------- Event wiring ----------
  playBtn.onclick = () => { isPlaying ? pause() : play(); };
  nextBtn.onclick = next;
  prevBtn.onclick = prev;

  volumeSlider.oninput = () => {
    const v = volumeSlider.value;
    volValue.textContent = v;
    if(masterGain) masterGain.gain.value = v / 100;
  };

  searchInput.oninput = (e) => { searchTerm = e.target.value; applyFilters(); };

  // ---------- Init ----------
  renderGenreTabs();
  renderTrackList();

})();
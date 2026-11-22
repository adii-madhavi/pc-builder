#!/usr/bin/env node
/**
 * Renders the demo videos from timeline.json + recorded footage + your voice.
 *
 *   node video/render.mjs scripts            write video/scripts/*.md (what to say, per scene)
 *   node video/render.mjs youtube|shorts|linkedin|all [--tts]
 *
 * Voice: drop one file per scene into video/voice/<format>/<scene-id>.(wav|mp3|m4a)
 *   e.g. video/voice/shorts/01-hook.m4a. Each scene stretches to fit your take.
 *   Missing takes fall back to video/voice/_placeholder (made by --tts with Windows' built-in voice),
 *   then to silence with a reading-speed estimate.
 * Output: video/out/<format>.mp4 + <format>.srt (upload the .srt as captions).
 * Needs ffmpeg/ffprobe on PATH. No npm dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const T = JSON.parse(fs.readFileSync(path.join(ROOT, 'timeline.json'), 'utf8'));
const FPS = 30;
const SPRITE_FPS = 15;
const SPRITE_DIR = process.env.SPRITE_DIR || path.join(ROOT, 'sprite');
const FONT = process.env.FONT || 'C:/Windows/Fonts/segoeuib.ttf';
const BG = '0x0a0e16';
const ACCENT = '#34d399';
// Mouth-shape thresholds in dBFS (RMS per frame). Calibration knob: raise them if the mouth
// flaps on breaths/room noise, lower them for a quiet recording.
const MOUTH_DB = [-42, -30, -22];

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, ...opts }).toString();
const ff = (args, cwd) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { cwd });
function duration(file) {
  const d = Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).trim());
  if (Number.isFinite(d)) return d;
  // Screencast webm files carry no duration header: decode once and read the last timestamp.
  const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-i', file, '-map', '0:v:0', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const times = [...stderr.matchAll(/time=(\d+):(\d+):([\d.]+)/g)];
  if (!times.length) throw new Error(`Could not read the length of ${file}`);
  const [, h, m, s] = times[times.length - 1];
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}
const words = text => text.split(/\s+/).filter(Boolean);
const fwd = p => p.replace(/\\/g, '/');

function voiceFor(format, id) {
  for (const dir of [path.join(ROOT, 'voice', format), path.join(ROOT, 'voice', '_placeholder', format)]) {
    for (const ext of ['wav', 'mp3', 'm4a', 'aac', 'ogg', 'flac']) {
      const file = path.join(dir, `${id}.${ext}`);
      if (fs.existsSync(file)) return file;
    }
  }
  return null;
}

/* ---------------------------------------------------------------- */
/* Scripts (markdown, for recording your voice)                       */
/* ---------------------------------------------------------------- */

function writeScripts() {
  const dir = path.join(ROOT, 'scripts');
  fs.mkdirSync(dir, { recursive: true });
  for (const [key, f] of Object.entries(T.formats)) {
    const total = f.scenes.reduce((s, sc) => s + words(sc.text).length, 0);
    const lines = [
      `# ${f.label} — voiceover script`, '',
      `About ${Math.round(total / 2.5)} s at a relaxed 150 words per minute. Record **one file per scene**, named after the scene,`,
      `e.g. \`video/voice/${key}/${f.scenes[0].id}.m4a\` (wav, mp3 or m4a all work). Then run \`node video/render.mjs ${key}\`.`, '',
      'Tips: record in a quiet room, phone 20 cm from your mouth, leave half a second of silence at the start and end of each take. Each scene automatically stretches to the length of your take, so you don\'t need to hit exact timings.', '',
    ];
    f.scenes.forEach((sc, i) => {
      lines.push(`## ${i + 1}. \`${sc.id}\` — about ${Math.round(words(sc.text).length / 2.5)} s`, '');
      lines.push(`*On screen: ${sc.clip} footage${sc.title ? `, title "${sc.title}"` : ''}; presenter mood: ${sc.sprite}.*`, '');
      lines.push(`> ${sc.text}`, '');
    });
    fs.writeFileSync(path.join(dir, `${key}.md`), lines.join('\n'));
  }
  console.log(`wrote ${Object.keys(T.formats).length} scripts to ${dir}`);
}

/* ---------------------------------------------------------------- */
/* Placeholder voice (Windows SAPI) so the edit and lip-sync can be   */
/* previewed before you record. Your files always win.                */
/* ---------------------------------------------------------------- */

function placeholderVoice(format) {
  const dir = path.join(ROOT, 'voice', '_placeholder', format);
  fs.mkdirSync(dir, { recursive: true });
  const jobs = T.formats[format].scenes.map(sc => ({ file: path.join(dir, `${sc.id}.wav`), text: sc.text }));
  const json = path.join(dir, 'jobs.json');
  fs.writeFileSync(json, JSON.stringify(jobs));
  const ps = `Add-Type -AssemblyName System.Speech
$jobs = Get-Content -Raw -LiteralPath '${json.replace(/'/g, "''")}' | ConvertFrom-Json
foreach ($j in $jobs) { $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.Rate = 1; $s.SetOutputToWaveFile($j.file); $s.Speak($j.text); $s.Dispose() }`;
  run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps]);
  fs.unlinkSync(json);
}

/* ---------------------------------------------------------------- */
/* Render                                                             */
/* ---------------------------------------------------------------- */

function assTime(t) {
  const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = (t % 60).toFixed(2).padStart(5, '0');
  return `${h}:${String(m).padStart(2, '0')}:${s}`;
}
function srtTime(t) {
  const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
}

/** Splits narration into short caption chunks timed by character count. */
function captionChunks(scenes, maxWords) {
  const out = [];
  for (const sc of scenes) {
    const w = words(sc.text);
    const chunks = [];
    for (let i = 0; i < w.length; i += maxWords) chunks.push(w.slice(i, i + maxWords).join(' '));
    const speak = sc.dur - sc.pad;
    const totalChars = chunks.reduce((s, c) => s + c.length, 0);
    let t = sc.t0 + sc.lead;
    for (const c of chunks) {
      const d = (c.length / totalChars) * (speak - sc.lead);
      out.push({ start: t, end: t + d, text: c });
      t += d;
    }
  }
  return out;
}

function render(format) {
  const f = T.formats[format];
  const [W, H] = f.size;
  const work = path.join(ROOT, 'out', `.work-${format}`);
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  fs.copyFileSync(FONT, path.join(work, 'font.ttf'));

  // 1) timing: each scene lasts as long as its voice take (+ a short tail).
  let t0 = 0;
  const scenes = f.scenes.map(sc => {
    const voice = voiceFor(format, sc.id);
    const pad = 0.45;
    const dur = voice ? duration(voice) + pad : Math.max(2.5, words(sc.text).length / 2.5 + pad);
    const s = { ...sc, voice, dur, pad, t0, lead: voice ? 0.1 : 0.15 };
    t0 += dur;
    return s;
  });
  const total = t0;
  console.log(`${format}: ${scenes.length} scenes, ${total.toFixed(1)} s, voice: ${scenes.filter(s => s.voice && !s.voice.includes('_placeholder')).length} recorded / ${scenes.filter(s => s.voice?.includes('_placeholder')).length} placeholder`);

  // 2) one video segment per scene.
  const stack = format !== 'youtube';
  const box = format === 'shorts' ? { y: 430, h: 970 } : { y: 0, h: 970 }; // where the canvas footage sits
  scenes.forEach((sc, i) => {
    const clip = path.join(ROOT, 'footage', f.footage, `${sc.clip}.webm`);
    if (!fs.existsSync(clip)) throw new Error(`Missing footage ${clip}. Run: node video/record.cjs ${f.footage}`);
    const clipLen = duration(clip);
    const start = Math.min(sc.start ?? 0, Math.max(0, clipLen - 0.5));
    const zoom = !stack && sc.zoom ? `crop=${sc.zoom[2]}:${sc.zoom[3]}:${sc.zoom[0]}:${sc.zoom[1]},` : '';
    const fit = (w, h) => `${zoom}scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`;
    const timing = `tpad=stop_mode=clone:stop_duration=${sc.dur.toFixed(3)},trim=duration=${sc.dur.toFixed(3)},setpts=PTS-STARTPTS`;
    let graph;
    if (!stack) {
      graph = `[0:v]fps=${FPS},${fit(W, H)},${timing}[v]`;
    } else {
      graph = `color=c=${BG}:s=${W}x${H}:r=${FPS}:d=${sc.dur.toFixed(3)}[bg];[0:v]fps=${FPS},${fit(W, box.h)},${timing}[fv];[bg][fv]overlay=0:${box.y}:shortest=1[v]`;
    }
    if (sc.title) {
      fs.writeFileSync(path.join(work, `title-${i}.txt`), sc.title);
      const y = stack ? (format === 'shorts' ? 80 : 30) : 60;
      const size = stack ? 54 : 64;
      graph = graph.replace(/\[v\]$/, '[pre];') + `[pre]drawtext=fontfile=font.ttf:textfile=title-${i}.txt:fontsize=${size}:fontcolor=${ACCENT}:x=(w-tw)/2:y=${y}:box=1:boxcolor=0x000000@0.55:boxborderw=18[v]`;
    }
    ff(['-ss', String(start), '-i', clip, '-filter_complex', graph, '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), `seg-${i}.mp4`], work);
  });
  fs.writeFileSync(path.join(work, 'segments.txt'), scenes.map((_, i) => `file 'seg-${i}.mp4'`).join('\n'));
  ff(['-f', 'concat', '-safe', '0', '-i', 'segments.txt', '-c', 'copy', 'video.mp4'], work);

  // 3) voice track: every take placed at its scene start.
  const voiced = scenes.filter(s => s.voice);
  if (voiced.length) {
    const inputs = voiced.flatMap(s => ['-i', s.voice]);
    const delays = voiced.map((s, i) => `[${i}:a]aresample=48000,aformat=channel_layouts=mono,adelay=${Math.round((s.t0 + s.lead) * 1000)}[a${i}]`).join(';');
    const mix = `${delays};${voiced.map((_, i) => `[a${i}]`).join('')}amix=inputs=${voiced.length}:normalize=0,apad=whole_dur=${total.toFixed(3)},loudnorm=I=-16:TP=-1.5:LRA=11[out]`;
    ff([...inputs, '-filter_complex', mix, '-map', '[out]', '-ar', '48000', '-ac', '1', 'voice.wav'], work);
  } else {
    ff(['-f', 'lavfi', '-i', `anullsrc=r=48000:cl=mono`, '-t', total.toFixed(3), 'voice.wav'], work);
  }

  // 4) lip-sync: loudness per sprite frame -> mouth shape.
  const samples = 48000 / SPRITE_FPS;
  run('ffmpeg', ['-hide_banner', '-i', 'voice.wav', '-af', `asetnsamples=n=${samples}:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=rms.txt`, '-f', 'null', '-'], { cwd: work, stdio: ['ignore', 'pipe', 'pipe'] });
  const rms = fs.readFileSync(path.join(work, 'rms.txt'), 'utf8').split('\n').filter(l => l.startsWith('lavfi')).map(l => Number(l.split('=')[1]) || -120);
  const frames = Math.ceil(total * SPRITE_FPS);
  const entries = [];
  for (let k = 0; k < frames; k++) {
    const t = k / SPRITE_FPS;
    const sc = scenes.find(s => t >= s.t0 && t < s.t0 + s.dur) ?? scenes[scenes.length - 1];
    const db = Math.max(rms[k] ?? -120, rms[k - 1] ?? -120); // hold peaks one frame so syllables read
    const mouth = db < MOUTH_DB[0] ? 0 : db < MOUTH_DB[1] ? 1 : db < MOUTH_DB[2] ? 2 : 3;
    const phase = Math.floor(t / 0.6) % 2;
    const file = fwd(path.join(SPRITE_DIR, `${sc.sprite}-p${phase}-m${mouth}.png`));
    const last = entries[entries.length - 1];
    if (last && last.file === file) last.d += 1 / SPRITE_FPS; else entries.push({ file, d: 1 / SPRITE_FPS });
  }
  const ffconcat = ['ffconcat version 1.0', ...entries.flatMap(e => [`file '${e.file}'`, `duration ${e.d.toFixed(4)}`]), `file '${entries[entries.length - 1].file}'`].join('\n');
  fs.writeFileSync(path.join(work, 'sprite.ffconcat'), ffconcat);

  // 5) captions (.srt always; burned in for vertical/feed formats).
  const chunks = captionChunks(scenes, format === 'youtube' ? 10 : format === 'shorts' ? 4 : 6);
  const srt = chunks.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
  const outDir = path.join(ROOT, 'out');
  fs.writeFileSync(path.join(outDir, `${format}.srt`), srt);
  const cap = format === 'shorts'
    ? { size: 76, tag: '{\\an8\\pos(540,175)}', ml: 70, mr: 70 }
    : { size: 50, tag: '{\\an4\\pos(400,1160)}', ml: 400, mr: 50 };
  const ass = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Segoe UI,${cap.size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,5,2,8,${cap.ml},${cap.mr},40,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${chunks.map(c => `Dialogue: 0,${assTime(c.start)},${assTime(c.end)},Cap,,0,0,0,,${cap.tag}${c.text.replace(/[{}]/g, '')}`).join('\n')}
`;
  fs.writeFileSync(path.join(work, 'captions.ass'), ass);

  // 6) composite: footage + presenter card + captions + voice.
  let spriteW, x, y;
  if (format === 'youtube') { spriteW = f.pip.w; }
  else if (format === 'shorts') { spriteW = 400; x = (W - 400) / 2; y = 1430; }
  else { spriteW = 320; x = 40; y = 990; }
  const spriteH = Math.round(spriteW * 450 / 400);
  // youtube: picture-in-picture moves per scene ("right" default, or the scene's `pip`)
  const pos = format === 'youtube'
    ? (() => {
      const expr = axis => scenes.reduce((acc, s) => `if(between(t,${s.t0.toFixed(3)},${(s.t0 + s.dur).toFixed(3)}),${f.pip[s.pip ?? 'right'][axis]},${acc})`, f.pip.right[axis]);
      return `overlay=x='${expr(0)}':y='${expr(1)}':eval=frame`;
    })()
    : `overlay=${x}:${y}`;
  const subs = f.burnCaptions ? `,subtitles=captions.ass:fontsdir=.` : '';
  const graph = `[1:v]fps=${FPS},scale=${spriteW}:${spriteH},format=rgba[s];[0:v][s]${pos}:format=auto${subs},format=yuv420p[v]`;
  const out = path.join(outDir, `${format}.mp4`);
  ff(['-i', 'video.mp4', '-f', 'concat', '-safe', '0', '-i', 'sprite.ffconcat', '-i', 'voice.wav',
    '-filter_complex', graph, '-map', '[v]', '-map', '2:a', '-t', total.toFixed(3),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-profile:v', 'high', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], work);
  fs.rmSync(work, { recursive: true, force: true });
  console.log(`  -> ${out}`);
}

/* ---------------------------------------------------------------- */

const [cmd, ...flags] = process.argv.slice(2);
if (cmd === 'scripts') writeScripts();
else {
  const formats = cmd === 'all' ? Object.keys(T.formats) : [cmd];
  if (!formats.every(k => T.formats[k])) {
    console.error('usage: node video/render.mjs scripts | youtube | shorts | linkedin | all [--tts]');
    process.exit(1);
  }
  fs.mkdirSync(path.join(ROOT, 'out'), { recursive: true });
  for (const k of formats) {
    if (flags.includes('--tts')) placeholderVoice(k);
    render(k);
  }
}

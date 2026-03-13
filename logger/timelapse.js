const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

const SCREENSHOT_DIR = path.join(__dirname, 'screenshots');
const TIMELAPSE_DIR = path.join(__dirname, 'timelapses');

function compileTimelapse(outputName) {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    console.error('[Timelapse] No screenshots directory found');
    return;
  }

  const files = fs.readdirSync(SCREENSHOT_DIR)
    .filter(f => f.endsWith('.png'))
    .sort();

  if (files.length < 2) {
    console.error(`[Timelapse] Need at least 2 screenshots, found ${files.length}`);
    return;
  }

  if (!fs.existsSync(TIMELAPSE_DIR)) {
    fs.mkdirSync(TIMELAPSE_DIR, { recursive: true });
  }

  const name = outputName || `timelapse_${Date.now()}`;
  const outputPath = path.join(TIMELAPSE_DIR, `${name}.mp4`);

  // Create a file list for ffmpeg
  const listFile = path.join(TIMELAPSE_DIR, 'filelist.txt');
  const listContent = files
    .map(f => `file '${path.join(SCREENSHOT_DIR, f)}'\nduration 0.5`)
    .join('\n');
  fs.writeFileSync(listFile, listContent);

  const cmd = `ffmpeg -y -f concat -safe 0 -i "${listFile}" -vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2" -c:v libx264 -pix_fmt yuv420p -r 30 "${outputPath}"`;

  console.log(`[Timelapse] Compiling ${files.length} screenshots into ${outputPath}...`);

  exec(cmd, (err, stdout, stderr) => {
    // Clean up temp file
    if (fs.existsSync(listFile)) fs.unlinkSync(listFile);

    if (err) {
      console.error(`[Timelapse] Failed: ${err.message}`);
      console.error(stderr);
    } else {
      console.log(`[Timelapse] Done! Saved to: ${outputPath}`);
    }
  });
}

// Run directly
if (require.main === module) {
  compileTimelapse(process.argv[2]);
}

module.exports = { compileTimelapse };

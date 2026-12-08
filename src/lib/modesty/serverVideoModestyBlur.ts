/**
 * Server-side video modesty blur via the existing Python OpenCV pipeline.
 * Fail-open: if Python/models are missing, returns null and callers keep the original.
 */

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();

function resolvePython(): string {
  if (process.env.MODESTY_PYTHON) return process.env.MODESTY_PYTHON;
  const venv = path.join(ROOT, '.venv-yolo', 'bin', 'python');
  if (fs.existsSync(venv)) return venv;
  return 'python3';
}

export function isServerModestyBlurEnabled(): boolean {
  // Default on; set MODESTY_SERVER_BLUR=0 to disable.
  return process.env.MODESTY_SERVER_BLUR !== '0' && process.env.MODESTY_SERVER_BLUR !== 'false';
}

/**
 * Blur a video on disk. `inputAbsolute` must exist.
 * Writes `outputAbsolute` (caller chooses path). Returns whether blur was applied
 * (false if skipped / failed — fail-open).
 */
export async function blurVideoFile(inputAbsolute: string, outputAbsolute: string): Promise<{
  applied: boolean;
  isBlurred: boolean;
  error?: string;
}> {
  if (!isServerModestyBlurEnabled()) {
    return { applied: false, isBlurred: false, error: 'disabled' };
  }
  if (!fs.existsSync(inputAbsolute)) {
    return { applied: false, isBlurred: false, error: 'input_missing' };
  }

  const script = path.join(ROOT, 'services', 'moderation', 'video_modesty_blur.py');
  if (!fs.existsSync(script)) {
    console.warn('[ServerModestyBlur] Script missing:', script);
    return { applied: false, isBlurred: false, error: 'script_missing' };
  }

  await fs.promises.mkdir(path.dirname(outputAbsolute), { recursive: true });

  const python = resolvePython();
  const args = [script, '-i', inputAbsolute, '-o', outputAbsolute, '--conf', '0.35'];

  console.log(`[ServerModestyBlur] Running: ${python} ${args.join(' ')}`);

  try {
    const stdout = await new Promise<string>((resolve, reject) => {
      const child = spawn(python, args, { cwd: ROOT });
      let out = '';
      let err = '';
      child.stdout.on('data', (d) => {
        out += d.toString();
      });
      child.stderr.on('data', (d) => {
        err += d.toString();
        // Progress lines are expected on stderr
        const line = d.toString().trim();
        if (line.startsWith('PROGRESS:')) {
          console.log(`[ServerModestyBlur] ${line}`);
        }
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code !== 0) {
          reject(new Error(err || out || `exit ${code}`));
          return;
        }
        resolve(out);
      });
    });

    const lastLine = stdout
      .trim()
      .split('\n')
      .filter(Boolean)
      .pop();
    let isBlurred = fs.existsSync(outputAbsolute);
    if (lastLine) {
      try {
        const parsed = JSON.parse(lastLine) as { success?: boolean; is_blurred?: boolean; error?: string };
        if (parsed.success === false) {
          return { applied: false, isBlurred: false, error: parsed.error || 'blur_failed' };
        }
        isBlurred = Boolean(parsed.is_blurred);
      } catch {
        /* non-JSON stdout — rely on output file */
      }
    }

    if (!fs.existsSync(outputAbsolute)) {
      return { applied: false, isBlurred: false, error: 'no_output' };
    }

    return { applied: true, isBlurred };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn('[ServerModestyBlur] Failed (fail-open):', message);
    return { applied: false, isBlurred: false, error: message };
  }
}

/**
 * Blur in place under public/uploads: writes sibling then replaces original when blur applied.
 * Returns the filename to feed into runVideoPipeline (same name as input).
 */
export async function blurUploadInPlace(inputFile: string): Promise<{ file: string; isBlurred: boolean }> {
  const uploadsDir = path.resolve(ROOT, 'public', 'uploads');
  const inputAbsolute = path.resolve(uploadsDir, inputFile);
  const parsed = path.parse(inputFile);
  const tempRelative = path.join(parsed.dir, `${parsed.name}.modest${parsed.ext || '.mp4'}`);
  const tempAbsolute = path.resolve(uploadsDir, tempRelative);

  const result = await blurVideoFile(inputAbsolute, tempAbsolute);
  if (!result.applied || !fs.existsSync(tempAbsolute)) {
    await fs.promises.unlink(tempAbsolute).catch(() => {});
    return { file: inputFile, isBlurred: false };
  }

  // Replace original so runVideoPipeline keeps the same CDN basename.
  await fs.promises.rename(tempAbsolute, inputAbsolute);
  return { file: inputFile, isBlurred: result.isBlurred };
}

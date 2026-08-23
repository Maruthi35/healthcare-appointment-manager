import { execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const rootDir = path.resolve(__dirname, '..');
const zipPath = path.resolve(rootDir, 'healthcare-appointment-manager.zip');

console.log('Packaging healthcare-appointment-manager.zip...');

try {
  if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
  }

  // Windows built-in tar supports zip creation with exclusion
  const cmd = `tar -a -c -f "${zipPath}" --exclude="node_modules" --exclude="dist" --exclude="*.zip" --exclude="healthcare.db" *`;
  
  execSync(cmd, { cwd: rootDir, stdio: 'inherit' });

  if (fs.existsSync(zipPath)) {
    const stats = fs.statSync(zipPath);
    console.log(`Success! Created healthcare-appointment-manager.zip (${(stats.size / 1024).toFixed(2)} KB)`);
  } else {
    console.error('Zip creation failed.');
  }
} catch (err) {
  console.error('Error creating zip archive:', err.message);
}

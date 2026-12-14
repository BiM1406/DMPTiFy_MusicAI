import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const programs = [
  process.argv.includes('--ai-only')
    ? ['BE', 'dist/main.js', ['--ai-only']]
    : ['BE', 'node_modules/@nestjs/cli/bin/nest.js', ['start', '--watch']],
  ['FE', 'node_modules/next/dist/bin/next', ['dev', ...(
    process.env.DMPTIFY_FE_PORT ? ['--port', process.env.DMPTIFY_FE_PORT] : []
  )]],
];
const children = programs.map(([directory, entry, args]) => {
  const cwd = fileURLToPath(new URL(`../${directory}/`, import.meta.url));
  const binary = fileURLToPath(new URL(`../${directory}/${entry}`, import.meta.url));
  const env = { ...process.env };
  if (directory === 'FE') delete env.PORT;
  return spawn(process.execPath, [binary, ...args], { cwd, env, stdio: 'inherit', windowsHide: true });
});

function terminateChildren() {
  for (const child of children) {
    if (!child.pid || child.exitCode !== null || child.signalCode !== null) continue;
    if (process.platform === 'win32') {
      // Nest and Next can both start a worker beneath their CLI process.
      const cleanup = spawn('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], {
        stdio: 'ignore',
        windowsHide: true,
      });
      cleanup.on('error', () => child.kill());
      cleanup.on('exit', (code) => {
        if (code !== 0) child.kill();
      });
    } else {
      child.kill('SIGTERM');
    }
  }
}

let stopping = false;
function stop(code, fromSignal = false) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  if (fromSignal && process.platform === 'win32') {
    // Give both CLIs time to handle the console signal first.
    setTimeout(terminateChildren, 1000).unref();
  } else {
    terminateChildren();
  }
}

for (const child of children) {
  child.on('error', (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on('exit', (code) => stop(code ?? 1));
}
process.on('SIGINT', () => stop(130, true));
process.on('SIGTERM', () => stop(143, true));

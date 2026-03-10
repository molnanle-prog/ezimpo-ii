const { spawn } = require('child_process');
delete process.env.ELECTRON_RUN_AS_NODE;
const child = spawn('npm', ['run', 'electron:dev'], { stdio: 'inherit', shell: true });
child.on('exit', code => process.exit(code));

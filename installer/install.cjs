const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const readline = require('node:readline/promises');
const { stdin, stdout } = require('node:process');

const files = ['Archive.gs','Config.gs','Core.gs','Installer.gs','Mail.gs','Report.gs','Setup.html','Ui.gs','appsscript.json'];
const root = path.resolve(__dirname, '..');
const gas = path.join(root, 'gas');
const create = ['create-script', '--type', 'sheets', '--title', 'X-Radar Lite', '--rootDir', '.'];
const oauthScopes = ['script.projects','drive.file','userinfo.email']
  .map(scope => 'https://www.googleapis.com/auth/' + scope);

async function confirm(message, expected) {
  const prompts = readline.createInterface({input:stdin,output:stdout});
  try {
    return await prompts.question(message) === expected;
  } finally {
    prompts.close();
  }
}

async function main(args) {
  const [mode] = args;
  if (args.length !== 1 || !['--dry-run', '--create'].includes(mode)) throw Error('Use --dry-run or --create.');
  if (files.join() !== fs.readdirSync(gas).sort().join()) throw Error('Unexpected GAS bundle contents.');
  for (const name of files) if (!fs.lstatSync(path.join(gas,name)).isFile()) throw Error('Expected only regular GAS files.');
  if (mode === '--dry-run') {
    console.log(JSON.stringify({ cli:'@google/clasp@3.4.1', target:'new Sheets container in a fresh private directory',
      project:'explicit .clasp.json in the fresh directory', oauthScopes,
      steps:[['login','--use-project-scopes'], create, ['push']], files, network:false }, null, 2));
    return;
  }
  if (!stdin.isTTY || !stdout.isTTY) throw Error('Interactive terminal required.');
  const clasp = path.join(root, 'node_modules', '@google', 'clasp', 'build', 'src', 'index.js');
  if (!fs.existsSync(clasp)) throw Error('Run npm ci first.');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'x-radar-lite-'));
  fs.chmodSync(work, 0o700);
  const targetDir = path.join(work, 'target');
  const auth = path.join(work, '.clasprc.json');
  fs.mkdirSync(targetDir, {mode:0o700});

  const run = (project, args) => {
    const result = spawnSync(process.execPath, [clasp, '--auth', auth, '--project', project,
      '--ignore', project, ...args], {cwd:project,stdio:'inherit'});
    if (result.status !== 0) throw Error('clasp operation failed. Inspect only the new project in Google if one was created.');
  };
  try {
    // clasp requires a local project ID to read a manifest. The placeholder is used only by login,
    // whose implementation reads the local manifest and does not contact a script project.
    fs.writeFileSync(path.join(work,'.clasp.json'), JSON.stringify({scriptId:'local-scope-manifest-only',rootDir:'.'}), {mode:0o600});
    fs.writeFileSync(path.join(work,'appsscript.json'), JSON.stringify({timeZone:'Etc/UTC',oauthScopes}), {mode:0o600});
    run(work, ['login','--use-project-scopes']);
    if (!await confirm('Confirm the scoped login is for your test account. Type CREATE NEW SHEET: ', 'CREATE NEW SHEET')) return;

    run(targetDir, create);
    const settings = path.join(targetDir,'.clasp.json');
    const readTarget = () => {
      const settingsFile = fs.lstatSync(settings);
      if (!settingsFile.isFile()) throw Error('Unexpected target settings file.');
      const data = JSON.parse(fs.readFileSync(settings,'utf8'));
      if (!/^[A-Za-z0-9_-]+$/.test(data.scriptId) || path.resolve(targetDir,data.srcDir || data.rootDir || '.') !== targetDir) {
        throw Error('Unexpected configuration from the newly created project.');
      }
      return data.scriptId;
    };
    const scriptId = readTarget();
    for (const file of files) fs.copyFileSync(path.join(gas,file),path.join(targetDir,file));
    fs.writeFileSync(path.join(targetDir,'.claspignore'), '**/**\n' + files.map(file => '!' + file).join('\n') + '\n', {mode:0o600});
    if (!await confirm('Open the new script from the clasp output. Check the owner and container, then type UPLOAD TO NEW SHEET: ', 'UPLOAD TO NEW SHEET')) return;
    if (readTarget() !== scriptId) throw Error('Target changed.');
    run(targetDir, ['push']);
    console.log('Open the new Sheets container, reload, and select X-Radar → Setup.');
  } finally {
    fs.rmSync(work, {recursive:true,force:true});
  }
}
main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

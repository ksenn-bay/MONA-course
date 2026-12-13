const path=require('node:path');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
process.chdir(path.join(__dirname,'..'));
function run(exe,args){const result=spawnSync(exe,args,{stdio:'inherit',shell:false,env:process.env});if(result.error)throw result.error;if(result.status!==0)throw new Error('Команда завершилась с ошибкой: '+exe)}
try{
 require('./setup-env');
 try{require.resolve('express')}catch{console.log('Сначала откройте терминал в папке проекта и выполните npm ci.');process.exit(1)}
 const dockerCandidates=[
  path.join(process.env.LOCALAPPDATA||'','Programs','DockerDesktop','resources','bin','docker.exe'),
  path.join(process.env.ProgramFiles||'C:\\Program Files','Docker','Docker','resources','bin','docker.exe')
 ];
 const docker=dockerCandidates.find(p=>fs.existsSync(p))||'docker';
 console.log('Запускаем отдельную базу MONA…');run(docker,['compose','up','-d','--wait']);
 run(process.execPath,['scripts/init-db.js']);
 console.log('Откройте http://localhost:3001. Для остановки сервера нажмите Ctrl+C.');
 run(process.execPath,['server.js']);
}catch(e){console.error('\nЗапуск не завершён:',e.message);console.error('Проверьте, что Docker Desktop запущен. Подробности — README.md.');process.exitCode=1}

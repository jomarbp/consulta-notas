import fs from 'node:fs/promises';
import {pbkdf2Sync,createHash,randomBytes,createCipheriv} from 'node:crypto';
const input=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
const target=new URL('../data/grades.enc.json',import.meta.url);
const db=JSON.parse(await fs.readFile(target,'utf8'));
const names=['CERO','UNO','DOS','TRES','CUATRO','CINCO','SEIS','SIETE','OCHO','NUEVE','DIEZ','ONCE','DOCE','TRECE','CATORCE','QUINCE','DIECISÉIS','DIECISIETE','DIECIOCHO','DIECINUEVE','VEINTE'];
const fresh=[];
for(const [sem,course] of Object.entries(input).filter(([sem])=>!process.argv[3]||sem===process.argv[3])){
 const unit={id:`${{II:'gbd',IV:'dam',VI:'gsti'}[sem]}-2026-20`,unidad:course.course,modulo:'',programa:db.institucion.programa,semestre:sem,anio:2026,periodo:'2026-20',salt:randomBytes(16).toString('base64'),total:course.students.length,registros:{}};
 for(const r of course.students){
  if(!/^\d{8}$/.test(r.dni))throw Error('Identificador inválido');
  const material=pbkdf2Sync(r.dni,Buffer.from(unit.salt,'base64'),db.kdf.iter,db.kdf.dkBits/8,'sha256');
  const hash=p=>createHash('sha256').update(Buffer.concat([Buffer.from(p),material])).digest();
  const id=hash('lcc-lookup-v1').toString('hex'),key=hash('lcc-aeskey-v1'),iv=randomBytes(12);
  const payload={nombre:r.name,promedio:r.exact,promedioRedondeado:r.rounded,notaFinal:r.state==='Completo'&&r.condition!=='DPI'?r.effective_grade:null,letras:names[r.effective_grade],condicion:r.condition,estado:r.state,recuperacion:r.recovery,pendiente:r.pending,componentes:r.indicators.map((nota,i)=>({actividad:`Indicador I.${i+1}`,nota}))};
  if(r.adjustment)payload.ajuste=r.adjustment;
  if(sem==='II')payload.componentes.push({actividad:'Test',nota:typeof r.test==='number'?r.test:null});
  payload.componentes.push({actividad:{II:'Examen final',IV:'Proyecto final',VI:'Laboratorio DNS'}[sem],nota:typeof r.work_grade==='number'?r.work_grade:null});
  const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(unit.id));
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final(),cipher.getAuthTag()]);
  if(unit.registros[id])throw Error('Identificador duplicado');
  unit.registros[id]={iv:iv.toString('base64'),ct:encrypted.toString('base64')};
 }
 fresh.push(unit);
}
db.unidades=[...db.unidades.map(u=>fresh.find(f=>f.id===u.id)||u),...fresh.filter(f=>!db.unidades.some(u=>u.id===f.id))];db.actualizado='09/12/2026';
await fs.writeFile(target,JSON.stringify(db));
console.log('Actualizados:',fresh.map(u=>`${u.semestre}: ${u.total}`).join(', '));

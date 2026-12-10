import fs from 'node:fs/promises';
import {pbkdf2Sync,createHash,randomBytes,createCipheriv} from 'node:crypto';
const input=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
const target=new URL('../data/grades.enc.json',import.meta.url);
const db=JSON.parse(await fs.readFile(target,'utf8'));
const names=['CERO','UNO','DOS','TRES','CUATRO','CINCO','SEIS','SIETE','OCHO','NUEVE','DIEZ','ONCE','DOCE','TRECE','CATORCE','QUINCE','DIECISÉIS','DIECISIETE','DIECIOCHO','DIECINUEVE','VEINTE'];
const fresh=[];
for(const [sem,course] of Object.entries(input).filter(([sem])=>!process.argv[3]||sem===process.argv[3])){
 const count={II:5,IV:4,VI:5}[sem];
 if(!count)throw Error('Semestre no válido');
 const unit={id:`${{II:'gbd',IV:'dam',VI:'gsti'}[sem]}-2026-20`,unidad:course.course,modulo:course.module||'',programa:db.institucion.programa,semestre:sem,anio:2026,periodo:'2026-20',salt:randomBytes(16).toString('base64'),total:course.students.length,registros:{}};
 for(const r of course.students){
  if(!/^\d{8}$/.test(r.dni))throw Error('Identificador inválido');
  const indicators=r.consolidated_indicators||r.indicators;
  if(!Array.isArray(indicators)||indicators.length!==count||indicators.some(n=>!Number.isFinite(n)||n<0||n>20))throw Error('Indicadores incompletos o fuera de escala');
  const average=indicators.reduce((sum,n)=>sum+n,0)/count;
  const rounded=Math.floor(average+0.5);
  const final=r.recovery??rounded;
  if(!Number.isFinite(r.exact)||Math.abs(average-r.exact)>1e-7||r.rounded!==rounded||r.effective_grade!==final)throw Error('La nota final no coincide con los indicadores y la recuperación');
  if(!Number.isInteger(final)||final<0||final>20)throw Error('Nota final fuera de escala');
  if(!['Oficial','Completo'].includes(r.state))throw Error('Se requieren calificaciones oficiales');
  const condition=r.condition==='DPI'?'DPI':final>=13?'APROBADO':final>=7?'RECUPERACIÓN':'SIN RECUPERACIÓN';
  if(r.condition!==condition)throw Error('Condición académica incompatible con la nota');
  const material=pbkdf2Sync(r.dni,Buffer.from(unit.salt,'base64'),db.kdf.iter,db.kdf.dkBits/8,'sha256');
  const hash=p=>createHash('sha256').update(Buffer.concat([Buffer.from(p),material])).digest();
  const id=hash('lcc-lookup-v1').toString('hex'),key=hash('lcc-aeskey-v1'),iv=randomBytes(12);
  const payload={nombre:r.name,promedio:average,promedioRedondeado:rounded,notaFinal:final,letras:names[final],condicion:condition,estado:'Oficial',recuperacion:r.recovery??null,componentes:indicators.map((nota,i)=>({actividad:`Indicador I.${i+1}`,nota}))};
  const cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(unit.id));
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(payload),'utf8'),cipher.final(),cipher.getAuthTag()]);
  if(unit.registros[id])throw Error('Identificador duplicado');
  unit.registros[id]={iv:iv.toString('base64'),ct:encrypted.toString('base64')};
 }
 fresh.push(unit);
}
db.unidades=[...db.unidades.map(u=>fresh.find(f=>f.id===u.id)||u),...fresh.filter(f=>!db.unidades.some(u=>u.id===f.id))];db.actualizado=new Date().toLocaleDateString('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'2-digit',year:'numeric'});
await fs.writeFile(target,JSON.stringify(db));
console.log('Actualizados:',fresh.map(u=>`${u.semestre}: ${u.total}`).join(', '));
